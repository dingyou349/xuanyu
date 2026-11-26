import { readFileSync } from 'node:fs';
import { isAbsolute, join, win32 } from 'node:path';
import { runProcess } from '../process.mjs';

const pathKey = value => typeof value === 'string' && (isAbsolute(value) || win32.isAbsolute(value))
  ? (win32.isAbsolute(value) ? win32.normalize(value).toLowerCase() : value) : null;

// runProcess always writes these files before resolving. Keep the path to the
// complete raw log in the result and include a bounded excerpt so a rejected
// identity check remains diagnosable from summary.json alone. The raw files
// remain the authoritative evidence and are never truncated or rewritten.
function processDiagnostics(execution) {
  const read = path => {
    if (typeof path !== 'string') return null;
    try {
      const text = readFileSync(path, 'utf8');
      const limit = 128 * 1024;
      return { path, text: text.slice(0, limit), truncated: text.length > limit };
    } catch (error) { return { path, text: '', truncated: false, readError: error.message }; }
  };
  return { stdout: read(execution?.stdout), stderr: read(execution?.stderr) };
}

export function compareCandidateIdentity({ expected, observed, origin }) {
  const issues = [];
  let url;
  try { url = new URL(origin); } catch { issues.push('候选地址无效'); }
  if (!url || url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname) || !url.port ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) issues.push('候选地址必须是明确端口的回环 HTTP');
  if (!Number.isSafeInteger(expected?.pid) || expected.pid < 1 || !Number.isSafeInteger(expected?.port) || expected.port < 1 || expected.port > 65535 ||
      !/^\d+$/.test(expected?.startTicks ?? '') || !/^[0-9a-f]{64}$/.test(expected?.sha256 ?? '') || !pathKey(expected?.executablePath)) {
    issues.push('候选身份格式无效');
  } else {
    if (Number(url?.port) !== expected.port) issues.push('候选地址端口不同');
    if (observed?.pid !== expected.pid || observed?.port !== expected.port || observed?.startTicks !== expected.startTicks ||
        observed?.sha256 !== expected.sha256 || pathKey(observed?.executablePath) !== pathKey(expected.executablePath)) issues.push('运行进程身份不同');
    const addresses = url?.hostname === '[::1]' ? ['::1', '::'] : ['127.0.0.1', '0.0.0.0'];
    if (!Array.isArray(observed?.listeners) || !observed.listeners.some(item => item.pid === expected.pid && item.port === expected.port && addresses.includes(item.address))) {
      issues.push('目标进程不拥有回环监听端口');
    }
  }
  return { ok: issues.length === 0, issues };
}

export async function inspectCandidateIdentity({ root, origin, expected, outputDir, timeoutMs }) {
  if (process.platform !== 'win32') return { ok: false, issues: ['当前候选身份适配器需要 Windows'], process: null };
  if (!Number.isSafeInteger(expected?.pid) || expected.pid < 1 || !Number.isSafeInteger(expected?.port) || expected.port < 1 || expected.port > 65535) {
    return { ok: false, issues: ['候选进程或端口无效'], process: null };
  }
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
    join(root, 'scripts/reference-test-workflow/adapters/candidate-identity.ps1'), '-ProcessId', String(expected.pid), '-Port', String(expected.port)];
  const execution = await runProcess({ root, executable: 'powershell.exe', args, cwd: root, env: { ...process.env }, timeoutMs, outputDir });
  const diagnostics = processDiagnostics(execution);
  if (!execution.finished || execution.exitCode !== 0) {
    return { ok: false, issues: ['无法核对运行进程与监听端口'], process: execution, diagnostics };
  }
  let observed;
  try { observed = JSON.parse(readFileSync(execution.stdout, 'utf8').replace(/^\uFEFF/, '')); }
  catch (error) { return { ok: false, issues: ['进程身份结果无效'], process: execution, diagnostics,
    parseError: error.message }; }
  return { ...compareCandidateIdentity({ expected, observed, origin }), observed, process: execution, diagnostics };
}
