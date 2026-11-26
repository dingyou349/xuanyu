import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { runProcess } from '../process.mjs';

const packages = { android: '.apk', harmony: '.hap' };
const platforms = Object.keys(packages);
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const validPath = value => typeof value === 'string' && value.trim() && !/[\u0000-\u001f]/.test(value) &&
  !/^[A-Za-z]:(?![\\/])/.test(value);

export function normalizeNativePackagePlan(data, directory) {
  if (data?.version !== 1 || !validPath(data.webRoot) || !validHash(data.webManifestSha256)) {
    throw Error('安装包计划需要版本、Web 发布目录和 Web 清单 SHA-256');
  }
  const plan = { webRoot: resolve(directory, data.webRoot), webManifestSha256: data.webManifestSha256 };
  for (const platform of platforms) {
    const entry = data[platform];
    if (!validPath(entry?.file) || extname(entry.file).toLowerCase() !== packages[platform] || !validHash(entry.sha256)) {
      throw Error(platform + ' 安装包需要对应文件和 SHA-256');
    }
    plan[platform] = { file: resolve(directory, entry.file), sha256: entry.sha256 };
  }
  return plan;
}

export function validateNativePackageReceipt(text, platform, plan) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length !== 2) throw Error('缺少本次 Web 和安装包校验输出');
  const [web, receipt] = lines.map(line => JSON.parse(line));
  // The payload includes the Web manifest, source archive and two native settings files.
  if (web?.candidate !== false || !/^[a-f0-9]{24}$/.test(web.version ?? '') || !Number.isSafeInteger(web.count) ||
      web.count <= 0 || web.manifestSha256?.web !== plan.webManifestSha256 ||
      receipt?.platform !== platform || !/^\d+\.\d+\.\d+$/.test(receipt.appVersion ?? '') ||
      receipt.webRelease !== web.version || receipt.webManifestSha256 !== plan.webManifestSha256 ||
      receipt.webFiles !== web.count + 4 || !Array.isArray(receipt.packages) || receipt.packages.length !== 1) {
    throw Error('安装包校验记录与指定的 Web 发布清单不符');
  }
  const [artifact] = receipt.packages;
  if (artifact?.name !== basename(plan[platform].file) || artifact.sha256 !== plan[platform].sha256 ||
      !Number.isSafeInteger(artifact.size) || artifact.size <= 0) {
    throw Error('安装包校验记录与计划中的安装包不符');
  }
  return receipt;
}

async function verifyPackage({ root, toolRoot, outputDir, timeoutMs, plan, platform }) {
  const file = plan[platform].file;
  if (!existsSync(file)) return { platform, status: 'blocked', reason: '缺少计划中的安装包', process: null };
  const directory = join(outputDir, platform);
  mkdirSync(directory);
  const executable = process.platform === 'win32' ? 'python.exe' : 'python3';
  const args = ['-X', 'utf8', '-B', 'scripts/sync-web-assets.py', '--build', plan.webRoot,
    '--verify-native', platform, '--package', file];
  const execution = await runProcess({ root: toolRoot, executable, args, cwd: root, env: process.env,
    timeoutMs, outputDir: directory });
  if (execution.timedOut || !execution.finished || execution.exitCode !== 0) {
    return { platform, status: execution.timedOut ? 'timeout' : 'failed',
      reason: platform + ' 安装包资源校验退出失败，详见运行日志', process: execution };
  }
  try {
    const receipt = validateNativePackageReceipt(readFileSync(execution.stdout, 'utf8'), platform, plan);
    return { platform, status: 'passed', process: execution, receipt };
  } catch (error) {
    return { platform, status: 'invalid', reason: error.message, process: execution };
  }
}

export async function runNativePackageGate({ root, toolRoot, outputDir, timeoutMs, plan }) {
  const blocked = reason => ({ status: 'blocked', reason, counts: null, process: null });
  if (!plan) return blocked('需要通过 --native-package-plan 指定同批 Web、APK 与 HAP 的摘要和路径');
  if (realpathSync(root) !== realpathSync(toolRoot)) throw Error('安装包资源校验需要同一工作区的工具和应用版本');
  if (!existsSync(join(plan.webRoot, 'release-manifest.json'))) return { ...blocked('缺少计划中的 Web 发布清单'), plan };

  const checks = await Promise.all(platforms.map(platform => verifyPackage({ root, toolRoot, outputDir, timeoutMs, plan, platform })));
  const bad = checks.find(item => item.status !== 'passed');
  const sameRelease = !bad && checks.every(({ receipt }) =>
    receipt.webRelease === checks[0].receipt.webRelease && receipt.appVersion === checks[0].receipt.appVersion);
  return {
    status: bad?.status ?? (sameRelease ? 'passed' : 'invalid'),
    reason: bad?.reason ?? (sameRelease ? undefined : '两端安装包的应用版本或 Web 发布版本不一致'),
    counts: null,
    process: (bad ?? checks.at(-1)).process,
    plan,
    checks,
    limitations: ['校验 APK 和 HAP 中的 Web 资源和配置', '签名、安装及设备运行另行取证'],
  };
}
