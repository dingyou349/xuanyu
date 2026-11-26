import { READ_ONLY_PLAN_TOOLS, type PlanDataSource } from './actionPlan';
import { createCelebrityReader, type CelebrityReader } from './celebrityReadTools';
import { HELP_TOOL_RUN_CHARS } from './helpToolSchema';
import { readPlaceToolData } from './placeReadTools';
import { isPublicReadToolName } from './publicReadToolSchema';
import { encodedToolContentLength, limitEncodedToolContent, prepareReadOnlyToolData,
  type ReadOnlyToolCall, type ReadOnlyToolData, type ReadOnlyToolName, type RecordToolData, type TaskToolData } from './readOnlyTools';
import { recordIdsFromDirectory } from './recordReadTools';
import { taskIdsFromDirectory } from './taskReadTools';
import { readXuanshiToolData } from './xuanshiReadTools';
import { readZeriToolData } from './zeriReadTools';
import { throwIfAborted } from '../platform/abort';

export const READ_ONLY_TOOL_SOURCE_CHANGED = '命盘、资料、模型或会话已变化，请关闭后重新开始。';

export interface ReadOnlyToolDisclosure { label: string; content: string; tool?: string }

export interface ReadOnlyToolPreviewOptions {
  source: PlanDataSource;
  contextBlocked: boolean;
  isCurrent: () => boolean;
  signal: AbortSignal;
  loadTaskData?: (calls: ReadOnlyToolCall[], approvedIds: string[]) => Promise<TaskToolData[]>;
  loadRecordData?: (calls: ReadOnlyToolCall[], approvedIds: string[], signal: AbortSignal) => Promise<RecordToolData[]>;
  loadMaterialData?: (calls: ReadOnlyToolCall[], previousChars: number) => Promise<ReadOnlyToolData[]>;
  materialBudgetChars?: number;
  getCelebrityReader?: () => CelebrityReader;
  approved?: readonly ReadOnlyToolDisclosure[];
  recordIds?: readonly string[];
  taskIds?: readonly string[];
}

export interface ReadOnlyToolPreview {
  data: ReadOnlyToolData[];
  recordIds: string[];
  taskIds: string[];
}

/** Read a validated batch for review. The caller advances approval state only when the user accepts this preview. */
export async function prepareReadOnlyToolPreview(calls: ReadOnlyToolCall[], options: ReadOnlyToolPreviewOptions): Promise<ReadOnlyToolPreview> {
  const { source, contextBlocked, isCurrent, signal, loadTaskData, loadRecordData, loadMaterialData, materialBudgetChars,
    getCelebrityReader, approved = [], recordIds = [], taskIds = [] } = options;
  const checkCurrent = () => {
    throwIfAborted(signal);
    if (!isCurrent()) throw Error(READ_ONLY_TOOL_SOURCE_CHANGED);
  };
  checkCurrent();
  if (contextBlocked && calls.some(call => call.name === 'get_current_context'))
    throw Error('所选技法仍在计算，请等待就绪后重新开始。');
  const recordDetail = calls.find(call => call.name === 'get_record_detail');
  if (recordDetail && !recordIds.includes(recordDetail.args.recordId))
    throw Error('请先批准包含该档案的目录，再读取详情。');
  const taskDetail = calls.find(call => call.name === 'get_task');
  if (taskDetail && !taskIds.includes(taskDetail.args.taskId))
    throw Error('请先批准包含该任务的目录，再读取详情。');

  const wantsFullMaterials = calls.some(call => call.name === 'read_enabled_materials');
  const searchCall = calls.find(call => call.name === 'search_materials');
  const previousFullMaterials = approved.some(item => item.tool === 'read_enabled_materials');
  const previousSearches = approved.filter(item => item.tool === 'search_materials');
  if (wantsFullMaterials && (searchCall || previousFullMaterials || previousSearches.length > 0) || searchCall && previousFullMaterials)
    throw Error('为遵守资料字符预算，整篇资料读取与检索不能在同一会话中重复或混用。');

  const hasTasks = calls.some(call => call.name === 'list_tasks' || call.name === 'get_task');
  if (hasTasks && !loadTaskData) throw Error('当前无法读取任务资料，请检查本机任务存储。');
  const taskData = hasTasks && loadTaskData ? await loadTaskData(calls, [...taskIds]) : [];
  checkCurrent();
  const hasRecords = calls.some(call => call.name === 'list_records' || call.name === 'get_record_detail');
  if (recordDetail && !loadRecordData) throw Error('当前无法读取档案详情。');
  const recordData = hasRecords && loadRecordData ? await loadRecordData(calls, [...recordIds], signal) : undefined;
  checkCurrent();
  if (searchCall && !loadMaterialData) throw Error('当前无法检索本机资料。');
  const previousMaterialChars = previousSearches.reduce((sum, item) => sum + encodedToolContentLength(item.content), 0);
  const materialData = searchCall && loadMaterialData ? await loadMaterialData(calls, previousMaterialChars) : [];
  checkCurrent();

  const placeData = await readPlaceToolData(calls);
  checkCurrent();
  const xuanshiData = await readXuanshiToolData(calls);
  checkCurrent();
  const zeriData = await readZeriToolData(calls, signal);
  checkCurrent();

  let celebrityData: ReadOnlyToolData[] = [];
  if (calls.some(call => call.name === 'search_celebrities' || call.name === 'list_celebrity_categories' || call.name === 'get_celebrity')) {
    const reader = getCelebrityReader?.() ?? createCelebrityReader();
    try { celebrityData = await reader.read(calls, signal); }
    finally { if (!getCelebrityReader) reader.close(); }
    checkCurrent();
  }

  if (searchCall) {
    const limit = Math.min(searchCall.args.maxChars ?? 3000, 8000,
      materialBudgetChars === undefined ? Infinity : Math.max(0, materialBudgetChars - previousMaterialChars));
    if (materialData.some(item => typeof item.content !== 'string') ||
        materialData.reduce((sum, item) => sum + encodedToolContentLength(item.content), 0) > limit)
      throw Error('资料检索结果超过字符预算，本轮未发送。');
  }

  const helpCalls = calls.filter(call => call.name === 'list_help' || call.name === 'get_help');
  let helpData: ReadOnlyToolData[] = [];
  if (helpCalls.length) {
    const usedHelpChars = approved.filter(item => item.tool === 'list_help' || item.tool === 'get_help')
      .reduce((sum, item) => sum + encodedToolContentLength(item.content), 0);
    const { readHelpToolData } = await import('./helpReadTools');
    checkCurrent();
    helpData = await readHelpToolData(helpCalls, HELP_TOOL_RUN_CHARS - usedHelpChars);
    checkCurrent();
  }

  const publicCalls = calls.filter(call => isPublicReadToolName(call.name));
  let publicData: ReadOnlyToolData[] = [];
  if (publicCalls.length) {
    const { readPublicToolData } = await import('./publicReadTools');
    checkCurrent();
    publicData = await readPublicToolData(publicCalls, signal);
    checkCurrent();
  }

  const nextRecordIds = recordData ? recordIdsFromDirectory(recordData) : [];
  const nextTaskIds = taskIdsFromDirectory(taskData);
  const data = prepareReadOnlyToolData(calls, source, taskData, recordData, materialData, placeData, xuanshiData, zeriData, celebrityData, helpData, publicData)
    .map(({ tool, label, content }) => ({ tool, label, content: tool === 'read_enabled_materials' && materialBudgetChars !== undefined
      ? limitEncodedToolContent(content, materialBudgetChars) : content }));
  return { data, recordIds: nextRecordIds, taskIds: nextTaskIds };
}

type ToolParameters = {
  type: 'object';
  additionalProperties: false;
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
};

const objectSchema = (properties: ToolParameters['properties'] = {}, required: string[] = []): ToolParameters =>
  ({ type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) });
const text = (maxLength: number, minLength = 0) => ({ type: 'string', minLength, maxLength });
const integer = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
const oneOf = (...values: string[]) => ({ type: 'string', enum: values });
const pattern = (expression: string) => ({ type: 'string', pattern: expression });
const array = (items: Record<string, unknown>, maxItems: number) => ({ type: 'array', items, maxItems });
const date = pattern('^\\d{4}-\\d{2}-\\d{2}$');
const directoryPage = { query: text(60), offset: integer(0, 100_000), limit: integer(1, 40) };
const contentPage = { offset: integer(0, 1_000_000), maxChars: integer(500, 6000) };
const school = oneOf('huangli');
const conditions = { type: 'object', description: '先查询条件与取值。叶节点为 {type,params,negate?}，分组为 {op:all|any|xor,conditions:[节点],negate?}。' };
const helpKey = pattern('^[A-Za-z][A-Za-z0-9_.-]{0,59}$');
const planDescription = (name: 'get_current_context' | 'read_enabled_materials') => READ_ONLY_PLAN_TOOLS.find(tool => tool.name === name)!.description;

export interface ReadOnlyToolDefinition {
  name: ReadOnlyToolName;
  description: string;
  parameters: ToolParameters;
}

const catalog = {
  get_current_context: { description: planDescription('get_current_context'), parameters: objectSchema() },
  read_enabled_materials: { description: planDescription('read_enabled_materials'), parameters: objectSchema() },
  list_records: { description: '列出本机和当前账号的命盘、事盘摘要及标识。可按 nextOffset 翻页。', parameters: objectSchema({
    ...directoryPage, kind: oneOf('chart', 'case', 'all'),
  }) },
  get_record_detail: { description: '读取档案目录已返回的一条档案的基本信息、备注和技法批注。', parameters: objectSchema({
    recordId: { ...text(42, 42), description: '已批准 list_records 目录中的 local:UUID 或 cloud:UUID' },
  }, ['recordId']) },
  search_materials: { description: '搜索已启用的本机资料片段。整篇资料读取与检索互斥。', parameters: objectSchema({
    query: text(200, 1), limit: integer(1, 20), maxChars: integer(500, 8000), materialIds: array(text(80, 1), 20),
  }, ['query']) },
  resolve_place: { description: '在离线地点库查询地点及按日期估算的时区。有歧义时请用户确认。', parameters: objectSchema({
    query: text(80, 1), dateStr: date, limit: integer(1, 10),
  }, ['query']) },
  list_tasks: { description: '列出当前账号的目标任务和定时任务摘要。可按 nextOffset 翻页。', parameters: objectSchema({
    ...directoryPage, kind: oneOf('goal', 'scheduled', 'all'),
  }) },
  get_task: { description: '读取已批准任务目录中的一条任务详情和有限结果。', parameters: objectSchema({
    taskId: { ...pattern('^(goal|scheduled):[A-Za-z0-9_-]{1,128}$'), description: '已批准 list_tasks 目录中的完整标识' },
  }, ['taskId']) },
  search_xuanshi: { description: '检索随包玄史库的事件、人物、术数或故事。tradition 仅适用于事件，可按 nextOffset 翻页。', parameters: objectSchema({
    query: text(60, 1), kind: oneOf('events', 'figures', 'techniques', 'stories'), tradition: oneOf('zhengshi', 'yezai'),
    offset: integer(0, 100_000), limit: integer(1, 20),
  }, ['query']) },
  get_xuanshi_item: { description: '读取随包玄史库中的一条正文和出处。id 来自检索结果或由用户提供。', parameters: objectSchema({
    kind: oneOf('event', 'figure', 'technique', 'story', 'dynasty', 'term'), id: text(120, 1), maxChars: contentPage.maxChars,
  }, ['kind', 'id']) },
  list_zeri_conditions: { description: '列出黄历择日的条件类、字段或取值。查取值时才提供 type、field 和分页参数。', parameters: objectSchema({
    school, type: pattern('^[a-z][a-z0-9_]{0,39}$'), field: pattern('^[A-Za-z][A-Za-z0-9_]{0,39}$'),
    offset: integer(0, 10_000), limit: integer(1, 50),
  }, ['school']) },
  search_zeri: { description: '以日为单位搜索符合黄历择日条件的日期，区间最多 1830 天。', parameters: objectSchema({
    school, start: date, end: date, conditions, limit: integer(1, 50),
  }, ['school', 'start', 'end', 'conditions']) },
  explain_zeri: { description: '解释某一日的黄历择日条件结果。', parameters: objectSchema({
    school, at: date, conditions,
  }, ['school', 'at', 'conditions']) },
  list_techniques: { description: '查询可挂载的问策技法目录。可按来源、分组和关键词筛选，并按 nextOffset 翻页。', parameters: objectSchema({
    source: oneOf('record', 'natal', 'timepoint'), group: oneOf('chart', 'case'), query: text(40), offset: contentPage.offset, limit: integer(1, 60),
  }) },
  get_lunar_month: { description: '查询整月农历、节气和朔望。默认时区 +08:00、经度 120e00。可按 nextOffset 继续读取。', parameters: objectSchema({
    month: pattern('^(?!0000)\\d{4}-(?:0[1-9]|1[0-2])$'), zone: pattern('^[+-]\\d{2}:[0-5]\\d$'), lon: text(12, 1), ...contentPage,
  }, ['month']) },
  get_reference: { description: '查八卦类象、十二串宫或八字规则。guasym 必须给 yao（初爻在前的六位 0/1）。cuangong12 可给一字干支 char。', parameters: objectSchema({
    table: oneOf('guasym', 'cuangong12', 'pithy'), yao: pattern('^[01]{6}$'), char: pattern('^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]$'), ...contentPage,
  }, ['table']) },
  browse_xuanshi: { description: '浏览随包玄史库。facets 可按 tradition，timeline 按 macro，microchronology 按 history/omen/decade，daily 按 date，map 按 period，persons 按 minWeight。', parameters: objectSchema({
    view: oneOf('summary', 'dynasties', 'terms', 'facets', 'timeline', 'decade_omens', 'microchronology', 'daily', 'map', 'persons'),
    tradition: oneOf('zhengshi', 'yezai'), macro: text(30), history: text(30), omen: text(30), decade: integer(-3000, 3000), date,
    period: text(12, 1), limit: integer(1, 200), minWeight: integer(1, 50), ...contentPage,
  }, ['view']) },
  list_help: { description: '沿随包操作手册的标题关键词查目录，返回手册键和分页标识。', parameters: objectSchema(directoryPage) },
  get_help: { description: '按手册键读取本机操作手册，可按章节键筛选，并按 nextOffset 继续读取。', parameters: objectSchema({
    tab: helpKey, chapter: helpKey, offset: directoryPage.offset, maxChars: contentPage.maxChars,
  }, ['tab']) },
  search_celebrities: { description: '检索随包名人库，可按出生资料、Rodden 评级和分类筛选。引用时保留来源和时辰已知状态。', parameters: objectSchema({
    query: text(60, 1), scope: oneOf('any', 'name', 'bio'), gender: oneOf('male', 'female'), birthYear: integer(-3000, 2100),
    birthYearFrom: integer(-3000, 2100), birthYearTo: integer(-3000, 2100), rodden: array(oneOf('AA', 'A', 'B', 'C', 'DD', 'X', 'XX'), 7),
    sun: text(12, 1), moon: text(12, 1), asc: text(12, 1), categories: array(text(120, 1), 6), category: text(60, 1),
    hasTime: { type: 'boolean' }, sort: oneOf('relevance', 'name', 'birth_asc', 'birth_desc'), offset: directoryPage.offset, limit: integer(1, 50),
  }) },
  list_celebrity_categories: { description: '查询随包名人库分类及人数。', parameters: objectSchema({
    query: text(60, 1), limit: integer(1, 100),
  }) },
  get_celebrity: { description: '读取随包名人库的一条资料。指定 id 或 name 其中之一。保留出处、Rodden 评级和出生时辰状态。', parameters: objectSchema({
    id: pattern('^adb-\\d{1,15}$'), name: text(80, 1), maxChars: integer(200, 6000),
  }) },
} satisfies Record<ReadOnlyToolName, Omit<ReadOnlyToolDefinition, 'name'>>;

export const readOnlyToolDefinitions: readonly ReadOnlyToolDefinition[] = (Object.keys(catalog) as ReadOnlyToolName[])
  .map(name => ({ name, ...catalog[name] }));
