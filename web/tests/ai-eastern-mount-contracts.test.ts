/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { pairComputationSignature } from "../src/ai/pairContext";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import oracle from "./fixtures/ai-shaozi-tieban-mount-v313-oracle.json";
import live from "../../rust/horosa-cnyibu/test-data/ai-cetian-reference-v3132.json";
import variants from "../../rust/horosa-cnyibu/test-data/ai-cetian-source-variants-v3132.json";
import { buildCetianMountSnapshot, cetianNativeParams, cetianSettingsFingerprint } from "../src/ai/cetianMountSnapshot";

describe("ai-automatic-shaozi-tieban-reference", () => {
const cases: any[] = oracle.cases;
beforeEach(() => localStorage.clear());

describe('邵子与铁板命盘自动挂载', () => {
  it.each(cases)('$kind 的完整上下文与参考端一致 %#', async item => {
    const settings = { ...item.options, ...(item.frameworkOptions || {}) };
    const source = { id: 'synthetic', params: item.params, settings: { [item.kind]: settings } };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>) => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults(source, [item.kind], { calculate });
    expect(result.self[item.kind]?.status).toBe('ready');
    expect(result.self[item.kind]?.content).toBe(item.mountedSnapshot || item.snapshot);
    const params = calculate.mock.calls[0][1];
    expect(params.gender).toBe(item.params.gender === 'female' ? 0 : 1);
    expect(params.after23NewDay).toBe(Boolean(item.options.after23NewDay));
    expect(params.lateZiHourUseNextDay).toBe(Boolean(item.options.lateZiHourUseNextDay));
    for (const [key, value] of Object.entries(settings)) {
      if (key !== 'after23NewDay' && key !== 'lateZiHourUseNextDay') expect(params[key]).toEqual(value);
    }
  });

  it.each(['shaozi', 'tieban'])('%s 的 HTTP 契约保留性别和双日界', kind => {
    const options = kind === 'shaozi'
      ? { ke: '五刻', useKey: false, after23NewDay: false, lateZiHourUseNextDay: true }
      : { method: 'suanpan', startAge: 9, dayunSteps: 3, after23NewDay: false, lateZiHourUseNextDay: true };
    const body: any = sanitizeCalculateBody({ kind, params: { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female', options } });
    expect(body.params.options).toMatchObject({ ...options, [`${kind}Sex`]: 'female' });
  });

  it('拒绝错误盘、算法、日界和缺失正文，避免把旧结果标为已就绪', async () => {
    const item = cases.find(x => x.kind === 'tieban' && x.options.method === 'suanpan');
    const source = { id: 'synthetic', params: item.params, settings: { tieban: item.options } };
    const badPans = [
      { ...item.pan, timeStr: '10:00:00' },
      { ...item.pan, gender: item.pan.gender === '女' ? '男' : '女' },
      { ...item.pan, dayBoundary: { ...item.pan.dayBoundary, after23NewDay: 0 } },
      { ...item.pan, tieban: { ...item.pan.tieban, method: 'kunji' } },
      { ...item.pan, sections: [] },
    ];
    for (const bad of badPans) {
      const result = await prepareSingleTechniqueResults(source, ['tieban'], { calculate: async () => ({ result: { ...bad, snapshot: item.snapshot } }) });
      expect(result.self.tieban?.status).toBe('missing');
    }
  });

  it('全局日界变化后重新计算邵子，不能复用旧缓存', async () => {
    const first = cases.find(x => x.kind === 'shaozi' && x.params.date === '1988-05-20' && x.options.after23NewDay === 1 && x.options.lateZiHourUseNextDay === 1);
    const second = cases.find(x => x.kind === 'shaozi' && x.params.date === '1988-05-20' && x.options.after23NewDay === 0 && x.options.lateZiHourUseNextDay === 0);
    const source = { id: 'synthetic', params: first.params };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: Record<string, any>) => {
      const item = params.after23NewDay ? first : second;
      return { result: { ...item.pan, snapshot: item.snapshot } };
    });
    const before = await prepareSingleTechniqueResults(source, ['shaozi'], { calculate, cache });
    expect(before.self.shaozi?.content).toBe(first.snapshot);
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, ['shaozi'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['shaozi'], { calculate, cache });
    expect(after.self.shaozi?.content).toBe(second.snapshot);
    expect(calculate).toHaveBeenCalledTimes(2);
  });
});
});

describe("ai-automatic-cetian-reference", () => {
const cases: any[] = [...live.cases, ...variants.cases];
const paramsFor = (item: any) => ({ ...item.params, gender: item.params.gender === 'female' ? 0 : 1 });
const nativePan = (item: any) => ({
  ...item.expected,
  gender: item.expected.cetian.gender,
  cetian: { ...item.expected.cetian, completeCetianAvailable: true, coreChartAvailable: true },
});

afterEach(() => localStorage.removeItem('horosa.cetian.settings.v1'));

describe('策天自动挂载', () => {
  it.each(cases)('真实参考正文和选项完整通过校验 %#', item => {
    const params = cetianNativeParams(paramsFor(item));
    expect(buildCetianMountSnapshot(nativePan(item), params)).toBe(item.expected.snapshot);
  });

  it('尊重档案中的策天设置，并在档案无设置时使用工作台已保存设置', () => {
    localStorage.setItem('horosa.cetian.settings.v1', JSON.stringify({
      cetianMethod: 'kentang', cetianShowXiu: false, cetianLiunianYear: 2027,
    }));
    const birth = paramsFor(cases[0]);
    delete birth.method;
    delete birth.liunianYear;
    expect(cetianNativeParams(birth)).toMatchObject({ method: 'kentang', showXiu: false, liunianYear: 2027 });
    const own = cetianNativeParams({ ...birth, cetianShowXiu: true, cetianMethod: 'book', cetianLiunianYear: 2030 });
    expect(own).toMatchObject({ method: 'book', showXiu: true, liunianYear: 2030 });
    expect(cetianSettingsFingerprint(['cetian'])).toContain('kentang');
    expect(cetianSettingsFingerprint(['xianqin'])).toBeNull();
    localStorage.setItem('horosa.cetian.settings.v1', JSON.stringify({ cetianGender: 'male' }));
    expect(cetianNativeParams(birth).gender).toBe('female');
  });

  it('算法切换后，按实际生效的设置校验隐藏的另一算法选项', () => {
    const book = cases.find(item => item.params.method === 'book');
    const bookParams = cetianNativeParams({ ...paramsFor(book), lunarMode: 'classic', starOrder: 'forward' });
    expect(buildCetianMountSnapshot(nativePan(book), bookParams)).toBe(book.expected.snapshot);

    const original = cases.find(item => item.params.method === 'kentang');
    const originalParams = cetianNativeParams({ ...paramsFor(original),
      shenGongMode: 'literal', daxianMode: 'legacy', brightnessSchool: 'quanji' });
    expect(buildCetianMountSnapshot(nativePan(original), originalParams)).toBe(original.expected.snapshot);
  });

  it('拒绝错盘、错误设置、缺段、缺行或与盘面不一致的正文', () => {
    const item = cases[0], params = cetianNativeParams(paramsFor(item)), pan = nativePan(item);
    const zhuxu = { ...pan.yiyu.liunian.zhuxu };
    delete zhuxu['天庫'];
    for (const bad of [
      { ...pan, dateStr: '1988-05-01' },
      { ...pan, timezone: -5 },
      { ...pan, latitude: 32.2 },
      { ...pan, gender: '男' },
      { ...pan, cetian: { ...pan.cetian, completeCetianAvailable: false } },
      { ...pan, cetian: { ...pan.cetian, method: 'kentang' } },
      { ...pan, cetian: { ...pan.cetian, palaces: pan.cetian.palaces.slice(0, 11) } },
      { ...pan, yiyu: { ...pan.yiyu, xiu: null } },
      { ...pan, yiyu: { ...pan.yiyu, liunian: { ...pan.yiyu.liunian, zhuxu } } },
      { ...pan, sections: pan.sections.filter((s: any) => s.title !== '三日宫') },
      { ...pan, sections: pan.sections.map((s: any) => s.title === '运限' ? { ...s, rows: s.rows.slice(0, -1) } : s) },
      { ...pan, snapshot: '错误正文' },
    ]) expect(() => buildCetianMountSnapshot(bad, params)).toThrow();
  });
});
});
