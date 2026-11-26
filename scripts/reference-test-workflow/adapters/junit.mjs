import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { runProcess } from '../process.mjs';
import { normalizePesterReport } from './pester.mjs';

// Gradle's --offline applies only after the wrapper is installed. Without an
// exact, completed wrapper cache the wrapper itself may download a zip first.
// PathAssembler uses an MD5 of the distribution URI encoded in base 36.
export function inspectOfflineGradle({ android, gradleUserHome }) {
  const blocked = reason => ({ ok: false, reason });
  let properties;
  try {
    properties = Object.fromEntries(readFileSync(join(android, 'gradle/wrapper/gradle-wrapper.properties'), 'utf8')
      .split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#') && !line.startsWith('!'))
      .map(line => { const index = line.indexOf('='); return index < 0 ? [line, ''] : [line.slice(0, index).trim(), line.slice(index + 1).trim()]; }));
  } catch { return blocked('Gradle wrapper 配置不可读取'); }
  if ((properties.distributionBase ?? 'GRADLE_USER_HOME') !== 'GRADLE_USER_HOME' ||
      (properties.distributionPath ?? 'wrapper/dists') !== 'wrapper/dists' ||
      (properties.zipStoreBase ?? 'GRADLE_USER_HOME') !== 'GRADLE_USER_HOME' ||
      (properties.zipStorePath ?? 'wrapper/dists') !== 'wrapper/dists') return blocked('Gradle wrapper 缓存位置不受支持');
  const distributionUrl = (properties.distributionUrl ?? '').replaceAll('\\:', ':');
  let url;
  try { url = new URL(distributionUrl); } catch { return blocked('Gradle wrapper 分发地址无效'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return blocked('Gradle wrapper 分发地址不受支持');
  const zip = basename(url.pathname), match = /^(gradle-([0-9]+(?:\.[0-9]+)+(?:-[A-Za-z0-9.]+)?))-(?:bin|all)\.zip$/.exec(zip);
  if (!match || !/^[0-9a-f]{64}$/i.test(properties.distributionSha256Sum ?? '')) return blocked('Gradle wrapper 版本或散列配置无效');
  const uriHash = BigInt(`0x${createHash('md5').update(distributionUrl, 'utf8').digest('hex')}`).toString(36);
  const cache = join(resolve(gradleUserHome), 'wrapper/dists', zip.slice(0, -4), uriHash);
  try {
    const dirs = readdirSync(cache, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
    if (dirs.length !== 1 || dirs[0] !== match[1] || !statSync(join(cache, `${zip}.ok`)).isFile() ||
        !statSync(join(cache, match[1], 'bin/gradle')).isFile()) return blocked('Gradle wrapper 精确缓存未完成');
  } catch { return blocked('Gradle wrapper 精确缓存未完成'); }
  return { ok: true, cache, distributionUrl, limitation: '未校验已解压分发的全部字节' };
}

export async function readJUnitReports({ root, toolRoot = root, xmlDir, outputDir, timeoutMs, expectedClasses, notBeforeMs }) {
  if (!Array.isArray(expectedClasses) || !expectedClasses.length || expectedClasses.some(value => !/^[A-Za-z_$][\w$]*$/.test(value)) ||
      !Number.isSafeInteger(notBeforeMs) || notBeforeMs < 0) throw new Error('JUnit 收集范围无效');
  const report = join(outputDir, 'junit.json');
  const executable = process.platform === 'win32' ? 'python.exe' : 'python3';
  const args = ['-X', 'utf8', '-B', join(toolRoot, 'scripts/reference-test-workflow/adapters/junit-json.py'),
    '--directory', xmlDir, '--output', report, '--not-before-ms', String(notBeforeMs),
    ...expectedClasses.flatMap(value => ['--expected-class', value])];
  const execution = await runProcess({ root: toolRoot, executable, args, cwd: root,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' }, timeoutMs, outputDir });
  let data; try { data = JSON.parse(readFileSync(report, 'utf8')); } catch { /* Missing report is invalid. */ }
  const normalized = normalizePesterReport({ report: data, process: execution });
  if (normalized.status === 'invalid' || execution.exitCode !== 0) {
    try { normalized.diagnostics.push(readFileSync(execution.stderr, 'utf8')); } catch { /* Keep other diagnostics. */ }
  }
  // A parser failure is incomplete evidence, not a failed product testcase.
  if (execution.exitCode !== 0 && !execution.timedOut) normalized.status = 'invalid';
  return { ...normalized, report, files: data?.files ?? [] };
}

export async function runAndroidSuite({ root, outputDir, files, timeoutMs }) {
  const android = join(root, 'apps/android'), java = join(process.env.JAVA_HOME ?? '', 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT, wrapper = join(android, 'gradle/wrapper/gradle-wrapper.jar');
  if (!process.env.JAVA_HOME || !existsSync(java) || !sdk || !existsSync(sdk) || !existsSync(wrapper)) {
    return { status: 'blocked', reason: '缺少 JAVA_HOME、Android SDK 或 Gradle wrapper', counts: null, process: null };
  }
  if (!existsSync(join(android, 'app/src/main/assets/web/index.html')) || !existsSync(join(android, 'app/src/main/assets/web/native-build.json'))) {
    return { status: 'blocked', reason: 'Android 所需 Web 资源未同步；不会改写用户资源', counts: null, process: null };
  }
  const gradleUserHome = resolve(process.env.GRADLE_USER_HOME || join(homedir(), '.gradle'));
  const distribution = inspectOfflineGradle({ android, gradleUserHome });
  if (!distribution.ok) return { status: 'blocked', reason: distribution.reason, counts: null, process: null };
  const expectedClasses = files.map(path => basename(path).replace(/\.(?:kt|java)$/, ''));
  if (!expectedClasses.length || new Set(expectedClasses).size !== expectedClasses.length) throw new Error('Android 测试类计划无效');
  const gradleDir = join(outputDir, 'gradle'), parserDir = join(outputDir, 'junit'); mkdirSync(gradleDir); mkdirSync(parserDir);
  const env = { ...process.env, GRADLE_USER_HOME: gradleUserHome };
  for (const key of ['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'JDK_JAVA_OPTIONS', 'GRADLE_OPTS']) delete env[key];
  const execution = await runProcess({ root, executable: java,
    args: [`-Dgradle.user.home=${gradleUserHome}`, '-classpath', wrapper, 'org.gradle.wrapper.GradleWrapperMain', '--offline', '--no-daemon', '--console=plain', '--rerun-tasks', ':app:testDebugUnitTest'],
    cwd: android, env, timeoutMs, outputDir: gradleDir });
  if (!execution.finished) return { status: execution.timedOut ? 'timeout' : 'invalid', counts: null,
    reason: 'Gradle 未完整结束，不能使用旧 XML', process: execution };
  const parsed = await readJUnitReports({ root, xmlDir: join(android, 'app/build/test-results/testDebugUnitTest'), outputDir: parserDir,
    timeoutMs: 120000, expectedClasses, notBeforeMs: Date.parse(execution.startedAt) });
  return { ...parsed, status: execution.exitCode !== 0 ? 'failed' : parsed.status,
    ...(execution.exitCode !== 0 ? { reason: 'Gradle 退出非零；仅保留本次产生的结果用于诊断' } : {}),
    process: execution, parserProcess: parsed.process, distribution };
}
