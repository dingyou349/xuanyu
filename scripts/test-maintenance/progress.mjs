import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function createRunFiles(store, id = `run-${Date.now()}-${randomUUID()}`) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('运行标识无效。');
  const runs = join(store, 'runs');
  for (const dir of [store, runs]) {
    if (existsSync(dir) && !lstatSync(dir).isDirectory()) throw new Error(`运行目录无效：${dir}`);
    mkdirSync(dir, { recursive: true });
  }
  const directory = join(runs, id);
  mkdirSync(directory); // Never overwrite another run, including a symlink.
  return { store, id, directory, progress: join(directory, 'progress.ndjson'), report: join(directory, 'result.json'),
    metadata: join(directory, 'metadata.json') };
}

const identity = item => JSON.stringify([item.project, item.file]);
const finishedFile = item => item && ['passed', 'failed', 'skipped'].includes(item.status);

export function readRunProgress(directory) {
  const file = join(directory, 'progress.ndjson');
  if (existsSync(file) && lstatSync(file).size > 0) return readProgress(file);
  // The directory exists before fingerprinting and Vite configuration start.
  // No header is evidence of preparation/startup, never evidence of success.
  return { version: 1, planned: null, completed: 0, failed: 0, passed: 0, total: 0,
    finished: false, complete: false, ok: false, reason: 'preparing', files: [], remaining: [], active: [] };
}

/** A partial journal is evidence of progress, never a replacement for exit status. */
export function readProgress(file) {
  const source = readFileSync(file, 'utf8'), lines = source.split('\n'), records = [];
  let truncated = false;
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    try {
      const record = JSON.parse(lines[i]);
      if (record.version !== 1 || !['start', 'active', 'file', 'case', 'end'].includes(record.type)) throw new Error('事件格式无效');
      records.push(record);
    } catch (error) {
      if (i === lines.length - 1 && !source.endsWith('\n')) { truncated = true; break; }
      throw new Error(`进度第 ${i + 1} 行无效：${error.message}`);
    }
  }
  const first = records[0];
  if (first?.type !== 'start' || !Array.isArray(first.files)) throw new Error('进度缺少运行计划。');
  const planned = new Map(first.files.map(item => [identity(item), item]));
  if (planned.size !== first.files.length) throw new Error('运行计划包含重复项目/文件。');
  const files = new Map(), active = new Map();
  let end;
  for (const record of records.slice(1)) {
    if (record.type === 'end') { end = record; continue; }
    if (record.type === 'case') continue;
    const key = identity(record);
    if (!planned.has(key)) throw new Error('进度文件不在运行计划中。');
    if (record.type === 'active') active.set(key, record);
    if (record.type === 'file') {
      if (!Array.isArray(record.cases) || !['passed', 'failed', 'skipped', 'pending', 'queued'].includes(record.status)) throw new Error('文件结果无效。');
      files.set(key, record);
      if (finishedFile(record)) active.delete(key);
    }
  }
  const completed = [...files.values()], remaining = [...planned].filter(([key]) => !finishedFile(files.get(key))).map(([, item]) => item);
  const failed = completed.filter(item => item.status === 'failed').length;
  const cases = completed.flatMap(item => item.cases);
  const passed = cases.filter(item => item.status === 'passed').length;
  const finished = Boolean(end);
  const complete = finished && !truncated && !remaining.length && completed.every(item => ['passed', 'failed', 'skipped'].includes(item.status));
  return { version: 1, startedAt: first.at, runtime: first.runtime, planned: planned.size, completed: completed.filter(finishedFile).length,
    failed, passed, total: cases.length, finished, complete, reason: end?.reason ?? 'unfinished',
    elapsedMs: end?.elapsedMs ?? Date.now() - Date.parse(first.at), truncated,
    ok: Boolean(complete && end.reason === 'passed' && !end.errors?.length && !failed && passed > 0 &&
      cases.every(item => ['passed', 'skipped', 'todo'].includes(item.status))),
    files: completed, remaining, active: [...active.values()] };
}

export function progressReport(progress) {
  const cases = progress.files.flatMap(file => file.cases);
  return { success: false, numTotalTests: cases.length, numPassedTests: cases.filter(item => item.status === 'passed').length,
    numFailedTests: cases.filter(item => item.status === 'failed').length,
    numPendingTests: cases.filter(item => ['skipped', 'pending', 'todo'].includes(item.status)).length,
    numTodoTests: cases.filter(item => item.status === 'todo').length,
    testResults: progress.files.map(file => ({ name: file.file, status: file.status, message: (file.errors ?? []).join('\n'),
      ...(Number.isFinite(file.diagnostic?.duration) && file.diagnostic.duration >= 0 ? { durationMs: file.diagnostic.duration } : {}),
      assertionResults: file.cases.map(item => ({ fullName: item.name, status: item.status, duration: item.durationMs,
        failureMessages: item.errors ?? [] })) })) };
}
