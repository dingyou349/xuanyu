import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const slash = value => value.replaceAll('\\', '/');
const topFiles = new Set(['Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.npmrc', '.nvmrc', '.gitattributes', '.gitignore']);

// HEAD anchors unchanged tracked files; hash the actual bytes of changed and
// non-ignored inputs. Scratch, user data, dependencies and build output are
// outside the snapshot, so it is evidence of this declared scope only.
export async function snapshotInputs({ root, roots }) {
  try {
    const git = args => {
      const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
      if (result.status !== 0) throw new Error(result.stderr || result.error?.message || `git exited ${result.status}`);
      return result.stdout;
    };
    const head = git(['rev-parse', '--verify', 'HEAD']).trim();
    if (!/^[0-9a-f]{40,64}$/.test(head)) throw new Error('Git HEAD 无效');
    const status = git(['-c', 'status.renames=false', 'status', '--porcelain=v1', '--untracked-files=all', '-z']);
    const rows = status.split('\0').filter(Boolean).map(row => {
      if (row.length < 4 || row[2] !== ' ') throw new Error('Git 状态无法解析');
      return { state: row.slice(0, 2), path: slash(row.slice(3)) };
    }).filter(row => roots.includes(row.path.split('/')[0]) || topFiles.has(row.path)).sort((a, b) => a.path.localeCompare(b.path));
    const hash = createHash('sha256').update(`head\0${head}\0node\0${process.version}\0platform\0${process.platform}\0`);
    for (const row of rows) {
      if (!row.path || row.path.startsWith('/') || row.path.split('/').some(part => part === '..' || part === '.')) throw new Error('Git 路径无效');
      hash.update(`${row.state}\0${row.path}\0`);
      const path = resolve(root, row.path);
      try {
        const stat = lstatSync(path);
        if (stat.isSymbolicLink()) hash.update(`symlink\0${readlinkSync(path)}\0`);
        else if (stat.isFile()) {
          hash.update('file\0');
          for await (const chunk of createReadStream(path)) hash.update(chunk);
          hash.update('\0');
        } else throw new Error(`输入不是普通文件：${row.path}`);
      } catch (error) {
        if (error.code === 'ENOENT') hash.update('deleted\0'); else throw error;
      }
    }
    if (git(['rev-parse', '--verify', 'HEAD']).trim() !== head ||
        git(['-c', 'status.renames=false', 'status', '--porcelain=v1', '--untracked-files=all', '-z']) !== status) {
      throw new Error('采集期间 Git 状态变化');
    }
    return { sha256: hash.digest('hex'), head, changedInputs: rows.length, problem: null,
      limitation: '不覆盖忽略的依赖、构建产物、用户数据、运行服务或仓外参考源码' };
  } catch (error) { return { sha256: null, head: null, problem: error.message }; }
}
