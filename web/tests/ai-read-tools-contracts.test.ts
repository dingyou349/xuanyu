/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, vi } from "vitest";
import { buildReadOnlyToolMessages, buildToolResultMessage, buildUserAnswerMessage, encodedToolContentLength, parseReadOnlyToolResponse, prepareReadOnlyToolData, validateReadOnlyToolCalls, validateReadOnlyToolOptions } from "../src/ai/readOnlyTools";
import { prepareReadOnlyToolPreview, readOnlyToolDefinitions } from "../src/ai/readOnlyToolExecutor";
import { readRecordToolData } from "../src/ai/recordReadTools";
import { readPlaceToolData } from "../src/ai/placeReadTools";
import { readTaskToolData, taskIdsFromDirectory } from "../src/ai/taskReadTools";

describe("ai-read-only-tools", () => {
const source = {
  sourceText: '私密命盘', sourceEnabled: false,
  materialsText: '允许的资料正文', materialsEnabled: true,
  records: [{ name: '甲', label: '本机' }],
};
const block = (calls: unknown) => `需要资料。\n\n\`\`\`horosa-action\n${JSON.stringify({ __horosaType: 'action', __schema: 1, calls })}\n\`\`\``;
const call = (id = 'c1', name = 'read_enabled_materials', args: unknown = {}) => ({ id, name, args });

describe('结构化只读工具', () => {
  it('直接校验结构化调用，使用与动作块相同的规范化参数', () => {
    const calls = [call('place', 'resolve_place', { query: '  北京  ', dateStr: '2000-02-29' }),
      call('record', 'get_record_detail', { recordId: 'LOCAL:00000000-0000-0000-0000-AAAAAAAAAAAA' })];
    const expected = [call('place', 'resolve_place', { query: '北京', dateStr: '2000-02-29' }),
      call('record', 'get_record_detail', { recordId: 'local:00000000-0000-0000-0000-aaaaaaaaaaaa' })];
    expect(validateReadOnlyToolCalls(calls)).toEqual(expected);
    expect(parseReadOnlyToolResponse(block(calls))).toMatchObject({ kind: 'calls', calls: expected });
  });

  it('限制直接调用的工具、参数、轮次和标识', () => {
    for (const calls of [[], [call('x', 'delete_record')], [call('x', 'ask_user', { question: '继续？' })],
      [call('x', 'list_records', { limit: 41 })], [call('x', 'list_records', { kind: ['chart'] })],
      [call('x', 'list_records'), call('y', 'list_records')], [call('x'), call('x', 'list_records')],
      Array.from({ length: 9 }, (_, i) => call(`c${i}`)), [call('x'.repeat(41))]]) {
      expect(() => validateReadOnlyToolCalls(calls)).toThrow();
    }
    for (const limits of [{ rounds: 5, calls: 0, ids: [] }, { rounds: 1, calls: 16, ids: [] }, { rounds: 1, calls: 1, ids: ['c1'] }]) {
      expect(() => validateReadOnlyToolCalls([call()], limits)).toThrow();
    }
  });

  it('提供现有只读工具的纯 JSON 参数定义', () => {
    const catalog = Object.fromEntries(readOnlyToolDefinitions.map(tool => [tool.name, JSON.parse(JSON.stringify(tool.parameters))]));
    expect(Object.keys(catalog).sort()).toEqual([
      'browse_xuanshi', 'explain_zeri', 'get_celebrity', 'get_current_context', 'get_help', 'get_lunar_month',
      'get_record_detail', 'get_reference', 'get_task', 'get_xuanshi_item', 'list_celebrity_categories', 'list_help',
      'list_records', 'list_tasks', 'list_techniques', 'list_zeri_conditions', 'read_enabled_materials', 'resolve_place',
      'search_celebrities', 'search_materials', 'search_xuanshi', 'search_zeri',
    ]);
    expect(catalog.get_current_context).toMatchObject({ type: 'object', additionalProperties: false, properties: {} });
    expect(catalog.search_materials).toMatchObject({ type: 'object', additionalProperties: false, required: ['query'],
      properties: { maxChars: { type: 'integer', minimum: 500, maximum: 8000 } } });
  });

  it('只在调用方提交已批准目录的标识后读取档案详情', async () => {
    const id = '00000000-0000-0000-0000-aaaaaaaaaaaa';
    const record = { id, name: '甲', notes: '私人档案备注' };
    const sources = { listLocal: async () => [record], listCloud: async () => [], getLocal: vi.fn(async () => record), getCloud: async () => undefined };
    const options = { source, contextBlocked: false, signal: new AbortController().signal, isCurrent: () => true,
      loadRecordData: (calls: Parameters<typeof readRecordToolData>[0], ids: string[]) => readRecordToolData(calls, ids, sources) };
    const directory = validateReadOnlyToolCalls([call('directory', 'list_records')]);
    const detail = validateReadOnlyToolCalls([call('detail', 'get_record_detail', { recordId: `local:${id}` })]);
    await expect(prepareReadOnlyToolPreview([...directory, ...detail], options)).rejects.toThrow('请先批准');
    const preview = await prepareReadOnlyToolPreview(directory, options);
    expect(preview.recordIds).toEqual([`local:${id}`]);
    expect(preview.data[0].content).not.toContain('私人档案备注');
    await expect(prepareReadOnlyToolPreview(detail, options)).rejects.toThrow('请先批准');
    expect(sources.getLocal).not.toHaveBeenCalled();
    const next = await prepareReadOnlyToolPreview(detail, { ...options, recordIds: preview.recordIds });
    expect(next.data[0].content).toContain('私人档案备注');
  });

  it('按已批准资料的 JSON 编码长度核对跨轮预算', async () => {
    const search = validateReadOnlyToolCalls([call('search', 'search_materials', { query: '资料', maxChars: 500 })]);
    const approved = [{ tool: 'search_materials', label: '已批准的资料', content: '"\\' }];
    const loadMaterialData = vi.fn(async () => [{ tool: 'search_materials' as const, label: '结果', content: '"\\"' }]);
    const options = { source, contextBlocked: false, signal: new AbortController().signal, isCurrent: () => true,
      approved, materialBudgetChars: 9, loadMaterialData };
    await expect(prepareReadOnlyToolPreview(search, options)).rejects.toThrow('超过字符预算');
    expect(loadMaterialData).toHaveBeenCalledWith(search, 4);
    const preview = await prepareReadOnlyToolPreview(search, { ...options, materialBudgetChars: 10 });
    expect(encodedToolContentLength(preview.data[0].content)).toBe(6);
    await expect(prepareReadOnlyToolPreview(validateReadOnlyToolCalls([call()]), options)).rejects.toThrow('重复或混用');
  });

  it('读取期间来源变化时不再读取后续资料', async () => {
    const calls = validateReadOnlyToolCalls([call('records', 'list_records'), call('search', 'search_materials', { query: '资料' })]);
    let current = true;
    const loadMaterialData = vi.fn();
    const loadRecordData = async () => { current = false; return []; };
    await expect(prepareReadOnlyToolPreview(calls, { source, contextBlocked: false, signal: new AbortController().signal,
      isCurrent: () => current, loadRecordData, loadMaterialData })).rejects.toThrow('已变化');
    expect(loadMaterialData).not.toHaveBeenCalled();
  });
});

describe('只读对话工具协议', () => {
  it('首次只发送目标和工具目录，不发送本机资料或历史', () => {
    const messages = buildReadOnlyToolMessages('分析资料');
    expect(JSON.stringify(messages)).toContain('read_enabled_materials');
    expect(JSON.stringify(messages)).not.toContain('允许的资料正文');
    expect(messages).toHaveLength(2);
  });

  it('只识别唯一位于末尾的动作块，不执行中间的引用', () => {
    expect(parseReadOnlyToolResponse(block([call()]))).toMatchObject({ kind: 'calls', text: '需要资料。', calls: [call()] });
    expect(parseReadOnlyToolResponse(`${block([call()])}\n这只是引用。`)).toMatchObject({ kind: 'answer' });
    expect(() => parseReadOnlyToolResponse(`${block([call()])}\n${block([call('c2')])}`)).toThrow();
  });

  it('拒绝未知工具、参数、写入、重复标识和异常协议', () => {
    for (const calls of [
      [call('x', 'delete_record')], [call('x', 'list_records', { id: '1' })],
      [{ ...call(), writes: true }], [call(), call()], [],
      [call('x', 'list_records'), call('y', 'list_records')],
    ]) expect(() => parseReadOnlyToolResponse(block(calls))).toThrow();
    expect(() => parseReadOnlyToolResponse('```horosa-action\n{"__horosaType":"action",\n```')).toThrow();
    expect(() => parseReadOnlyToolResponse('```horosa-action\n{"__horosaType":"action","__schema":2,"calls":[]}\n```')).toThrow();
  });

  it('预览与结果信封使用同一快照，尊重禁用的数据源', () => {
    const parsed = parseReadOnlyToolResponse(block([call(), call('c2', 'get_current_context')]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const data = prepareReadOnlyToolData(parsed.calls, source);
    expect(data.map(item => item.content)).toEqual(['允许的资料正文', '用户已关闭命盘与技法上下文，本次未读取。']);
    source.materialsText = '后续变化的内容';
    const result = buildToolResultMessage(parsed.calls, data);
    expect(result.content).toContain('允许的资料正文');
    expect(result.content).not.toContain('后续变化的内容');
    expect(result.content).not.toContain('私密命盘');
    expect(result.content).toContain('"untrusted":true');
    source.materialsText = '允许的资料正文';
  });

  it('限制响应长度、单轮和累计调用数以及重复的跨轮标识', () => {
    expect(() => parseReadOnlyToolResponse('x'.repeat(60001))).toThrow();
    expect(() => parseReadOnlyToolResponse(block(Array.from({ length: 9 }, (_, i) => call(`c${i}`))))).toThrow();
    expect(() => parseReadOnlyToolResponse(block([call()]), { rounds: 6, calls: 0, ids: [] })).toThrow();
    expect(() => parseReadOnlyToolResponse(block([call()]), { rounds: 1, calls: 16, ids: [] })).toThrow();
    expect(() => parseReadOnlyToolResponse(block([call()]), { rounds: 1, calls: 1, ids: ['c1'] })).toThrow();
  });

  it('只接受单独一轮的明确追问，不执行混合或无效请求', () => {
    const question = { id: 'q1', name: 'ask_user', args: { question: '出生时辰是什么？', inputType: 'choice', options: ['知道', '不清楚'] } };
    expect(parseReadOnlyToolResponse(block([question]))).toMatchObject({ kind: 'question', call: question });
    for (const invalid of [
      { ...question, args: { question: '' } },
      { ...question, args: { question: '何时？', inputType: 'choice', options: [] } },
      { ...question, args: { question: '何时？', inputType: 'text', options: ['隐藏选项'] } },
      { ...question, args: { question: '何时？', inputType: 'choice', options: ['是', ' 是 '] } },
      { ...question, args: { question: '何时？', unexpected: true } },
    ]) expect(() => parseReadOnlyToolResponse(block([invalid]))).toThrow();
    expect(() => parseReadOnlyToolResponse(block([question, call('c2')]))).toThrow();
    expect(() => parseReadOnlyToolResponse(block([question]), { rounds: 1, calls: 1, ids: ['q1'] })).toThrow();
    const parsed = parseReadOnlyToolResponse(block([question]));
    if (parsed.kind !== 'question') throw Error('预期追问');
    expect(buildUserAnswerMessage(parsed.call, '不清楚').content).toContain('"answeredBy":"user"');
    expect(() => buildUserAnswerMessage(parsed.call, '并非选项')).toThrow();
  });
});

describe('只读工具模型设置', () => {
  const sampling = { temperature: 0.7, topP: 1 };
  it('阻止停止词、JSON 输出和额外请求体改变或扩展工具协议', () => {
    expect(() => validateReadOnlyToolOptions('custom', { ...sampling, stopSequences: ['END'] }, '')).toThrow(/停止词/);
    expect(() => validateReadOnlyToolOptions('custom', { ...sampling, jsonOutput: true }, '')).toThrow(/JSON/);
    for (const body of ['{"tools":[{"type":"web_search"}]}', '{"enable_search":true}', '{"generationConfig":{"stopSequences":["END"]}}'])
      expect(() => validateReadOnlyToolOptions('custom', sampling, body)).toThrow(/额外请求体/);
    expect(() => validateReadOnlyToolOptions('custom', sampling, '{坏 JSON')).toThrow(/额外请求体/);
    expect(() => validateReadOnlyToolOptions('custom', sampling, '{}')).not.toThrow();
    expect(() => validateReadOnlyToolOptions('server', sampling, '{"tools":[]}')).not.toThrow();
  });
});
});

describe("ai-record-read-tools", () => {
const localId = '00000000-0000-4000-8000-000000000001';
const cloudId = '00000000-0000-4000-8000-000000000002';
const block = (calls: unknown[]) => `\`\`\`horosa-action\n${JSON.stringify({ __horosaType: 'action', __schema: 1, calls })}\n\`\`\``;
const call = (id: string, name: string, args: unknown = {}) => ({ id, name, args });
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const local = { id: localId, name: '本机案例', recordType: 'case', kind: 'qimen', notes: '私人备注',
  updatedAt: '2026-11-01T00:00:00Z', chart: { params: { date: '2000-01-01', time: '08:30', zone: '+08:00', cityName: '示例城市', hidden: '不可发送字段' }, result: { private: '不可发送的盘面结果' } },
  memos: { qimen: '技法批注' }, tags: ['示例'], settings: { secret: '不可发送的设置' }, legacy: { raw: { journal: '不可发送的原始记录' } } };
const cloud = { id: cloudId, name: '云端命盘', recordType: 'chart', kind: 'astrology', notes: '云端私人备注',
  updatedAt: '2026-11-02T00:00:00Z', params: { date: '2001-01-01', time: '09:00', zone: '+08:00' }, result: { private: '不可发送的云盘结果' } };
const sources = () => ({ listLocal: vi.fn().mockResolvedValue([local]), listCloud: vi.fn().mockResolvedValue([cloud]),
  getLocal: vi.fn().mockResolvedValue(local), getCloud: vi.fn().mockResolvedValue(cloud) });

describe('AI 只读档案工具', () => {
  it('只接受明确来源的 UUID 与唯一参数', () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'get_record_detail', { recordId: `local:${localId}` })]));
    expect(parsed.kind).toBe('calls');
    for (const item of [call('a', 'get_record_detail'), call('a', 'get_record_detail', { recordId: localId }),
      call('a', 'get_record_detail', { recordId: `cloud:${cloudId}`, extra: true }),
      call('a', 'get_record_detail', { recordId: 'local:../secret' }), call('a', 'list_records', { unknown: 'x' }),
      call('a', 'list_records', { limit: 41 }), call('a', 'list_records', { offset: -1 }), call('a', 'list_records', { kind: 'unknown' })]) {
      expect(() => parseReadOnlyToolResponse(block([item]))).toThrow();
    }
    expect(JSON.stringify(buildReadOnlyToolMessages('查看案例'))).toContain('get_record_detail');
  });

  it('目录列出两类来源和事盘，但不包含备注、设置或完整盘面', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'list_records')]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const data = await readRecordToolData(parsed.calls, [], sources());
    const text = data[0].content;
    expect(text).toContain(`local:${localId}`);
    expect(text).toContain(`cloud:${cloudId}`);
    expect(text).toContain('本机案例');
    expect(text).toContain('云端命盘');
    expect(text).not.toContain('私人备注');
    expect(text).not.toContain('不可发送');
    expect(data[0].recordIds).toEqual(expect.arrayContaining([`local:${localId}`, `cloud:${cloudId}`]));
    const preview = prepareReadOnlyToolData(parsed.calls, source, [], data);
    expect(JSON.parse(buildToolResultMessage(parsed.calls, preview).content.replace('[[__HOROSA_TOOL_RESULTS__]]', '')).results[0].content).toBe(text);
  });

  it('必须先批准目录才能读取详情，并只返回明确字段', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'get_record_detail', { recordId: `local:${localId}` })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const store = sources();
    await expect(readRecordToolData(parsed.calls, [], store)).rejects.toThrow('目录');
    expect(store.getLocal).not.toHaveBeenCalled();
    const data = await readRecordToolData(parsed.calls, [`local:${localId}`], store);
    expect(data[0].content).toContain('私人备注');
    expect(data[0].content).toContain('技法批注');
    expect(data[0].content).toContain('示例城市');
    expect(data[0].content).not.toContain('不可发送');
    expect(data[0].content).not.toContain('云端私人备注');
    expect(data[0].content.length).toBeLessThan(10000);
    const preview = prepareReadOnlyToolData(parsed.calls, source, [], data);
    expect(buildToolResultMessage(parsed.calls, preview).content).toContain('私人备注');
  });

  it('详情匹配来源与 ID；消失或被替换的档案不会泄露其他内容', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'get_record_detail', { recordId: `cloud:${cloudId}` })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const store = sources();
    store.getCloud.mockResolvedValueOnce({ ...cloud, id: localId });
    expect((await readRecordToolData(parsed.calls, [`cloud:${cloudId}`], store))[0].content).toContain('不存在或已不可用');
    expect(store.getLocal).not.toHaveBeenCalled();
    store.getCloud.mockRejectedValueOnce(Error('网络故障'));
    await expect(readRecordToolData(parsed.calls, [`cloud:${cloudId}`], store)).rejects.toThrow('网络故障');
  });

  it('目录和单条字段均有上限，存储失败不会伪装为空列表', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'list_records')]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const many = Array.from({ length: 45 }, (_, i) => ({ ...local, id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: '长'.repeat(500) }));
    const store = sources(); store.listLocal.mockResolvedValueOnce(many); store.listCloud.mockResolvedValueOnce([]);
    const data = await readRecordToolData(parsed.calls, [], store);
    expect(data[0].recordIds).toHaveLength(40);
    expect(data[0].content.length).toBeLessThan(16000);
    expect(data[0].content).toContain('truncated');
    store.listLocal.mockRejectedValueOnce(Error('存储失败'));
    await expect(readRecordToolData(parsed.calls, [], store)).rejects.toThrow('存储失败');
  });

  it('目录支持筛选与翻页，长字段也不会超过发送上限', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('a', 'list_records', { query: '示例', kind: 'case', limit: 20, offset: 20 })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const many = Array.from({ length: 45 }, (_, i) => ({ ...local,
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: '示例' + '"'.repeat(200) }));
    const store = sources(); store.listLocal.mockResolvedValueOnce(many); store.listCloud.mockResolvedValueOnce([cloud]);
    const data = await readRecordToolData(parsed.calls, [], store);
    const payload = JSON.parse(data[0].content);
    expect(payload.total).toBe(45);
    expect(payload.offset).toBe(20);
    expect(payload.items).toHaveLength(20);
    expect(payload.nextOffset).toBe(40);
    expect(data[0].content.length).toBeLessThanOrEqual(15000);
    expect(data[0].recordIds).toHaveLength(20);
  });
});
});

describe("ai-place-read-tools", () => {
const request = (args: unknown) => '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
  calls: [{ id: 'p1', name: 'resolve_place', args }] }) + '\n```';
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
function parse(args: unknown) {
  const parsed = parseReadOnlyToolResponse(request(args));
  if (parsed.kind !== 'calls') throw Error('expected calls');
  return parsed.calls;
}

describe('离线地名工具', () => {
  it('限定参数和真实日历日期，不接受多余字段', () => {
    expect(buildReadOnlyToolMessages('找地点')[0].content).toContain('resolve_place');
    for (const bad of [{}, { query: '' }, { query: 'a'.repeat(81) }, { query: '北京', limit: 0 },
      { query: '北京', limit: 11 }, { query: '北京', dateStr: '2025-02-29' },
      { query: '北京', dateStr: '0000-01-01' }, { query: '北京', web: true }]) {
      expect(() => parse(bad)).toThrow();
    }
    expect(parse({ query: '  北京 ', dateStr: '2024-02-29', limit: 5 })[0]).toMatchObject({
      name: 'resolve_place', args: { query: '北京', dateStr: '2024-02-29', limit: 5 },
    });
  });

  it('用本地城市库查找地点并按日期显示可核对的时区估算', async () => {
    const calls = parse({ query: 'New York', dateStr: '2024-07-01' });
    const data = await readPlaceToolData(calls);
    const result = JSON.parse(data[0].content);
    expect(result.resolved).toBe(true);
    expect(result.place).toMatchObject({ name: expect.any(String), lat: expect.any(Number), lng: expect.any(Number),
      timezone: expect.objectContaining({ zone: 'America/New_York', offsetAtNoonUtc: '-04:00', date: '2024-07-01' }) });
    expect(result.advisory).toMatch(/确认|核对/);
    expect(prepareReadOnlyToolData(calls, source, [], undefined, [], data)).toEqual(data);
  });

  it('没有日期时不把当前时区误当出生日期的时区', async () => {
    const [data] = await readPlaceToolData(parse({ query: '北京' }));
    const result = JSON.parse(data.content);
    expect(result.resolved).toBe(true);
    expect(result.place.timezone).toBeNull();
    expect(result.advisory).toMatch(/日期/);
  });

  it('不提供不可靠的历史偏移，并按日期区分现代夏令时', async () => {
    const [historic] = await readPlaceToolData(parse({ query: 'New York', dateStr: '1900-01-01' }));
    expect(JSON.parse(historic.content).place.timezone.offsetAtNoonUtc).toBeNull();
    expect(JSON.parse(historic.content).advisory).toMatch(/历史/);
    const [winter] = await readPlaceToolData(parse({ query: 'New York', dateStr: '2024-01-01' }));
    expect(JSON.parse(winter.content).place.timezone.offsetAtNoonUtc).toBe('-05:00');
  });

  it('同名或地区不明的候选须用户确认，不自动挑选', async () => {
    const [data] = await readPlaceToolData(parse({ query: '朝阳' }));
    const result = JSON.parse(data.content);
    expect(result.resolved).toBe(false);
    expect(result.candidates.length).toBeGreaterThan(1);
    expect(result.place).toBeUndefined();
    expect(result.advisory).toMatch(/确认/);
    const [limited] = await readPlaceToolData(parse({ query: '朝阳', limit: 1 }));
    expect(JSON.parse(limited.content)).toMatchObject({ resolved: false, candidatesTruncated: true });
  });

  it('没有匹配时明确返回空结果', async () => {
    const [data] = await readPlaceToolData(parse({ query: 'unlikely-place-zz-847261' }));
    expect(JSON.parse(data.content)).toMatchObject({ resolved: false, candidates: [] });
  });
});
});

describe("ai-task-read-tools", () => {
const block = (calls: unknown) => `\`\`\`horosa-action\n${JSON.stringify({ __horosaType: 'action', __schema: 1, calls })}\n\`\`\``;
const call = (id: string, name: string, args: unknown = {}) => ({ id, name, args });
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const goals = [
  { id: 'goal-a', owner: 'owner-a', goal: '整理研究', criteria: '完成摘要', status: 'paused', createdAt: 1, updatedAt: 10,
    calls: 2, maxCalls: 5, maxTurns: 4, rounds: [{ answer: '私有结果', at: 8 }], modelIdentity: '不得发送的身份摘要' },
  { id: 'goal-b', owner: 'owner-b', goal: '其他账号秘密', criteria: '', status: 'done', createdAt: 1, updatedAt: 20, rounds: [] },
];
const scheduled = [{ id: 'scheduled-a', owner: 'owner-a', title: '每日提醒', prompt: '私有问题', status: 'scheduled',
  createdAt: 2, updatedAt: 8, nextAt: 30, result: { ok: true, text: '定时结果', at: 3 }, modelIdentity: '不得发送的模型摘要' }];
const stores = () => ({ listGoals: vi.fn().mockResolvedValue(goals), listScheduled: vi.fn().mockResolvedValue(scheduled) });

describe('AI 对话中的只读任务工具', () => {
  it('允许受限的资料关键词检索参数并拒绝联网或无效参数', () => {
    const parsed = parseReadOnlyToolResponse(block([call('s1', 'search_materials', { query: '  紫微  ', limit: 4, maxChars: 700 })]));
    expect(parsed.kind === 'calls' && parsed.calls[0]).toEqual({ id: 's1', name: 'search_materials', args: { query: '紫微', limit: 4, maxChars: 700 } });
    const filtered = parseReadOnlyToolResponse(block([call('s2', 'search_materials', { query: '星盘', materialIds: ['a', 'b'] })]));
    expect(filtered.kind === 'calls' && filtered.calls[0].args).toEqual({ query: '星盘', materialIds: ['a', 'b'] });
    for (const args of [{ query: '' }, { query: '甲'.repeat(201) }, { query: '甲', limit: 0 }, { query: '甲', limit: 21 },
      { query: '甲', maxChars: 499 }, { query: '甲', maxChars: 8001 }, { query: '甲', useVector: true }, { query: '甲', extra: 1 },
      { query: '甲', materialIds: [''] }, { query: '甲', materialIds: ['x'.repeat(81)] }, { query: '甲', materialIds: Array(21).fill('x') }]) {
      expect(() => parseReadOnlyToolResponse(block([call('s1', 'search_materials', args)]))).toThrow();
    }
  });
  it('严格校验列表和详情工具参数', () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'list_tasks'), call('two', 'get_task', { taskId: 'goal:goal-a' })]));
    expect(parsed.kind).toBe('calls');
    for (const invalid of [call('x', 'list_tasks', { hidden: true }), call('x', 'get_task'),
      call('x', 'get_task', { taskId: 'goal-b' }), call('x', 'get_task', { taskId: 'goal:goal-a', extra: 1 }),
      call('x', 'get_task', { taskId: 'goal:../other' })]) {
      expect(() => parseReadOnlyToolResponse(block([invalid]))).toThrow();
    }
    const page = parseReadOnlyToolResponse(block([call('page', 'list_tasks', { query: '  研究  ', kind: 'goal', offset: 20, limit: 20 })]));
    expect(page.kind === 'calls' && page.calls[0].args).toEqual({ query: '研究', kind: 'goal', offset: 20, limit: 20 });
    for (const invalid of [call('x', 'list_tasks', { limit: 41 }), call('x', 'list_tasks', { offset: -1 }),
      call('x', 'list_tasks', { kind: 'other' }), call('x', 'list_tasks', { query: '长'.repeat(61) })]) {
      expect(() => parseReadOnlyToolResponse(block([invalid]))).toThrow();
    }
  });

  it('只列出当前账号摘要，详情需要单独请求并预览', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'list_tasks'), call('two', 'get_task', { taskId: 'goal:goal-a' })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const data = await readTaskToolData(parsed.calls, 'owner-a', stores(), ['goal:goal-a']);
    expect(data[0].content).toContain('整理研究');
    expect(data[0].content).toContain('每日提醒');
    expect(data[0].content).not.toContain('其他账号秘密');
    expect(data[0].content).not.toContain('私有结果');
    expect(data[0].content).not.toContain('私有问题');
    expect(data[1].content).toContain('私有结果');
    expect(data[1].content).toContain('完成摘要');
    expect(JSON.stringify(data)).not.toContain('不得发送');
    const preview = prepareReadOnlyToolData(parsed.calls, source, data);
    expect(buildToolResultMessage(parsed.calls, preview).content).toContain('私有结果');
    expect(buildToolResultMessage(parsed.calls, preview).content).not.toContain('其他账号秘密');
  });

  it('其他账号任务不可探测，详情限制长度且不读取不相关的任务类型', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'get_task', { taskId: 'goal:goal-b' })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const storage = stores();
    expect((await readTaskToolData(parsed.calls, 'owner-a', storage, ['goal:goal-b']))[0].content).toContain('没有该任务');
    expect(storage.listScheduled).not.toHaveBeenCalled();
    const longGoal = { ...goals[0], rounds: [{ answer: '甲'.repeat(10000), at: 9 }] };
    const longStorage = { listGoals: vi.fn().mockResolvedValue([longGoal]), listScheduled: vi.fn() };
    const own = parseReadOnlyToolResponse(block([call('two', 'get_task', { taskId: 'goal:goal-a' })]));
    if (own.kind !== 'calls') throw Error('预期工具请求');
    expect((await readTaskToolData(own.calls, 'owner-a', longStorage, ['goal:goal-a']))[0].content.length).toBeLessThan(6000);
  });

  it('任务读取失败时不把失败伪装成空列表', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'list_tasks')]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    await expect(readTaskToolData(parsed.calls, 'owner-a', { listGoals: vi.fn().mockRejectedValue(Error('failed')), listScheduled: vi.fn().mockResolvedValue([]) })).rejects.toThrow();
  });

  it('只能读取已批准目录中的任务，未批准时不访问任务仓库', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'get_task', { taskId: 'goal:goal-a' })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const storage = stores();
    await expect(readTaskToolData(parsed.calls, 'owner-a', storage, [])).rejects.toThrow('目录');
    expect(storage.listGoals).not.toHaveBeenCalled();
    expect(storage.listScheduled).not.toHaveBeenCalled();
  });

  it('任务目录可筛选并翻页，返回完整 JSON 和与可见条目一致的标识', async () => {
    const parsed = parseReadOnlyToolResponse(block([call('one', 'list_tasks', { query: '研究', kind: 'goal', offset: 20, limit: 20 })]));
    if (parsed.kind !== 'calls') throw Error('预期工具请求');
    const many = Array.from({ length: 45 }, (_, i) => ({ ...goals[0], id: `goal-${i}`, goal: '研究' + '"'.repeat(300), updatedAt: i }));
    const storage = { listGoals: vi.fn().mockResolvedValue([...many, goals[1]]), listScheduled: vi.fn().mockResolvedValue(scheduled) };
    const data = await readTaskToolData(parsed.calls, 'owner-a', storage, []);
    const payload = JSON.parse(data[0].content);
    expect(payload.total).toBe(45);
    expect(payload.offset).toBe(20);
    expect(payload.items).toHaveLength(20);
    expect(payload.nextOffset).toBe(40);
    expect(data[0].content.length).toBeLessThanOrEqual(15000);
    expect(taskIdsFromDirectory(data)).toEqual(payload.items.map((item: { taskId: string }) => item.taskId));
    expect(data[0].content).not.toContain('其他账号秘密');
    expect(data[0].content).not.toContain('每日提醒');
    expect(() => taskIdsFromDirectory([{ ...data[0], taskIds: ['goal:forged'] }])).toThrow();
  });
});
});
