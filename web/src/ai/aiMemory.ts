export type AiMemorySubjectType = 'user' | 'global' | 'chart' | 'case';
export interface AiMemorySubject { type: AiMemorySubjectType; cid: string; title: string }
export interface AiMemory {
  id: string;
  text: string;
  status: 'candidate' | 'confirmed';
  enabled: boolean;
  subject: AiMemorySubject;
  updatedAt: number;
}
export interface AiMemoryState { inject: boolean; capture: boolean; items: AiMemory[] }
export interface AiMemoryRead { state: AiMemoryState; valid: boolean }

export const AI_MEMORY_KEY = 'xuanyu.ai.memory.v1';
const AI_MEMORY_EVENT = 'xuanyu:ai-memory-changed';
export const AI_MEMORY_TEXT_LIMIT = 200;
const AI_MEMORY_CANDIDATE_LIMIT = 50;
const AI_MEMORY_TOTAL_LIMIT = 500;
const emptyMemory = (): AiMemoryState => ({ inject: false, capture: false, items: [] });

function isItem(value: unknown): value is AiMemory {
  if (!value || typeof value !== 'object') return false;
  const m = value as AiMemory;
  return typeof m.id === 'string' && m.id.length > 0 && m.id.length <= 150 &&
    typeof m.text === 'string' && m.text.trim().length > 0 && m.text.length <= AI_MEMORY_TEXT_LIMIT &&
    (m.status === 'candidate' || m.status === 'confirmed') && typeof m.enabled === 'boolean' &&
    Number.isFinite(m.updatedAt) && !!m.subject &&
    ['user', 'global', 'chart', 'case'].includes(m.subject.type) &&
    typeof m.subject.cid === 'string' && m.subject.cid.length <= 256 &&
    typeof m.subject.title === 'string' && m.subject.title.length <= 60 &&
    (m.subject.type === 'user' || m.subject.type === 'global' || !!m.subject.cid);
}

/** Corrupt or inaccessible storage cannot enable injection or be overwritten by an edit. */
export function loadAiMemory(): AiMemoryRead {
  try {
    const raw = localStorage.getItem(AI_MEMORY_KEY);
    if (raw === null) return { state: emptyMemory(), valid: true };
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') throw Error('invalid');
    const state = value as AiMemoryState;
    if (typeof state.inject !== 'boolean' || typeof state.capture !== 'boolean' ||
      !Array.isArray(state.items) || state.items.length > AI_MEMORY_TOTAL_LIMIT ||
      !state.items.every(isItem) || new Set(state.items.map(item => item.id)).size !== state.items.length) throw Error('invalid');
    return { state, valid: true };
  } catch {
    return { state: emptyMemory(), valid: false };
  }
}

/** Read immediately before each mutation to include changes already saved by other tabs. */
export function updateAiMemory(update: (current: AiMemoryState) => AiMemoryState): AiMemoryState {
  const read = loadAiMemory();
  if (!read.valid) throw Error('本机记忆数据无法读取，请检查浏览器存储');
  const next = update(read.state);
  if (next.items.length > AI_MEMORY_TOTAL_LIMIT) throw Error('记忆已达上限，请先整理');
  if (next.items.filter(item => item.status === 'candidate').length > AI_MEMORY_CANDIDATE_LIMIT) throw Error('候选记忆已满，请先处理');
  if (typeof next.inject !== 'boolean' || typeof next.capture !== 'boolean' || !next.items.every(isItem) ||
    new Set(next.items.map(item => item.id)).size !== next.items.length) throw Error('记忆内容无效');
  localStorage.setItem(AI_MEMORY_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(AI_MEMORY_EVENT));
  return next;
}

export function newAiMemory(text: string, status: AiMemory['status'], subject: AiMemorySubject): AiMemory {
  return {
    id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    text: text.replace(/\s+/g, ' ').trim().slice(0, AI_MEMORY_TEXT_LIMIT),
    status, enabled: true, subject, updatedAt: Date.now(),
  };
}
export const memorySubject = (type: AiMemorySubjectType, cid = '', title = ''): AiMemorySubject =>
  ({ type, cid: type === 'chart' || type === 'case' ? cid : '', title: (type === 'chart' || type === 'case' ? title : '').slice(0, 60) });

/** Candidate extraction is local and never turns an inferred sentence into confirmed memory. */
export function extractMemoryCandidates(text: string): AiMemory[] {
  if (!text.trim() || text.length > 4000) return [];
  const patterns: Array<{ re: RegExp; type: AiMemorySubjectType }> = [
    { re: /(?:^|[,，。；;!！?？\s])(我(?:是|叫|今年|属|生于|住在|在.{1,8}工作|做.{1,8}的)[^,，。；;!！?？\n]{1,60})/g, type: 'user' },
    { re: /(?:^|[,，。；;!！?？\s])(我(?:的)?(?:妻子|老婆|丈夫|老公|儿子|女儿|父亲|母亲|爸爸|妈妈|哥哥|姐姐|弟弟|妹妹|老板|搭档|合伙人)[^,，。；;!！?？\n]{1,60})/g, type: 'user' },
    { re: /(?:^|[,，。；;!！?？\s])((?:请记住|记住|以后都|以后一律|别再|不要再|从今以后)[^,，。；;!！?？\n]{2,60})/g, type: 'global' },
  ];
  const out: AiMemory[] = [];
  for (const { re, type } of patterns) {
    for (const match of text.matchAll(re)) {
      const content = match[1].trim();
      if (content.length >= 4 && !out.some(item => item.text === content)) out.push(newAiMemory(content, 'candidate', memorySubject(type)));
      if (out.length >= 6) return out;
    }
  }
  return out;
}

export function addMemoryCandidates(current: AiMemoryState, candidates: AiMemory[]): AiMemoryState {
  const items = [...current.items];
  for (const candidate of candidates) {
    if (!items.some(item => item.text === candidate.text && item.subject.type === candidate.subject.type && item.subject.cid === candidate.subject.cid)) items.push(candidate);
  }
  return { ...current, items };
}

/** Only enabled, confirmed entries for the current source, newest first, up to 1500 characters. */
export function buildMemoryDirective(state: AiMemoryState, subjectCid = '', subjectType: 'chart' | 'case' = 'chart', legacyLocalCid = ''): string {
  if (!state.inject) return '';
  const eligible = state.items.filter(item => item.status === 'confirmed' && item.enabled &&
    (item.subject.type === 'user' || item.subject.type === 'global' ||
      (item.subject.type === subjectType && (item.subject.cid === subjectCid || item.subject.cid === legacyLocalCid))))
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  const lines: string[] = [];
  let used = 0;
  for (const item of eligible) {
    const label = item.subject.type === 'user' ? '本人' : item.subject.type === 'global' ? '全局' : (item.subject.title || '命主');
    const line = `- [${label}] ${item.text}`;
    if (used + line.length + 1 > 1500) break;
    lines.push(line); used += line.length + 1;
  }
  return lines.join('\n');
}

/** Model output is untrusted: only valid JSON becomes unconfirmed, scoped candidates. */
export function memoryCandidatesFromModel(output: string, chart?: { id: string; name: string; type: 'chart' | 'case' } | null): AiMemory[] {
  let parsed: unknown;
  try {
    const json = output.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    parsed = JSON.parse(json);
  } catch { throw Error('记忆提炼结果无法解析，请重试'); }
  if (!parsed || typeof parsed !== 'object' || !('items' in parsed) || !Array.isArray(parsed.items)) throw Error('记忆提炼结果无法解析，请重试');
  const candidates: AiMemory[] = [];
  for (const entry of parsed.items.slice(0, 20)) {
    if (!entry || typeof entry !== 'object' || typeof entry.text !== 'string' || !entry.text.trim()) continue;
    const subject = entry.subject === 'user' || entry.subject === 'global'
      ? memorySubject(entry.subject)
      : entry.subject === 'chart' && chart?.id ? memorySubject(chart.type, chart.id, chart.name) : null;
    if (subject) candidates.push(newAiMemory(entry.text, 'candidate', subject));
  }
  return candidates;
}
