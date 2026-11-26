import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path';

const slash = value => value.replaceAll('\\', '/');
const unsafe = value => typeof value !== 'string' || !value || value.startsWith('-') || isAbsolute(value) ||
  /^[A-Za-z]:/.test(value) || value.split('/').some(part => part === '..' || part === '.');
const within = (root, path) => {
  const rel = relative(root, path);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
};
const testLike = path => /(?:\.(?:test|spec)\.(?:[cm]?[jt]sx?|py|rs)|(?:^|\/)test_[^/]+\.(?:py|mjs|cjs)|(?:^|\/)[^/]+(?:Test|Tests)\.(?:java|kt|swift)|\.Tests\.ps1)$/i.test(path);
const rustSource = path => /^(?:rust\/|web\/src-tauri\/).+\/src\/.+\.rs$/i.test(path);
const rustIntegration = path => /^(?:rust\/|web\/src-tauri\/).+\/tests\/.+\.rs$/i.test(path);
const defaultRoots = ['web', 'backend', 'rust', 'scripts', 'site', 'apps', 'acceptance', 'shared', 'pc-contract', 'pc-ui', 'deploy'];

function gitFiles(root) {
  const result = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`无法读取测试文件清单：${result.error?.message || result.stderr || result.status}`);
  return [...new Set(result.stdout.split('\0').filter(Boolean).map(slash))].sort();
}

export async function collectManifest({ root, manifest }) {
  const issues = [], files = [];
  const issue = (code, extra = {}) => issues.push({ code, ...extra });
  if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.suites)) {
    return { ok: false, files, suites: [], issues: [{ code: 'INVALID_MANIFEST' }] };
  }
  const roots = manifest.discoveryRoots ?? defaultRoots;
  if (!Array.isArray(roots) || roots.some(path => unsafe(path) || path.includes('/'))) issue('INVALID_ROOTS');
  const ids = new Set(), declared = new Set();
  for (const suite of manifest.suites) {
    if (!suite || typeof suite.id !== 'string' || !/^[a-z0-9-]+$/.test(suite.id) || ids.has(suite.id)) {
      issue('INVALID_SUITE'); continue;
    }
    ids.add(suite.id);
    if (!suite.owner || !suite.layer || !suite.adapter || !Array.isArray(suite.profiles) ||
        suite.profiles.some(profile => !['base', 'full'].includes(profile)) ||
        !Number.isSafeInteger(suite.timeoutMs) || suite.timeoutMs <= 0 ||
        !Array.isArray(suite.include) || (suite.exclude !== undefined && !Array.isArray(suite.exclude)) ||
        (suite.files !== undefined && !Array.isArray(suite.files))) issue('INVALID_SUITE', { suite: suite.id });
    if (suite.adapter === 'manual' && (typeof suite.reason !== 'string' || !suite.reason.trim())) issue('MANUAL_REASON_REQUIRED', { suite: suite.id });
    for (const path of [...(suite.include ?? []), ...(suite.exclude ?? []), ...(suite.files ?? [])]) {
      if (unsafe(path)) issue('UNSAFE_PATH', { suite: suite.id, path });
    }
    for (const path of suite.files ?? []) if (!unsafe(path)) declared.add(path);
  }
  let paths = [];
  try { paths = gitFiles(root); } catch (error) { issue('INVENTORY_ERROR', { reason: error.message }); }
  const visible = new Set(paths);
  for (const suite of manifest.suites) for (const path of suite?.files ?? []) {
    if (!unsafe(path) && !visible.has(path)) issue('STALE_FILE', { suite: suite.id, path });
  }
  let realRoot;
  try { realRoot = realpathSync(root); } catch (error) { issue('INVENTORY_ERROR', { reason: error.message }); }
  for (const path of paths) {
    if (!roots.includes(path.split('/')[0]) || unsafe(path)) continue;
    let isCandidate = testLike(path) || rustIntegration(path) || declared.has(path);
    if (!isCandidate && !rustSource(path)) continue;
    const full = resolve(root, path);
    try {
      const stat = lstatSync(full);
      if (!stat.isFile() || !within(realRoot, realpathSync(full))) { issue('UNSAFE_FILE', { path }); continue; }
      if (!isCandidate && rustSource(path)) {
        const content = readFileSync(full, 'utf8');
        isCandidate = /#\s*\[\s*(?:test\s*\]|(?:tokio|async_std)::test\b|cfg\s*\(\s*test\s*\)\s*\])/m.test(content);
      }
    } catch (error) {
      if (error.code !== 'ENOENT') issue('UNREADABLE', { path, reason: error.code || error.message });
      continue;
    }
    if (!isCandidate) continue;
    const owners = manifest.suites.filter(suite => suite &&
      !((suite.exclude ?? []).some(pattern => !unsafe(pattern) && posix.matchesGlob(path, pattern))) && (
        (suite.files ?? []).includes(path) || (suite.include ?? []).some(pattern => !unsafe(pattern) && posix.matchesGlob(path, pattern))));
    if (!owners.length) issue('ORPHAN', { path });
    else if (owners.length > 1) issue('OVERLAP', { path, suites: owners.map(owner => owner.id) });
    else files.push({ path, suite: owners[0].id });
  }
  for (const suite of manifest.suites) {
    if (suite?.kind === 'test' && suite.include?.length && !files.some(file => file.suite === suite.id)) {
      issue('EMPTY_REGISTERED_SUITE', { suite: suite.id });
    }
  }
  return { ok: issues.length === 0, files, suites: manifest.suites.map(suite => ({ id: suite?.id, status: 'not_run' })), issues };
}
