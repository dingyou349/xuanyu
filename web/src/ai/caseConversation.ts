import type { Chart, ResultProvenance } from '../types';

export type CaseIdentity = { origin: 'local' | 'cloud'; kind: 'chart' | 'case'; id: string };
export type CaseSource = CaseIdentity & { name: string };
export type CaseLaunch = { source: CaseSource; token: number };
export interface CaseTurn {
  sources: CaseSource[];
  techniques: string[];
  materialIds: string[];
  paired?: boolean;
}

const TURN_KEY = 'xuanyu.ai.case-turn.v1:';
const isId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const isOrigin = (origin: unknown): origin is CaseIdentity['origin'] => origin === 'local' || origin === 'cloud';
const key = (owner: string, messageId: string) => `${TURN_KEY}${encodeURIComponent(owner)}:${messageId}`;

export function caseSourceFromChart(chart: Pick<Chart, 'recordType' | 'name'> | null | undefined, provenance?: ResultProvenance): CaseSource | undefined {
  const mounted = (chart as (Chart & { aiSource?: { namespace?: string; id?: string } }) | null)?.aiSource;
  const origin = provenance && 'id' in provenance ? provenance.origin : mounted?.namespace;
  const id = provenance && 'id' in provenance ? provenance.id : mounted?.id;
  if (!chart || !isOrigin(origin) || !isId(id)) return undefined;
  return { origin, id, kind: chart.recordType === 'case' ? 'case' : 'chart', name: String(chart.name || '未命名').slice(0, 120) };
}

export function caseKey(source: CaseIdentity): string {
  return `${source.origin}:${source.id}`;
}

export function isSameCase(first: CaseIdentity | undefined, second: CaseIdentity | undefined): boolean {
  return !!first && !!second && first.kind === second.kind && caseKey(first) === caseKey(second);
}

export function caseSourceFromTool(content: string): CaseSource | undefined {
  try {
    const { recordId, title, type } = JSON.parse(content);
    const [origin, id, extra] = typeof recordId === 'string' ? recordId.split(':') : [];
    if (extra !== undefined || !isOrigin(origin) || !isId(id) || typeof title !== 'string' ||
        (type !== '命盘' && type !== '事盘')) return undefined;
    return { origin, id, kind: type === '事盘' ? 'case' : 'chart', name: title.slice(0, 120) };
  } catch { return undefined; }
}

export function saveCaseTurn(owner: string, messageId: string, turn: CaseTurn): boolean {
  if (!turn.sources.length) return true;
  try { localStorage.setItem(key(owner, messageId), JSON.stringify(turn)); return true; }
  catch { return false; }
}
