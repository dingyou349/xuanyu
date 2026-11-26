import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { clue, validateReport } from '../test-health.mjs';
import { legacyCoveragePass, validMigrationCoverage } from './migrations.mjs';

const categories = new Set(['outdated', 'product', 'environment', 'uncertain', 'retired', 'verified']);
const cleanPath = (p) => p.replaceAll('\\', '/');

export function issueKey(suite, file, name, kind = 'case') {
  return createHash('sha256').update(JSON.stringify([suite, file, name, kind])).digest('hex').slice(0, 24);
}

function fileName(name, context) {
  let absolute = name;
  if (!isAbsolute(name)) {
    const prefix = context.suite === 'web' ? 'web' : 'backend/cloud-node';
    absolute = resolve(context.root, name.startsWith(`${prefix}/`) ? name : join(prefix, name));
  }
  const rel = relative(context.root, absolute);
  if (rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) return cleanPath(rel);
  return `outside:${cleanPath(name)}`;
}

function shortMessage(value) {
  return String(value ?? '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/, 1)[0]
    .replace(/((?:api[_-]?key|authorization|password|token|secret)\s*[:=]\s*)\S+/ig, '$1[redacted]')
    .slice(0, 500);
}

export function observationFromVitest(report, context) {
  validateReport(report);
  if (!['web', 'cloud'].includes(context.suite) || typeof context.root !== 'string') throw new Error('结果缺少有效的测试范围或仓库路径。');
  const observations = [], suites = [];
  let total = 0, passed = 0, failed = 0, pending = 0;
  for (const suite of report.testResults) {
    const file = fileName(suite.name, context);
    const fileCases = suite.assertionResults;
    total += fileCases.length;
    passed += fileCases.filter((item) => item.status === 'passed').length;
    failed += fileCases.filter((item) => item.status === 'failed').length;
    pending += fileCases.filter((item) => item.status === 'pending').length;
    suites.push({ file, status: suite.status, executed: fileCases.filter((item) => ['passed', 'failed'].includes(item.status)).length,
      ...(Number.isFinite(suite.durationMs) && suite.durationMs >= 0 ? { durationMs: suite.durationMs }
        : Number.isFinite(suite.startTime) && Number.isFinite(suite.endTime) && suite.endTime >= suite.startTime
          ? { durationMs: suite.endTime - suite.startTime } : {}) });
    for (const item of fileCases) {
      const message = (item.failureMessages ?? []).join('\n');
      observations.push({ id: issueKey(context.suite, file, item.fullName), kind: 'case', file, name: item.fullName,
        status: item.status, ...(Number.isFinite(item.duration) && item.duration >= 0 ? { durationMs: item.duration } : {}),
        ...(item.status === 'failed' ? { clue: clue(message), message: shortMessage(message) } : {}) });
    }
    if (suite.status === 'failed' && (!fileCases.some((item) => item.status === 'failed') || suite.message)) {
      observations.push({ id: issueKey(context.suite, file, '(文件执行)', 'suite'), kind: 'suite', file, name: '(文件执行)',
        status: 'failed', clue: clue(suite.message ?? ''), message: shortMessage(suite.message) });
    }
  }
  const multiplicity = new Map();
  for (const item of observations) multiplicity.set(item.id, (multiplicity.get(item.id) ?? 0) + 1);
  for (const item of observations) item.ambiguous = multiplicity.get(item.id) > 1;
  const consistent = total === report.numTotalTests && passed === report.numPassedTests && failed === report.numFailedTests &&
    report.numTotalTests > 0 && passed + failed > 0 && pending === 0 && observations.every((x) => ['passed', 'failed', 'skipped', 'todo'].includes(x.status));
  const completed = context.exitCode === 0 && report.success && consistent &&
    observations.every((item) => !item.file.startsWith('outside:'));
  const reliable = completed && context.source === 'runner' &&
    typeof context.before === 'string' && context.before.length > 0 && context.before === context.after;
  return {
    suite: context.suite,
    context: { source: context.source, exitCode: context.exitCode ?? null, before: context.before ?? null,
      after: context.after ?? null, selection: context.selection ?? null, command: context.command ?? null,
      head: context.head ?? null, dirty: context.dirty ?? null, startedAt: context.startedAt ?? null,
      finishedAt: context.finishedAt ?? null, completed: Boolean(completed), reliable: Boolean(reliable) },
    counts: { total: report.numTotalTests, passed: report.numPassedTests, failed: report.numFailedTests,
      skipped: report.numPendingTests, todo: report.numTodoTests ?? 0 },
    observations, suites,
  };
}

function validateEvent(event) {
  if (!event || event.version !== 1 || !/^[A-Za-z0-9_-]{1,128}$/.test(event.id ?? '') ||
      typeof event.at !== 'string' || !Number.isFinite(Date.parse(event.at))) throw new Error('事件格式无效。');
  if (event.kind === 'run') {
    if (!['web', 'cloud', 'tools', 'rust'].includes(event.suite) || !event.context || typeof event.context.reliable !== 'boolean' ||
        !Array.isArray(event.observations) || !Array.isArray(event.suites) || !event.counts ||
        event.observations.some((x) => !x || !/^[0-9a-f]{24}$/.test(x.id ?? '') ||
          typeof x.file !== 'string' || typeof x.name !== 'string' || typeof x.status !== 'string')) throw new Error('运行事件无效。');
  } else if (event.kind === 'review') {
    if (!/^[0-9a-f]{24}$/.test(event.issueId ?? '') || !categories.has(event.category) ||
        typeof event.evidence !== 'string' || !event.evidence.trim() || event.evidence.length > 2000 ||
        (event.category === 'verified' && !/^[A-Za-z0-9_-]{1,128}$/.test(event.passRun ?? '')) ||
        (event.migration !== undefined && (event.category !== 'verified' || !validMigrationCoverage(event.migration)))) throw new Error('复核事件无效：需要类别和依据。');
  } else if (event.kind === 'scan') {
    if (!event.inventory || !Array.isArray(event.inventory.items) || !Array.isArray(event.inventory.inaccessible) ||
        !event.plan || typeof event.staged !== 'boolean') throw new Error('盘点事件无效。');
  } else throw new Error('事件类型无效。');
  return event;
}

function assertDirectory(path) {
  if (existsSync(path) && !lstatSync(path).isDirectory()) throw new Error(`账本目录不是普通目录：${path}`);
}

export function appendEvent(store, event) {
  validateEvent(event);
  assertDirectory(store);
  mkdirSync(store, { recursive: true });
  const eventsDir = join(store, 'events');
  assertDirectory(eventsDir);
  mkdirSync(eventsDir, { recursive: true });
  const path = join(eventsDir, `event-${event.id}.json`);
  writeFileSync(path, `${JSON.stringify(event, null, 2)}\n`, { flag: 'wx' });
  return path;
}

export function readEvents(store) {
  const dir = join(store, 'events');
  if (!existsSync(dir)) return [];
  assertDirectory(store);
  assertDirectory(dir);
  const events = [];
  for (const name of readdirSync(dir).filter((x) => /^event-[A-Za-z0-9_-]+\.json$/.test(x)).sort()) {
    try {
      const file = join(dir, name);
      if (!lstatSync(file).isFile()) throw new Error('事件不是普通文件');
      const event = validateEvent(JSON.parse(readFileSync(file, 'utf8')));
      if (name !== `event-${event.id}.json`) throw new Error('事件 ID 与文件名不一致');
      events.push(event);
    } catch (error) { throw new Error(`账本事件损坏或无效：${name}：${error.message}`); }
  }
  return events.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export function foldEvents(events) {
  const issues = new Map();
  const processedRuns = [];
  for (const event of [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    validateEvent(event);
    if (event.kind === 'scan') continue;
    if (event.kind === 'review') {
      const issue = issues.get(event.issueId);
      if (issue) {
        issue.review = { category: event.category, evidence: event.evidence, at: event.at };
        if (event.category === 'retired') issue.state = 'retired';
        const pass = processedRuns.find(run => run.id === event.passRun);
        const migratedPass = event.migration && legacyCoveragePass(issue, processedRuns, event.migration, pass?.context.after);
        if (event.category === 'verified' && issue.kind === 'legacy' && (issue.candidatePassRun === event.passRun || migratedPass === event.passRun)) {
          issue.state = 'resolved'; issue.lastPassRun = event.passRun; issue.resolvedAt = event.at;
        }
      }
      continue;
    }
    processedRuns.push(event);
    const failedIds = new Set(event.observations.filter((x) => x.status !== 'passed').map((x) => x.id));
    for (const item of event.observations) {
      let issue = issues.get(item.id);
      if (['failed', 'skipped', 'todo', 'pending'].includes(item.status)) {
        if (!issue) {
          const kind = event.context.source === 'external' && event.context.granularity === 'file' && item.kind === 'suite' ? 'legacy' : item.kind;
          issue = { id: item.id, suite: event.suite, kind, file: item.file, name: item.name,
            state: 'open', firstSeen: event.at, occurrences: 0, reopenCount: 0, ambiguous: false };
          issues.set(item.id, issue);
        } else if (issue.state !== 'open') {
          issue.state = 'open'; issue.reopenCount += 1;
        }
        issue.lastSeen = event.at; issue.lastObservedAt = event.at; issue.lastObservedRun = event.id; issue.occurrences += 1;
        if (item.status === 'failed') {
          issue.lastFailRun = event.id; issue.clue = item.clue; issue.message = item.message;
          if (issue.kind === 'legacy') issue.candidatePassRun = null;
        }
        else if (!issue.clue) { issue.clue = item.status === 'pending' ? '用例未完成' : '用例未执行'; issue.message = item.status; }
        issue.ambiguous ||= Boolean(item.ambiguous);
      } else if (item.status === 'passed' && issue) {
        issue.lastObservedAt = event.at; issue.lastObservedRun = event.id;
        if (event.context.reliable && !issue.ambiguous && !item.ambiguous && !failedIds.has(item.id)) {
          issue.state = 'resolved'; issue.lastPassRun = event.id; issue.resolvedAt = event.at;
        }
      }
    }
    for (const suite of event.suites) {
      const id = issueKey(event.suite, suite.file, '(文件执行)', 'suite');
      const issue = issues.get(id);
      if (issue) {
        issue.lastObservedAt = event.at; issue.lastObservedRun = event.id;
        const notExecuted = event.observations.some((item) => item.file === suite.file && item.kind === 'case' && item.status !== 'passed');
        if (issue.kind === 'legacy' && (suite.status === 'failed' || notExecuted) && issue.state !== 'open') {
          issue.state = 'open'; issue.reopenCount += 1;
        }
        if (issue.kind === 'legacy' && (event.context.source !== 'hook' || !event.context.completed || notExecuted)) {
          issue.candidatePassRun = null;
        }
        if (event.context.reliable && suite.status === 'passed' && suite.executed > 0 && !issue.ambiguous && !failedIds.has(id)) {
          if (issue.kind === 'legacy') {
            if (!notExecuted) issue.candidatePassRun = event.id;
          } else {
            issue.state = 'resolved'; issue.lastPassRun = event.id; issue.resolvedAt = event.at;
          }
        }
      }
    }
  }
  return [...issues.values()].sort((a, b) => a.state.localeCompare(b.state) || b.lastSeen.localeCompare(a.lastSeen) || a.id.localeCompare(b.id));
}

export function effectiveIssues(events, currentFingerprint) {
  const runs = new Map(events.filter((event) => event.kind === 'run').map((event) => [event.id, event]));
  return foldEvents(events).map((issue) => {
    if (issue.state !== 'resolved') return issue;
    const lastPass = runs.get(issue.lastPassRun);
    if (!currentFingerprint || lastPass?.context.after !== currentFingerprint) return { ...issue, state: 'stale' };
    return issue;
  });
}

export function recommendedAction(label) {
  return ({
    '界面查找或状态': '核对当前界面、可访问名称和业务意图，再决定修复代码或测试。',
    '测试替身不完整': '核对 mock 导出和被测模块当前接口。',
    '导入或依赖缺失': '核对导入路径、依赖和已删除文件。',
    '超时或异步等待': '检查等待条件、外部资源和执行环境。',
    '断言不符': '对照业务契约和失败值，不直接接受当前输出。',
    '用例未执行': '核对跳过或待办的原因；恢复执行或记录明确的退役依据。',
    '用例未完成': '查看运行中断或测试框架错误，并重新运行该用例。',
    '历史运行失败，待复跑': '先复跑该文件并查看原始输出，再对照业务依据归因。',
  })[label] ?? '复跑该文件并查看原始堆栈，核对业务契约。';
}
