#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectManifest } from './manifest.mjs';
import { runWorkflow } from './run.mjs';
import { normalizeNativePackagePlan } from './adapters/native-package.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const validHash = value => /^[0-9a-f]{64}$/.test(value ?? '');

export function parseArgs(args) {
  const [command, ...rest] = args;
  if (!['collect', 'run'].includes(command)) throw new Error('用法：collect 或 run');
  const result = { command, profile: 'base', gate: null, json: null };
  const keys = new Map([['--profile', 'profile'], ['--gate', 'gate'], ['--json', 'json'],
    ['--reference-file', 'referenceFile'], ['--file-sha256', 'fileSha256'], ['--content-sha256', 'contentSha256'],
    ['--mapping', 'mapping'], ['--mapping-sha256', 'mappingSha256'], ['--candidate-origin', 'candidateOrigin'], ['--candidate-identity', 'candidateIdentity'],
    ['--reference-plan', 'referencePlan'], ['--postgres-config', 'postgresConfig'], ['--technique-plan', 'techniquePlan'],
    ['--browser-origin', 'browserOrigin'], ['--desktop-webview-sha256', 'desktopWebviewSha256'],
    ['--native-package-plan', 'nativePackagePlan']]);
  const seen = new Set();
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === '--allow-postgres-reset') {
      if (seen.has(flag)) throw new Error(`无效参数：${flag}`);
      seen.add(flag); result.allowPostgresReset = true; continue;
    }
    const key = keys.get(flag), value = rest[++i];
    if (!key || seen.has(flag) || typeof value !== 'string' || !value || value.startsWith('--')) throw new Error(`无效参数：${flag}`);
    seen.add(flag); result[key] = value;
  }
  if (!['base', 'full'].includes(result.profile) || (result.gate && !/^[a-z0-9-]+$/.test(result.gate)) ||
      (result.json && !result.json.endsWith('.json'))) throw new Error('profile、gate 或 JSON 路径无效');
  if (command === 'collect' && [...seen].some(flag => flag !== '--json')) throw new Error('collect 仅接受 --json');
  if (result.desktopWebviewSha256 && !validHash(result.desktopWebviewSha256)) throw new Error('Windows WebView 候选散列无效');
  if (result.nativePackagePlan && result.gate !== 'native-package-assets') {
    throw new Error('--native-package-plan 用于 --gate native-package-assets');
  }
  const refKeys = ['referenceFile', 'fileSha256', 'contentSha256', 'mapping', 'candidateOrigin', 'candidateIdentity'];
  if (result.referencePlan && [...refKeys, 'mappingSha256'].some(key => result[key] !== undefined)) throw new Error('多录制计划不能与单录制选项同时提供');
  if (refKeys.some(key => result[key] !== undefined) &&
      (refKeys.some(key => result[key] === undefined) || !validHash(result.fileSha256) || !validHash(result.contentSha256))) {
    throw new Error('参考重放需要文件、两个 SHA-256、映射和候选回环地址');
  }
  if (result.mappingSha256 && (!result.mapping || !validHash(result.mappingSha256))) throw new Error('映射散列无效');
  if (Boolean(result.allowPostgresReset) !== Boolean(result.postgresConfig)) throw new Error('数据库门需要同时提供重置许可和隔离配置');
  return result;
}

function readMapping(path, expectedMappingSha256) {
  const mappingBytes = readFileSync(path);
  const mappingSha256 = createHash('sha256').update(mappingBytes).digest('hex');
  const mappings = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(mappingBytes));
  if (!Array.isArray(mappings)) throw new Error('映射必须为 JSON 数组');
  if (expectedMappingSha256 !== undefined && (!validHash(expectedMappingSha256) || expectedMappingSha256 !== mappingSha256)) {
    throw new Error('映射文件 SHA-256 不匹配');
  }
  if (mappings.some(item => item?.adapter === 'pc-operation-v1') && !expectedMappingSha256) {
    throw new Error('PC 操作映射必须提供映射文件 SHA-256');
  }
  return { mappings, mappingBytes, expectedMappingSha256: expectedMappingSha256 ?? null };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(readFileSync(join(root, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  if (options.command === 'collect') {
    const report = await collectManifest({ root, manifest });
    console.log(`测试文件 ${report.files.length} · 归属问题 ${report.issues.length}`);
    for (const issue of report.issues) console.log(JSON.stringify(issue));
    if (options.json) writeFileSync(resolve(options.json), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    return report.ok ? 0 : 1;
  }
  let reference = null;
  if (options.referenceFile) {
    const mapping = readMapping(resolve(options.mapping), options.mappingSha256);
    const identity = JSON.parse(readFileSync(resolve(options.candidateIdentity), 'utf8'));
    reference = { path: resolve(options.referenceFile), fileSha256: options.fileSha256,
      contentSha256: options.contentSha256, origin: options.candidateOrigin, ...mapping, identity };
  }
  if (options.referencePlan) {
    const planPath = resolve(options.referencePlan), plan = JSON.parse(readFileSync(planPath, 'utf8'));
    if (plan?.version !== 1 || !Array.isArray(plan.recordings) || !plan.recordings.length) throw new Error('多录制计划无效');
    const planDir = dirname(planPath);
    reference = plan.recordings.map(item => {
      if (typeof item?.file !== 'string' || !validHash(item.fileSha256) || !validHash(item.contentSha256) ||
          typeof item.mapping !== 'string' || typeof item.origin !== 'string' || typeof item.identity !== 'string') {
        throw new Error('录制计划需要文件、两个 SHA-256、映射、候选回环地址与进程身份');
      }
      const mapping = readMapping(resolve(planDir, item.mapping), item.mappingSha256);
      const identity = JSON.parse(readFileSync(resolve(planDir, item.identity), 'utf8'));
      return { path: resolve(planDir, item.file), fileSha256: item.fileSha256, contentSha256: item.contentSha256,
        origin: item.origin, ...mapping, identity, selectedCases: item.selectedCases ?? null };
    });
  }
  const postgres = options.allowPostgresReset ? { optIn: true, config: JSON.parse(readFileSync(resolve(options.postgresConfig), 'utf8')) } : null;
  const techniques = options.techniquePlan ? JSON.parse(readFileSync(resolve(options.techniquePlan), 'utf8')) : null;
  let nativePackages = null;
  if (options.nativePackagePlan) {
    const plan = resolve(options.nativePackagePlan);
    nativePackages = normalizeNativePackagePlan(JSON.parse(readFileSync(plan, 'utf8')), dirname(plan));
  }
  const outputRoot = process.platform === 'win32' ? 'target/workspace-test-artifacts' : '.artifacts';
  const runs = join(root, outputRoot, 'reference-test-workflow/runs'); mkdirSync(runs, { recursive: true });
  const outputDir = join(runs, `${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}`); mkdirSync(outputDir);
  const report = await runWorkflow({ root, manifest, profile: options.profile, selected: options.gate, outputDir, reference, postgres, techniques,
    browserOrigin: options.browserOrigin, desktopWebviewSha256: options.desktopWebviewSha256, nativePackages,
    onProgress: ({ id, stage, status }) => console.log(stage === 'starting' ? `运行 ${id}…` : `${id}: ${status}`) });
  if (options.json) writeFileSync(resolve(options.json), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(`范围 ${report.scope} / ${report.profile} · ${report.status} · 报告 ${join(outputDir, 'summary.json')}`);
  return report.exitCode;
}

const mainFile = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (mainFile) main().then(code => { process.exitCode = code; }).catch(error => { console.error(`reference-test-workflow: ${error.message}`); process.exitCode = 2; });
