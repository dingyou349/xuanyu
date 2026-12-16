import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.XUANYU_MOUNT_TEST_URL;
let cases: Awaited<ReturnType<typeof import('./support/savedCaseV314').savedCasesV314>>;
let prepareCaseTechniqueResults: typeof import('../src/ai/caseTechniqueComputation').prepareCaseTechniqueResults;
let hasCaseTechniqueCalculation: typeof import('../src/ai/caseTechniqueComputation').hasCaseTechniqueCalculation;
let createCaseTechniqueCache: typeof import('../src/ai/caseTechniqueComputation').createCaseTechniqueCache;
let buildSingleTechniqueContext: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;
describe.runIf(Boolean(base))('v3.14 saved manual case bodies without mounted pages', () => {
  beforeAll(async () => {
    localStorage.clear(); window.XUANYU_API_BASE_URL = base;
    ({ prepareCaseTechniqueResults, hasCaseTechniqueCalculation, createCaseTechniqueCache } = await import('../src/ai/caseTechniqueComputation'));
    ({ buildSingleTechniqueContext } = await import('../src/ai/pairContext'));
    const { savedCasesV314 } = await import('./support/savedCaseV314');
    cases = await savedCasesV314();
  }, 120_000);
  afterAll(() => { delete window.XUANYU_API_BASE_URL; });

  it.each(['tongshefa', 'suzhan', 'tianxing', 'qimenzeri', 'geomancy', 'tarot', 'lingqi', 'guice'])('%s restores its immutable saved body', async key => {
    const item = cases.find(value => value.key === key)!;
    const chart = structuredClone(item.chart);
    const before = JSON.stringify(chart);
    expect(hasCaseTechniqueCalculation(chart, [key])).toBe(true);
    const computed = await prepareCaseTechniqueResults(chart, [key]);
    const layer = computed.self[key];
    expect(layer?.status, layer?.content).toBe('ready');
    expect(layer?.partial).not.toBe(true);
    expect(layer.content).toContain(item.includes);
    if (item.expected) expect(layer.content).toBe(item.expected);
    expect(layer.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(JSON.stringify(chart), `${key} must not mutate its archived result`).toBe(before);
    const context = buildSingleTechniqueContext(chart, [key], { computed, snapshots: [] });
    expect(context.techniquesUsed).toHaveLength(1);
    expect(context.missingTechniques).toEqual([]);
    const { filterTechniqueContent } = await import('../src/ai/techniqueContentSettings');
    expect(context.fullText).toContain(filterTechniqueContent(key, layer.content));
    expect(JSON.stringify(chart)).toBe(before);
  }, 60_000);

  it.each([
    ['tianxing', '[征象搜索配置]', '[命中区间]'],
    ['qimenzeri', '[择日搜索配置]', '[命中时辰]'],
  ])('%s restores its saved search draft with the selected chart', async (key, heading, resultsHeading) => {
    const { chart } = cases.find(item => item.key === key)!;
    const selected = JSON.parse(JSON.stringify(chart));
    selected.settings.search = {
      version: 1,
      cfg: { startDate: '2020-06-01', endDate: '2020-06-01', startTime: '12:00', endTime: '12:30' },
      geo: null, options: null, tree: { kind: 'group', children: [] }, results: null, truncated: false,
    };
    const mounted = await prepareCaseTechniqueResults(selected, [key]);
    expect(mounted.self[key].status).toBe('ready');
    expect(mounted.self[key].content).toContain(heading);
    expect(mounted.self[key].content).toContain('2020-06-01 12:00 → 2020-06-01 12:30');
    expect(mounted.self[key].content).toContain(resultsHeading);
    selected.settings.search.tree = { kind: 'group', children: ['bad input'] };
    const invalid = await prepareCaseTechniqueResults(selected, [key]);
    expect(invalid.self[key].status).toBe('missing');
  });

  it('mounts the exact frozen tarot report and the recorded lunar calendar for manual lingqi', async () => {
    const tarot = cases.find(({ key }) => key === 'tarot')!.chart;
    const lingqi = cases.find(({ key }) => key === 'lingqi')!.chart;
    const tarotMount = await prepareCaseTechniqueResults(tarot, ['tarot']);
    expect(tarotMount.self.tarot.content).toBe(tarot.result.tarot.nativeSnapshot.result.reportPreview.trim());
    const lingqiMount = await prepareCaseTechniqueResults(lingqi, ['lingqi']);
    expect(lingqiMount.self.lingqi.content).toContain('农历:二〇二〇年闰4月10日');
  });

  it('rejects a frozen late-Zi Lingqi cast retimed across the day boundary', async () => {
    const { buildSavedReferenceCandidate } = await import('./support/aiMountSavedReference');
    const archived = cases.find(item => item.key === 'lingqi')!.chart;
    const chart = await buildSavedReferenceCandidate({ key: 'lingqi', candidateInput: {
      kind: 'lingqijing', params: { ...archived.params, date: '2020-06-03', time: '23:00:00' },
      cast: { faces: archived.result.faces, category: 'travel', manualMode: true },
    } });
    const valid = await prepareCaseTechniqueResults(chart, ['lingqi']);
    expect(valid.self.lingqi.status).toBe('ready');
    expect(valid.self.lingqi.content).toContain('起卦时间:2020-06-03 23:00:00(+08:00)');
    const retimed = { ...chart, params: { ...chart.params, time: '22:59:59' } };
    const invalid = await prepareCaseTechniqueResults(retimed, ['lingqi']);
    expect(invalid.self.lingqi).toMatchObject({ status: 'missing', content: '未提供：灵棋保存时地与棋面不一致' });
    expect(buildSingleTechniqueContext(retimed, ['lingqi'], { computed: invalid, snapshots: [] }).techniquesUsed).toEqual([]);
  });

  it('does not reconstruct another module or replace absent manual input with a time cast', async () => {
    for (const { key, chart } of cases) {
      const foreign = { ...chart, kind: 'astrology', settings: undefined };
      expect((await prepareCaseTechniqueResults(foreign, [key])).self[key]).toBeUndefined();
      const quick = { ...chart, aiSource: { namespace: 'quick' } };
      expect((await prepareCaseTechniqueResults(quick, [key])).self[key]).toBeUndefined();
      const bad = { ...chart, result: {} };
      const rebuilt = await prepareCaseTechniqueResults(bad, [key]);
      expect(rebuilt.self[key]?.status).toBe('missing');
      expect(buildSingleTechniqueContext(bad, [key], { computed: rebuilt, snapshots: [] }).techniquesUsed).toEqual([]);
    }
  });

  it('invalidates a reconstruction when its saved result changes and permits cancellation', async () => {
    const { chart } = cases.find(value => value.key === 'tongshefa')!;
    const cache = createCaseTechniqueCache();
    const computed = await prepareCaseTechniqueResults(chart, ['tongshefa'], { cache });
    const broken = { ...chart, result: { ...chart.result, snapshot: '另一盘的正文' } };
    expect(buildSingleTechniqueContext(broken, ['tongshefa'], { computed, snapshots: [] }).techniquesUsed).toEqual([]);
    expect((await prepareCaseTechniqueResults(broken, ['tongshefa'], { cache })).self.tongshefa.status).toBe('missing');
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(chart, ['tongshefa'], { signal: controller.signal })).rejects.toThrow('取消');
  });

  it('rejects a valid reconstruction when the caller explicitly requires another source', async () => {
    const { chart } = cases.find(value => value.key === 'tongshefa')!;
    const computed = await prepareCaseTechniqueResults(chart, ['tongshefa']);
    expect(buildSingleTechniqueContext(chart, ['tongshefa'], { computed, snapshots: [], requiredSourceSignature: 'another-saved-source' }).techniquesUsed).toEqual([]);
  });

  it.each([
    ['tongshefa', 'four-symbol input', (chart: any) => { chart.params.options.taiyang = 'invalid'; }],
    ['suzhan', 'saved date', (chart: any) => { chart.params.date = '2020-06-02'; }],
    ['tianxing', 'selected time', (chart: any) => { chart.params.time = '13:00:00'; }],
    ['tianxing', 'house setting', (chart: any) => { chart.params.hsys = 0; }],
    ['qimenzeri', 'archive schema', (chart: any) => { chart.settings.schema = 'zeri-tianxing-v1'; }],
    ['qimenzeri', 'selected date', (chart: any) => { chart.params.date = '2020-06-02'; }],
    ['geomancy', 'frozen seed', (chart: any) => { chart.params.options.seed = 8; }],
    ['tarot', 'frozen card', (chart: any) => { chart.result.tarot.nativeSnapshot.result.reading.draws[0].cardId = 'tampered'; }],
    ['lingqi', 'coin faces', (chart: any) => { chart.result.faces[0][0] = false; }],
    ['guice', 'frozen moving line', (chart: any) => { chart.result.guiceWorkspace.pan.gua.dongYao = 99; }],
  ] as const)('rejects %s with a mismatched %s', async (key, _label, corrupt) => {
    const chart = structuredClone(cases.find(value => value.key === key)!.chart);
    corrupt(chart);
    const computed = await prepareCaseTechniqueResults(chart, [key]);
    expect(computed.self[key]?.status).toBe('missing');
    expect(buildSingleTechniqueContext(chart, [key], { computed, snapshots: [] }).techniquesUsed).toEqual([]);
  }, 30_000);
});
