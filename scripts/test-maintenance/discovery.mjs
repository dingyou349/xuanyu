import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const slash = (p) => p.replaceAll('\\', '/');
const code = /\.(?:[cm]?[jt]sx?)$/i;
const webTest = /^web\/(?:tests|src)\/.+\.test\.(?:ts|tsx)$/i;
const cloudTest = /^backend\/cloud-node\/test\/.+\.test\.ts$/i;
const testLike = (file) => /(?:\.(?:test|spec)\.(?:[cm]?[jt]sx?|py|rs)|(?:^|\/)test_[^/]+\.(?:py|mjs|cjs)|(?:^|\/)[^/]+(?:Test|Tests)\.(?:java|kt|swift))$/i.test(file);

export function gitFiles(root) {
  const result = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`无法盘点 Git 文件：${result.stderr || result.error?.message || result.status}`);
  return [...new Set(result.stdout.split('\0').filter(Boolean).map(slash))].sort();
}

function classify(file) {
  if (webTest.test(file)) return { suite: 'web', excluded: /(?:\.browser|-browser)\.test\.ts$/i.test(file) ? 'browser-listener' : null };
  if (cloudTest.test(file)) return { suite: 'cloud', excluded: /\.integration\.test\.ts$/i.test(file) ? 'postgres-integration' : null };
  if (/^scripts\/tests\/(?:test_.+\.(?:mjs|cjs|py)|.+\.test\.(?:mjs|cjs)|.+\.Tests\.ps1)$/i.test(file)) {
    return { suite: 'tools', excluded: null };
  }
  if (/^(?:rust\/|web\/src-tauri\/).+\/tests\/.+\.rs$/i.test(file)) return { suite: 'rust', excluded: null };
  if (/^(?:rust\/|web\/src-tauri\/).+\/src\/.+\.rs$/i.test(file)) return { suite: 'rust-inline', excluded: null };
  if (testLike(file)) return { suite: 'other', excluded: 'manual-scope' };
  return null;
}

function within(root, file) {
  const rel = relative(root, file);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

export function inventory(root, paths = gitFiles(root)) {
  const canonicalRoot = realpathSync(root);
  const items = [], inaccessible = [];
  for (const original of [...new Set(paths.map(slash))].sort()) {
    const type = classify(original);
    if (!type || isAbsolute(original) || original.split('/').includes('..')) continue;
    const file = resolve(root, original);
    if (!within(resolve(root), file)) continue;
    let content = '';
    try {
      const stat = lstatSync(file);
      if (!stat.isFile() || !within(canonicalRoot, realpathSync(file))) continue;
      if (type.suite === 'web' || type.suite === 'cloud' || type.suite === 'rust-inline') content = readFileSync(file, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') inaccessible.push({ file: original, error: error.code || 'read-error' });
      continue;
    }
    if (type.suite === 'rust-inline' && !/#\s*\[\s*(?:test\s*\]|(?:tokio|async_std)::test\b|cfg\s*\(\s*test\s*\)\s*\])/m.test(content)) continue;
    const signals = [];
    // This is deliberately a lexical hint, not an AST or a claim that a test ran.
    for (const match of content.matchAll(/\b(?:it|test|describe)\s*\.\s*(skip|todo|only)\s*\(/g)) {
      signals.push({ kind: match[1], line: content.slice(0, match.index).split('\n').length });
    }
    items.push({ file: original, suite: type.suite === 'rust-inline' ? 'rust' : type.suite, excluded: type.excluded, signals });
  }
  return { items, inaccessible };
}

export function planChanges(changes) {
  const plan = { web: { mode: 'none', inputs: [], reasons: [] }, cloud: { mode: 'none', reasons: [] },
    tools: { required: false }, rust: { required: false }, unmapped: [] };
  const fullWeb = (why) => { plan.web.mode = 'full'; if (!plan.web.reasons.includes(why)) plan.web.reasons.push(why); };
  const fullCloud = (why) => { plan.cloud.mode = 'full'; if (!plan.cloud.reasons.includes(why)) plan.cloud.reasons.push(why); };
  for (const change of changes) {
    const p = slash(change.path), deleted = String(change.status).includes('D');
    if (/^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.nvmrc)$/i.test(p)) {
      fullWeb('共享依赖或配置变更'); fullCloud('共享依赖或配置变更');
    } else if (/^(?:Cargo\.toml|Cargo\.lock|rust\/|web\/src-tauri\/)/i.test(p)) {
      plan.rust.required = true;
    } else if (/^backend\/cloud-node\//i.test(p)) {
      fullCloud('云端代码、测试或配置变更');
      if (/^backend\/cloud-node\/test\/.+\.integration\.test\.ts$/i.test(p)) plan.unmapped.push(p);
    } else if (/^scripts\//i.test(p)) {
      plan.tools.required = true;
      if (p === 'scripts/test-maintenance/suite-migrations.json') fullWeb('测试套件迁移或选择映射变更');
      if (testLike(p) && !/^scripts\/tests\//i.test(p)) plan.unmapped.push(p);
    } else if (/^(?:pc-ui|shared)\//i.test(p)) {
      fullWeb('共享前端代码变更');
    } else if (/^web\//i.test(p)) {
      if (/^web\/tests\/.+(?:\.browser|-browser)\.test\.ts$/i.test(p) || (testLike(p) && !webTest.test(p))) {
        plan.unmapped.push(p);
      } else if (/^web\/(?:src|tests)\//i.test(p) && code.test(p) && !deleted &&
          !/^web\/tests\/(?:setup(?:\..+)?\.[jt]s|fixtures\/)/i.test(p)) {
        if (plan.web.mode === 'none') plan.web.mode = 'related';
        plan.web.inputs.push(p);
      } else {
        fullWeb(deleted ? '前端文件删除或重命名' : '前端配置、资源或共享测试资料变更');
      }
    } else {
      plan.unmapped.push(p);
    }
  }
  plan.web.inputs = [...new Set(plan.web.inputs)].sort();
  plan.unmapped = [...new Set(plan.unmapped)].sort();
  return plan;
}
