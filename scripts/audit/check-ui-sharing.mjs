#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { gitChanges, gitOutput } from '../lib/git.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(root, 'web/package.json'));
const normalize = value => value.replace(/\s+/g, '');
const queriesFile = 'shared/design/breakpoints.json';
const baselineFile = 'scripts/audit/ui-sharing-baseline.json';
const querySet = queries => new Set(Object.values(queries).map(normalize));
const appearance = new Set(['background', 'backgroundColor', 'border', 'borderColor', 'borderRadius', 'boxShadow', 'color', 'fontSize', 'padding']);
const digest = value => createHash('sha256').update(normalize(value)).digest('hex').slice(0, 24);
const webShared = /^web\/src\/(?:components\/(?:ui|shared|workbench|xq-ui|time)|design)\//;
const webFeature = /^web\/src\/(?:(?:pages|renderers|direction|shell)\/|(?:App|ResultPanel|ModuleResults)(?:\.|$))/;

function moduleSpecifier(node, ts) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) return node.moduleReference.expression;
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) return node.arguments[0];
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
}

function reverseDependency(file, specifier) {
  const localPath = specifier.startsWith('@/') ? `web/src/${specifier.slice(2)}`
    : specifier.startsWith('/src/') ? `web${specifier}`
    : specifier.startsWith('.') ? path.posix.join(path.posix.dirname(file), specifier) : '';
  const target = path.posix.normalize(localPath);
  if (file.startsWith('shared/')) return /^(?:web|site|backend|rust|pc-ui)\//.test(target);
  return webShared.test(file) && webFeature.test(target);
}

/** Candidates require ownership review; a match alone does not imply a defect. */
export function collectUiCandidates(file, source, knownQueries = querySet(JSON.parse(fs.readFileSync(path.join(root, queriesFile), 'utf8')))) {
  const found = [];
  const add = (kind, signature, offset = 0) => found.push({ file, kind, key: `${file}|${kind}|${digest(signature)}`, line: source.slice(0, offset).split('\n').length });
  const media = (value, offset) => {
    for (const match of value.matchAll(/\(\s*(?:min|max)-width\s*:\s*[\d.]+px\s*\)/g)) {
      if (!knownQueries.has(normalize(match[0]))) add('breakpoint', match[0], offset);
    }
  };
  if (file.endsWith('.css')) {
    const css = require('postcss').parse(source, { from: file });
    css.walkAtRules('media', rule => media(rule.params, rule.source.start.offset));
    css.walkRules(rule => {
      // Only root control selectors; scoped descendant rules have separate owners.
      for (const selector of rule.selectors) {
        if (/^(?:input|select|textarea|button|label)(?:$|\s|:)/.test(selector.trim()) && !selector.includes(':where(')) add('global-control', selector, rule.source.start.offset);
      }
      rule.walkDecls(decl => {
        if (decl.prop === 'position' && /^(?:fixed|absolute)$/.test(decl.value)) add('floating-position', `${rule.selector}|${decl.toString()}`, decl.source.start.offset);
        if (decl.prop === 'z-index' && /^-?\d+$/.test(decl.value)) add('floating-layer', `${rule.selector}|${decl.toString()}`, decl.source.start.offset);
      });
    });
    return found;
  }
  const ts = require('typescript');
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, /[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const checkDependencies = webShared.test(file) || file.startsWith('shared/');
  function visit(node) {
    if (checkDependencies) {
      const specifier = moduleSpecifier(node, ts);
      if (specifier && ts.isStringLiteralLike(specifier) && reverseDependency(file, specifier.text)) {
        add('shared-dependency', specifier.text, specifier.getStart(tree));
      }
    }
    if (ts.isCallExpression(node) && /(?:^|\.)createPortal$/.test(node.expression.getText(tree))) add('floating-position', node.getText(tree), node.getStart(tree));
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(tree);
      const expression = node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : null;
      if (name === 'unstyled' && expression?.kind !== ts.SyntaxKind.FalseKeyword) add('unstyled', node.getText(tree), node.getStart(tree));
      if (name === 'style' && expression && ts.isObjectLiteralExpression(expression)) {
        for (const property of expression.properties) {
          if (!ts.isPropertyAssignment(property)) continue;
          const key = property.name.getText(tree).replaceAll(/['"]/g, '');
          const value = property.initializer;
          const literal = ts.isStringLiteral(value) || ts.isNumericLiteral(value);
          if (literal && appearance.has(key) && !/var\(--xy-|var\(--sg-/.test(value.getText(tree))) add('appearance', property.getText(tree), property.getStart(tree));
          if (key === 'zIndex' && ts.isNumericLiteral(value)) add('floating-layer', property.getText(tree), property.getStart(tree));
        }
      }
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) media(node.text, node.getStart(tree));
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return found;
}

export function candidateDelta(before, after) {
  const remaining = new Map();
  for (const item of before) remaining.set(item.key, (remaining.get(item.key) ?? 0) + 1);
  return after.filter(item => {
    const count = remaining.get(item.key) ?? 0;
    if (count) { remaining.set(item.key, count - 1); return false; }
    return true;
  });
}

const cssContracts = {
  shellDesktop: 'web/src/styles/v2/shell.css', shellCompact: 'web/src/styles/v2/shell.css',
  workbenchPhone: 'web/src/styles/v2/components.css', smallTools: 'web/src/tools/SmallToolsDialog.css',
  techniqueTabs: 'web/src/components/workbench/technique-rail.css',
};
function checkResponsiveContracts(queries, read) {
  const postcss = require('postcss');
  for (const [role, file] of Object.entries(cssContracts)) {
    const media = [];
    postcss.parse(read(file), { from: file }).walkAtRules('media', rule => media.push(normalize(rule.params)));
    if (typeof queries[role] !== 'string' || !media.some(value => value.includes(normalize(queries[role])))) {
      throw new Error(`${role} CSS/JS breakpoint drift: ${file}`);
    }
  }
}

function isAuditSource(file) {
  return /^(?:web\/src|shared)\/.+\.(?:[cm]?[jt]sx?|css)$/.test(file) &&
    !file.endsWith('.d.ts') && !file.endsWith('solid-glass.css');
}

export function auditUiSharing({ repoRoot = root, staged = false, writeBaseline = false } = {}) {
  if (staged && writeBaseline) throw new Error('暂存检查只读，不能同时写入基线。');
  let files;
  let read;
  if (staged) {
    const changes = gitChanges(repoRoot, { staged: true });
    const policyFiles = new Set([queriesFile, baselineFile, 'scripts/audit/check-ui-sharing.mjs']);
    if (!changes.some(change => isAuditSource(change.path) || policyFiles.has(change.path))) {
      return { checked: false, files: 0, candidates: 0, added: [] };
    }
    read = file => gitOutput(repoRoot, ['cat-file', 'blob', `:${file}`]);
    files = changes.filter(change => change.status !== 'D' && isAuditSource(change.path)).map(change => change.path);
  } else {
    read = file => fs.readFileSync(path.join(repoRoot, file), 'utf8');
    const walk = directory => fs.readdirSync(path.join(repoRoot, directory), { withFileTypes: true }).flatMap(entry => {
      const file = `${directory}/${entry.name}`;
      return entry.isDirectory() ? walk(file) : [file];
    });
    files = ['web/src', 'shared'].flatMap(walk).filter(isAuditSource);
  }

  const queries = JSON.parse(read(queriesFile));
  const knownQueries = querySet(queries);
  checkResponsiveContracts(queries, read);
  const candidates = files.flatMap(file => collectUiCandidates(file, read(file), knownQueries));
  if (writeBaseline) {
    const counts = {};
    for (const { key } of candidates) counts[key] = (counts[key] ?? 0) + 1;
    fs.writeFileSync(path.join(repoRoot, baselineFile), JSON.stringify({
      version: 1, scope: 'Audited existing UI candidates; see docs/architecture/ui-sharing.md. Review new ownership before changing this baseline.', counts,
    }, null, 2) + '\n');
  }
  const baseline = JSON.parse(read(baselineFile));
  const before = Object.entries(baseline.counts).flatMap(([key, count]) => Array.from({ length: count }, () => ({ key })));
  return { checked: true, files: files.length, candidates: candidates.length, added: candidateDelta(before, candidates) };
}

function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  if (args.length > 1 || args.some(arg => !['--staged', '--write-baseline'].includes(arg))) {
    console.error('用法：node scripts/audit/check-ui-sharing.mjs [--staged | --write-baseline]');
    return 2;
  }
  const staged = args.includes('--staged');
  const writeBaseline = args.includes('--write-baseline');
  const result = auditUiSharing({ staged, writeBaseline });
  if (!result.checked) {
    console.log('共享层检查（暂存）：没有相关改动。');
    return 0;
  }
  if (writeBaseline) {
    console.log(`Registered ${result.candidates} existing candidates in ${result.files} source files.`);
    return 0;
  }
  for (const item of result.added) console.error(`${item.file}:${item.line} ${item.kind}：复用共享入口，或记录保留在业务层的理由。`);
  console.log(`共享层检查（${staged ? '暂存' : '全量'}）：检查 ${result.files} 个源文件，新增 ${result.added.length} 项候选。CSS/JS 断点已核对。`);
  return result.added.length ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); }
  catch (error) {
    console.error(`共享层检查未完成：${error.message}`);
    process.exitCode = 1;
  }
}
