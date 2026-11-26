import { encodedToolContentLength, isPlaceDate, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';

type Spec = { label?: string; category?: string; defaults?: Record<string, unknown>; fields?: Field[]; validate?: (params: Record<string, unknown>) => string };
type Field = { key: string; kind: string; label?: string; options?: Array<unknown>; min?: number; max?: number; step?: number; showIf?: (params: Record<string, unknown>) => boolean };
type Registry = Record<string, Spec>;
type UiTree = { kind: 'group'; negate: boolean; joiner: string; children: UiTree[] } |
  { kind: 'leaf'; type: string; negate: boolean; joiner: string; params: Record<string, unknown> };
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const own = (x: object, key: string) => Object.prototype.hasOwnProperty.call(x, key);
const valueOf = (option: unknown) => object(option) && own(option, 'value') ? option.value : option;
const labelOf = (option: unknown) => object(option) && own(option, 'label') ? String(option.label) : String(valueOf(option));
const noSignal = () => { const error = Error('择日计算已停止。'); error.name = 'AbortError'; return error; };
const bounded = (value: unknown): string => {
  const text = JSON.stringify(value);
  if (encodedToolContentLength(text) > 7800) throw Error('择日结果过长，请缩小日期范围或简化条件。');
  return text;
};

function compileInput(input: unknown, registry: Registry, compile: (tree: UiTree) => unknown,
  audit: (tree: UiTree, registry: Registry) => string[]): unknown {
  if (!object(input) || JSON.stringify(input).length > 5000) throw Error('择日条件树无效或过长。');
  let count = 0;
  function walk(node: unknown, joiner: string, depth: number): UiTree {
    if (!object(node) || ++count > 24 || depth > 8 || (node.negate !== undefined && typeof node.negate !== 'boolean'))
      throw Error('择日条件树无效、过深或条件过多。');
    if (own(node, 'conditions')) {
      if (Object.keys(node).some(key => !['op', 'conditions', 'negate'].includes(key)) ||
          !Array.isArray(node.conditions) || !node.conditions.length || node.conditions.length > 24 ||
          (node.op !== undefined && (typeof node.op !== 'string' || !['all', 'any', 'xor'].includes(node.op)))) throw Error('择日条件分组无效。');
      const op = typeof node.op === 'string' ? node.op : 'all';
      return { kind: 'group', negate: node.negate === true, joiner, children: node.conditions.map(child => walk(child, op, depth + 1)) };
    }
    if (Object.keys(node).some(key => !['type', 'params', 'negate'].includes(key)) || typeof node.type !== 'string' || !own(registry, node.type) ||
        (node.params !== undefined && !object(node.params))) throw Error('未知或无效的择日条件类。');
    const spec = registry[node.type], fields = spec.fields || [], given = (node.params || {}) as Record<string, unknown>;
    if (Object.keys(given).length > 20 || Object.keys(given).some(key => !fields.some(field => field.key === key)))
      throw Error('择日条件包含不支持的参数。');
    const defaults = JSON.parse(JSON.stringify(spec.defaults || {})) as Record<string, unknown>;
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
  try { return compile(root); } catch (error) { throw Error(`择日条件无效：${error instanceof Error ? error.message : '无法编译'}`); }
}

function directory(call: Extract<ReadOnlyToolCall, { name: 'list_zeri_conditions' }>, registry: Registry): ReadOnlyToolData {
  const { school, type, field, offset = 0, limit = 30 } = call.args;
  if (school !== 'huangli' || (type !== undefined && !/^[a-z][a-z0-9_]{0,39}$/.test(type)) ||
      (field !== undefined && (!type || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(field))) ||
      (!field && (call.args.offset !== undefined || call.args.limit !== undefined)) ||
      !Number.isInteger(offset) || offset < 0 || offset > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 50)
    throw Error('黄历条件查询参数无效。');
  const common = { school, label: '黄历择日', granularity: 'day', maxSpanDays: 1830 };
  if (!type) return { tool: call.name, label: '黄历择日条件目录', content: bounded({ ...common,
    types: Object.entries(registry).map(([key, spec]) => ({ type: key, label: spec.label || key, category: spec.category || '' })) }) };
  if (!own(registry, type)) throw Error('黄历没有该条件类，请先查询条件目录。');
  const spec = registry[type];
  if (!field) return { tool: call.name, label: '黄历择日条件字段', content: bounded({ ...common, type,
    label: spec.label || type, defaults: spec.defaults || {}, fields: (spec.fields || []).map(item => ({ key: item.key,
      kind: item.kind, label: item.label || item.key, ...(Array.isArray(item.options) ? { optionCount: item.options.length } : {}),
      ...(Number.isFinite(item.min) ? { min: item.min } : {}), ...(Number.isFinite(item.max) ? { max: item.max } : {}),
      ...(typeof item.showIf === 'function' ? { conditional: true } : {}) })) }) };
  const specField = (spec.fields || []).find(item => item.key === field);
  if (!specField) throw Error('黄历条件没有该字段，请先查询条件字段。');
  const options = Array.isArray(specField.options) ? specField.options : [];
  const page: Array<{ value: unknown; label: string }> = [];
  const payload = () => ({ ...common, type, field, total: options.length, offset,
    nextOffset: offset + page.length < options.length ? offset + page.length : null, options: page });
  for (const option of options.slice(offset, offset + limit)) {
    page.push({ value: valueOf(option), label: labelOf(option) });
    if (encodedToolContentLength(JSON.stringify(payload())) > 7800) { page.pop(); break; }
  }
  if (!page.length && offset < options.length) throw Error('条件取值超过发送预算。');
  return { tool: call.name, label: '黄历择日字段取值', content: bounded(payload()) };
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
function checkExplanation(node: any): void {
  if (!node || typeof node.pass !== 'boolean') throw Error('黄历条件未能完整计算。');
  if (typeof node.actual === 'string' && node.actual.startsWith('求值异常:')) throw Error('黄历条件求值失败，请调整条件后重试。');
  if (node.kind === 'group') {
    if (!Array.isArray(node.children) || !node.children.length) throw Error('黄历条件未能完整计算。');
    node.children.forEach(checkExplanation);
  }
}

/** Uses the same registry and scanner as the Huangli workspace; no records are modified. */
export async function readZeriToolData(calls: ReadOnlyToolCall[], signal?: AbortSignal): Promise<ReadOnlyToolData[]> {
  const wanted = calls.filter(call => call.name === 'list_zeri_conditions' || call.name === 'search_zeri' || call.name === 'explain_zeri');
  if (!wanted.length) return [];
  if (signal?.aborted) throw noSignal();
  const [conditions, scan, common] = await Promise.all([
    import('../platform/zeri/huangliZeriConditionTypes.js'), import('../platform/zeri/huangliZeriScanEngine.js'), import('../platform/zeri/conditionTypes.js'),
  ]);
  if (signal?.aborted) throw noSignal();
  const registry = conditions.HUANGLI_CONDITION_TYPES as Registry;
  const results: ReadOnlyToolData[] = [];
  for (const call of wanted) {
    if (signal?.aborted) throw noSignal();
    if (call.name === 'list_zeri_conditions') { results.push(directory(call, registry)); continue; }
    if (call.args.school !== 'huangli') throw Error('此工具目前仅支持黄历择日。');
    const tree = compileInput(call.args.conditions, registry, conditions.compileHuangliTree, common.auditTreeAgainstRegistry);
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
    if (!isPlaceDate(start) || !isPlaceDate(end) || !Number.isInteger(limit) || limit < 1 || limit > 50) throw Error('黄历择日参数无效。');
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
      const matched = output.intervals.some((entry: any) => entry.startOrd <= i && i <= entry.endOrd);
      if (matched !== explained.tree.pass) throw Error('黄历搜索与单日判读不一致，请重试。');
      if ((i - first + 1) % 32 === 0) await new Promise(resolve => setTimeout(resolve, 0));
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
