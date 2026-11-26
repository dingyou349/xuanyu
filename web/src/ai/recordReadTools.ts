import { RECORD_TOOL_ID, type ReadOnlyToolCall, type RecordToolData } from './readOnlyTools';
import { ensureScriptConverter, matchesUserQuery } from '../locale/scriptMode';

interface RecordSources {
  listLocal: () => Promise<readonly unknown[]>;
  listCloud: () => Promise<readonly unknown[]>;
  getLocal: (id: string) => Promise<unknown>;
  getCloud: (id: string) => Promise<unknown>;
}
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const clip = (value: unknown, length: number) => {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
  return clean.length > length ? `${clean.slice(0, length)}…（已截断）` : clean;
};
const recordKey = (origin: 'local' | 'cloud', id: unknown): string | undefined => {
  const key = `${origin}:${typeof id === 'string' ? id : ''}`.toLowerCase();
  return RECORD_TOOL_ID.test(key) ? key : undefined;
};
const paramsOf = (record: Record<string, unknown>) => object(object(record.chart)?.params) || object(record.params) || {};

/** Only IDs actually displayed in the approved JSON directory become readable. */
export function recordIdsFromDirectory(data: RecordToolData[]): string[] {
  const entry = data.find(value => value.tool === 'list_records');
  if (!entry) return [];
  let payload: unknown;
  try { payload = JSON.parse(entry.content); } catch { throw Error('档案目录无效，本轮未发送。'); }
  const items = object(payload)?.items;
  if (!Array.isArray(items) || items.length > 40) throw Error('档案目录无效，本轮未发送。');
  const ids = items.map(item => object(item)?.recordId);
  if (ids.some(id => typeof id !== 'string' || !RECORD_TOOL_ID.test(id) || id !== id.toLowerCase()) ||
      new Set(ids).size !== ids.length || !Array.isArray(entry.recordIds) ||
      entry.recordIds.length !== ids.length || entry.recordIds.some((id, index) => id !== ids[index]))
    throw Error('档案目录标识不一致，本轮未发送。');
  return ids as string[];
}

/** Read a bounded list or one approved record, exposing only explicitly chosen fields. */
export async function readRecordToolData(calls: ReadOnlyToolCall[], approvedIds: string[], sources: RecordSources): Promise<RecordToolData[]> {
  const requested = calls.filter(call => call.name === 'list_records' || call.name === 'get_record_detail');
  const detail = requested.find(call => call.name === 'get_record_detail');
  if (detail?.name === 'get_record_detail' && !approvedIds.includes(detail.args.recordId))
    throw Error('请先批准包含该档案的目录，再读取详情。');
  const out: RecordToolData[] = [];
  for (const call of requested) {
    if (call.name === 'list_records') {
      const local = await sources.listLocal();
      const cloud = await sources.listCloud();
      if (!Array.isArray(local) || !Array.isArray(cloud)) throw Error('无法读取档案目录。');
      if (call.args.query) await ensureScriptConverter();
      const seen = new Set<string>();
      const rows = ([...local.map(value => ({ origin: 'local' as const, value })),
        ...cloud.map(value => ({ origin: 'cloud' as const, value }))]).flatMap(({ origin, value }) => {
        const row = object(value);
        const key = row && recordKey(origin, row.id);
        if (!row || !key || row.deletedAt || seen.has(key)) return [];
        seen.add(key);
        const params = paramsOf(row);
        return [{ recordId: key, source: origin === 'local' ? '本机' : '当前账号云端',
          type: row.recordType === 'case' ? '事盘' : '命盘', title: clip(row.name, 60) || '未命名',
          kind: clip(row.kind, 32), time: [clip(params.date, 20), clip(params.time, 12)].filter(Boolean).join(' '),
          updatedAt: clip(row.updatedAt, 35), searchTitle: typeof row.name === 'string' ? row.name : '' }];
      }).filter(row => (!call.args.query || matchesUserQuery(row.searchTitle, call.args.query, { anyScript: true })) &&
        (!call.args.kind || call.args.kind === 'all' || (call.args.kind === 'case') === (row.type === '事盘')))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(({ searchTitle: _searchTitle, ...row }) => row);
      const offset = call.args.offset ?? 0, limit = call.args.limit ?? 40;
      const items: typeof rows = [];
      const payload = (values: typeof rows) => ({ items: values, total: rows.length, offset, limit,
        nextOffset: offset + values.length < rows.length ? offset + values.length : null, truncated: offset + values.length < rows.length });
      for (const row of rows.slice(offset, offset + limit)) {
        if (JSON.stringify(payload([...items, row]), null, 2).length > 15_000) break;
        items.push(row);
      }
      out.push({ tool: 'list_records', label: '本机与当前账号的档案摘要（最多 40 项）',
        content: JSON.stringify(payload(items), null, 2),
        recordIds: items.map(item => item.recordId) });
      continue;
    }
    if (call.name !== 'get_record_detail') continue;
    const [origin, id] = call.args.recordId.split(':');
    const raw = origin === 'local' ? await sources.getLocal(id) : await sources.getCloud(id);
    const record = object(raw);
    if (!record || record.deletedAt || recordKey(origin as 'local' | 'cloud', record.id) !== call.args.recordId) {
      out.push({ tool: call.name, label: '单条档案详情', content: '档案不存在或已不可用。' });
      continue;
    }
    const params = paramsOf(record);
    const memos = object(record.memos) || {};
    const fields: Record<string, string> = {};
    for (const key of ['date', 'time', 'zone', 'gender', 'cityName', 'place']) {
      const value = clip(params[key], 100);
      if (value) fields[key] = value;
    }
    const annotations = Object.fromEntries(Object.entries(memos).slice(0, 8)
      .filter(([key, value]) => key.length <= 80 && typeof value === 'string')
      .map(([key, value]) => [clip(key, 80), clip(value, 300)]));
    const tags = Array.isArray(record.tags) ? record.tags.slice(0, 10).map(tag => clip(tag, 40)).filter(Boolean) : [];
    out.push({ tool: call.name, label: '单条档案详情（不含完整盘面与原始档案）', content: JSON.stringify({
      recordId: call.args.recordId, source: origin === 'local' ? '本机' : '当前账号云端',
      type: record.recordType === 'case' ? '事盘' : '命盘', title: clip(record.name, 100), kind: clip(record.kind, 40),
      fields, notes: clip(record.notes, 2000), annotations, tags,
    }, null, 2) });
  }
  return out;
}
