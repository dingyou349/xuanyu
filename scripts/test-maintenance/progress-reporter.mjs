import { closeSync, existsSync, openSync, writeSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRunFiles } from './progress.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const errorsOf = errors => (errors ?? []).map(error => String(error.stack || error.message || error));
const compactDiagnostic = diagnostic => Object.fromEntries([
  'duration', 'environmentSetupDuration', 'prepareDuration', 'collectDuration', 'setupDuration', 'heap', 'workerId', 'concurrencyId',
].filter(key => Number.isFinite(diagnostic?.[key])).map(key => [key, diagnostic[key]]));
const identity = module => ({ file: module.moduleId, project: module.project.name ?? '' });
const canonicalName = test => {
  const names = [test.name];
  for (let parent = test.parent; parent?.type === 'suite'; parent = parent.parent) names.unshift(parent.name);
  // JsonReporter joins actual title parts with spaces. Replacing " > " in
  // test.fullName would corrupt legitimate greater-than signs in titles.
  return names.join(' ');
};
const storeFor = file => basename(dirname(dirname(file))) === 'runs' ? dirname(dirname(dirname(file))) : dirname(file);
const caseResult = test => {
  const result = test.result(), diagnostic = test.diagnostic();
  return { name: canonicalName(test), status: test.options.mode === 'todo' ? 'todo' : result.state,
    ...(Number.isFinite(diagnostic?.duration) ? { durationMs: diagnostic.duration } : {}),
    ...(result.errors?.length ? { errors: errorsOf(result.errors) } : {}) };
};

export default class ProgressReporter {
  constructor(options = {}) { this.options = options; this.completed = 0; this.failed = 0; }
  onInit(context) { this.context = context; }
  append(record) { writeSync(this.fd, JSON.stringify({ version: 1, at: new Date().toISOString(), ...record }) + '\n'); }
  onTestRunStart(specifications) {
    if (this.fd !== undefined) closeSync(this.fd);
    this.fd = undefined;
    this.completed = 0; this.failed = 0;
    this.started = Date.now(); this.lastPrinted = 0;
    const configured = this.options.file || process.env.XUANYU_TEST_PROGRESS_FILE;
    // A supplied path belongs to the first round. Further watch rounds get
    // independent run directories; earlier evidence is never overwritten.
    const file = configured && !existsSync(configured) ? configured :
      createRunFiles(configured ? storeFor(configured) : join(root, '.artifacts/test-maintenance')).progress;
    this.file = file;
    this.fd = openSync(file, 'ax');
    this.planned = specifications.length;
    this.append({ type: 'start', files: specifications.map(identity), runtime: {
      node: process.version, pid: process.pid, parentPid: process.ppid,
      pool: this.context?.config.pool, maxWorkers: this.context?.config.maxWorkers,
      projects: [...new Map(specifications.map(spec => [spec.project.name, { name: spec.project.name,
        pool: spec.project.config?.pool, environment: spec.project.config?.environment }])).values()],
    } });
    if (!this.options.quiet) console.log(`测试计划 ${this.planned} 文件；逐文件进度：${file}`);
  }
  onTestModuleStart(module) { this.append({ type: 'active', ...identity(module) }); }
  onTestCaseResult(test) { this.append({ type: 'case', ...identity(test.module), ...caseResult(test) }); }
  onTestModuleEnd(module) {
    const status = module.state();
    this.completed++; if (status === 'failed') this.failed++;
    this.append({ type: 'file', ...identity(module), status, diagnostic: compactDiagnostic(module.diagnostic()),
      cases: [...module.children.allTests()].map(caseResult), errors: errorsOf(module.errors()) });
    if (!this.options.quiet && (this.completed === 1 || status === 'failed' || this.completed === this.planned || Date.now() - this.lastPrinted >= 2000)) {
      this.lastPrinted = Date.now();
      console.log(`[${this.completed}/${this.planned}] ${Math.round((Date.now() - this.started) / 1000)}s · 失败文件 ${this.failed} · ${relative(root, module.moduleId)}`);
    }
  }
  onTestRunEnd(_modules, errors, reason) {
    if (this.fd === undefined) return;
    this.append({ type: 'end', reason, errors: errorsOf(errors), elapsedMs: Date.now() - this.started });
    closeSync(this.fd);
    this.fd = undefined;
  }
}
