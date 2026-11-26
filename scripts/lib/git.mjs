import { spawnSync } from 'node:child_process';

const slash = path => path.replaceAll('\\', '/');

export function gitOutput(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`Git 检查失败：${result.stderr || result.error?.message || result.status}`);
  return result.stdout;
}

export function gitChanges(root, { staged = false, base = 'HEAD' } = {}) {
  let args;
  if (staged) args = ['diff', '--cached', '--no-renames', '--name-status', '-z', '--'];
  else {
    const commit = gitOutput(root, ['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]).trim();
    if (!/^[0-9a-f]{40,64}$/i.test(commit)) throw new Error('Git 基线无效。');
    args = ['diff', '--no-renames', '--name-status', '-z', commit, '--'];
  }
  const parts = gitOutput(root, args).split('\0').filter(Boolean);
  const changes = [];
  for (let index = 0; index < parts.length; index += 2) {
    if (!parts[index + 1]) throw new Error('Git 改动输出不完整。');
    changes.push({ status: parts[index], path: slash(parts[index + 1]) });
  }
  if (!staged) {
    const untracked = gitOutput(root, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
    for (const file of untracked) changes.push({ status: 'A', path: slash(file) });
  }
  return changes;
}
