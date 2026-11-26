import type { ReadOnlyToolCall, TaskToolData } from './readOnlyTools';
import { ensureScriptConverter, matchesUserQuery } from '../locale/scriptMode';

interface GoalSnapshot {
  id: string; owner: string; goal: string; criteria: string; status: string;
  createdAt: number; updatedAt: number; calls: number; maxCalls: number; maxTurns: number;
  rounds: { answer: string; at: number }[]; reason?: string;
}
interface ScheduledSnapshot {
  id: string; owner: string; title: string; prompt: string; status: string;
  createdAt: number; updatedAt: number; nextAt: number | null;
  result?: { ok: boolean; text: string; at: number; skipped?: boolean };
}
interface TaskSources {
  listGoals: (owner: string) => Promise<GoalSnapshot[]>;
  listScheduled: (owner: string) => Promise<ScheduledSnapshot[]>;
}

const clip = (value: string | undefined, limit: number) => typeof value === 'string' && value.length > limit
  ? `${value.slice(0, limit)}…（已截断）` : value || '';
const usableId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id);
const bounded = (value: unknown, limit: number) => clip(JSON.stringify(value, null, 2), limit);
const taskIdPattern = /^(goal|scheduled):[A-Za-z0-9_-]{1,128}$/;
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;

/** Only IDs actually displayed in the approved JSON directory become readable. */
export function taskIdsFromDirectory(data: TaskToolData[]): string[] {
  const entry = data.find(value => value.tool === 'list_tasks');
  if (!entry) return [];
  let payload: unknown;
  try { payload = JSON.parse(entry.content); } catch { throw Error('任务目录无效，本轮未发送。'); }
  const items = object(payload)?.items;
  if (!Array.isArray(items) || items.length > 40) throw Error('任务目录无效，本轮未发送。');
  const ids = items.map(item => object(item)?.taskId);
  if (ids.some(id => typeof id !== 'string' || !taskIdPattern.test(id)) || new Set(ids).size !== ids.length ||
      !Array.isArray(entry.taskIds) || entry.taskIds.length !== ids.length || entry.taskIds.some((id, index) => id !== ids[index]))
    throw Error('任务目录标识不一致，本轮未发送。');
  return ids as string[];
}

/** Only explicit, bounded fields are exposed, and repository results are filtered again by owner. */
export async function readTaskToolData(calls: ReadOnlyToolCall[], owner: string, sources: TaskSources, approvedIds: string[] = []): Promise<TaskToolData[]> {
  if (!owner || owner.length > 256) throw Error('任务所属账号无效。');
  const requested = calls.filter(call => call.name === 'list_tasks' || call.name === 'get_task');
  if (requested.some(call => call.name === 'get_task' && !approvedIds.includes(call.args.taskId)))
    throw Error('请先批准包含该任务的目录，再读取详情。');
  const needGoals = requested.some(call => call.name === 'list_tasks' || call.name === 'get_task' && call.args.taskId.startsWith('goal:'));
  const needScheduled = requested.some(call => call.name === 'list_tasks' || call.name === 'get_task' && call.args.taskId.startsWith('scheduled:'));
  const goals = needGoals ? (await sources.listGoals(owner)).filter(task => task.owner === owner && usableId(task.id)) : [];
  const scheduled = needScheduled ? (await sources.listScheduled(owner)).filter(task => task.owner === owner && usableId(task.id)) : [];
  const out: TaskToolData[] = [];
  for (const call of requested) {
    if (call.name === 'list_tasks') {
      if (call.args.query) await ensureScriptConverter();
      const seen = new Set<string>();
      const entries = [
        ...goals.map(task => ({ taskId: `goal:${task.id}`, kind: 'goal' as const, type: '目标任务', title: clip(task.goal, 160), searchTitle: task.goal, status: clip(task.status, 60), updatedAt: task.updatedAt })),
        ...scheduled.map(task => ({ taskId: `scheduled:${task.id}`, kind: 'scheduled' as const, type: '定时任务', title: clip(task.title, 160), searchTitle: task.title, status: clip(task.status, 60), updatedAt: task.updatedAt })),
      ].filter(task => {
        if (seen.has(task.taskId)) return false;
        seen.add(task.taskId);
        return (!call.args.query || matchesUserQuery(task.searchTitle, call.args.query, { anyScript: true })) &&
          (!call.args.kind || call.args.kind === 'all' || call.args.kind === task.kind);
      }).sort((a, b) => b.updatedAt - a.updatedAt).map(({ searchTitle: _searchTitle, kind: _kind, ...task }) => task);
      const offset = call.args.offset ?? 0, limit = call.args.limit ?? 40;
      const items: typeof entries = [];
      const payload = (values: typeof entries) => ({ items: values, total: entries.length, offset, limit,
        nextOffset: offset + values.length < entries.length ? offset + values.length : null, truncated: offset + values.length < entries.length });
      for (const entry of entries.slice(offset, offset + limit)) {
        if (JSON.stringify(payload([...items, entry]), null, 2).length > 15_000) break;
        items.push(entry);
      }
      out.push({ tool: call.name, label: '本账号任务摘要（最多 40 项）', content: JSON.stringify(payload(items), null, 2),
        taskIds: items.map(item => item.taskId) });
      continue;
    }
    if (call.name !== 'get_task') throw Error('不支持的任务工具。');
    const [kind, id] = call.args.taskId.split(':');
    if (kind === 'goal') {
      const task = goals.find(value => value.id === id);
      const detail = task && { taskId: call.args.taskId, type: '目标任务', goal: clip(task.goal, 500), criteria: clip(task.criteria, 500),
        status: task.status, reason: clip(task.reason, 300), calls: task.calls, maxCalls: task.maxCalls, maxTurns: task.maxTurns,
        createdAt: task.createdAt, updatedAt: task.updatedAt,
        rounds: task.rounds.slice(-3).map(round => ({ answer: clip(round.answer, 1000), at: round.at })) };
      out.push({ tool: call.name, label: '本账号任务详情', content: detail ? bounded(detail, 5000) : '没有该任务。' });
      continue;
    }
    const task = scheduled.find(value => value.id === id);
    const detail = task && { taskId: call.args.taskId, type: '定时任务', title: clip(task.title, 300), prompt: clip(task.prompt, 800),
      status: task.status, nextAt: task.nextAt, createdAt: task.createdAt, updatedAt: task.updatedAt,
      result: task.result && { ok: task.result.ok, text: clip(task.result.text, 3000), at: task.result.at, skipped: task.result.skipped } };
    out.push({ tool: call.name, label: '本账号任务详情', content: detail ? bounded(detail, 5000) : '没有该任务。' });
  }
  return out;
}
