#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitChanges } from '../lib/git.mjs';
import { gitFiles, inventory, planChanges } from './discovery.mjs';
import { appendEvent, effectiveIssues, foldEvents, issueKey, observationFromVitest, readEvents, recommendedAction } from './ledger.mjs';
import { executeGate, executeVitest, snapshotInputs } from './runner.mjs';
import { installHook } from './hook.mjs';
import { hasLegacyImport, legacyEvent } from './legacy.mjs';
import { buildCatalog, displayCatalog } from './catalog.mjs';
import { migratedLegacyPass, migrationCoverage, readSuiteMigrations, resolveMigratedFile } from './migrations.mjs';
import { readRunProgress } from './progress.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const usage = `测试维护：
  pnpm test:maintain -- scan [--staged] [--json]
  pnpm test:maintain -- catalog [--domain 领域] [--report Vitest报告.json] [--json]
  pnpm test:maintain -- changed [--base Git提交] [--workers N]
  pnpm test:maintain -- run --suite web|cloud|tools|rust|all --full [--workers N]
  pnpm test:maintain -- run --suite all --full --serial [--workers N]
  pnpm test:maintain -- run --suite web [--workers N] -- 仓库相对测试路径...
  pnpm test:maintain -- recheck [--suite web] [--limit N] [--workers N]
  pnpm test:maintain -- report [--all] [--json]
  pnpm test:maintain -- progress [--run 运行标识] [--json]
  pnpm test:maintain -- review --id 问题ID --category outdated|product|environment|uncertain|retired|verified --evidence 依据
  pnpm test:maintain -- import --suite web|cloud --report 文件 [--exit-code N] [--selection 说明]
  pnpm test:maintain -- import-files --suite web|cloud --manifest 历史清单.json
  pnpm test:maintain -- install-hook
  pnpm test:maintain -- hook [--history]`;

const schemas = {
  scan: { bool: ['staged', 'json'] },
  catalog: { bool: ['json'], value: ['domain', 'report'] },
  changed: { value: ['base', 'workers'] },
  run: { bool: ['full', 'serial'], value: ['suite', 'workers'], files: true },
  recheck: { value: ['suite', 'workers', 'limit'] },
  report: { bool: ['all', 'json'] },
  progress: { bool: ['json'], value: ['run'] },
  review: { value: ['id', 'category', 'evidence'] },
  import: { value: ['suite', 'report', 'exit-code', 'selection'] },
  'import-files': { value: ['suite', 'manifest'] },
  'install-hook': {}, hook: { bool: ['history'] }, help: {},
};

export function parseCommand(argv) {
  const [command = 'help', ...args] = argv[0] === '--' ? argv.slice(1) : argv;
  if (!schemas[command]) throw new Error(`未知命令：${command}`);
  const schema = schemas[command], out = { command }, seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--' && schema.files) { out.files = args.slice(i + 1); break; }
    if (!arg.startsWith('--')) throw new Error(`无效参数：${arg}`);
    const key = arg.slice(2);
    if (seen.has(key)) throw new Error(`重复参数：${arg}`);
    seen.add(key);
    if (schema.bool?.includes(key)) out[key] = true;
    else if (schema.value?.includes(key) && args[i + 1] && !args[i + 1].startsWith('--')) out[key] = args[++i];
    else throw new Error(`未知或缺值的参数：${arg}`);
  }
  if (out.workers !== undefined) {
    if (!/^[1-9]\d*$/.test(out.workers) || Number(out.workers) > 64) throw new Error('worker 数量必须为 1–64。');
    out.workers = Number(out.workers);
  }
  if (out.limit !== undefined) {
    if (!/^[1-9]\d*$/.test(out.limit) || Number(out.limit) > 100) throw new Error('复跑数量必须为 1–100。');
    out.limit = Number(out.limit);
  }
  if (command === 'run') {
    if (!['web', 'cloud', 'tools', 'rust', 'all'].includes(out.suite) || Boolean(out.full) === Boolean(out.files?.length) ||
        out.files?.some((x) => !x || x.startsWith('-')) || (out.files?.length && out.suite !== 'web')) throw new Error('运行时必须明确选择一个有效范围。');
    if (out.serial && out.suite !== 'all') throw new Error('--serial 只用于全工作区运行。');
  }
  if (command === 'recheck' && out.suite && !['web', 'cloud'].includes(out.suite)) throw new Error('复跑只支持 web 或 cloud。');
  if (command === 'progress' && out.run && !/^[A-Za-z0-9_-]{1,128}$/.test(out.run)) throw new Error('运行标识无效。');
  if (command === 'review' && (!/^[0-9a-f]{4,24}$/.test(out.id ?? '') ||
      !['outdated', 'product', 'environment', 'uncertain', 'retired', 'verified'].includes(out.category) || !out.evidence?.trim())) throw new Error('复核需要有效的 ID、类别和依据。');
  if (command === 'import' && (!['web', 'cloud'].includes(out.suite) || !out.report ||
      (out['exit-code'] !== undefined && (!/^(?:0|[1-9]\d*)$/.test(out['exit-code']) || Number(out['exit-code']) > 255)))) throw new Error('导入需要测试范围、报告及可选的进程退出码。');
  if (command === 'import-files' && (!['web', 'cloud'].includes(out.suite) || !out.manifest)) throw new Error('导入历史失败文件需要范围和清单。');
  return out;
}

function storePath() {
  const components = [join(root, '.artifacts'), join(root, '.artifacts', 'test-maintenance'), join(root, '.artifacts', 'test-maintenance', 'events')];
  for (const path of components) {
    try { if (!lstatSync(path).isDirectory()) throw new Error(`维护目录不是普通目录：${path}`); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return components[1];
}

const eventId = () => `${Date.now()}-${randomUUID()}`;
const countBy = (items, key) => items.reduce((out, item) => { const k = item[key] ?? 'none'; out[k] = (out[k] ?? 0) + 1; return out; }, {});

function printChangePlan(plan, staged) {
  console.log(`改动计划（${staged ? '暂存区' : '工作区'}）：Web ${plan.web.mode} · 云端 ${plan.cloud.mode} · 工具 ${plan.tools.required ? '需要' : '无'} · Rust ${plan.rust.required ? '需要' : '无'} · 未映射 ${plan.unmapped.length}`);
  if (plan.web.reasons.length) console.log(`Web 全量原因：${plan.web.reasons.join('、')}`);
  for (const file of plan.unmapped.slice(0, 10)) console.log(`  待单独核对：${file}`);
  if (plan.unmapped.length > 10) console.log(`  另有 ${plan.unmapped.length - 10} 项未映射。`);
}

function scan(store, { staged = false, json = false } = {}) {
  const events = readEvents(store);
  const discovered = inventory(root, gitFiles(root));
  const changes = gitChanges(root, { staged });
  const plan = planChanges(changes);
  const snapshot = snapshotInputs(root);
  const latest = new Map();
  for (const event of events) if (event.kind === 'run') for (const suite of event.suites) latest.set(`${event.suite}\0${suite.file}`, { event, suite });
  const fileStatus = { unobserved: 0, failed: 0, current: 0, stale: 0, excluded: 0, other: 0 };
  const unobserved = [];
  for (const item of discovered.items) {
    if (item.excluded) { fileStatus.excluded++; continue; }
    if (!['web', 'cloud'].includes(item.suite)) { fileStatus.other++; continue; }
    const observation = latest.get(`${item.suite}\0${item.file}`);
    if (!observation) { fileStatus.unobserved++; unobserved.push(item.file); }
    else if (observation.suite.status === 'failed') fileStatus.failed++;
    else if (snapshot.fingerprint && observation.event.context.reliable && observation.event.context.after === snapshot.fingerprint) fileStatus.current++;
    else fileStatus.stale++;
  }
  const issues = effectiveIssues(events, snapshot.fingerprint);
  const summary = { generatedAt: new Date().toISOString(), staged, suites: countBy(discovered.items, 'suite'),
    exclusions: countBy(discovered.items.filter((x) => x.excluded), 'excluded'), fileStatus, unobserved,
    signalCount: discovered.items.reduce((n, x) => n + x.signals.length, 0), inaccessible: discovered.inaccessible,
    issueStates: countBy(issues, 'state'), plan, fingerprint: snapshot.fingerprint, fingerprintProblem: snapshot.problem };
  const event = { version: 1, kind: 'scan', id: eventId(), at: summary.generatedAt, staged, inventory: discovered, plan,
    fingerprint: snapshot.fingerprint, head: snapshot.head, dirty: snapshot.dirty };
  const saved = appendEvent(store, event);
  if (json) console.log(JSON.stringify({ ...summary, event: saved }, null, 2));
  else {
    console.log(`测试文件：${discovered.items.length} · ${Object.entries(summary.suites).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
    console.log(`默认排除：${Object.entries(summary.exclusions).map(([k, n]) => `${k} ${n}`).join(' · ') || '无'}`);
    console.log(`Web/云端文件：未观察 ${fileStatus.unobserved} · 上次失败 ${fileStatus.failed} · 当前输入已验证 ${fileStatus.current} · 待重验 ${fileStatus.stale}`);
    console.log(`静态 skip/todo/only 线索 ${summary.signalCount}（可能包含注释或字符串）；未读取文件 ${discovered.inaccessible.length}`);
    console.log(`待办：未解决 ${summary.issueStates.open ?? 0} · 待重验或未核实指纹 ${summary.issueStates.stale ?? 0} · 已退役 ${summary.issueStates.retired ?? 0}`);
    printChangePlan(plan, staged);
    if (snapshot.problem) console.log(`输入指纹不可确认：${snapshot.problem}`);
    console.log(`维护记录：${saved}`);
  }
  return discovered.inaccessible.length ? 1 : 0;
}

function displayReport(store, { all = false, json = false } = {}) {
  const events = readEvents(store), snapshot = snapshotInputs(root);
  const issues = effectiveIssues(events, snapshot.fingerprint);
  const migrations = readSuiteMigrations(root);
  const selected = issues.filter((x) => all || x.state === 'open' || x.state === 'stale').map(x => ({ ...x,
    ...(migrations.has(x.file) ? { migratedTo: resolveMigratedFile(x.file, migrations), migratedSection: migrations.get(x.file).section,
      candidatePassRun: migratedLegacyPass(x, events, migrations, snapshot.fingerprint) } : {}) }));
  if (json) {
    console.log(JSON.stringify({ generatedAt: new Date().toISOString(), states: countBy(issues, 'state'),
      fingerprintProblem: snapshot.problem, issues: selected }, null, 2));
    return 0;
  }
  console.log(`维护账本：未解决 ${issues.filter((x) => x.state === 'open').length} · 待重验 ${issues.filter((x) => x.state === 'stale').length} · 已复测 ${issues.filter((x) => x.state === 'resolved').length} · 已退役 ${issues.filter((x) => x.state === 'retired').length}`);
  if (snapshot.problem) console.log(`当前输入指纹不可确认：${snapshot.problem}`);
  for (const issue of selected.slice(0, 30)) {
    console.log(`\n${issue.id} [${issue.state}] ${issue.file} · ${issue.name}`);
    console.log(`  ${issue.clue || '待分析'}${issue.message ? `：${issue.message}` : ''}`);
    if (issue.ambiguous) console.log('  同文件存在同名用例，自动关闭已禁用。');
    if (issue.kind === 'legacy' && issue.candidatePassRun) console.log('  文件已通过复跑；仍须核对历史失败用例是否覆盖，再使用 review --category verified 记录依据。');
    if (issue.migratedTo) console.log(`  已并入 ${issue.migratedTo} · ${issue.migratedSection}；保留历史状态，按新套件复跑并核对覆盖。`);
    else if (issue.file !== '(测试执行器)' && !issue.file.startsWith('outside:') && !existsSync(join(root, issue.file))) console.log('  当前文件不存在；需要核实删除或改名，不能自动视为修复。');
    console.log(`  建议：${recommendedAction(issue.clue)}`);
    if (issue.review) console.log(`  已登记：${issue.review.category} · ${issue.review.evidence}`);
  }
  if (selected.length > 30) console.log(`\n另有 ${selected.length - 30} 项；使用 report --json 获取完整列表。`);
  return 0;
}

function displayProgress(store, opt) {
  const runs = join(store, 'runs');
  if (!existsSync(runs)) throw new Error('尚无持久进度；请先运行测试。');
  if (!lstatSync(runs).isDirectory()) throw new Error('进度目录无效。');
  const id = opt.run ?? readdirSync(runs).filter(name => /^run-[A-Za-z0-9_-]+$/.test(name)).sort().at(-1);
  if (!id) throw new Error('尚无运行记录。');
  const directory = join(runs, id);
  if (!lstatSync(directory).isDirectory()) throw new Error('运行目录无效。');
  const file = join(directory, 'progress.ndjson'), progress = readRunProgress(directory);
  if (opt.json) { console.log(JSON.stringify({ id, file, ...progress }, null, 2)); return 0; }
  console.log(`${id} · ${progress.completed}/${progress.planned ?? '?'} 文件 · ${progress.passed}/${progress.total} 已观察用例通过 · 失败文件 ${progress.failed}`);
  console.log(`状态：${progress.reason === 'preparing' ? '准备或启动尚未完成，暂无测试计划' : progress.finished ? progress.reason : '尚无结束记录'}；${progress.complete ? '计划文件已结束' : '部分结果，不能视为全量通过'}`);
  for (const item of progress.active) console.log(`  未收到结束：${item.project} · ${relative(root, item.file)}`);
  for (const item of [...progress.files].sort((a, b) => (b.diagnostic?.duration ?? 0) - (a.diagnostic?.duration ?? 0)).slice(0, 5)) {
    console.log(`  ${Math.round(item.diagnostic?.duration ?? 0)} ms · ${item.status} · ${relative(root, item.file)}`);
  }
  console.log(`原始证据：${file}`);
  return 0;
}

function startRustGate(store) {
  mkdirSync(store, { recursive: true });
  const log = join(mkdtempSync(join(store, 'rust-')), 'cargo.log');
  const fd = openSync(log, 'wx');
  let child;
  try {
    // The child records its own input fingerprints at the Rust gate boundary.
    child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', '--suite', 'rust', '--full'], {
      cwd: root, windowsHide: true, stdio: ['inherit', fd, fd], env: {
        ...process.env, CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? '2', RUST_TEST_THREADS: process.env.RUST_TEST_THREADS ?? '4',
      },
    });
  } finally {
    closeSync(fd);
  }
  console.log(`Rust 全量与其他门禁并行执行。日志 ${log}`);
  return new Promise(resolve => {
    let error;
    child.once('error', cause => { error = cause; });
    child.once('close', (code, signal) => {
      const status = Number(Boolean(error) || code !== 0);
      if (status) console.error(`Rust 门禁失败（${error?.message || signal || code}）。日志 ${log}`);
      else console.log(`Rust 门禁通过。日志 ${log}`);
      resolve({ status });
    });
  });
}

export async function runScope(store, opt, runners = { vitest: executeVitest, gate: executeGate, startRust: startRustGate }) {
  const all = opt.suite === 'all';
  const rust = all && !opt.serial ? runners.startRust(store) : null;
  const modes = all ? ['web', 'cloud', 'tools'] : [opt.suite];
  if (all && opt.serial) modes.push('rust');
  let status = 0;
  try {
    for (const suite of modes) {
      if (suite === 'web') {
        const result = runners.vitest(root, store, { suite, mode: opt.full ? 'full' : 'files', inputs: opt.files ?? [], workers: opt.workers });
        if (result.status) status = 1;
        if (all) {
          const typecheck = runners.gate(root, store, 'web-types');
          if (typecheck.status) status = 1;
        }
      } else if (suite === 'cloud') {
        const result = runners.gate(root, store, 'cloud');
        if (result.status) status = 1;
        if (all) {
          const typecheck = runners.gate(root, store, 'cloud-types-all');
          if (typecheck.status) status = 1;
        }
      } else if (suite === 'tools') {
        const node = runners.gate(root, store, 'tools-node');
        const python = runners.gate(root, store, 'tools-python');
        if (node.status || python.status) status = 1;
        console.log('PowerShell/Pester 专项未在此门禁中执行。');
      } else {
        const result = runners.gate(root, store, 'rust');
        if (result.status) status = 1;
      }
    }
  } finally {
    if (rust && (await rust).status) status = 1;
  }
  console.log('默认范围不含监听端口浏览器测试和 PostgreSQL 集成测试；请按需在隔离环境另行验证。');
  return status;
}

function runChanged(store, opt) {
  const plan = planChanges(gitChanges(root, { base: opt.base ?? 'HEAD' }));
  console.log(`按 ${opt.base ?? 'HEAD'} 与工作区选择：Web ${plan.web.mode} · 云端 ${plan.cloud.mode} · 工具 ${plan.tools.required} · Rust ${plan.rust.required} · 未映射 ${plan.unmapped.length}`);
  let status = 0, ran = 0;
  const consume = (result) => { ran++; if (result.status) status = 1; };
  if (plan.web.mode !== 'none') {
    consume(executeVitest(root, store, { suite: 'web', mode: plan.web.mode === 'full' ? 'full' : 'related',
      inputs: plan.web.mode === 'full' ? [] : plan.web.inputs, workers: opt.workers }));
    consume(executeGate(root, store, 'web-types'));
    console.log('Web 关联选择可能漏掉动态导入、文本扫描及跨端依赖；合并前需补充全量。');
  }
  if (plan.cloud.mode !== 'none') {
    consume(executeGate(root, store, 'cloud'));
    consume(executeGate(root, store, 'cloud-types-all'));
  }
  if (plan.tools.required) { consume(executeGate(root, store, 'tools-node')); consume(executeGate(root, store, 'tools-python')); }
  if (plan.rust.required) consume(executeGate(root, store, 'rust'));
  if (plan.unmapped.length) {
    console.log(`仍有 ${plan.unmapped.length} 项改动需单独确定验证范围：`);
    for (const path of plan.unmapped.slice(0, 20)) console.log(`  ${path}`);
    if (!status) status = 3;
  }
  if (!ran) { console.log('没有可自动选择并实际执行的测试。'); if (!status) status = 3; }
  return status;
}

export function selectRecheckFiles(issues, allowed, opt = {}) {
  const files = new Map();
  for (const item of issues) {
    const file = resolveMigratedFile(item.file, opt.migrations);
    if (!['open', 'stale'].includes(item.state) || !['case', 'suite', 'legacy'].includes(item.kind) ||
        !['web', 'cloud'].includes(item.suite) || (opt.suite && opt.suite !== item.suite) || !allowed.has(file)) continue;
    const key = `${item.suite}\0${file}`;
    const observed = [item.lastSeen, item.lastObservedAt, item.resolvedAt, opt.observedFiles?.get(`${item.suite}\0${file}`)].filter(Boolean).sort().at(-1) ?? '';
    const old = files.get(key);
    if (!old || observed > old.observed) files.set(key, { suite: item.suite, file, observed });
  }
  return [...files.values()].sort((a, b) => a.observed.localeCompare(b.observed) || a.file.localeCompare(b.file))
    .slice(0, opt.limit ?? Number.MAX_SAFE_INTEGER).map(({ suite, file }) => ({ suite, file }));
}

function recheck(store, opt) {
  const events = readEvents(store);
  const issues = opt.automatic ? foldEvents(events) : effectiveIssues(events, snapshotInputs(root).fingerprint);
  const allowed = new Set(inventory(root, gitFiles(root)).items.filter((item) => !item.excluded && ['web', 'cloud'].includes(item.suite)).map((item) => item.file));
  const observedFiles = new Map();
  for (const event of events) if (event.kind === 'run') for (const suite of event.suites) {
    observedFiles.set(`${event.suite}\0${suite.file}`, event.at);
  }
  const files = selectRecheckFiles(issues, allowed, { suite: opt.suite, migrations: readSuiteMigrations(root), observedFiles });
  const chosen = files.slice(0, opt.limit ?? 5);
  if (!chosen.length) { console.log('没有可安全自动复跑的待办文件；缺失文件和其他门禁需人工核对。'); return opt.automatic ? 0 : 3; }
  console.log(`逐文件复跑 ${chosen.length}/${files.length} 个待办文件；每个文件分别记录结果。`);
  let status = 0;
  for (const item of chosen) {
    const result = executeVitest(root, store, { suite: item.suite, mode: 'files', inputs: [item.file], workers: opt.workers,
      timeoutMs: opt.timeoutMs, quiet: opt.automatic, advisory: opt.automatic });
    if (opt.automatic) {
      const failures = result.event.observations.filter((observation) => observation.status === 'failed');
      console.log(`自动复跑${result.status ? '未通过' : '通过'}：${item.file}，失败记录 ${failures.length} 项。`);
      for (const failure of failures.slice(0, 3)) console.log(`  ${failure.clue || '待核实'}：${failure.name}`);
      if (result.status) console.log('查看报告或手动复跑该文件获取完整堆栈。');
    }
    if (result.status) status = 1;
  }
  if (chosen.length < files.length) console.log(`还有 ${files.length - chosen.length} 个文件未复跑。`);
  return status || (!opt.automatic && chosen.length < files.length ? 3 : 0);
}

function checkSharing() {
  const result = spawnSync(process.execPath, ['scripts/audit/check-ui-sharing.mjs', '--staged'], {
    cwd: root, windowsHide: true, stdio: 'inherit', timeout: 20000,
  });
  if (result.error) console.error(`暂存共享层检查未完成：${result.error.message}`);
  return result.status ?? 1;
}

function recheckHistory() {
  console.log('限时 60 秒复跑最多一个历史问题，结果供排查。');
  return recheck(storePath(), { limit: 1, workers: 1, timeoutMs: 60000, automatic: true });
}

export function hookCycle({ history = false } = {}, operations = { gitChanges, checkSharing, recheckHistory }) {
  printChangePlan(planChanges(operations.gitChanges(root, { staged: true })), true);
  const status = operations.checkSharing();
  if (status || !history) return status;
  return operations.recheckHistory();
}

export function buildReviewEvent(issue, opt, events, fingerprint) {
  let passRun;
  if (opt.category === 'verified') {
    passRun = issue.candidatePassRun;
    const run = events.find((event) => event.kind === 'run' && event.id === passRun);
    if (issue.kind !== 'legacy' || !run?.context.reliable || !fingerprint || run.context.after !== fingerprint) {
      throw new Error('确认历史文件前须在当前输入上可靠复跑并核对覆盖；当前指纹或复跑结果不可用。');
    }
  }
  return { version: 1, kind: 'review', id: eventId(), at: new Date().toISOString(), issueId: issue.id,
    category: opt.category, evidence: opt.evidence.trim(), ...(passRun ? { passRun,
      ...(issue.migration ? { migration: issue.migration } : {}) } : {}) };
}

function review(store, opt) {
  const events = readEvents(store), fingerprint = snapshotInputs(root).fingerprint;
  const issues = effectiveIssues(events, fingerprint).filter((x) => x.id.startsWith(opt.id));
  if (issues.length !== 1) throw new Error('问题 ID 不存在或前缀不唯一。');
  const issue = issues[0];
  if (!issue.candidatePassRun) {
    const migrations = readSuiteMigrations(root);
    issue.candidatePassRun = migratedLegacyPass(issue, events, migrations, fingerprint);
    if (issue.candidatePassRun) issue.migration = migrationCoverage(issue.file, migrations);
  }
  const event = buildReviewEvent(issue, opt, events, fingerprint);
  console.log(`复核记录：${appendEvent(store, event)}`);
  return 0;
}

function importReport(store, opt) {
  const events = readEvents(store);
  void events;
  const data = JSON.parse(readFileSync(resolve(opt.report), 'utf8'));
  const context = { suite: opt.suite, root, source: 'external', exitCode: opt['exit-code'] === undefined ? null : Number(opt['exit-code']),
    before: null, after: null, selection: opt.selection ?? '外部报告（范围待核实）' };
  const normalized = observationFromVitest(data, context);
  if (!data.success || context.exitCode !== 0) {
    const name = `(外部报告: ${context.selection})`, file = '(测试执行器)';
    normalized.observations.push({ id: issueKey(opt.suite, file, name, 'gate'), kind: 'gate', file, name,
      status: 'failed', clue: '外部执行状态待核实', message: '需要在当前工作区复跑，或核对原报告和退出码。', ambiguous: false });
  }
  const event = { version: 1, kind: 'run', id: eventId(), at: new Date().toISOString(), ...normalized };
  console.log(`已导入未认证的外部观察：${appendEvent(store, event)}；不会自动关闭旧问题。`);
  return !data.success || (context.exitCode !== null && context.exitCode !== 0) ? 1 : 3;
}

function importFiles(store, opt) {
  // Confirm existing events are intact before adding an external observation.
  const events = readEvents(store);
  const manifest = JSON.parse(readFileSync(resolve(opt.manifest), 'utf8'));
  const event = legacyEvent(manifest, opt.suite);
  if (hasLegacyImport(events, event)) { console.log('这份历史清单已经导入，未重复写入。'); return 0; }
  console.log(`已导入 ${event.observations.length} 个历史失败文件：${appendEvent(store, event)}；需要复跑确认当前状态。`);
  return 0;
}

function installLocalHook() {
  const configured = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (configured.status === 0) throw new Error('检测到自定义 core.hooksPath；请人工整合，工具不会修改它。');
  if (configured.status !== 1) throw new Error('无法核实 core.hooksPath。');
  const result = spawnSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error('无法定位当前 Git 目录。');
  const gitDir = resolve(result.stdout.trim()), expected = join(root, '.git');
  if (gitDir.toLowerCase() !== expected.toLowerCase() || !lstatSync(gitDir).isDirectory()) throw new Error('Git 目录不是本工作区的普通 .git 目录；停止安装。');
  const resultName = installHook(join(gitDir, 'hooks'));
  console.log(resultName === 'installed' ? '已安装提示型 pre-commit 暂存检查钩子。' : '测试维护钩子已安装。');
  return 0;
}

export async function main(argv) {
  let opt;
  try { opt = parseCommand(argv); } catch (error) { console.error(`${error.message}\n${usage}`); return 2; }
  if (opt.command === 'help') { console.log(usage); return 0; }
  try {
    if (opt.command === 'install-hook') return installLocalHook();
    if (opt.command === 'catalog') {
      const report = opt.report ? JSON.parse(readFileSync(resolve(opt.report), 'utf8')) : null;
      displayCatalog(buildCatalog(root, { report }), opt);
      return 0;
    }
    if (opt.command === 'hook') return hookCycle(opt);
    const store = storePath();
    if (opt.command === 'scan') return scan(store, opt);
    if (opt.command === 'report') return displayReport(store, opt);
    if (opt.command === 'progress') return displayProgress(store, opt);
    if (opt.command === 'run') return await runScope(store, opt);
    if (opt.command === 'changed') return runChanged(store, opt);
    if (opt.command === 'recheck') return recheck(store, opt);
    if (opt.command === 'review') return review(store, opt);
    if (opt.command === 'import') return importReport(store, opt);
    if (opt.command === 'import-files') return importFiles(store, opt);
    return 2;
  } catch (error) { console.error(`测试维护未完成：${error.message}`); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
