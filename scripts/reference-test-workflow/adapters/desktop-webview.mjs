import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { desktopReplayCount, desktopReplayReport, desktopReplaySchema } from '../../abi/smoke-desktop.mjs';
import { runProcess } from '../process.mjs';

export function validateDesktopResult(report, sha256) {
  if (report?.schema !== desktopReplaySchema || report.sha256 !== sha256 ||
      !/^[0-9a-f]{24}$/.test(report.webRelease ?? '') || report.webRelease !== report.expectedWebRelease ||
      report.required !== desktopReplayCount ||
      report.passed !== report.required || report.failed !== 0 || report.ok !== true || report.cleanupConfirmed !== true) {
    throw Error('Windows WebView 证据不完整或候选身份有变');
  }
  return { collected: report.required, passed: report.passed, failed: 0, skipped: 0, todo: 0, cancelled: 0 };
}

export async function runDesktopWebviewGate({ root, toolRoot, outputDir, timeoutMs, sha256 }) {
  if (!sha256 || process.platform !== 'win32') {
    return { status: 'blocked', reason: '须在 Windows 预先构建隐藏诊断包并提供 --desktop-webview-sha256', counts: null, process: null };
  }
  if (realpathSync(root) !== realpathSync(toolRoot)) throw Error('Windows WebView 门需要同一工作区的工具和候选');
  const args = ['scripts/abi/smoke-desktop.mjs', '--sha256', sha256];
  const execution = await runProcess({ root, executable: process.execPath, cwd: root, args,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }, timeoutMs, outputDir });
  if (execution.timedOut || !execution.finished || execution.exitCode !== 0) {
    return { status: execution.timedOut ? 'timeout' : 'failed', reason: 'Windows WebView 运行失败，见运行日志', process: execution, counts: null };
  }
  try {
    const { reportSha256 } = JSON.parse(readFileSync(execution.stdout, 'utf8').trim().split(/\r?\n/).at(-1));
    const reportPath = join(root, desktopReplayReport);
    const bytes = readFileSync(reportPath);
    if (createHash('sha256').update(bytes).digest('hex') !== reportSha256) throw Error('报告与本次子进程输出不符');
    const report = JSON.parse(bytes);
    const counts = validateDesktopResult(report, sha256);
    return { status: 'passed', counts, process: execution, evidence: { report: reportPath, reportSha256,
      executableSha256: sha256, webRelease: report.webRelease, webviewVersion: report.before.browser.version },
    limitations: ['Windows 隐藏诊断包', '该记录仅覆盖登记的 IPC、计算和本地存档场景'] };
  } catch (error) {
    return { status: 'invalid', reason: error.message, counts: null, process: execution };
  }
}
