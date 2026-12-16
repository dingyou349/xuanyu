import { boundedJson, encodedToolContentLength, hasOnlyKeys, isIntIn, isPlaceDate, isRecord, MAX_TOOL_OUTPUT_CHARS, own } from './readOnlyToolHelpers';
import { ELECTION_CATALOG_CHAR_LIMIT, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';
import { parseCivilInputDate, civilInputDateToSlash, civilInputMomentWallMs } from '../platform/calendar/civilCalendar.js';
import { dstAwareZoneAt } from '../direction/cities/timezone.js';
import { yieldToMain } from '../platform/yieldToMain';

type Spec = { label?: string; category?: string; defaults?: Record<string, unknown>; fields?: Field[]; validate?: (params: Record<string, unknown>) => string };
type Field = { key: string; kind: string; label?: string; options?: Array<unknown>; min?: number; max?: number; step?: number; showIf?: (params: Record<string, unknown>) => boolean };
type Registry = Record<string, Spec>;
type UiTree = { kind: 'group'; negate: boolean; joiner: string; children: UiTree[] } |
  { kind: 'leaf'; type: string; negate: boolean; joiner: string; params: Record<string, unknown> };
const valueOf = (option: unknown) => isRecord(option) && own(option, 'value') ? option.value : option;
const labelOf = (option: unknown) => isRecord(option) && own(option, 'label') ? String(option.label) : String(valueOf(option));
const noSignal = () => { const error = Error('择日计算已停止。'); error.name = 'AbortError'; return error; };
const bounded = (value: unknown, message = '择日结果过长，请缩小日期范围或简化条件。'): string =>
  boundedJson(value, MAX_TOOL_OUTPUT_CHARS, message);

function compileInput(input: unknown, registry: Registry, compile: (tree: UiTree) => unknown,
  audit: (tree: UiTree, registry: Registry) => string[]) {
  if (!isRecord(input) || JSON.stringify(input).length > 5000) throw Error('择日条件树无效或过长。');
  let count = 0;
  function walk(node: unknown, joiner: string, depth: number): UiTree {
    if (!isRecord(node) || ++count > 24 || depth > 8 || (node.negate !== undefined && typeof node.negate !== 'boolean'))
      throw Error('择日条件树无效、过深或条件过多。');
    if (own(node, 'conditions')) {
      if (!hasOnlyKeys(node, ['op', 'conditions', 'negate']) ||
          !Array.isArray(node.conditions) || !node.conditions.length || node.conditions.length > 24 ||
          (node.op !== undefined && (typeof node.op !== 'string' || !['all', 'any', 'xor'].includes(node.op)))) throw Error('择日条件分组无效。');
      const op = typeof node.op === 'string' ? node.op : 'all';
      return { kind: 'group', negate: node.negate === true, joiner, children: node.conditions.map(child => walk(child, op, depth + 1)) };
    }
    if (!hasOnlyKeys(node, ['type', 'params', 'negate']) || typeof node.type !== 'string' || !own(registry, node.type) ||
        (node.params !== undefined && !isRecord(node.params))) throw Error('未知或无效的择日条件类。');
    const spec = registry[node.type], fields = spec.fields || [], given = (node.params || {}) as Record<string, unknown>;
    if (Object.keys(given).length > 20 || Object.keys(given).some(key => !fields.some(field => field.key === key)))
      throw Error('择日条件包含不支持的参数。');
    const defaults = structuredClone(spec.defaults || {}) as Record<string, unknown>;
    const params = { ...defaults, ...given };
    for (const [key, raw] of Object.entries(given)) {
      const field = fields.find(item => item.key === key && (!item.showIf || item.showIf(params)));
      if (!field) throw Error('择日条件中包含当前不可用的字段。');
      if (field.kind === 'multiselect') {
        if (!Array.isArray(raw) || raw.length > 50 || raw.some(v => !['string', 'number'].includes(typeof v) || String(v).length > 100))
          throw Error('择日条件的多选值无效。');
      } else if (field.kind === 'number') {
        if (typeof raw !== 'number' || !Number.isFinite(raw) || (typeof field.min === 'number' && raw < field.min) ||
            (typeof field.max === 'number' && raw > field.max)) throw Error('择日条件的数值无效。');
      } else if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean' || String(raw).length > 100) {
        throw Error('择日条件的参数值无效。');
      }
    }
    return { kind: 'leaf', type: node.type, negate: node.negate === true, joiner, params };
  }
  const root = walk(input, 'all', 0);
  const issues = audit(root, registry);
  if (issues.length) throw Error(`择日条件选项无效：${issues.slice(0, 3).join('；')}`);
  try { return { ui: root, compiled: compile(root) }; } catch (error) { throw Error(`择日条件无效：${error instanceof Error ? error.message : '无法编译'}`); }
}

function conditionSpec(type: string, spec: Spec, full: boolean) {
  const item = { type, label: spec.label || type, category: spec.category || '' };
  const defaults = spec.defaults || {};
  if (!full) return { ...item, params: Object.keys(defaults) };
  return { ...item, defaults, fields: (spec.fields || []).map(field => ({
    key: field.key, kind: field.kind, label: field.label || field.key,
    ...(field.options?.length ? { values: field.options.map(valueOf), labels: field.options.map(labelOf) } : {}),
    ...(Number.isFinite(field.min) ? { min: field.min } : {}),
    ...(Number.isFinite(field.max) ? { max: field.max } : {}),
    ...(Number.isFinite(field.step) ? { step: field.step } : {}),
    ...(typeof field.showIf === 'function' ? { conditional: true } : {}),
  })) };
}

function directory(call: Extract<ReadOnlyToolCall, { name: 'list_zeri_conditions' }>, registry: Registry): ReadOnlyToolData {
  const { school, type, fields, field, offset = 0, limit = 30 } = call.args;
  if ((school !== 'huangli' && school !== 'qimen') || (type !== undefined && !/^[a-z][a-z0-9_]{0,39}$/.test(type)) ||
      (fields !== undefined && ((fields !== 'brief' && fields !== 'full') || field !== undefined)) ||
      (field !== undefined && (!type || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(field))) ||
      (!field && (call.args.offset !== undefined || call.args.limit !== undefined)) ||
      !isIntIn(offset, 0, 10000) || !isIntIn(limit, 1, 50))
    throw Error('择日条件查询参数无效。');
  const common = { school, ...(school === 'qimen'
    ? { label: '奇门择日', granularity: 'hour', maxSpanDays: 366 }
    : { label: '黄历择日', granularity: 'day', maxSpanDays: 1830 }) };
  if (type && !own(registry, type)) throw Error(`${common.label}没有该条件类，请先查询条件目录。`);
  if (!field) {
    const view = type || fields === 'full' ? 'full' : 'brief';
    const types = (type ? [type] : Object.keys(registry)).map(key => conditionSpec(key, registry[key], view === 'full'));
    return { tool: call.name, label: `${common.label}条件目录`,
      content: bounded({ ...common, types, view }, '择日条件目录超过发送预算，请按条件类查询或分页读取字段取值。') };
  }
  if (!type) throw Error('字段取值查询需要条件类。');
  const spec = registry[type];
  const specField = (spec.fields || []).find(item => item.key === field);
  if (!specField) throw Error(`${common.label}条件没有该字段，请先查询条件目录。`);
  const options = Array.isArray(specField.options) ? specField.options : [];
  const page: Array<{ value: unknown; label: string }> = [];
  const payload = () => ({ ...common, type, field, total: options.length, offset,
    nextOffset: offset + page.length < options.length ? offset + page.length : null, options: page });
  for (const option of options.slice(offset, offset + limit)) {
    page.push({ value: valueOf(option), label: labelOf(option) });
    if (encodedToolContentLength(JSON.stringify(payload())) > 7800) { page.pop(); break; }
  }
  if (!page.length && offset < options.length) throw Error('条件取值超过发送预算。');
  return { tool: call.name, label: `${common.label}字段取值`, content: bounded(payload()) };
}

function ordinal(text: string): number {
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(0); date.setUTCFullYear(year, month - 1, day); date.setUTCHours(0, 0, 0, 0);
  return Math.round(date.getTime() / 86400000);
}
function dateOf(day: number): string {
  const date = new Date(day * 86400000);
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}
function checkExplanation(node: unknown): void {
  const rec = node && typeof node === 'object' ? (node as Record<string, unknown>) : null;
  if (!rec || typeof rec.pass !== 'boolean') throw Error('黄历条件未能完整计算。');
  if (typeof rec.actual === 'string' && rec.actual.startsWith('求值异常:')) throw Error('黄历条件求值失败，请调整条件后重试。');
  if (rec.kind === 'group') {
    if (!Array.isArray(rec.children) || !rec.children.length) throw Error('黄历条件未能完整计算。');
    rec.children.forEach(checkExplanation);
  }
}

function electionMoment(value: string, fallback: string) {
  const match = /^(-?\d{1,4}[-/]\d{1,2}[-/]\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value.trim());
  if (!match || !parseCivilInputDate(match[1])) throw Error('天星择日日期无效。');
  const time = match[2] === undefined ? fallback : `${match[2].padStart(2, '0')}:${match[3]}:${match[4] || '00'}`;
  if (time.split(':').some((part, i) => Number(part) > (i === 0 ? 23 : 59))) throw Error('天星择日时间无效。');
  return { date: civilInputDateToSlash(match[1]), time };
}

async function readElection(
  call: Extract<ReadOnlyToolCall, { name: 'search_election' | 'explain_election' }>,
  common: typeof import('../platform/zeri/conditionTypes.js'),
  signal?: AbortSignal,
): Promise<ReadOnlyToolData> {
  const { args } = call;
  const start = electionMoment(call.name === 'search_election' ? call.args.start : call.args.time, '00:00:00');
  const end = call.name === 'search_election' ? electionMoment(call.args.end, '23:59:59') : start;
  if (call.name === 'search_election' &&
      civilInputMomentWallMs(`${end.date} ${end.time}`) <= civilInputMomentWallMs(`${start.date} ${start.time}`))
    throw Error('天星择日结束时间须晚于起始时间。');

  const registry = common.CONDITION_TYPES as Registry;
  const { ui, compiled } = compileInput(args.conditions, registry, common.compileTree, common.auditTreeAgainstRegistry);
  const dateStr = start.date.replaceAll('/', '-');
  let { gpsLat, gpsLon } = args;
  let place = '';
  if (args.place) {
    const { readPlaceToolData } = await import('./placeReadTools');
    const [data] = await readPlaceToolData([{ id: call.id, name: 'resolve_place', args: { query: args.place.trim(), dateStr } }]);
    const result = JSON.parse(data.content);
    if (!result.resolved || !result.place) throw Error(`未能确定择日地点：${result.candidates.map((entry: { name: string; region: string }) => `${entry.name}/${entry.region}`).join('、') || args.place}`);
    ({ lat: gpsLat, lng: gpsLon, name: place } = result.place);
  }
  if (signal?.aborted) throw noSignal();
  if (gpsLat === undefined || gpsLon === undefined) throw Error('天星择日需要有效的经纬度。');
  const zone = args.zone || dstAwareZoneAt(gpsLat, gpsLon, dateStr)?.offset || '+08:00';
  const [{ getClassicalChartGlobals }, { natalClassicalParams }] = await Promise.all([
    import('../renderers/astroClassical/classicalChartGlobals.js'), import('../renderers/astroClassical/AstroExtraCommon.jsx'),
  ]);
  const ayanamsa = args.siderealAyanamsa ? { siderealAyanamsa: args.siderealAyanamsa } : {};
  const base = {
    startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time,
    zone, gpsLat, gpsLon, hsys: args.hsys ?? 0, zodiacal: args.zodiacal ?? 0, ...ayanamsa,
    ...natalClassicalParams({ ...getClassicalChartGlobals(), ...ayanamsa }), ad: 1, precision: 'minute',
  };
  if (signal?.aborted) throw noSignal();
  if (call.name === 'explain_election') {
    const [{ fetchElectionExplain }, { buildZeriRowExplainLines }] = await Promise.all([
      import('../platform/zeri/shims/electionScan.js'), import('../platform/zeri/zeriExplainText.js'),
    ]);
    if (signal?.aborted) throw noSignal();
    const time = `${start.date} ${start.time}`;
    const result = await fetchElectionExplain({ ...base, conditions: compiled, t: time }, { signal });
    if (signal?.aborted) throw noSignal();
    if (!result?.tree || result.err || typeof result.tree.pass !== 'boolean') throw Error('天星择日未返回完整判读。');
    const lines = buildZeriRowExplainLines(result, ui, (leaf: { type: string; params: unknown }) =>
      `${registry[leaf.type]?.label || leaf.type} ${JSON.stringify(leaf.params || {})}`, '');
    const pass = result.pass === true || result.tree.pass === true;
    return { tool: call.name, label: '天星择日判读', content: bounded({ pass, lines, time, zone }) };
  }

  const { runScan } = await import('../platform/zeri/scanOrchestrator.js');
  const result = await runScan({ base, tree: compiled, signal, onProgress: undefined });
  if (signal?.aborted) throw noSignal();
  if (!Array.isArray(result.intervals)) throw Error('天星择日未返回有效时段。');
  const { limit = 50, offset = 0 } = call.args;
  const intervals: Array<{ start: string; end: string; pick?: string; pickEnd?: string }> = [];
  const payload = () => {
    const nextOffset = offset + intervals.length;
    const truncated = nextOffset < result.intervals.length;
    return { intervals, total: result.intervals.length, truncated, ...(truncated ? { nextOffset } : {}),
      ...(offset ? { offset } : {}), engineTruncated: Boolean(result.truncated), place, zone };
  };
  for (const { start: from, end: to, pick, pickEnd } of result.intervals.slice(offset, offset + limit)) {
    if (typeof from !== 'string' || typeof to !== 'string') throw Error('天星择日返回了无效时段。');
    intervals.push({ start: from, end: to, ...(pick ? { pick } : {}), ...(pickEnd ? { pickEnd } : {}) });
    if (encodedToolContentLength(JSON.stringify(payload())) > 7800) { intervals.pop(); break; }
  }
  if (!intervals.length && offset < result.intervals.length) throw Error('天星择日结果超过发送预算，请缩小时间范围。');
  return { tool: call.name, label: '天星择日搜索', content: bounded(payload()) };
}

/** Reads workspace condition registries and runs the Huangli workspace scanner. */
export async function readZeriToolData(calls: ReadOnlyToolCall[], signal?: AbortSignal): Promise<ReadOnlyToolData[]> {
  const wanted = calls.filter(call => call.name === 'list_election_conditions' || call.name === 'search_election' || call.name === 'explain_election' || call.name === 'list_zeri_conditions' || call.name === 'search_zeri' || call.name === 'explain_zeri');
  if (!wanted.length) return [];
  if (signal?.aborted) throw noSignal();
  const common = await import('../platform/zeri/conditionTypes.js');
  const legacy = wanted.some(call => call.name === 'list_zeri_conditions' || call.name === 'search_zeri' || call.name === 'explain_zeri')
    ? Promise.all([import('../platform/zeri/huangliZeriConditionTypes.js'), import('../platform/zeri/huangliZeriScanEngine.js')])
    : undefined;
  if (signal?.aborted) throw noSignal();
  const results: ReadOnlyToolData[] = [];
  for (const call of wanted) {
    if (signal?.aborted) throw noSignal();
    if (call.name === 'list_election_conditions') {
      const { type, fields } = call.args;
      const registry = common.CONDITION_TYPES as Registry;
      if (type && !own(registry, type)) throw Error(`天星择日没有这个条件类：${type}`);
      const full = Boolean(type) || fields === 'full';
      const types = (type ? [type] : Object.keys(registry)).map(key => conditionSpec(key, registry[key], full));
      const content = JSON.stringify({ types, joiners: common.GROUP_TYPES.filter((group: string) => group !== 'not'), view: full ? 'full' : 'brief' });
      if (encodedToolContentLength(content) > (full && !type ? ELECTION_CATALOG_CHAR_LIMIT : 7800))
        throw Error('天星择日条件目录超过发送预算，请按类型查询。');
      results.push({ tool: call.name, label: '天星择日条件目录', content });
      continue;
    }
    if (call.name === 'search_election' || call.name === 'explain_election') {
      results.push(await readElection(call, common, signal));
      continue;
    }
    if (!legacy) throw Error('择日条件未加载。');
    const [conditions, scan] = await legacy;
    if (signal?.aborted) throw noSignal();
    const registry = conditions.HUANGLI_CONDITION_TYPES as Registry;
    if (call.name === 'list_zeri_conditions') {
      const schoolRegistry = call.args.school === 'qimen'
        ? (await import('../platform/zeri/qimenConditionTypes.js')).QIMEN_CONDITION_TYPES as Registry
        : registry;
      if (signal?.aborted) throw noSignal();
      results.push(directory(call, schoolRegistry));
      continue;
    }
    if (call.args.school !== 'huangli') throw Error('此工具目前仅支持黄历择日。');
    const { compiled: tree } = compileInput(call.args.conditions, registry, conditions.compileHuangliTree, common.auditTreeAgainstRegistry);
    if (call.name === 'explain_zeri') {
      if (!isPlaceDate(call.args.at)) throw Error('黄历日期无效。');
      const result = scan.explainHuangliAt({ tree, t: call.args.at });
      if (result.err) throw Error('该日期的黄历未能计算。');
      checkExplanation(result.tree);
      results.push({ tool: call.name, label: '黄历择日单日解释', content: bounded({ school: 'huangli', granularity: 'day',
        date: call.args.at, conditions: call.args.conditions, badge: result.badge, tree: result.tree }) });
      continue;
    }
    if (call.name !== 'search_zeri') continue;
    const { start, end, limit = 20 } = call.args;
    if (!isPlaceDate(start) || !isPlaceDate(end) || !isIntIn(limit, 1, 50)) throw Error('黄历择日参数无效。');
    const first = ordinal(start), last = ordinal(end), days = last - first + 1;
    if (days < 1) throw Error('结束日期不能早于开始日期。');
    if (days > 1830) throw Error('黄历择日跨度不能超过 1830 天。');
    const output = await scan.scanHuangli({ cfg: { startDate: start, endDate: end }, tree, signal });
    if (signal?.aborted) throw noSignal();
    if (output.truncated || output.stats?.evalCount !== days || !Array.isArray(output.intervals))
      throw Error('部分黄历日期未能计算，请缩短范围后重试。');
    // The shared scanner treats individual evaluation exceptions as misses. Verify
    // each day with its own explanation before presenting a complete result.
    for (let i = first; i <= last; i++) {
      if (signal?.aborted) throw noSignal();
      const explained = scan.explainHuangliAt({ tree, t: dateOf(i) });
      if (explained.err) throw Error('部分黄历日期未能计算，请缩短范围后重试。');
      checkExplanation(explained.tree);
      const matched = output.intervals.some((entry: { startOrd: number; endOrd: number }) => entry.startOrd <= i && i <= entry.endOrd);
      if (matched !== explained.tree.pass) throw Error('黄历搜索与单日判读不一致，请重试。');
      if ((i - first + 1) % 32 === 0) await yieldToMain();
    }
    if (signal?.aborted) throw noSignal();
    const intervals: Array<{ start: string; end: string; days: number; pick: string; badge: string }> = [];
    const payload = () => ({ school: 'huangli', granularity: 'day', start, end, conditions: call.args.conditions,
      total: output.intervals.length, totalExact: true, truncated: intervals.length < output.intervals.length, intervals });
    for (const entry of output.intervals.slice(0, limit)) {
      intervals.push({ start: entry.start, end: entry.end, days: entry.days, pick: entry.pick, badge: entry.badge });
      if (encodedToolContentLength(JSON.stringify(payload())) > 7800) { intervals.pop(); break; }
    }
    if (!intervals.length && output.intervals.length) throw Error('择日结果超过发送预算，请简化条件。');
    results.push({ tool: call.name, label: '黄历择日搜索', content: bounded(payload()) });
  }
  return results;
}
