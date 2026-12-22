import { ensureScriptConverter, scriptQueryVariants } from '../locale/scriptMode';
import { searchWorldKnowledge } from '../dianshi/data/dianshiBridge';
import { resolveAssetUrl } from '../utils/assetPath';
import { encodedToolContentLength, isIntIn, isOneOf, isRecord, isSafeText, own, safeTextPrefix } from './readOnlyToolHelpers';
import type { ReadOnlyToolCall, ReadOnlyToolData, XuanshiItemKind, XuanshiSearchKind } from './readOnlyTools';

type Asset = 'events' | 'figures' | 'biographies' | 'core';
type Loader = (key: Asset) => Promise<unknown>;
type Item = Record<string, unknown>;
const files: Record<Asset, string> = { events: 'all_events.json', figures: 'all_figures.json', biographies: 'figures_full.json', core: 'xuanshi_core.json' };
const cache = new Map<Asset, Promise<unknown>>();

// Fixed asset paths only: the model never chooses a URL or sends its query to a server.
async function loadAsset(key: Asset): Promise<unknown> {
  let loading = cache.get(key);
  if (!loading) {
    loading = fetch(resolveAssetUrl(`data/xuanshi/${files[key]}`)).then(response => {
      if (!response.ok) throw Error('asset unavailable');
      return response.json();
    }).catch(error => { cache.delete(key); throw error; });
    cache.set(key, loading);
  }
  return loading;
}

const source = '随包玄史资料库';
const value = (item: Item, key: string) => typeof item[key] === 'string' ? item[key] as string : '';
const brief = (text: string, max = 160) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${safeTextPrefix(clean, max)}…` : clean;
};

async function readList(load: Loader, key: Asset, member?: string): Promise<Item[]> {
  let data: unknown;
  try { data = await load(key); } catch { throw Error('玄史资料库暂不可用，请检查随包数据后重试。'); }
  const list = member && isRecord(data) ? data[member] : data;
  if (!Array.isArray(list) || list.some(item => !isRecord(item))) throw Error('玄史资料库格式无效，请检查随包数据。');
  return list as Item[];
}

const searchConfig: Record<XuanshiSearchKind, { asset: Asset; member?: string; id: string; kind: XuanshiItemKind; fields: string[] }> = {
  events: { asset: 'events', id: 'event_id', kind: 'event', fields: ['title', 'period', 'dynasty', 'history', 'citation', 'operators', 'targets', 'techniques', 'trigger', 'procedure', 'outcome', 'modern_text', 'original_text'] },
  figures: { asset: 'figures', id: 'slug', kind: 'figure', fields: ['name', 'pinyin', 'alt_names', 'dynasty', 'one_liner'] },
  techniques: { asset: 'core', member: 'techniques', id: 'slug', kind: 'technique', fields: ['name', 'pinyin', 'alt_names', 'category', 'one_liner', 'body_md'] },
  stories: { asset: 'core', member: 'stories', id: 'slug', kind: 'story', fields: ['title', 'subtitle', 'dynasty', 'summary', 'body_md'] },
};
const detailConfig: Record<XuanshiItemKind, { asset: Asset; member?: string; id: string }> = {
  event: { asset: 'events', id: 'event_id' }, figure: { asset: 'biographies', id: 'slug' },
  technique: { asset: 'core', member: 'techniques', id: 'slug' }, story: { asset: 'core', member: 'stories', id: 'slug' },
  dynasty: { asset: 'core', member: 'dynasty_terms', id: 'slug' }, term: { asset: 'core', member: 'celestial_terms', id: 'slug' },
};
const detailFields = ['event_id', 'slug', 'title', 'name', 'pinyin', 'alt_names', 'tradition', 'history', 'volume_no', 'citation',
  'period', 'period_label', 'dynasty', 'birth_year', 'death_year', 'span_start', 'span_end', 'region', 'operators', 'targets',
  'techniques', 'trigger', 'procedure', 'outcome', 'evidence', 'original_text', 'modern_text', 'reading', 'dianjing', 'mifa',
  'version_risk', 'reliability_note', 'cross_ref', 'corpus', 'genre', 'category', 'subtitle', 'one_liner', 'summary', 'body_md',
  'biography_md', 'sources'];

function card(item: Item, kind: XuanshiSearchKind) {
  const cfg = searchConfig[kind];
  const id = value(item, cfg.id);
  const title = brief(value(item, kind === 'events' || kind === 'stories' ? 'title' : 'name') || id, 120);
  const summary = brief(value(item, 'modern_text') || value(item, 'outcome') || value(item, 'summary') || value(item, 'one_liner') || value(item, 'original_text'));
  return { kind: cfg.kind, id, title,
    ...(value(item, 'dynasty') ? { dynasty: brief(value(item, 'dynasty'), 60) } : {}),
    ...(value(item, 'period') ? { period: brief(value(item, 'period'), 60) } : {}),
    ...(value(item, 'category') ? { category: brief(value(item, 'category'), 60) } : {}),
    ...(value(item, 'citation') ? { citation: brief(value(item, 'citation'), 160) } : {}),
    ...(summary ? { brief: summary } : {}) };
}

async function search(call: Extract<ReadOnlyToolCall, { name: 'search_xuanshi' }>, load: Loader): Promise<ReadOnlyToolData> {
  const { query, kind = 'events', tradition, offset = 0, limit = 10 } = call.args;
  if (!searchConfig[kind] || !isSafeText(query, 1, 60) || !isIntIn(offset, 0, 100_000) || !isIntIn(limit, 1, 20) ||
      (tradition !== undefined && (!isOneOf(tradition, ['zhengshi', 'yezai']) || kind !== 'events'))) throw Error('玄史检索参数无效。');
  const cfg = searchConfig[kind];
  const items = await readList(load, cfg.asset, cfg.member);
  if (items.some(item => !value(item, cfg.id).trim())) throw Error('玄史资料库格式无效，请检查随包数据。');
  const scriptVariantsAvailable = await ensureScriptConverter();
  const queries = [query, ...scriptQueryVariants(query, { anyScript: true })].map(text => text.toLocaleLowerCase());
  const matching = items.filter(item => (!tradition || value(item, 'tradition') === (tradition === 'zhengshi' ? '正史' : '野载')) &&
    cfg.fields.some(field => { const text = value(item, field).toLocaleLowerCase(); return queries.some(term => text.includes(term)); }));
  const page: ReturnType<typeof card>[] = [];
  const worldHits = offset === 0 ? searchWorldKnowledge(query) : null;
  const worldReferences = worldHits
    ? [
        ...worldHits.canons.slice(0, 3).map((c) => ({
          type: 'world_canon',
          id: c.id,
          title: c.title,
          author: c.author,
          era: c.eraLabel,
          bookId: c.dianjiBookId || '',
          summary: brief(c.plainSummary, 140),
        })),
        ...worldHits.masters.slice(0, 2).map((m) => ({
          type: 'world_master',
          id: m.id,
          title: m.name,
          era: `${m.eraLabel} · ${m.region}`,
          summary: brief(m.oneLiner, 140),
        })),
        ...worldHits.epochs.slice(0, 1).map((ep) => ({
          type: 'world_epoch',
          id: ep.id,
          title: `${ep.periodLabel} · ${ep.title}`,
          era: ep.spanYears,
          summary: brief(ep.convergenceNote, 140),
        })),
      ]
    : [];
  const payload = () => ({ source, kind, query, scriptVariantsAvailable, total: matching.length, totalExact: true, offset,
    nextOffset: offset + page.length < matching.length ? offset + page.length : null, items: page,
    ...(worldReferences.length > 0 ? { worldReferences } : {}) });
  for (const item of matching.slice(offset, offset + limit)) {
    page.push(card(item, kind));
    if (encodedToolContentLength(JSON.stringify(payload())) > 7800) { page.pop(); break; }
  }
  if (!page.length && offset < matching.length) throw Error('玄史结果超过发送预算，请缩小查询范围。');
  return { tool: call.name, label: '玄史资料检索', content: JSON.stringify(payload()) };
}

async function detail(call: Extract<ReadOnlyToolCall, { name: 'get_xuanshi_item' }>, load: Loader): Promise<ReadOnlyToolData> {
  const { kind, id, maxChars = 3000 } = call.args;
  if (!detailConfig[kind] || !isSafeText(id, 1, 120) || !isIntIn(maxChars, 500, 6000)) throw Error('玄史条目标识无效。');
  const cfg = detailConfig[kind];
  let item: Item | undefined;
  if (kind === 'figure') {
    let map: unknown;
    try { map = await load(cfg.asset); } catch { throw Error('玄史资料库暂不可用，请检查随包数据后重试。'); }
    if (!isRecord(map)) throw Error('玄史资料库格式无效，请检查随包数据。');
    const candidate = own(map, id) ? map[id] : undefined;
    if (candidate !== undefined && !isRecord(candidate)) throw Error('玄史资料库格式无效，请检查随包数据。');
    item = candidate as Item | undefined;
  } else {
    const list = await readList(load, cfg.asset, cfg.member);
    item = list.find(entry => value(entry, cfg.id) === id);
  }
  if (!item) return { tool: call.name, label: '玄史条目', content: JSON.stringify({ source, kind, id, found: false }) };
  const selected = Object.fromEntries(detailFields.filter(key => item![key] !== undefined).map(key => [key, item![key]]));
  const text = JSON.stringify(selected, null, 2);
  const title = brief(value(item, 'title') || value(item, 'name') || id, 120);
  const payload = (length: number) => ({ source, kind, id, title, found: true, truncated: length < text.length, content: safeTextPrefix(text, length) });
  let low = 0, high = Math.min(maxChars, text.length);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (encodedToolContentLength(JSON.stringify(payload(middle))) <= 7800) low = middle; else high = middle - 1;
  }
  return { tool: call.name, label: '玄史条目', content: JSON.stringify(payload(low)) };
}

/** Local public sources are read into the same bounded preview shown before model access. */
export async function readXuanshiToolData(calls: ReadOnlyToolCall[], load: Loader = loadAsset): Promise<ReadOnlyToolData[]> {
  const results: ReadOnlyToolData[] = [];
  for (const call of calls) {
    if (call.name === 'search_xuanshi') results.push(await search(call, load));
    else if (call.name === 'get_xuanshi_item') results.push(await detail(call, load));
  }
  return results;
}
