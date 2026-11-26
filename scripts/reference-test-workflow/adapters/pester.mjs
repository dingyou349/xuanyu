import { mkdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { runProcess } from '../process.mjs';

const keys = ['collected', 'passed', 'failed', 'skipped', 'todo', 'cancelled'];
export function normalizePesterReport({ report, process }) {
  const diagnostics = [], counts = report?.counts ?? null, cases = Array.isArray(report?.cases) ? report.cases : [];
  let invalid = report?.version !== 1 || report?.complete !== true || !counts || keys.some(key => !Number.isSafeInteger(counts[key]) || counts[key] < 0);
  if (!invalid && (counts.collected !== cases.length || counts.collected !== keys.slice(1).reduce((sum, key) => sum + counts[key], 0) ||
      keys.slice(1).some(key => cases.filter(item => item?.status === key).length !== counts[key]) ||
      cases.some(item => typeof item?.name !== 'string' || !item.name))) invalid = true;
  if (invalid) diagnostics.push('Pester 报告未完成或计数不一致');
  const status = process?.timedOut ? 'timeout' : !process?.finished ? 'invalid'
    : process.exitCode !== 0 || counts?.failed ? 'failed' : invalid || !counts.collected || !counts.passed ? 'invalid' : 'passed';
  return { status, counts, cases, diagnostics, process };
}

export async function runPesterSuite({ root, toolRoot = root, cwd, outputDir, files, timeoutMs }) {
  if (process.platform !== 'win32') return { status: 'blocked', reason: 'Pester 门需要 Windows PowerShell', counts: null, process: null };
  if (!Array.isArray(files) || !files.length || files.some(path => typeof path !== 'string' || !path || isAbsolute(path) ||
      path.startsWith('-') || path.split(/[\\/]/).includes('..') || !/\.Tests\.ps1$/i.test(path))) throw new Error('Pester 测试路径无效');
  const results = [];
  for (let i = 0; i < files.length; i++) {
    const directory = join(outputDir, String(i + 1)); mkdirSync(directory);
    const report = join(directory, 'pester.json');
    const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
      join(toolRoot, 'scripts/reference-test-workflow/adapters/pester-json.ps1'), '-TestFile', resolve(cwd, files[i]), '-Report', report];
    const execution = await runProcess({ root: toolRoot, executable: 'powershell.exe', args, cwd, env: { ...process.env }, timeoutMs, outputDir: directory });
    if (execution.exitCode === 42) return { status: 'blocked', reason: '未安装兼容的 Pester 3 或 4', counts: null, process: execution };
    let value; try { value = JSON.parse(readFileSync(report, 'utf8')); } catch { /* Incomplete reports are never green. */ }
    results.push({ file: files[i], report, ...normalizePesterReport({ report: value, process: execution }) });
  }
  const bad = results.find(item => item.status !== 'passed');
  const counts = Object.fromEntries(keys.map(key => [key, results.reduce((sum, item) => sum + (item.counts?.[key] ?? 0), 0)]));
  return { status: bad?.status ?? 'passed', counts, cases: results.flatMap(item => item.cases.map(row => ({ ...row, file: item.file }))),
    diagnostics: results.flatMap(item => item.diagnostics), process: (bad ?? results.at(-1)).process, files: results };
}
