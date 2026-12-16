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
const webShared = /^web\/src\/(?:components\/(?:ui|shared|workbench|time)|design)\//;
const webFeature = /^web\/src\/(?:(?:pages|renderers|direction|shell)\/|(?:App|ResultPanel|ModuleResults)(?:\.|$))/;

export const GLOBAL_CSS_MAX_LINES = 500;
export const CSS_MODULE_MAX_LINES = 1000;
export const LOCAL_Z_INDEX_MAX = 10;

const TAILWIND_Z_CLASS_RE = /(?:^|\s)((?:[a-zA-Z0-9_\-\[\]\(\):]+:)*z-(?:(\d+)|\[([^\]]+)\]))(?=$|\s)/g;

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

function parseRawZIndexValue(raw) {
  const trimmed = String(raw).trim();
  if (/^-?\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
  return null;
}

function hasNativePopoverAttribute(node, ts) {
  let curr = node.parent;
  while (curr) {
    if (ts.isJsxOpeningElement(curr) || ts.isJsxSelfClosingElement(curr)) {
      return curr.attributes.properties.some(
        prop => ts.isJsxAttribute(prop) && prop.name.text === 'popover',
      );
    }
    if (ts.isBlock(curr) || ts.isFunctionLike(curr)) return false;
    curr = curr.parent;
  }
  return false;
}

function findRawTailwindZClasses(text) {
  const hits = [];
  if (!text.includes('z-')) return hits;
  for (const match of text.matchAll(TAILWIND_Z_CLASS_RE)) {
    const fullToken = match[1];
    const numericStr = match[2];
    const bracketInner = match[3];
    if (numericStr !== undefined) {
      if (Number.parseInt(numericStr, 10) > LOCAL_Z_INDEX_MAX) hits.push(fullToken);
    } else if (bracketInner !== undefined) {
      const inner = bracketInner.trim();
      if (inner.includes('var(--xy-z-')) continue;
      const numeric = parseRawZIndexValue(inner);
      if (numeric !== null && numeric <= LOCAL_Z_INDEX_MAX) continue;
      hits.push(fullToken);
    }
  }
  return hits;
}

/** Candidates require ownership review; a match alone does not imply a defect. */
export function collectUiCandidates(file, source, knownQueries = querySet(JSON.parse(fs.readFileSync(path.join(root, queriesFile), 'utf8')))) {
  const found = [];
  const add = (kind, signature, offset = 0, extra = {}) => found.push({
    file,
    kind,
    key: `${file}|${kind}|${digest(signature)}`,
    line: source.slice(0, offset).split('\n').length,
    ...extra,
  });
  const media = (value, offset) => {
    if (/^\s*@container\b/i.test(value)) return;
    const withoutContainer = value.replace(/@container\b[^;{}]*/gi, '');
    for (const match of withoutContainer.matchAll(/\(\s*(?:min|max)-width\s*:\s*[\d.]+px\s*\)/g)) {
      if (!knownQueries.has(normalize(match[0]))) add('breakpoint', match[0], offset);
    }
  };
  if (file.endsWith('.css')) {
    const lineCount = source.length === 0 ? 0 : source.split(/\r?\n/).length;
    if (file.endsWith('.module.css')) {
      if (lineCount > CSS_MODULE_MAX_LINES) add('css-module-budget', `${file}|lines>${CSS_MODULE_MAX_LINES}`, 0, { lines: lineCount });
    } else if (lineCount > GLOBAL_CSS_MAX_LINES) {
      found.push({
        file,
        kind: 'global-css-budget',
        key: `${file}|global-css-budget`,
        line: 1,
        lines: lineCount,
      });
    }
    const css = require('postcss').parse(source, { from: file });
    // Only viewport @media rules are checked against breakpoints; @container queries are encouraged and never flagged.
    css.walkAtRules('media', rule => media(rule.params, rule.source.start.offset));
    css.walkRules(rule => {
      // Only root control selectors; scoped descendant rules have separate owners.
      for (const selector of rule.selectors) {
        if (/^(?:input|select|textarea|button|label)(?:$|\s|:)/.test(selector.trim()) && !selector.includes(':where(')) add('global-control', selector, rule.source.start.offset);
        if (selector.includes('::-webkit-scrollbar')) {
          let parent = rule.parent;
          let guarded = false;
          while (parent) {
            if (parent.type === 'atrule' && parent.name === 'supports' && /scrollbar-(?:color|width)/.test(parent.params)) {
              guarded = true;
              break;
            }
            parent = parent.parent;
          }
          if (!guarded) add('unguarded-webkit-scrollbar', selector, rule.source.start.offset);
        }
      }
      rule.walkDecls(decl => {
        if (decl.parent !== rule) return;
        // Allow position: absolute freely inside component frames; flag only viewport-fixed overlays.
        if (decl.prop === 'position' && /^fixed$/i.test(decl.value.trim())) {
          add('floating-position', `${rule.selector}|${decl.toString()}`, decl.source.start.offset);
        }
        // Allow local stacking z-index (-1..10) and var(--xy-z-*); flag only raw z-index > 10.
        if (decl.prop === 'z-index') {
          const zVal = parseRawZIndexValue(decl.value);
          if (zVal !== null && zVal > LOCAL_Z_INDEX_MAX) {
            add('floating-layer', `${rule.selector}|${decl.toString()}`, decl.source.start.offset);
          }
        }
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
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) {
      return;
    }
    if (ts.isCallExpression(node) && /(?:^|\.)createPortal$/.test(node.expression.getText(tree))) add('floating-position', node.getText(tree), node.getStart(tree));
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(tree) === 'style') {
      add('inline-style-tag', '<style>', node.getStart(tree));
    }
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
          if (key === 'zIndex') {
            let numericZ = null;
            if (ts.isNumericLiteral(value)) numericZ = Number(value.text);
            else if (ts.isStringLiteral(value)) numericZ = parseRawZIndexValue(value.text);
            if (numericZ !== null && numericZ > LOCAL_Z_INDEX_MAX) {
              add('floating-layer', property.getText(tree), property.getStart(tree));
            }
          }
        }
      }
    }
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      media(node.text, node.getStart(tree));
      if (!hasNativePopoverAttribute(node, ts)) {
        for (const token of findRawTailwindZClasses(node.text)) {
          add('floating-layer', `tw|${token}`, node.getStart(tree));
        }
      }
    }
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
  shellDesktop: 'web/src/styles/v2/shell.css',
  shellCompact: 'web/src/styles/v2/shell.css',
  workbenchPhone: 'web/src/styles/v2/components.css',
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
    !file.endsWith('.d.ts');
}

function collectStaleBaselineFiles(repoRoot, baseline) {
  const files = new Set();
  for (const key of Object.keys(baseline.counts ?? {})) {
    const file = key.split('|')[0];
    if (file) files.add(file);
  }
  for (const file of Object.keys(baseline.globalCssLineRatchet ?? {})) {
    files.add(file);
  }
  return [...files]
    .filter(file => !fs.existsSync(path.join(repoRoot, file)))
    .sort((a, b) => a.localeCompare(b));
}

export function auditUiSharing({ repoRoot = root, staged = false, writeBaseline = false } = {}) {
  if (staged && writeBaseline) throw new Error('暂存检查只读，不能同时写入基线。');
  let files;
  let read;
  if (staged) {
    const changes = gitChanges(repoRoot, { staged: true });
    const policyFiles = new Set([queriesFile, baselineFile, 'scripts/audit/check-ui-sharing.mjs']);
    if (!changes.some(change => isAuditSource(change.path) || policyFiles.has(change.path))) {
      return { checked: false, files: 0, candidates: 0, added: [], staleBaselineFiles: [], tightenCount: 0 };
    }
    read = file => gitOutput(repoRoot, ['cat-file', 'blob', `:${file}`]);
    files = changes.filter(change => change.status !== 'D' && isAuditSource(change.path)).map(change => change.path);
  } else {
    read = file => fs.readFileSync(path.join(repoRoot, file), 'utf8');
    const walk = directory => {
      const abs = path.join(repoRoot, directory);
      if (!fs.existsSync(abs)) return [];
      return fs.readdirSync(abs, { withFileTypes: true }).flatMap(entry => {
        const file = `${directory}/${entry.name}`;
        return entry.isDirectory() ? walk(file) : [file];
      });
    };
    files = ['web/src', 'shared'].flatMap(walk).filter(isAuditSource);
  }

  const queries = JSON.parse(read(queriesFile));
  const knownQueries = querySet(queries);
  checkResponsiveContracts(queries, read);

  const allCandidates = files.flatMap(file => collectUiCandidates(file, read(file), knownQueries));
  const globalCssCandidates = allCandidates.filter(item => item.kind === 'global-css-budget');
  const countCandidates = allCandidates.filter(item => item.kind !== 'global-css-budget');

  if (writeBaseline) {
    const unsortedCounts = {};
    for (const { key } of countCandidates) unsortedCounts[key] = (unsortedCounts[key] ?? 0) + 1;
    const counts = Object.fromEntries(
      Object.entries(unsortedCounts).sort((a, b) => a[0].localeCompare(b[0])),
    );
    const globalCssLineRatchet = Object.fromEntries(
      globalCssCandidates
        .map(item => [item.file, item.lines])
        .sort((a, b) => a[0].localeCompare(b[0])),
    );
    fs.writeFileSync(path.join(repoRoot, baselineFile), JSON.stringify({
      version: 2,
      scope: 'Audited existing UI candidates and global CSS monolith line ratchets; see docs/architecture/ui-sharing.md. Review new ownership before changing this baseline.',
      globalCssMaxLines: GLOBAL_CSS_MAX_LINES,
      cssModuleMaxLines: CSS_MODULE_MAX_LINES,
      globalCssLineRatchet,
      counts,
    }, null, 2) + '\n');
  }

  const baseline = JSON.parse(read(baselineFile));
  const before = Object.entries(baseline.counts ?? {}).flatMap(([key, count]) => Array.from({ length: count }, () => ({ key })));
  const added = candidateDelta(before, countCandidates);

  const globalCssRatchet = baseline.globalCssLineRatchet ?? {};
  const globalCssMax = baseline.globalCssMaxLines ?? GLOBAL_CSS_MAX_LINES;
  let tightenCount = 0;
  const currentGlobalCssLines = new Map(globalCssCandidates.map(item => [item.file, item.lines]));

  for (const file of files) {
    if (!file.endsWith('.css') || file.endsWith('.module.css')) continue;
    const lines = currentGlobalCssLines.get(file) ?? (read(file).length === 0 ? 0 : read(file).split(/\r?\n/).length);
    const limit = typeof globalCssRatchet[file] === 'number' ? globalCssRatchet[file] : globalCssMax;
    if (lines > limit) {
      added.push({
        file,
        kind: 'global-css-budget',
        key: `${file}|global-css-budget`,
        line: 1,
        lines,
        limit,
        isNew: typeof globalCssRatchet[file] !== 'number',
      });
    } else if (typeof globalCssRatchet[file] === 'number' && lines < globalCssRatchet[file]) {
      tightenCount += 1;
    }
  }

  const staleBaselineFiles = staged ? [] : collectStaleBaselineFiles(repoRoot, baseline);

  return {
    checked: true,
    files: files.length,
    candidates: countCandidates.length,
    globalCssRatchetedFiles: Object.keys(globalCssRatchet).length,
    added,
    staleBaselineFiles,
    tightenCount,
  };
}

function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  const validFlags = new Set(['--staged', '--write-baseline', '--update-baseline']);
  if (args.length > 1 || args.some(arg => !validFlags.has(arg))) {
    console.error('用法：node scripts/audit/check-ui-sharing.mjs [--staged | --write-baseline | --update-baseline]');
    return 2;
  }
  const staged = args.includes('--staged');
  const writeBaseline = args.includes('--write-baseline') || args.includes('--update-baseline');
  const result = auditUiSharing({ staged, writeBaseline });
  if (!result.checked) {
    console.log('共享层检查（暂存）：没有相关改动。');
    return 0;
  }
  if (writeBaseline) {
    console.log(
      `Registered ${result.candidates} existing candidates and ${result.globalCssRatchetedFiles} global CSS monolith ratchets in ${result.files} source files.`,
    );
    return 0;
  }
  for (const item of result.added) {
    if (item.kind === 'global-css-budget') {
      console.error(
        `${item.file}:1 global-css-budget：全局未作用域 CSS 达 ${item.lines} 行，超出${item.isNew ? `新文件上限 ${item.limit} 行` : `棘轮上限 ${item.limit} 行`} — 请拆分为 *.module.css 或 @scope 模块。`,
      );
    } else {
      console.error(`${item.file}:${item.line} ${item.kind}：复用共享入口，或记录保留在业务层的理由。`);
    }
  }
  for (const file of result.staleBaselineFiles) {
    console.error(`${file}: stale-baseline：基线 ${baselineFile} 包含已删除/不存在的幽灵文件条目，请运行 --write-baseline 清理。`);
  }
  const totalFailures = result.added.length + result.staleBaselineFiles.length;
  console.log(
    `共享层检查（${staged ? '暂存' : '全量'}）：检查 ${result.files} 个源文件，新增 ${result.added.length} 项候选，幽灵基线 ${result.staleBaselineFiles.length} 项。CSS/JS 断点已核对。` +
      (result.tightenCount > 0 ? `（另有 ${result.tightenCount} 份全局 CSS 已瘦身，可运行 --write-baseline 收紧棘轮）` : ''),
  );
  return totalFailures ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); }
  catch (error) {
    console.error(`共享层检查未完成：${error.message}`);
    process.exitCode = 1;
  }
}
