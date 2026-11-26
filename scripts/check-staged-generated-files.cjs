#!/usr/bin/env node
/**
 * Reject staged generated outputs and newly added ignored root fixture JSON.
 * Handwritten docs and modifications to existing frozen fixtures are allowed.
 * Run before every commit: node scripts/check-staged-generated-files.cjs
 */
const {execFileSync, spawnSync} = require('child_process');

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {encoding: 'utf8'}).trim();
const changed = execFileSync('git', ['diff', '--cached', '--name-status', '--no-renames', '-z'],
  {cwd: root, encoding: 'utf8'}).split('\0').filter(Boolean);
const outputDirectory = /(^|\/)(generated|test-results|test-output|__test_generated__|\.artifacts|artifacts|node_modules|target|dist|build|\.vite|\.gradle|\.hvigor|oh_modules|__pycache__|\.pytest_cache)(\/|$)/i;
const outputFilename = /(-test-results|\.test-generated)\.json$/i;
const rootFixture = /^web\/(src-tauri\/test-data|tests\/fixtures)\/[^/]+\.json$/i;
const failed = [];

function ignoredByGit(file) {
  const result = spawnSync('git', ['check-ignore', '-q', '--no-index', '--', file],
    {cwd: root, stdio: 'ignore', windowsHide: true});
  if (result.error) throw result.error;
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`git check-ignore failed for ${file} (exit ${result.status})`);
}

for (let i = 0; i + 1 < changed.length; i += 2) {
  const status = changed[i];
  const file = changed[i + 1].replace(/\\/g, '/');
  if (status.startsWith('D')) continue;
  if (outputDirectory.test(file) || /^target-[^/]+\//i.test(file) || outputFilename.test(file)) {
    failed.push(`${file} (generated output)`);
  } else if (status.startsWith('A') && rootFixture.test(file) && ignoredByGit(file)) {
    failed.push(`${file} (new ignored fixture JSON)`);
  }
}

if (failed.length) {
  console.error('禁止提交生成产物或新增的忽略夹具：\n' + failed.map((file) => ` - ${file}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('Git 暂存区检查通过：未发现禁止提交的生成产物。');
}
