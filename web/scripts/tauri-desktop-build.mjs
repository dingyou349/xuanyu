import { spawnSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const defaultWebRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function desktopCargoEnvironment(webRoot, env = process.env) {
  const targetDirectory = path.resolve(webRoot, '..', 'target');
  return {
    ...env,
    CARGO_TARGET_DIR: targetDirectory,
    CARGO_BUILD_BUILD_DIR: targetDirectory,
    XUANYU_TAURI_DESKTOP_BUILD: env.XUANYU_TAURI_DESKTOP_BUILD ?? '1',
  };
}

function optionValue(args, long, short) {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === long || value === short) return args[index + 1];
    if (value.startsWith(`${long}=`)) return value.slice(long.length + 1);
    if (short && value.startsWith(short) && value !== short) return value.slice(short.length);
  }
  return undefined;
}

function regularFile(file) {
  try {
    const stat = lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

// A Windows executable created under a low-integrity workspace inherits that
// label. It then starts as a low-integrity process and WebView2 cannot write
// the user's ordinary profile. Fix only the build output, never the profile.
export function buildDesktop({
  args = [], env = process.env, platform = process.platform, webRoot = defaultWebRoot,
  run = spawnSync, fileIsRegular = regularFile, log = console.error,
} = {}) {
  const options = { cwd: webRoot, env: desktopCargoEnvironment(webRoot, env) };
  const cli = path.join(webRoot, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
  const build = run(process.execPath, [cli, 'build', ...args], { ...options, stdio: 'inherit' });
  if (build.error || build.status !== 0) {
    if (build.error) log(`无法启动 Tauri 构建：${build.error.message}`);
    return build.status || 1;
  }

  const separator = args.indexOf('--');
  const tauriArgs = separator < 0 ? args : args.slice(0, separator);
  if (platform !== 'win32' || tauriArgs.some((arg) => ['--help', '-h', '--version', '-V'].includes(arg))) return 0;

  const target = optionValue(args, '--target', '-t') || env.CARGO_BUILD_TARGET;
  if (target && !target.includes('-windows-')) return 0;
  if (target && !/^[a-zA-Z0-9_-]+$/.test(target)) {
    log('无法安全确认 Windows 构建目标，请手动检查可执行文件的完整性级别。');
    return 1;
  }
  const requestedProfile = optionValue(args, '--profile');
  const profile = requestedProfile === 'dev' ? 'debug' : requestedProfile ||
    (tauriArgs.includes('--debug') || tauriArgs.includes('-d') ? 'debug' : 'release');
  if (!/^[a-zA-Z0-9_-]+$/.test(profile)) {
    log('无法安全确认构建配置，请手动检查可执行文件的完整性级别。');
    return 1;
  }

  const metadata = run('cargo', ['metadata', '--offline', '--no-deps', '--format-version', '1'], {
    ...options, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
  let targetDirectory;
  try {
    if (metadata.error || metadata.status !== 0) throw new Error('cargo metadata failed');
    targetDirectory = JSON.parse(metadata.stdout).target_directory;
    if (typeof targetDirectory !== 'string' || !path.isAbsolute(targetDirectory)) throw new Error('invalid target directory');
  } catch {
    log('构建已完成，但无法确认产物目录；请检查 xuanyu.exe 的完整性级别。');
    return 1;
  }
  const executable = path.join(targetDirectory, ...(target ? [target] : []), profile, 'xuanyu.exe');
  if (!fileIsRegular(executable)) {
    log(`构建已完成，但未找到普通文件 ${executable}；请检查产物及其完整性级别。`);
    return 1;
  }
  const acl = run('icacls.exe', [executable, '/setintegritylevel', 'M'], { ...options, stdio: 'inherit' });
  if (acl.error || acl.status !== 0) {
    log(`无法调整 ${executable} 的完整性级别，桌面程序可能无法启动。`);
    return acl.status || 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = buildDesktop({ args: process.argv.slice(2) });
}
