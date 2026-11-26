import { ensureScriptConverter, matchesUserQuery } from '../locale/scriptMode';
import { throwIfAborted } from '../platform/abort';
import { buildNongliSnapshotText } from './original/misc/nongliSnapshot';
import { ANALYSIS_CASE_TECHNIQUES, ANALYSIS_CHART_TECHNIQUES, getTechniqueAliasList, originalTechniqueLabel,
  TIMEPOINT_COMPUTABLE_TECHNIQUES } from './originalTechniqueRegistry';
import { isPublicReadToolName, parsePublicReadToolCall, type PublicReadToolCall, type TechniqueSource } from './publicReadToolSchema';
import { encodedToolContentLength, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';

const MAX_ENCODED_CHARS = 8000;
type Page = { offset?: number; maxChars?: number };

function contentPage(tool: PublicReadToolCall['name'], label: string, fields: object, text: string, { offset = 0, maxChars = 6000 }: Page): ReadOnlyToolData {
  const start = Math.min(offset, text.length);
  if (start > 0 && /[\uD800-\uDBFF]/.test(text[start - 1]) && /[\uDC00-\uDFFF]/.test(text[start]))
    throw Error('分页位置落在字符中间，请使用返回的 nextOffset。');
  const payload = (length: number) => {
    const end = start + length;
    const safeEnd = end > start && /[\uD800-\uDBFF]/.test(text[end - 1]) ? end - 1 : end;
    return JSON.stringify({ ...fields, offset: start, totalChars: text.length, truncated: safeEnd < text.length,
      nextOffset: safeEnd < text.length ? safeEnd : null, content: text.slice(start, safeEnd) });
  };
  let low = 0, high = Math.min(maxChars, text.length - start);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (encodedToolContentLength(payload(middle)) <= MAX_ENCODED_CHARS) low = middle;
    else high = middle - 1;
  }
  return { tool, label, content: payload(low) };
}

async function listTechniques(call: Extract<PublicReadToolCall, { name: 'list_techniques' }>): Promise<ReadOnlyToolData> {
  const { source, group, offset = 0, limit = 40 } = call.args;
  const query = call.args.query?.trim();
  if (query) await ensureScriptConverter();
  const timepointKeys = new Set(TIMEPOINT_COMPUTABLE_TECHNIQUES.map(key => getTechniqueAliasList(key)[0] || key));
  const chartKeys = new Set(ANALYSIS_CHART_TECHNIQUES);
  const caseKeys = new Set(ANALYSIS_CASE_TECHNIQUES);
  const mountKeys = new Set([...chartKeys, ...caseKeys, ...timepointKeys]);
  const items = Array.from(mountKeys, key => {
    const label = originalTechniqueLabel(key);
    const timepoint = timepointKeys.has(key);
    const groups = [...(chartKeys.has(key) ? ['chart'] : []), ...(caseKeys.has(key) || !chartKeys.has(key) ? ['case'] : [])];
    const sources: TechniqueSource[] = [];
    if (chartKeys.has(key) || caseKeys.has(key)) sources.push('record');
    if (chartKeys.has(key) && key !== 'relative') sources.push('natal');
    if (timepoint) sources.push('timepoint');
    return { key, label, groups, sources, compute: timepoint ? 'compute' : sources.includes('natal') ? 'mount' : 'stored' };
  }).filter(row => row.sources.length && (!source || row.sources.includes(source)) && (!group || row.groups.includes(group)) &&
    (!query || matchesUserQuery(`${row.key} ${row.label}`, query, { anyScript: true })));
  const page = items.slice(offset, offset + limit);
  const payload = () => JSON.stringify({ source: '问策技法挂载目录', total: items.length, offset,
    nextOffset: offset + page.length < items.length ? offset + page.length : null, items: page,
    note: 'compute 表示可按起课时间即时计算。mount 的可用内容取决于生辰、设置和工作台快照。' });
  while (encodedToolContentLength(payload()) > MAX_ENCODED_CHARS) page.pop();
  return { tool: call.name, label: '技法挂载目录', content: payload() };
}

async function lunarMonth(call: Extract<PublicReadToolCall, { name: 'get_lunar_month' }>, signal?: AbortSignal): Promise<ReadOnlyToolData> {
  const { buildMonthCalendar, calendarMonthRequest, requestReferenceCalendarMonth } = await import('../platform/calendar/monthCalendar');
  throwIfAborted(signal);
  const { month, zone, lon } = call.args;
  const [year, number] = month.split('-').map(Number);
  const request = calendarMonthRequest(year, number, { zone, lon });
  const reference = await requestReferenceCalendarMonth(request).catch(() => null);
  throwIfAborted(signal);
  const days = reference?.result.days ?? buildMonthCalendar(year, number).days;
  if (!days.length) throw Error('农历月历未返回当月日期。');
  const text = buildNongliSnapshotText({ days, date: { format: () => month, zone: reference ? request.zone : '+08:00' },
    lon: reference ? request.lon : undefined, offline: !reference });
  return contentPage(call.name, `农历月历 ${month}`, { month, days: days.length, offline: !reference,
    source: reference ? 'calendar/month' : '随包历法（北京时间）' }, text, call.args);
}

const hexagramLabels = {
  gua64: '本卦', huGua: '互卦', up1Gua: '上一爻互', up2Gua: '上二爻互',
  down1Gua: '下一爻互', down2Gua: '下二爻互', tongGua: '错卦', fuGua: '综卦',
} as const;
const referenceLabels = { guasym: '八卦类象', cuangong12: '十二串宫', pithy: '八字规则' };

async function referenceTable(call: Extract<PublicReadToolCall, { name: 'get_reference' }>): Promise<ReadOnlyToolData> {
  const { table, yao, char } = call.args;
  let data: unknown;
  if (table === 'guasym' && yao) {
    const { deriveGuaYao, loadGuaCatalog } = await import('../renderers/auxiliary/guaSym');
    const lines = yao.split('').map(Number);
    const derived = deriveGuaYao(lines.slice(3), lines.slice(0, 3));
    const { byYao } = await loadGuaCatalog();
    data = Object.fromEntries(Object.keys(hexagramLabels).map(rawKey => {
      const key = rawKey as keyof typeof hexagramLabels;
      return [hexagramLabels[key], byYao[derived[key].join('')] ?? null];
    }));
  } else if (table === 'cuangong12') {
    const { fetchGong12Catalog, fetchGong12Query } = await import('../renderers/auxiliary/gong12');
    const [gods, query] = await Promise.all([fetchGong12Catalog(), char ? fetchGong12Query(char) : null]);
    if (!gods.stars.length || !gods.starSu.length) throw Error('十二串宫参考表未返回宫神资料。');
    data = { 宫神: gods.stars, 宫神释义: gods.starSu, 宫类释义: gods.starTypeSu, ...(char ? { [`查「${char}」`]: query } : {}) };
  } else {
    const { loadBaziPithy } = await import('../renderers/auxiliary/baziPithy');
    data = { 口诀: await loadBaziPithy() };
  }
  return contentPage(call.name, referenceLabels[table], { table, source: '辅助页参考表' }, JSON.stringify(data), call.args);
}

type BrowseArgs = Extract<PublicReadToolCall, { name: 'browse_xuanshi' }>['args'];
function browseViews(xuanshi: typeof import('../xuanshi/xuanshiBackendEngine'),
  getCoreBundle: typeof import('../xuanshi/dataService')['getCoreBundle']): Record<BrowseArgs['view'], (args: BrowseArgs) => Promise<unknown>> {
  return {
    summary: () => xuanshi.fetchSummary(),
    dynasties: () => xuanshi.fetchDynasties(),
    terms: () => xuanshi.fetchCelestialTerms(),
    facets: ({ tradition }) => xuanshi.fetchFacets({ tradition: tradition === 'yezai' ? '野载' : '正史' }),
    timeline: ({ macro, limit = 80 }) => xuanshi.fetchTimeline(macro?.trim() ? { macro: macro.trim(), limit } : {}),
    decade_omens: async () => {
      const result = await xuanshi.fetchDecadeOmens();
      if (!result || ![result.decades, result.series, result.top_omens].some(value => Array.isArray(value) && value.length))
        throw Error('玄史十年天象统计暂不可用。');
      return result;
    },
    microchronology: ({ history, omen, decade, limit = 80 }) => xuanshi.fetchMicrochronology({
      ...(history?.trim() ? { history: history.trim() } : {}), ...(omen?.trim() ? { omen_type: omen.trim() } : {}),
      ...(decade !== undefined ? { decade } : {}), limit,
    }),
    daily: async ({ date }) => {
      const core = await getCoreBundle();
      const picks = core.daily_picks ?? (core.daily_pick ? [core.daily_pick] : []);
      const pick = date ? picks.find(row => row.date_key === date) : picks[0];
      return { ...(date ? { date } : {}), found: Boolean(pick), ...(pick ? { pick } : {}) };
    },
    map: async ({ period, limit = 80 }) => {
      const map = await xuanshi.fetchMap(period);
      const places = map.points.slice().sort((a, b) => b.count - a.count).slice(0, limit)
        .map(({ modern, count, ancient_names: names, lng, lat }) => ({ place: modern, events: count, lng, lat,
          ancientNames: (names ?? []).slice(0, 8), ...(names?.length > 8 ? { ancientNameCount: names.length } : {}) }));
      return { period: period || '全部时期', total: map.total, ...(map.all_total === null ? { partial: true } : {}), places };
    },
    persons: ({ limit = 80, minWeight = 3 }) => xuanshi.fetchPersonsGraph({ top_n: limit, min_weight: minWeight }),
  };
}

async function browseXuanshi(call: Extract<PublicReadToolCall, { name: 'browse_xuanshi' }>): Promise<ReadOnlyToolData> {
  const { view } = call.args;
  const [xuanshi, { getCoreBundle, isXuanshiFallbackActive }] = await Promise.all([
    import('../xuanshi/xuanshiBackendEngine'), import('../xuanshi/dataService'),
  ]);
  const result = await browseViews(xuanshi, getCoreBundle)[view](call.args);
  if (result == null || typeof result !== 'object') throw Error('玄史资料库未返回可用数据。');
  const content = JSON.stringify(result, (key, value) => key === 'body_html' ? undefined : value);
  const partial = isXuanshiFallbackActive() || ('partial' in result && result.partial === true);
  return contentPage(call.name, `玄史目录 · ${view}`, { view, source: '玄史资料库', ...(partial ? { partial: true } : {}) }, content, call.args);
}

export async function readPublicToolData(calls: ReadOnlyToolCall[], signal?: AbortSignal): Promise<ReadOnlyToolData[]> {
  const data: ReadOnlyToolData[] = [];
  for (const call of calls) {
    if (!isPublicReadToolName(call.name)) continue;
    throwIfAborted(signal);
    const checked = parsePublicReadToolCall(call.id, call.name, { ...call.args });
    switch (checked.name) {
      case 'list_techniques': data.push(await listTechniques(checked)); break;
      case 'get_lunar_month': data.push(await lunarMonth(checked, signal)); break;
      case 'get_reference': data.push(await referenceTable(checked)); break;
      case 'browse_xuanshi': data.push(await browseXuanshi(checked)); break;
    }
    throwIfAborted(signal);
  }
  return data;
}
