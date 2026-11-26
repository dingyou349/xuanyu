import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { collectManifest } from './manifest.mjs';
import { runProcess } from './process.mjs';
import { summarizeProfile } from './report.mjs';
import { snapshotInputs } from './snapshot.mjs';
import { runNodeSuite } from './adapters/node.mjs';
import { runPythonSuite } from './adapters/python.mjs';
import { runCargoSuite } from './adapters/rust.mjs';
import { runBrowserSuite, runVitestSuite } from './adapters/vitest.mjs';
import { runPesterSuite } from './adapters/pester.mjs';
import { runAndroidSuite } from './adapters/junit.mjs';
import { runPostgresSuite } from './adapters/postgres.mjs';
import { readFinalRecording, runFinalReplay } from './adapters/reference-replay.mjs';
import { inspectCandidateIdentity } from './adapters/identity.mjs';
import { runTechniqueGate } from './adapters/technique-replay.mjs';
import { runTechniqueBrowserGate } from './adapters/technique-browser.mjs';
import { runDesktopWebviewGate } from './adapters/desktop-webview.mjs';
import { runNativePackageGate } from './adapters/native-package.mjs';

const blocked = reason => ({ status: 'blocked', reason, counts: null, process: null });
const slash = value => value.replaceAll('\\', '/');

async function executeCheck({ root, toolRoot, outputDir, suite }) {
  const scripts = suite.adapter === 'oracle-check' ? [['acceptance/oracle/tools/selftest.mjs']]
    : [['scripts/contract/validate-contract.mjs'], ['scripts/contract/gen-ts-client.mjs', '--check'],
      ['scripts/audit/gen-tokens.mjs', '--check'], ['scripts/audit/check-ui-sharing.mjs']];
  const processes = [];
  for (let i = 0; i < scripts.length; i++) {
    const directory = join(outputDir, String(i + 1)); mkdirSync(directory);
    const execution = await runProcess({ root: toolRoot, executable: process.execPath, args: scripts[i], cwd: root,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }, timeoutMs: suite.timeoutMs, outputDir: directory });
    processes.push({ ...execution, command: [process.execPath, ...scripts[i]] });
  }
  const bad = processes.find(item => item.timedOut || !item.finished || item.exitCode !== 0);
  return { status: bad ? bad.timedOut ? 'timeout' : 'failed' : 'passed', counts: null,
    process: bad ?? processes.at(-1), processes };
}

async function executeFinalOne({ toolRoot, outputDir, reference }) {
  if (!reference?.identity) return blocked('需要真实录制、经审阅的入口映射、回环目标及运行进程身份；当前未配置');
  const data = readFinalRecording({ path: reference.path, expectedFileSha256: reference.fileSha256,
    expectedContentSha256: reference.contentSha256 });
  const beforeDir = join(outputDir, 'identity-before'); mkdirSync(beforeDir);
  const identityBefore = await inspectCandidateIdentity({ root: toolRoot, origin: reference.origin, expected: reference.identity,
    outputDir: beforeDir, timeoutMs: 30000 });
  if (!identityBefore.ok) return { ...blocked('回放前候选进程或监听端口身份无法确认'), identityBefore,
    fileSha256: data.fileSha256, contentSha256: data.contentSha256 };
  const candidateDir = join(outputDir, 'candidate'); mkdirSync(candidateDir);
  const requestDir = join(outputDir, 'requests'); mkdirSync(requestDir);
  let candidateIndex = 0;
  const replay = await runFinalReplay({ text: data.text, expectedSha256: data.contentSha256,
    candidateOrigin: reference.origin, mappings: reference.mappings, mappingBytes: reference.mappingBytes ?? null,
    expectedMappingSha256: reference.expectedMappingSha256 ?? null, selectedCases: reference.selectedCases ?? null,
    onCandidate: ({ candidate, requestBody }) => {
      const name = `${String(++candidateIndex).padStart(4, '0')}.json`;
      const path = join(candidateDir, name), requestPath = join(requestDir, name);
      writeFileSync(path, candidate.decodedText, { flag: 'wx' });
      writeFileSync(requestPath, requestBody, { flag: 'wx' });
      return { response: path, request: requestPath };
    } });
  const afterDir = join(outputDir, 'identity-after'); mkdirSync(afterDir);
  const identityAfter = await inspectCandidateIdentity({ root: toolRoot, origin: reference.origin, expected: reference.identity,
    outputDir: afterDir, timeoutMs: 30000 });
  return { ...replay, status: identityAfter.ok ? replay.status : 'blocked',
    ...(!identityAfter.ok ? { reason: '回放后候选进程或监听端口身份发生变化或无法确认' } : {}),
    comparisonStatus: replay.status, fileSha256: data.fileSha256, contentSha256: data.contentSha256,
    identityBefore, identityAfter, coverage: replay.cases.map(({ suite, id, sourceKind, status }) => ({ suite, id, sourceKind, status })),
    process: identityAfter.process, limitations: [...replay.limitations, 'candidateDependenciesAndRuntimeDataNotFingerprintVerified',
      'selectedRecordingDoesNotEstablishAllFinalRoutes'] };
}

async function executeFinalReferences({ toolRoot, outputDir, reference }) {
  if (!Array.isArray(reference)) return executeFinalOne({ toolRoot, outputDir, reference });
  if (!reference.length) return blocked('录制计划为空');
  const records = [];
  for (let index = 0; index < reference.length; index++) {
    const directory = join(outputDir, `recording-${index + 1}`); mkdirSync(directory);
    try { records.push(await executeFinalOne({ toolRoot, outputDir: directory, reference: reference[index] })); }
    catch (error) { records.push({ status: 'invalid', reason: error.message, counts: null, coverage: [], process: null }); }
  }
  const bad = records.find(item => item.status !== 'passed');
  const keys = ['collected', 'passed', 'failed', 'skipped', 'todo', 'cancelled'];
  const counts = Object.fromEntries(keys.map(key => [key, records.reduce((sum, item) => sum + (item.counts?.[key] ?? 0), 0)]));
  return { status: bad?.status ?? 'passed', reason: bad?.reason, counts,
    cases: records.flatMap(item => item.cases ?? []), coverage: records.flatMap(item => item.coverage ?? []),
    limitations: [...new Set(records.flatMap(item => item.limitations ?? []))], process: (bad ?? records.at(-1)).process, recordings: records };
}

async function executeGate({ root, toolRoot, outputDir, suite, files, reference, postgres, techniques, browserOrigin,
  desktopWebviewSha256, nativePackages }) {
  const cwd = resolve(root, suite.cwd ?? '.');
  const relativeCwd = relative(root, cwd);
  if (isAbsolute(relativeCwd) || relativeCwd.split(/[\\/]/).includes('..')) throw new Error('门禁工作目录越界');
  const args = files.map(path => slash(relative(cwd, resolve(root, path))));
  if (['node', 'python', 'vitest-web', 'vitest-cloud', 'cargo'].includes(suite.adapter) && !files.length) {
    return blocked('登记的测试范围没有可收集文件');
  }
  switch (suite.adapter) {
    case 'node': return runNodeSuite({ root, toolRoot, cwd, outputDir, files: args, timeoutMs: suite.timeoutMs, nodeArgs: suite.nodeArgs ?? [] });
    case 'python': return runPythonSuite({ root, cwd, outputDir, files: args, timeoutMs: suite.timeoutMs });
    case 'cargo': return runCargoSuite({ root, outputDir, timeoutMs: suite.timeoutMs });
    case 'vitest-web': return runVitestSuite({ root, outputDir, suite: 'web', files, timeoutMs: suite.timeoutMs });
    case 'vitest-cloud': return runVitestSuite({ root, outputDir, suite: 'cloud', files, timeoutMs: suite.timeoutMs });
    case 'oracle-check': case 'contract-check': return executeCheck({ root, toolRoot, outputDir, suite });
    case 'reference-final': return executeFinalReferences({ toolRoot, outputDir, reference });
    case 'reference-techniques': return runTechniqueGate({ root, outputDir, plan: techniques });
    case 'technique-browser': return runTechniqueBrowserGate({ root, toolRoot, outputDir, suite, origin: browserOrigin });
    case 'desktop-webview': return runDesktopWebviewGate({ root, toolRoot, outputDir, timeoutMs: suite.timeoutMs, sha256: desktopWebviewSha256 });
    case 'native-package': return runNativePackageGate({ root, toolRoot, outputDir, timeoutMs: suite.timeoutMs, plan: nativePackages });
    case 'vitest-browser': return files.length ? runBrowserSuite({ root, outputDir, files, timeoutMs: suite.timeoutMs }) : blocked('浏览器测试范围为空');
    case 'vitest-postgres': return runPostgresSuite({ root, outputDir, files, timeoutMs: suite.timeoutMs,
      optIn: postgres?.optIn === true, config: postgres?.config });
    case 'pester': return runPesterSuite({ root, toolRoot, cwd, outputDir, files: args, timeoutMs: suite.timeoutMs });
    case 'android': return runAndroidSuite({ root, outputDir, files, timeoutMs: suite.timeoutMs });
    case 'manual': return blocked(suite.reason);
    default: return blocked(`未实现适配器：${suite.adapter}`);
  }
}

export async function runWorkflow({ root, toolRoot = root, manifest, profile = 'base', selected = null, outputDir,
  reference = null, postgres = null, techniques = null, browserOrigin = null, desktopWebviewSha256 = null,
  nativePackages = null, onProgress = () => {} }) {
  if (!['base', 'full'].includes(profile) || !manifest || !Array.isArray(manifest.suites) || !outputDir) throw new Error('运行范围无效');
  const startedAt = new Date().toISOString(), manifestSha256 = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  const collection = await collectManifest({ root, manifest });
  const selectedIds = selected === null ? null : Array.isArray(selected) ? selected : [selected];
  if (selectedIds && (!selectedIds.length || selectedIds.some(id => !manifest.suites.some(suite => suite.id === id)))) throw new Error('未知门禁');
  const before = await snapshotInputs({ root, roots: manifest.discoveryRoots ?? [] });
  const results = [];
  for (const suite of manifest.suites) {
    if (!(selectedIds ? selectedIds.includes(suite.id) : suite.profiles.includes(profile))) continue;
    onProgress({ id: suite.id, stage: 'starting' });
    const directory = join(outputDir, suite.id); mkdirSync(directory);
    let result;
    try {
      result = await executeGate({ root, toolRoot, outputDir: directory, suite,
        files: collection.files.filter(item => item.suite === suite.id).map(item => item.path), reference, postgres, techniques,
        browserOrigin, desktopWebviewSha256, nativePackages });
    } catch (error) { result = { status: 'invalid', reason: error.message, counts: null, process: null }; }
    results.push({ id: suite.id, ...result });
    onProgress({ id: suite.id, stage: 'finished', status: result.status });
  }
  const after = await snapshotInputs({ root, roots: manifest.discoveryRoots ?? [] });
  const summary = summarizeProfile({ profile, gates: manifest.suites, results, selected: selectedIds });
  if (!collection.ok || !before.sha256 || before.sha256 !== after.sha256) {
    summary.status = 'incomplete'; summary.exitCode = 1;
  }
  const report = { ...summary, startedAt, finishedAt: new Date().toISOString(), manifestSha256,
    collection, inputSnapshot: { before, after, unchanged: Boolean(before.sha256 && before.sha256 === after.sha256) } };
  writeFileSync(join(outputDir, 'summary.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return report;
}
