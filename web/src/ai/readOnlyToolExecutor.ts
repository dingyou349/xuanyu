import { READ_ONLY_PLAN_TOOLS, type PlanDataSource } from './actionPlan';
import { createCelebrityReader, type CelebrityReader } from './celebrityReadTools';
import { CLASSICS_LIST_LIMIT_MAX, CLASSICS_READ_CHARS_MAX, CLASSICS_SEARCH_ALSO_MAX, CLASSICS_SEARCH_LIMIT_MAX, CLASSICS_SEARCH_PER_BOOK_MAX, isDianjiToolName, type DianjiToolCall } from './dianjiSchema';
import { DIANJI_ERAS } from '../dianji/dianjiText';
import { HELP_TOOL_RUN_CHARS } from './helpToolSchema';
import { readPlaceToolData } from './placeReadTools';
import { isPublicReadToolName } from './publicReadToolSchema';
import { ELECTION_AYANAMSA_KEYS, encodedToolContentLength, limitEncodedToolContent, prepareReadOnlyToolData,
  type ReadOnlyToolCall, type ReadOnlyToolData, type ReadOnlyToolName, type RecordToolData, type TaskToolData } from './readOnlyTools';
import { recordIdsFromDirectory } from './recordReadTools';
import { taskIdsFromDirectory } from './taskReadTools';
import { arraySchema, enumSchema, intSchema, objectSchema, patternSchema, textSchema, type ToolParameters } from './readOnlyToolHelpers';
import { readXuanshiToolData } from './xuanshiReadTools';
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
  const zeriCalls = calls.filter(
    call => call.name === 'list_election_conditions' || call.name === 'search_election' || call.name === 'explain_election' || call.name === 'list_zeri_conditions' || call.name === 'search_zeri' || call.name === 'explain_zeri',
  );
  let zeriData: ReadOnlyToolData[] = [];
  if (zeriCalls.length) {
    const { readZeriToolData } = await import('./zeriReadTools');
    checkCurrent();
    zeriData = await readZeriToolData(zeriCalls, signal);
    checkCurrent();
  }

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

  const dianjiCalls = calls.filter((call): call is DianjiToolCall => isDianjiToolName(call.name));
  let dianjiData: ReadOnlyToolData[] = [];
  if (dianjiCalls.length) {
    const { readDianjiToolData } = await import('./dianjiReadTools');
    checkCurrent();
    dianjiData = await readDianjiToolData(dianjiCalls, signal);
    checkCurrent();
  }

  const nextRecordIds = recordData ? recordIdsFromDirectory(recordData) : [];
  const nextTaskIds = taskIdsFromDirectory(taskData);
  const data = prepareReadOnlyToolData(calls, source, taskData, recordData, materialData, placeData, xuanshiData, zeriData, celebrityData, helpData, publicData, dianjiData)
    .map(({ tool, label, content }) => ({ tool, label, content: tool === 'read_enabled_materials' && materialBudgetChars !== undefined
      ? limitEncodedToolContent(content, materialBudgetChars) : content }));
  return { data, recordIds: nextRecordIds, taskIds: nextTaskIds };
}

const date = patternSchema('^\\d{4}-\\d{2}-\\d{2}$');
const directoryPage = { query: textSchema(60), offset: intSchema(0, 100_000), limit: intSchema(1, 40) };
const contentPage = { offset: intSchema(0, 1_000_000), maxChars: intSchema(500, 6000) };
const school = enumSchema('huangli');
const conditions = { type: 'object', description: '先查询条件与取值。叶节点为 {type,params,negate?}，分组为 {op:all|any|xor,conditions:[节点],negate?}。' };
const helpKey = patternSchema('^[A-Za-z][A-Za-z0-9_.-]{0,59}$');
const planDescription = (name: 'get_current_context' | 'read_enabled_materials') => READ_ONLY_PLAN_TOOLS.find(tool => tool.name === name)!.description;

export interface ReadOnlyToolDefinition {
  name: ReadOnlyToolName;
  description: string;
  parameters: ToolParameters;
}

const electionSettings = {
  conditions, place: textSchema(80, 1),
  gpsLat: { type: 'number', minimum: -90, maximum: 90 },
  gpsLon: { type: 'number', minimum: -180, maximum: 180 },
  zone: patternSchema('^[+-]\\d{2}:\\d{2}$'), hsys: intSchema(0, 30), zodiacal: intSchema(0, 1),
  siderealAyanamsa: enumSchema(...ELECTION_AYANAMSA_KEYS),
};
const catalog = {
  get_current_context: { description: planDescription('get_current_context'), parameters: objectSchema() },
  read_enabled_materials: { description: planDescription('read_enabled_materials'), parameters: objectSchema() },
  list_records: { description: '列出本机和当前账号的命盘、事盘摘要及标识。可按 outcome 筛选事盘回访状态，可按 nextOffset 翻页。', parameters: objectSchema({
    ...directoryPage, kind: enumSchema('chart', 'case', 'all'), outcome: enumSchema('pending', 'hit', 'partial', 'miss', 'undecidable'),
  }) },
  get_record_detail: { description: '读取档案目录已返回的一条档案的基本信息、备注和技法批注。', parameters: objectSchema({
    recordId: { ...textSchema(42, 42), description: '已批准 list_records 目录中的 local:UUID 或 cloud:UUID' },
  }, ['recordId']) },
  search_materials: { description: '搜索已启用的本机资料片段。整篇资料读取与检索互斥。', parameters: objectSchema({
    query: textSchema(200, 1), limit: intSchema(1, 20), maxChars: intSchema(500, 8000), materialIds: arraySchema(textSchema(80, 1), 20),
  }, ['query']) },
  resolve_place: { description: '在离线地点库查询地点及按日期估算的时区。有歧义时请用户确认。', parameters: objectSchema({
    query: textSchema(80, 1), dateStr: date, limit: intSchema(1, 10),
  }, ['query']) },
  list_tasks: { description: '列出当前账号的目标任务和定时任务摘要。可按 nextOffset 翻页。', parameters: objectSchema({
    ...directoryPage, kind: enumSchema('goal', 'scheduled', 'all'),
  }) },
  get_task: { description: '读取已批准任务目录中的一条任务详情和有限结果。', parameters: objectSchema({
    taskId: { ...patternSchema('^(goal|scheduled):[A-Za-z0-9_-]{1,128}$'), description: '已批准 list_tasks 目录中的完整标识' },
  }, ['taskId']) },
  search_xuanshi: { description: '检索随包玄史库的事件、人物、术数或故事。tradition 仅适用于事件，可按 nextOffset 翻页。', parameters: objectSchema({
    query: textSchema(60, 1), kind: enumSchema('events', 'figures', 'techniques', 'stories'), tradition: enumSchema('zhengshi', 'yezai'),
    offset: intSchema(0, 100_000), limit: intSchema(1, 20),
  }, ['query']) },
  get_xuanshi_item: { description: '读取随包玄史库中的一条正文和出处。id 来自检索结果或由用户提供。', parameters: objectSchema({
    kind: enumSchema('event', 'figure', 'technique', 'story', 'dynasty', 'term'), id: textSchema(120, 1), maxChars: contentPage.maxChars,
  }, ['kind', 'id']) },
  search_election: { description: '按天星择日征象规则在一段时间内搜索符合条件的区间，可分页。', parameters: objectSchema({
    ...electionSettings, start: textSchema(20, 1), end: textSchema(20, 1), limit: intSchema(1, 200), offset: intSchema(0, 100_000),
  }, ['start', 'end', 'conditions']) },
  explain_election: { description: '给出指定时刻的天星择日条件判读。', parameters: objectSchema({
    ...electionSettings, time: textSchema(20, 1),
  }, ['time', 'conditions']) },
  list_election_conditions: { description: '查询天星择日的条件类。默认简表，给 type 返回该类完整参数，fields=full 返回完整目录。', parameters: objectSchema({
    type: textSchema(40), fields: enumSchema('brief', 'full'),
  }) },
  list_zeri_conditions: { description: '列出黄历或奇门择日的条件类。默认返回简表，指定 type 返回该条件及取值。可通过 field 分页读取单个字段的取值。', parameters: objectSchema({
    school: enumSchema('huangli', 'qimen'), type: patternSchema('^[a-z][a-z0-9_]{0,39}$'), fields: enumSchema('brief', 'full'), field: patternSchema('^[A-Za-z][A-Za-z0-9_]{0,39}$'),
    offset: intSchema(0, 10_000), limit: intSchema(1, 50),
  }, ['school']) },
  search_zeri: { description: '以日为单位搜索符合黄历择日条件的日期，区间最多 1830 天。', parameters: objectSchema({
    school, start: date, end: date, conditions, limit: intSchema(1, 50),
  }, ['school', 'start', 'end', 'conditions']) },
  explain_zeri: { description: '解释某一日的黄历择日条件结果。', parameters: objectSchema({
    school, at: date, conditions,
  }, ['school', 'at', 'conditions']) },
  list_techniques: { description: '查询可挂载的问策技法目录。可按来源、分组和关键词筛选，并按 nextOffset 翻页。', parameters: objectSchema({
    source: enumSchema('record', 'natal', 'timepoint'), group: enumSchema('chart', 'case'), query: textSchema(40), offset: contentPage.offset, limit: intSchema(1, 60),
  }) },
  get_lunar_month: { description: '查询整月农历、节气和朔望。默认时区 +08:00、经度 120e00。可按 nextOffset 继续读取。', parameters: objectSchema({
    month: patternSchema('^(?!0000)\\d{4}-(?:0[1-9]|1[0-2])$'), zone: patternSchema('^[+-]\\d{2}:[0-5]\\d$'), lon: textSchema(12, 1), ...contentPage,
  }, ['month']) },
  get_reference: { description: '查八卦类象、十二串宫或八字规则。guasym 必须给 yao（初爻在前的六位 0/1）。cuangong12 可给一字干支 char。', parameters: objectSchema({
    table: enumSchema('guasym', 'cuangong12', 'pithy'), yao: patternSchema('^[01]{6}$'), char: patternSchema('^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]$'), ...contentPage,
  }, ['table']) },
  browse_xuanshi: { description: '浏览随包玄史库。facets 可按 tradition，timeline 按 macro，microchronology 按 history/omen/decade，daily 按 date，map 按 period，persons 按 minWeight。', parameters: objectSchema({
    view: enumSchema('summary', 'dynasties', 'terms', 'facets', 'timeline', 'decade_omens', 'microchronology', 'daily', 'map', 'persons'),
    tradition: enumSchema('zhengshi', 'yezai'), macro: textSchema(30), history: textSchema(30), omen: textSchema(30), decade: intSchema(-3000, 3000), date,
    period: textSchema(12, 1), limit: intSchema(1, 200), minWeight: intSchema(1, 50), ...contentPage,
  }, ['view']) },
  list_help: { description: '沿随包操作手册的标题关键词查目录，返回手册键和分页标识。', parameters: objectSchema(directoryPage) },
  get_help: { description: '按手册键读取本机操作手册，可按章节键筛选，并按 nextOffset 继续读取。', parameters: objectSchema({
    tab: helpKey, chapter: helpKey, offset: directoryPage.offset, maxChars: contentPage.maxChars,
  }, ['tab']) },
  search_celebrities: { description: '检索随包名人库，可按出生资料、Rodden 评级和分类筛选。引用时保留来源和时辰已知状态。', parameters: objectSchema({
    query: textSchema(60, 1), scope: enumSchema('any', 'name', 'bio'), gender: enumSchema('male', 'female'), birthYear: intSchema(-3000, 2100),
    birthYearFrom: intSchema(-3000, 2100), birthYearTo: intSchema(-3000, 2100), rodden: arraySchema(enumSchema('AA', 'A', 'B', 'C', 'DD', 'X', 'XX'), 7),
    sun: textSchema(12, 1), moon: textSchema(12, 1), asc: textSchema(12, 1), categories: arraySchema(textSchema(120, 1), 6), category: textSchema(60, 1),
    hasTime: { type: 'boolean' }, sort: enumSchema('relevance', 'name', 'birth_asc', 'birth_desc'), offset: directoryPage.offset, limit: intSchema(1, 50),
  }) },
  list_celebrity_categories: { description: '查询随包名人库分类及人数。', parameters: objectSchema({
    query: textSchema(60, 1), limit: intSchema(1, 100),
  }) },
  get_celebrity: { description: '读取随包名人库的一条资料。指定 id 或 name 其中之一。保留出处、Rodden 评级和出生时辰状态。', parameters: objectSchema({
    id: patternSchema('^adb-\\d{1,15}$'), name: textSchema(80, 1), maxChars: intSchema(200, 6000),
  }) },
  list_classics: { description: '列出「典籍」公版玄学古籍书库：view=books 查书目（可按门类、书名或作者繁简检索），categories 查 22 门类，marks 查用户摘句；给 bookId 返回单书来历、版本、句读状态与卷目。', parameters: objectSchema({
    view: enumSchema('books', 'categories', 'marks'), bookId: textSchema(80, 1), category: textSchema(24), query: textSchema(40),
    limit: intSchema(1, CLASSICS_LIST_LIMIT_MAX), offset: directoryPage.offset,
  }) },
  search_classics: { description: '在「典籍」古籍书库正文中繁简互通检索词句，支持同段共现词 also（至多 4 个），返回书、卷、段号、篇名、叶码、是否在小注中及分面统计。', parameters: objectSchema({
    query: textSchema(40, 1), also: arraySchema(textSchema(40, 1), CLASSICS_SEARCH_ALSO_MAX), category: textSchema(24), eras: arraySchema(enumSchema(...DIANJI_ERAS), 7), bookId: textSchema(80, 1),
    bodyOnly: { type: 'boolean' }, sort: enumSchema('relevance', 'era', 'book'),
    limit: intSchema(1, CLASSICS_SEARCH_LIMIT_MAX), perBook: intSchema(1, CLASSICS_SEARCH_PER_BOOK_MAX),
  }, ['query']) },
  read_classic: { description: '读取「典籍」中指定书与卷的正文（layer=reading 阅读层或 base 底本层），按段编号分页并附带来源许可出处 citation。', parameters: objectSchema({
    bookId: textSchema(80, 1), chapter: intSchema(0, 5000), paragraph: intSchema(0, 100_000),
    layer: enumSchema('reading', 'base'), maxChars: intSchema(200, CLASSICS_READ_CHARS_MAX),
  }, ['bookId']) },
} satisfies Record<ReadOnlyToolName, Omit<ReadOnlyToolDefinition, 'name'>>;

export const readOnlyToolDefinitions: readonly ReadOnlyToolDefinition[] = (Object.keys(catalog) as ReadOnlyToolName[])
  .map(name => ({ name, ...catalog[name] }));
