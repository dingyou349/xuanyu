import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
const base = process.env.XUANYU_MOUNT_TEST_URL;
let cases: Awaited<ReturnType<typeof import('./support/savedManticV314').savedManticCasesV314>>;
let prepare: typeof import('../src/ai/caseTechniqueComputation').prepareCaseTechniqueResults;
let context: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;
let clear: typeof import('../src/ai/techniqueSnapshots').__resetTechniqueSnapshots;
const copy = <T,>(value:T):T => JSON.parse(JSON.stringify(value));

describe.runIf(Boolean(base))('v3.14 saved native mantic bodies', () => {
  beforeAll(async () => {
    window.XUANYU_API_BASE_URL = base;
    ({ prepareCaseTechniqueResults: prepare } = await import('../src/ai/caseTechniqueComputation'));
    ({ buildSingleTechniqueContext: context } = await import('../src/ai/pairContext'));
    ({ __resetTechniqueSnapshots: clear } = await import('../src/ai/techniqueSnapshots'));
    cases = await (await import('./support/savedManticV314')).savedManticCasesV314();
  });
  beforeEach(() => { localStorage.clear(); clear(); });
  afterAll(() => { delete window.XUANYU_API_BASE_URL; vi.restoreAllMocks(); });

  it.each(Array.from({length:15},(_,i)=>i))('reads the exact frozen native body %i without recasting', async index => {
    const { key, chart, expected } = cases[index];
    const original = JSON.stringify(chart);
    const transport = vi.spyOn(globalThis, 'fetch');
    try {
      const result = await prepare(chart, [key]);
      expect(result.self[key], result.self[key]?.content).toMatchObject({ status: 'ready', content: expected });
      expect(context(chart, [key], { computed: result, snapshots: [] }).missingTechniques).toEqual([]);
      expect(transport).not.toHaveBeenCalled();
      expect(JSON.stringify(chart)).toBe(original);
    } finally { transport.mockRestore(); }
  });
  it.each([0,1,2,3,4,5])('exports its own saved body %i even after another page was cached', async index => {
    const {key,chart,expected}=cases[index];
    const {saveTechniqueSnapshot}=await import('../src/ai/techniqueSnapshots');
    const {buildAiExportDocument}=await import('../src/platform/aiExport');
    saveTechniqueSnapshot(key,'不属于当前档案的旧盘面');
    expect(buildAiExportDocument({kind:key,chart}).text).toContain(expected);
    const invalid=copy(chart);invalid.params.time='13:34:56';
    expect(buildAiExportDocument({kind:key,chart:invalid}).hasSnapshot).toBe(false);
  });
  it.each([0,1,2,3])('blocks a changed source time %i and an unrelated cached page', async index => {
    const { key, chart, expected } = cases[index];
    const changed = copy(chart); changed.params.time = '13:34:56';
    const { saveTechniqueSnapshot } = await import('../src/ai/techniqueSnapshots');
    saveTechniqueSnapshot(key, expected);
    const result = await prepare(changed, [key]);
    expect(result.self[key]?.status).toBe('missing');
    expect(result.self[key]?.reason).not.toBe('unsupported');
    expect(context(changed, [key], { computed: result }).techniquesUsed).toEqual([]);
  });
  it.each([0,1,2,3,4,5])('refuses mismatched saved inputs %i', async index => {
    const { key, chart } = cases[index]; const changed=copy(chart);
    if (key === 'taixuan' || key === 'jingjue') changed.params.options.seed++;
    else if (key === 'shenyishu') changed.params.options.manualHour++;
    else if (index===3) changed.params.options.number++;
    else if (index===4) changed.params.options.qianThrows[0]=4;
    else changed.params.options.zhaoNums[0]=1;
    expect((await prepare(changed, [key])).self[key]?.status).toBe('missing');
  });
  it.each([0,1,2,3])('refuses incomplete native payload %i even with an old page snapshot', async index => {
    const { key, chart, expected } = cases[index]; const changed=copy(chart);
    if (key==='wuzhao') changed.result.positions.pop();
    else delete changed.result[key];
    const { saveTechniqueSnapshot }=await import('../src/ai/techniqueSnapshots');
    saveTechniqueSnapshot(key,expected);
    const result=await prepare(changed,[key]);
    expect(result.self[key]?.status).toBe('missing');
    expect(context(changed,[key],{computed:result}).techniquesUsed).toEqual([]);
  });
});
