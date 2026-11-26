import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateBrowserOracle } from '../../audit/lib/technique-browser-oracle.mjs';
import { runProcess } from '../process.mjs';

const widths = [1440, 390];
const phases = ['first', 'revisit'];
const counter = () => ({ collected: 0, passed: 0, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
const key = (kind, width, phase) => `${kind}/${width}/${phase}`;

export function evaluateBrowserComparison(report, { origin, oracleSha256, cases }) {
  if (report?.version !== 1 || report.origin !== origin || report.oracleSha256 !== oracleSha256 ||
      report.repetitions !== 1 || !Array.isArray(report.referenceChecks) || !Array.isArray(report.failures)) {
    throw Error('盘面核对报告与运行配置不符');
  }
  const expected = new Map(Object.entries(cases).flatMap(([kind, item]) => widths.flatMap(width =>
    phases.map(phase => [key(kind, width, phase), item.fields]))));
  const counts = counter();
  for (const check of report.referenceChecks) {
    const identity = key(check.kind, check.width, check.phase);
    const fields = expected.get(identity);
    if (check.sample !== 1 || !fields || !Array.isArray(check.fields) || fields.length !== check.fields.length) {
      throw Error(`盘面检查的阶段重复或超出配置：${identity}`);
    }
    expected.delete(identity);
    for (const [index, field] of fields.entries()) {
      const observed = check.fields[index];
      if (observed?.field !== (field.label ?? field.selector) || observed.expected !== field.expected) {
        throw Error(`盘面检查的字段与金标不符：${identity}`);
      }
      counts.collected++;
      if (observed.actual === field.expected) counts.passed++;
      else counts.failed++;
    }
  }
  if (expected.size || !counts.collected) throw Error(`盘面报告缺少 ${expected.size} 个检查阶段`);
  return counts;
}

export async function runTechniqueBrowserGate({ root, toolRoot, outputDir, suite, origin }) {
  if (!origin) return { status: 'blocked', reason: '需要用 --browser-origin 提供本地 Web 预览地址', process: null, counts: null };
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(origin) || new URL(origin).origin !== origin) {
    throw Error('盘面对照只接受带端口的 IPv4 回环地址');
  }
  if (!Array.isArray(suite.oracles) || !suite.oracles.length || new Set(suite.oracles).size !== suite.oracles.length ||
      suite.oracles.some(file => !/^scripts\/audit\/fixtures\/[a-z0-9-]+\.json$/.test(file))) {
    throw Error('盘面对照需要已登记且互不重复的参考夹具');
  }

  const runs = [];
  for (const [index, file] of suite.oracles.entries()) {
    const bytes = readFileSync(join(root, file));
    const oracle = validateBrowserOracle(JSON.parse(bytes));
    const oracleSha256 = createHash('sha256').update(bytes).digest('hex');
    const directory = join(outputDir, `oracle-${index + 1}`);
    mkdirSync(directory);
    const execution = await runProcess({ root: toolRoot, executable: process.execPath, cwd: root,
      args: [join(toolRoot, 'scripts/audit/measure-technique-performance.mjs'), '--origin', origin,
        '--oracle', file, '--widths', widths.join(','), '--samples', '1'],
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }, timeoutMs: suite.timeoutMs, outputDir: directory });
    let counts = null;
    let reason;
    let status = execution.timedOut ? 'timeout' : 'invalid';
    if (execution.finished) {
      try {
        const report = JSON.parse(readFileSync(execution.stdout, 'utf8'));
        if (!report.backendVersion?.engineVersion) throw Error('无法读取候选计算服务版本');
        counts = evaluateBrowserComparison(report, { origin, oracleSha256, cases: oracle.cases });
        status = execution.exitCode === 0 && !counts.failed && !report.failures.length ? 'passed' : 'failed';
      } catch (error) { reason = error.message; }
    }
    runs.push({ file, oracleSha256, counts, status, reason, process: execution });
  }
  const counts = counter();
  for (const run of runs) for (const name of Object.keys(counts)) counts[name] += run.counts?.[name] ?? 0;
  const problem = runs.find(run => run.status !== 'passed');
  return { status: problem?.status ?? 'passed', reason: problem?.reason, counts,
    process: (problem ?? runs.at(-1)).process, runs, limitations: ['onlyRecordedVisibleFields', 'webPreviewOnly'] };
}
