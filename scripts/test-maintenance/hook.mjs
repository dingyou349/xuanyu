import { chmodSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const HOOK_CONTENT = `#!/bin/sh
# Horosa test-maintenance advisory hook (v1). Existing Git LFS hooks are separate.
root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$root" || exit 0
if command -v node >/dev/null 2>&1; then
  node scripts/test-maintenance/cli.mjs hook
  code=$?
  if [ "$code" -ne 0 ]; then
    printf '%s\\n' 'Horosa 测试维护发现失败或未能完成；请查看 pnpm test:maintain -- report。' >&2
  fi
else
  printf '%s\\n' 'Horosa 测试维护检查需要 Node.js；本次未执行。' >&2
fi
exit 0
`;

export function installHook(hooksDir) {
  if (!lstatSync(hooksDir).isDirectory()) throw new Error('Git hooks 路径不是普通目录。');
  const hook = join(hooksDir, 'pre-commit');
  try {
    writeFileSync(hook, HOOK_CONTENT, { flag: 'wx', mode: 0o755 });
    chmodSync(hook, 0o755);
    return 'installed';
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = lstatSync(hook);
    if (existing.isFile() && readFileSync(hook, 'utf8') === HOOK_CONTENT) return 'already-installed';
    throw new Error('已有 pre-commit 钩子，不能覆盖；请手动整合维护入口。');
  }
}
