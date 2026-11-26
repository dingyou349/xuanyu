import type { AiLocalMaterial } from './aiWorkspaceStore';
import { encodedToolContentLength, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';
import { ensureScriptConverter, scriptMatchIndex } from '../locale/scriptMode';

type SearchOptions = { enabled: boolean; budgetChars: number; maxMaterials: number };
type Hit = { materialId: string; title: string; score: number; text: string; truncated: boolean };

// Avoid splitting UTF-16 surrogate pairs when returning a bounded excerpt.
function safeSlice(value: string, start: number, end: number): string {
  if (start > 0 && start < value.length && /[\uDC00-\uDFFF]/.test(value[start])) start--;
  if (end > start && end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) end--;
  return value.slice(start, end);
}

/** Search locally; only the returned, bounded snapshot can be approved for sending. */
export async function readMaterialToolData(calls: ReadOnlyToolCall[], materials: AiLocalMaterial[],
  options: SearchOptions, previousChars: number): Promise<ReadOnlyToolData[]> {
  const search = calls.find(call => call.name === 'search_materials');
  if (!search || search.name !== 'search_materials') return [];
  const budget = Math.min(search.args.maxChars ?? 3000, 8000, Math.max(0, Math.floor(options.budgetChars) - Math.max(0, Math.floor(previousChars))));
  const label = '本机资料关键词检索';
  const empty = (mode: string) => JSON.stringify({ hits: [], mode, truncated: false });
  if (budget < encodedToolContentLength(empty(options.enabled ? 'keyword' : 'disabled')))
    throw Error('资料字符预算已用完，请重新开始并调整资料设置。');
  if (!options.enabled) return [{ tool: 'search_materials', label: `${label}（资料注入已关闭）`, content: empty('disabled') }];

  await ensureScriptConverter();
  const terms = [...new Set(search.args.query.match(/[\p{L}\p{N}]+/gu) || [])];
  const allowedIds = search.args.materialIds?.length ? new Set(search.args.materialIds) : null;
  const selected = materials.filter(item => item && item.enabled && typeof item.content === 'string' && item.content.trim())
    .slice(0, Math.max(0, Math.min(50, Math.floor(options.maxMaterials))))
    .filter(item => !allowedIds || allowedIds.has(item.id));
  const candidates: Hit[] = [];
  for (const item of selected) {
    const content = item.content;
    const seen = new Set<number>();
    // A 200-character overlap covers the maximum supported query length.
    for (let start = 0; start < content.length; start += 1000) {
      const chunk = safeSlice(content, start, Math.min(content.length, start + 1200));
      const indices = terms.map(term => scriptMatchIndex(chunk, term, { anyScript: true })).filter(index => index >= 0);
      if (!indices.length) continue;
      const first = Math.min(...indices);
      const actualStart = start > 0 && /[\uDC00-\uDFFF]/.test(content[start]) ? start - 1 : start;
      if (seen.has(actualStart + first)) continue;
      seen.add(actualStart + first);
      const left = Math.max(0, first - 60), right = Math.min(chunk.length, first + 600);
      candidates.push({ materialId: safeSlice(item.id, 0, 80), title: safeSlice(item.name, 0, 100),
        score: indices.length, text: safeSlice(chunk, left, right),
        truncated: start > 0 || left > 0 || start + right < content.length });
      if (start + 1200 >= content.length) break;
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const limit = search.args.limit ?? 6;
  const payload: { hits: Hit[]; mode: string; truncated: boolean } = { hits: [], mode: 'keyword', truncated: candidates.length > limit };
  for (const hit of candidates.slice(0, limit)) {
    const fits = (text: string, shortened: boolean) => encodedToolContentLength(JSON.stringify({ ...payload,
      hits: [...payload.hits, { ...hit, text, truncated: hit.truncated || shortened }], truncated: payload.truncated || hit.truncated || shortened })) <= budget;
    if (fits(hit.text, false)) {
      payload.hits.push(hit); payload.truncated ||= hit.truncated;
      continue;
    }
    let low = 0, high = hit.text.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (fits(safeSlice(hit.text, 0, middle), true)) low = middle; else high = middle - 1;
    }
    const text = safeSlice(hit.text, 0, low);
    if (text) payload.hits.push({ ...hit, text, truncated: true });
    payload.truncated = true;
    break;
  }
  const description = payload.hits.length ? label : payload.truncated ? `${label}（预算不足，未展示片段）` : `${label}（未找到匹配片段）`;
  return [{ tool: 'search_materials', label: description, content: JSON.stringify(payload) }];
}
