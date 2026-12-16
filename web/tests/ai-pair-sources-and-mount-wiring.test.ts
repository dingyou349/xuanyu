import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMountedSource, loadPairSource, pairSourceOptions } from '../src/ai/pairSources';
import { preparePairTechniqueResults, prepareSingleTechniqueResults, createTechniqueComputationCache, sourceParams } from '../src/ai/pairComputation';
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature, sourceSignature } from '../src/ai/pairContext';
import { extractChartTechniqueContext } from '../src/aiTechniqueContext';
import { __resetAiSnapshots, registerAiSnapshot } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { computeRelativeMount, type RelativeMountSection } from '../src/ai/relativeMountComputation';
import { orchestrationCandidates } from '../src/ai/orchestrationContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import { calcZiwei } from '../src/platform/zeri/ZiweiCalc.js';
import pcFixture from '../../pc-contract/fixtures/complete-natal.json';
import moduleResults from './fixtures/module-results.json';
import indiaNatal from './fixtures/ai-india-natal-synthetic.json';

const { api, getLocal, pairSpy } = vi.hoisted(() => ({ api: vi.fn(), getLocal: vi.fn(), pairSpy: vi.fn() }));
vi.mock('../src/api', async (original) => ({ ...await original<typeof import('../src/api')>(), api }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal } }));
vi.mock('../src/ai/relativeMountComputation', () => ({ computeRelativeMount: vi.fn() }));
vi.mock('../src/ai/pairChineseData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ai/pairChineseData')>()),
  buildZiweiPairText: pairSpy,
}));
vi.mock('../src/ai/astroMountAnalysis', () => ({
  appendAstroClassicalAnalysis: async (content: string) => ({ content, complete: true }),
}));

afterEach(() => { localStorage.clear(); });

describe('AI 案例挂载来源', () => {
  const chart = { kind: 'guazhan', name: '合成事盘', params: { date: '2026-01-01' }, result: { guaName: '测试卦' } };
  beforeEach(() => { api.mockReset(); getLocal.mockReset(); });

  it('列表包含本机与云端命盘、事盘，同时不把摘要当作结果', () => {
    const options = pairSourceOptions(null, [
      { id: 'a', name: '命盘甲', recordType: 'chart', chart },
      { id: 'b', name: '事盘乙', recordType: 'case', chart },
    ] as any, [{ id: 'c', name: '事盘丙', recordType: 'case', kind: 'guazhan', params: {} }] as any);
    expect(options.map(option => [option.key, option.recordType])).toEqual([['local:a', 'chart'], ['local:b', 'case'], ['cloud:c', 'case']]);
  });

  it('可作为主体读取完整事盘，但不能作为合盘对方', async () => {
    getLocal.mockResolvedValue({ id: 'case1', name: '合成事盘', recordType: 'case', chart, settings: {} });
    expect(await loadMountedSource('local:case1', null)).toMatchObject({
      id: 'case1', recordType: 'case', result: { guaName: '测试卦' }, aiSource: { namespace: 'local', id: 'case1' },
    });
    await expect(loadPairSource('local:case1', null)).rejects.toThrow(/事盘/);
  });

  it('云端主体加载核对实际记录的编号和完整结果', async () => {
    api.mockResolvedValue({ ...chart, id: 'different', recordType: 'case' });
    await expect(loadMountedSource('cloud:case1', null)).rejects.toThrow(/不一致/);
    api.mockResolvedValue({ ...chart, id: 'case1', recordType: 'case', result: null });
    await expect(loadMountedSource('cloud:case1', null)).rejects.toThrow(/完整/);
    api.mockResolvedValue({ ...chart, id: 'case1', recordType: 'case' });
    expect(await loadMountedSource('cloud:case1', null)).toMatchObject({ recordType: 'case', aiSource: { namespace: 'cloud', id: 'case1' } });
  });
});

describe('合盘完整来源身份', () => {
  const chart = { id: 'selected', kind: 'astrology', name: '甲', params: { date: '1990-01-01' }, result: { objects: { Sun: {} } } };
  beforeEach(() => { api.mockReset(); getLocal.mockReset(); });

  it.each([{ ...chart, id: 'other' }, { ...chart, id: undefined }])('拒绝云端缺少或不匹配的编号', async (returned) => {
    api.mockResolvedValue(returned);
    await expect(loadPairSource('cloud:selected', null)).rejects.toThrow();
  });

  it('拒绝本机读取返回了另一条存档', async () => {
    getLocal.mockResolvedValue({ id: 'other', name: '乙', recordType: 'chart', chart });
    await expect(loadPairSource('local:selected', null)).rejects.toThrow();
  });

  it('验证身份后加载完整记录并标记来源', async () => {
    api.mockResolvedValue(chart);
    await expect(loadPairSource('cloud:selected', null)).resolves.toMatchObject({ id: 'selected', aiSource: { namespace: 'cloud', id: 'selected' } });
    getLocal.mockResolvedValue({ id: 'selected', name: '甲', recordType: 'chart', chart });
    await expect(loadPairSource('local:selected', null)).resolves.toMatchObject({ id: 'selected', aiSource: { namespace: 'local', id: 'selected' } });
  });
});

describe('v3.12 双盘上下文取数边界', () => {
  const self = { id: 'a', name: '张三', kind: 'astrology', params: { date: '1990-05-18', time: '10:00:00' }, result: { objects: { Sun: { sign: 'Aries', lon: 10 } } } };
  beforeEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); });

  it('严格取数时不把另一张盘的最新持久化快照或挂载快照送出', () => {
    saveTechniqueSnapshot('primarydirect', '李四专属主限结果');
    registerAiSnapshot('other', () => ({ id: 'other', title: '李四', text: '李四专属挂载快照' }));
    const result = (extractChartTechniqueContext as any)(self, ['natal', 'primarydirect'], { snapshots: [], includeMountedSnapshots: false });
    expect(result.fullText).not.toContain('李四专属');
    expect(result.missingTechniques).toContain('星运-主限法');
    expect(result.fullText).toContain('白羊座');
  });

  it('无对方时与单盘输出一致', () => {
    const pair = buildPairTechniqueContext(self, null, ['natal']);
    expect(pair).toEqual(buildSingleTechniqueContext(self, ['natal']));
    const source = extractChartTechniqueContext(self, []).fullText;
    const raw = extractChartTechniqueContext(self, ['natal']).fullText.slice(source.length).trim();
    expect(pair.layers).toMatchObject([{ key: 'natal', status: 'ready', content: raw }]);
  });

  it('印度盘和本命盘不能以相同 objects 结构冒充另一盘型的直接结果', () => {
    const india = { ...self, kind: 'india', result: { chart: { objects: [{ id: 'Sun', sign: 'Aries', lon: 10 }] } } };
    const result = buildPairTechniqueContext(india, { ...india, id: 'b', name: '李四' }, ['natal', 'hellenastro']);
    expect(result.layers.filter((layer) => layer.key.startsWith('technique:')).map((layer) => layer.status)).toEqual(['missing', 'missing', 'missing', 'missing']);
    expect(result.techniquesUsed).toEqual([]);
    expect(result.missingTechniques).toHaveLength(4);
    expect(result.fullText).not.toContain('白羊座');
    expect(buildPairTechniqueContext(self, { ...self, id: 'b' }, ['hellenastro']).techniquesUsed).toEqual([]);
  });

  it('同一技法相邻排列、明确归属、无结果的技法如实缺失', () => {
    const partner = { ...self, id: 'b', name: '李四', params: { date: '1992-03-07', time: '08:30:00' }, result: { objects: { Moon: { sign: 'Taurus', lon: 35 } } } };
    const result = buildPairTechniqueContext(self, partner, ['natal', 'bazi']);
    expect(result.fullText).toContain('本人「张三」与对方「李四」');
    expect(result.layers.map((item) => item.key)).toEqual(['source', 'partner-source', 'technique:natal', 'technique:natal@partner', 'technique:bazi', 'technique:bazi@partner']);
    const mine = result.layers.find((item) => item.key === 'technique:natal')!;
    const theirs = result.layers.find((item) => item.key === 'technique:natal@partner')!;
    expect(mine.content).toContain('白羊座');
    expect(mine.content).not.toContain('金牛座');
    expect(theirs.content).toContain('金牛座');
    expect(theirs.content).not.toContain('白羊座');
    expect(result.layers.find((item) => item.key === 'technique:bazi')?.status).toBe('missing');
    expect(result.fullText).not.toContain('按万年历农历精确推衍');
  });

  it('两人共享预算公平，长快照不会挤掉对方，source签名区分同日不同时刻', () => {
    const partner = { ...self, id: 'b', name: '李四', params: { ...self.params, time: '11:00:00' } };
    expect(sourceSignature(partner)).not.toBe(sourceSignature(self));
    saveTechniqueSnapshot('primarydirect', '甲'.repeat(15000), { sourceSignature: sourceSignature(self) });
    const result = buildPairTechniqueContext(self, partner, ['primarydirect'], { budgetChars: 2400 });
    expect(result.fullText.length).toBeLessThanOrEqual(2400);
    expect(result.layers.find((item) => item.key === 'technique:primarydirect')?.clipped).toBe(true);
    expect(result.layers.find((item) => item.key === 'technique:primarydirect@partner')?.status).toBe('missing');
    expect(result.fullText).toContain('对方·李四');
    expect(result.fullText).toContain('未提供');
  });

  it('相同生辰但流派设置不同的快照不串用，两个长结果获得相等份额', () => {
    const partner = { ...self, id: 'b', name: '李四', settings: { after23NewDay: 0 } };
    const mine = { ...self, settings: { after23NewDay: 1 } };
    expect(sourceSignature(partner)).not.toBe(sourceSignature(mine));
    saveTechniqueSnapshot('primarydirect', '本人真值'.repeat(4000), { sourceSignature: sourceSignature(mine) });
    saveTechniqueSnapshot('primarydirchart', '对方真值'.repeat(4000), { sourceSignature: sourceSignature(partner) });
    const result = buildPairTechniqueContext(mine, partner, ['primarydirect'], { budgetChars: 4000 });
    const a = result.layers.find((layer) => layer.key === 'technique:primarydirect')!;
    const b = result.layers.find((layer) => layer.key === 'technique:primarydirect@partner')!;
    expect(a.status).toBe('ready'); expect(b.status).toBe('ready');
    expect(Math.abs(a.content.length - b.content.length)).toBeLessThan(30);
    expect(a.content).not.toContain('对方真值'); expect(b.content).not.toContain('本人真值');
    expect(result.fullText).toContain('"after23NewDay":0');
  });
});

describe('关系盘自动挂载接线', () => {
  const self = { id: 'a', name: '甲', kind: 'astrology', params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 30, longitude: 120 } };
  const partner = { id: 'b', name: '乙', kind: 'astrology', params: { date: '1992-03-07', time: '08:30:00', zone: '-05:00', latitude: 40, longitude: -74, hsys: 3 } };
  const sections = [
    { name: '比较盘', status: 'ready' as const, content: '比较事实'.repeat(5000) },
    { name: '组合盘', status: 'ready' as const, content: '组合事实'.repeat(5000) },
    { name: '影响盘', status: 'missing' as const, content: '[未提供] 影响盘：服务故障' },
    { name: '关系量化', status: 'ready' as const, content: '[关系量化] 真实评分 73' },
  ];
  beforeEach(() => { vi.mocked(computeRelativeMount).mockReset(); });

  it('合盘使用 A 的默认口径，分配各项预算并用同一份起盘信息发送正文', async () => {
    const header = '[关系起盘信息]\n星盘A：甲\n星盘B：乙\n\n';
    const koota = '[八重合]\n合计 14.5 / 36';
    const facts: RelativeMountSection[] = [
      { ...sections[0]!, content: `${header}${sections[0]!.content}` },
      { ...sections[1]!, content: `${header}${sections[1]!.content}`, contextContent: sections[1]!.content },
      ...sections.slice(2),
      { name: '八重合', status: 'ready' as const, content: koota },
    ];
    vi.mocked(computeRelativeMount).mockResolvedValue({ content: '完整全文', missing: ['影响盘'], sections: facts });
    const calculated = await preparePairTechniqueResults(self, partner, ['relative']);
    expect(computeRelativeMount).toHaveBeenCalledWith(
      expect.objectContaining({ name: '甲', hsys: 1, date: '1990-05-18' }),
      expect.objectContaining({ name: '乙', date: '1992-03-07' }), 'relative', expect.any(Object));
    expect(calculated.relationships.map(layer => [layer.title, layer.status])).toEqual([
      [expect.stringContaining('比较盘'), 'ready'], [expect.stringContaining('组合盘'), 'ready'],
      [expect.stringContaining('影响盘'), 'missing'], [expect.stringContaining('关系量化'), 'ready'],
      [expect.stringContaining('八重合'), 'ready'],
    ]);
    const context = buildPairTechniqueContext(self, partner, ['relative'], { computed: calculated });
    expect(context.layers.find(layer => layer.title.includes('比较盘'))?.clipped).toBe(true);
    expect(context.layers.find(layer => layer.title.includes('组合盘'))?.clipped).toBe(true);
    expect(context.fullText).toContain('影响盘：服务故障');
    expect(context.fullText).toContain('[关系量化] 真实评分 73');
    expect(context.fullText).toContain(koota);
    const sent = context.budgetSource?.layers.filter(layer => layer.key.startsWith('relationship:relative'));
    expect(sent).toHaveLength(facts.length);
    facts.forEach((section, index) => {
      expect(sent?.[index]?.content === (section.contextContent ?? section.content), section.name).toBe(true);
    });
    expect(context.fullText.match(/\[关系起盘信息\]/g)).toHaveLength(1);
    expect(context.fullText).not.toContain('不含合婚评分');
    expect(context.missingTechniques?.some(name => name.includes('影响盘'))).toBe(true);
    expect(context.fullText.length).toBeLessThanOrEqual(24000);
    const orchestration = orchestrationCandidates({ chart: self, partner, keys: ['relative'], computed: calculated });
    expect(orchestration.candidates[0]?.context).toContain('组合事实');
    expect(orchestration.candidates[0]?.context).toContain('影响盘：服务故障');
    expect(orchestration.candidates[0]?.context).toContain('[关系量化] 真实评分 73');
  });

  it.each(['synastry', 'composite'] as const)('单项 %s 只暴露对应关系层', async key => {
    vi.mocked(computeRelativeMount).mockResolvedValue({ content: sections[0]!.content, missing: [], sections: [sections[0]!] });
    const calculated = await preparePairTechniqueResults(self, partner, [key]);
    expect(computeRelativeMount).toHaveBeenCalledWith(expect.anything(), expect.anything(), key, expect.anything());
    expect(calculated.relationships).toHaveLength(1);
    expect(calculated.relationships[0]?.key).toBe(`relationship:${key}`);
  });

  it('全部失败时关系层明确未提供，取消时不发布', async () => {
    vi.mocked(computeRelativeMount).mockRejectedValue(new Error('关系盘服务不可用'));
    const calculated = await preparePairTechniqueResults(self, partner, ['relative']);
    expect(calculated.relationships[0]).toMatchObject({ status: 'missing', content: expect.stringContaining('服务不可用') });
    const controller = new AbortController(); controller.abort();
    await expect(preparePairTechniqueResults(self, partner, ['relative'], { signal: controller.signal })).rejects.toThrow('取消');
  });
});

describe('紫微 AI 挂载接线', () => {
  const source = (id: string, date: string) => ({ id, name: id, params: {
    date, time: '10:00:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'male', timeAlg: 1,
  } });

  it('服务失败时显示缺失，不悄悄换成本地计算的另一张盘', async () => {
    const calculate = vi.fn(async (_kind: string, _payload: any) => { throw Error('紫微服务离线'); });
    const result = await prepareSingleTechniqueResults(source('甲', '1990-05-18'), ['ziwei'], { calculate });
    expect(calculate).toHaveBeenCalledOnce();
    expect(calculate.mock.calls[0]?.[0]).toBe('ziwei-contract');
    expect(result.self.ziwei?.status).toBe('missing');
    expect(result.self.ziwei?.content).toContain('紫微服务离线');
  });

  it('双人合盘使用两张已实际计算的盘，已有文本缓存时也不重新按本地默认盘猜测', async () => {
    pairSpy.mockReset();
    pairSpy.mockImplementation((a, b) => `本人 ${a.chart.referenceMarker} / 对方 ${b.chart.referenceMarker}`);
    const a = source('甲', '1990-05-18');
    const b = source('乙', '1992-03-07');
    const calculate = vi.fn(async (kind: string, payload: any) => {
      expect(kind).toBe('ziwei-contract');
      const p = payload.params;
      const birth = { ...p, lat: p.latitude, lon: p.longitude, gender: p.gender === 'female' ? 0 : 1 };
      const chart = calcZiwei(birth, { ...p.options, lateZi: 'global', yearBoundary: 'lunar_1_1', includeBazi: true });
      return { result: { chart: { ...chart, birth: `${p.date} ${p.time}`, referenceMarker: p.date }, patterns: [] } };
    });
    const cache = createTechniqueComputationCache();
    await prepareSingleTechniqueResults(a, ['ziwei'], { calculate, cache });
    await prepareSingleTechniqueResults(b, ['ziwei'], { calculate, cache });
    const result = await preparePairTechniqueResults(a, b, ['ziwei'], { calculate, cache });
    expect(result.self.ziwei?.status).toBe('ready');
    expect(result.partner.ziwei?.status).toBe('ready');
    expect(result.relationships.find(item => item.key === 'relationship:ziwei')?.content).toContain('本人 1990-05-18 / 对方 1992-03-07');
    expect(pairSpy.mock.calls[0]?.[0].chart.referenceMarker).toBe('1990-05-18');
    expect(pairSpy.mock.calls[0]?.[1].chart.referenceMarker).toBe('1992-03-07');
  });
});

describe('本命和印度盘时间基准', () => {
  const western = { id: 'synthetic-western', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
  const indian = { id: 'synthetic-indian', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 } };
  const westResult = pcFixture.result.primary.response.Result;
  const indiaResult = { ...moduleResults.india, ...indiaNatal };

  it.each([['astrochart', western, westResult], ['indiachart', indian, indiaResult]])('%s 将有效日界用于请求与两处说明，随盘设置优先', async (key, source, result) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    let sent: Record<string, any> | undefined;
    const calculate = async (_kind: string, params: Record<string, any>) => { sent = params; return { params, result }; };
    const automatic = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(sent).toMatchObject({ after23NewDay: 1, lateZiHourUseNextDay: 1 });
    expect(automatic.self[key]?.content).toContain('晚子时归次日：是；23 点换日：是');
    expect(automatic.self[key]?.content).toContain('23点算第二天(日柱进位次日)');
    const scoped = key === 'astrochart' ? 'astrology' : 'india';
    const chosen = { ...source, settings: { [scoped]: { after23NewDay: 0, lateZiHourUseNextDay: 0 } } };
    const explicit = await prepareSingleTechniqueResults(chosen, [key], { calculate });
    expect(sent).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
    expect(explicit.self[key]?.content).toContain('晚子时归次日：否；23 点换日：否');
    expect(explicit.self[key]?.content).toContain('24点算第二天(日柱守今、24点才换日柱)');
  });

  it.each(['astrochart', 'indiachart'])('%s 修改全局日界会使签名和缓存失效并刷新界面', key => {
    const source = key === 'astrochart' ? western : indian;
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const signature = pairComputationSignature(source, null, [key]);
    const cache = createTechniqueComputationCache();
    cache.set(source, key, 'old');
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, [key])).not.toBe(signature);
    expect(cache.get(source, key)).toBeUndefined();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBeGreaterThan(0);
    unmount();
  });

  it.each(['astrology', 'india'])('%s 空的分项设置不遮蔽随盘日界，false 是有效的关闭值', kind => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const source = { ...western, params: { ...western.params, options: { after23NewDay: 1 }, lateZiHourUseNextDay: 1 }, settings: { after23NewDay: false, [kind]: { after23NewDay: '', lateZiHourUseNextDay: null } } };
    expect(sourceParams(source, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 1 });
    expect(sourceParams({ ...source, settings: { [kind]: { after23NewDay: false, lateZiHourUseNextDay: false } } }, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
  });

  it.each(['firdaria', 'primarydirect', 'relocation', 'astrochart_like', 'profection', 'relative'])('%s 依赖本命星盘时全局日界变化会刷新计算', key => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const signature = pairComputationSignature(western, null, [key]);
    const cache = createTechniqueComputationCache();
    cache.set(western, key, 'old');
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(western, null, [key])).not.toBe(signature);
    expect(cache.get(western, key)).toBeUndefined();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBeGreaterThan(0);
    unmount();
  });
});
