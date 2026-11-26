import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runProcess } from '../process.mjs';

const zero = { collected: 0, passed: 0, failed: 0, skipped: 0, todo: 0, cancelled: 0 };

export async function runNodeSuite({ root, toolRoot = root, cwd, outputDir, files, timeoutMs, nodeArgs = [] }) {
  if (!Array.isArray(files) || !files.length || files.some(path => typeof path !== 'string' || !path || path.startsWith('-') ||
      isAbsolute(path) || path.split(/[\\/]/).includes('..'))) throw new Error('Node 测试文件无效');
  const report = join(outputDir, 'node-events.ndjson');
  const reporter = join(toolRoot, 'scripts/reference-test-workflow/adapters/node-reporter.mjs');
  const args = [...nodeArgs, '--test', `--test-reporter=${pathToFileURL(reporter).href}`, `--test-reporter-destination=${report}`, ...files];
  const env = { ...process.env };
  // The caller may itself be a node:test process; inheriting this private
  // marker makes the child skip all files as a recursive test invocation.
  delete env.NODE_TEST_CONTEXT;
  const processResult = await runProcess({ root: toolRoot, executable: process.execPath, args, cwd, env, timeoutMs, outputDir });
  const cases = [], diagnostics = [];
  let counts = null, status = processResult.timedOut ? 'timeout' : 'invalid';
  try {
    if (!existsSync(report)) throw new Error('Node reporter 未产生结果');
    const text = readFileSync(report, 'utf8');
    if (!text.endsWith('\n')) throw new Error('Node reporter 输出不完整');
    const events = text.trim().split('\n').map(line => JSON.parse(line));
    const summaries = events.filter(event => event.type === 'test:summary' && event.data?.file === undefined);
    if (summaries.length !== 1 || events.some(event => event.type === 'test:interrupted')) throw new Error('Node 测试未完整结束');
    for (const event of events) {
      if (!['test:pass', 'test:fail'].includes(event.type) || event.data?.details?.type === 'suite') continue;
      const data = event.data;
      const itemStatus = data.todo ? 'todo' : data.skip ? 'skipped' : event.type === 'test:pass' ? 'passed' : 'failed';
      cases.push({ name: data.name, file: data.file ?? null, status: itemStatus,
        ...(data.skip ? { reason: String(data.skip) } : {}), ...(data.details?.error ? { error: data.details.error } : {}) });
    }
    const c = summaries[0].data.counts;
    if (!c || ['tests', 'passed', 'skipped', 'todo', 'cancelled'].some(k => !Number.isSafeInteger(c[k]) || c[k] < 0)) throw new Error('Node 汇总计数无效');
    const failed = c.tests - c.passed - c.skipped - c.todo - c.cancelled;
    if (failed < 0) throw new Error('Node 汇总计数不一致');
    counts = { collected: c.tests, passed: c.passed, failed, skipped: c.skipped, todo: c.todo, cancelled: c.cancelled };
    const observed = key => cases.filter(item => item.status === key).length;
    if (cases.length !== counts.collected || observed('passed') !== counts.passed || observed('failed') !== counts.failed ||
        observed('skipped') !== counts.skipped || observed('todo') !== counts.todo) throw new Error('Node 事件与汇总数量不一致');
    status = processResult.timedOut ? 'timeout' : processResult.exitCode !== 0 || !summaries[0].data.success || failed || c.cancelled ? 'failed'
      : counts.collected === 0 || counts.passed === 0 ? 'invalid' : 'passed';
  } catch (error) {
    diagnostics.push(error.message);
    try { diagnostics.push(readFileSync(processResult.stderr, 'utf8')); } catch { /* Preserve the primary diagnostic. */ }
  }
  return { status, counts, cases, diagnostics, process: processResult, report };
}
