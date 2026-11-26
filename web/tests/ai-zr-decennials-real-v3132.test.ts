import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { saveDecennialSetting } from '../src/direction/decennialsSettings';
import { natalIdentityFixture } from './fixtures/natalIdentityFixture';
import * as bridge from '../src/platform/tauriBridge';
const oracle:any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-zr-decennials-real-v3132-oracle.json.gz'))).toString('utf8'));

const source = { id:'real-zr-decennials-case', kind:'astrology', params:{
  date:'1990-04-12', time:'08:30:00', zone:'+08:00', latitude:39.9, longitude:116.4, gender:'male', hsys:1, zodiacal:0,
} };
const natal = oracle.localNatal;
const calculate = vi.fn(async (kind:string, params:any) => ({ kind, params, result:natal }));
const originalTimezone = process.env.TZ;
beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow)); localStorage.clear(); calculate.mockClear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ = originalTimezone; });

describe('真实本命盘黄道释放与十年大运同案例对照', () => {
  it.each(oracle.zrCases as Array<{id:string;tree:string;opts:any;expected:string}>)('黄道释放 $id：本地盘、期表及档案选层与参考完整正文一致', async item => {
    const tree = oracle.localTrees[item.tree];
    let index = 0, jd = natal.chart.date.jd;
    const native = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (endpoint, payload:any) => {
      const row = tree[index++]!;
      expect(endpoint).toBe('western/timing/compute');
      expect(payload).toMatchObject({ method:'zr-level', sign:row.sign, zone:'+08:00', levelIdx:0, stopLevelIdx:3 });
      expect(payload.jd).toBeCloseTo(jd, 6);
      jd += row.days;
      return { ResultCode:0, completeWesternTimingAvailable:false, Result:row } as any;
    });
    const input = { ...source, settings:{ zodialrelease:item.opts } };
    const result = await prepareSingleTechniqueResults(input, ['zodialrelease'], { calculate });
    expect(result.self.zodialrelease?.status, result.self.zodialrelease?.content).toBe('ready');
    expect(result.self.zodialrelease?.content).toBe(item.expected);
    expect(native).toHaveBeenCalledTimes(tree.length);
    expect(calculate).toHaveBeenCalledWith('astrology', expect.objectContaining({date:'1990-04-12',time:'08:30:00'}), undefined);
  });

  it.each(oracle.decCases as Array<{id:string;opts:any;expected:string}>)('十年大运 $id：本地盘及档案选层与参考完整正文一致', async item => {
    const input = { ...source, settings:{ decennials:item.opts } };
    const result = await prepareSingleTechniqueResults(input, ['decennials'], { calculate });
    expect(result.self.decennials?.status, result.self.decennials?.content).toBe('ready');
    expect(result.self.decennials?.content).toBe(item.expected);
  });

  it.each(['zodialrelease', 'zodiacalrelease', 'decennials'] as const)(
    '%s：档案恒星黄道、岁差、宫制及福点反转参与同盘重算', async key => {
      const variant = oracle.variant;
      const tree = oracle.localTrees[variant.zr.tree];
      let index = 0;
      const native = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (_endpoint, payload:any) => {
        const row = tree[index++]!;
        expect(payload.sign).toBe(row.sign);
        return { ResultCode:0, completeWesternTimingAvailable:false, Result:row } as any;
      });
      const calcVariant = vi.fn(async (kind:string, params:any) => ({ kind, params, result:variant.localNatal }));
      const opts = key === 'decennials' ? variant.dec.opts : variant.zr.opts;
      const input = { ...source, params:{ ...source.params, hsys:0, zodiacal:1, siderealAyanamsa:'lahiri', lotReversal:0 }, settings:{ [key]:opts } };
      const result = await prepareSingleTechniqueResults(input, [key], { calculate:calcVariant });
      expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
      expect(result.self[key]?.content).toBe(key === 'decennials' ? variant.dec.expected : variant.zr.expected);
      expect(calcVariant).toHaveBeenCalledWith('astrology', expect.objectContaining({
        hsys:0, zodiacal:1, siderealAyanamsa:'lahiri', lotReversal:0, latitude:39.9, longitude:116.4,
      }), undefined);
      expect(native).toHaveBeenCalledTimes(key === 'decennials' ? 0 : tree.length);
    },
  );

  it('旧拼写选择读取新拼写的档案设置', async () => {
    const item = oracle.zrCases.find((value:any) => value.id === 'spirit_l4');
    const tree = oracle.localTrees[item.tree];
    let index = 0;
    vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (_endpoint, payload:any) => {
      const row = tree[index++]!;
      expect(payload.sign).toBe(row.sign);
      return { ResultCode:0, completeWesternTimingAvailable:false, Result:row } as any;
    });
    const result = await prepareSingleTechniqueResults(
      { ...source, settings:{ zodiacalrelease:item.opts } }, ['zodialrelease'], { calculate },
    );
    expect(result.self.zodialrelease?.status, result.self.zodialrelease?.content).toBe('ready');
    expect(result.self.zodialrelease?.content).toBe(item.expected);
    expect(index).toBe(tree.length);
  });

  it.each(['zodialrelease', 'zodiacalrelease', 'decennials'] as const)(
    '%s：缓存复用，同盘参数、技法选项和导出分钟变化均失效', async key => {
      const isZr = key !== 'decennials';
      const initial = isZr ? oracle.zrCases[0] : oracle.decCases[0];
      const changed = isZr ? oracle.zrCases.find((value:any) => value.id === 'fortune_l2') : oracle.decCases[1];
      const variant = isZr ? oracle.variant.zr : oracle.variant.dec;
      let tree = isZr ? oracle.localTrees[initial.tree] : [];
      let index = 0;
      const native = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (_endpoint, payload:any) => {
        const row = tree[index++]!;
        expect(payload.sign).toBe(row.sign);
        return { ResultCode:0, completeWesternTimingAvailable:false, Result:row } as any;
      });
      const calc = vi.fn(async (kind:string, params:any) => ({
        kind, params, result: params.zodiacal === 1 ? oracle.variant.localNatal : natal,
      }));
      const cache = createTechniqueComputationCache();
      const run = async (input:any) => {
        const result = await prepareSingleTechniqueResults(input, [key], { calculate:calc, cache });
        expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
        return result.self[key]!.content;
      };
      const first = { ...source, settings:{ [key]:initial.opts } };
      expect(await run(first)).toBe(initial.expected);
      expect(await run(first)).toBe(initial.expected);
      expect(calc).toHaveBeenCalledTimes(1);
      expect(native).toHaveBeenCalledTimes(isZr ? tree.length : 0);

      const next = { ...source, settings:{ [key]:changed.opts } };
      if (isZr) { tree = oracle.localTrees[changed.tree]; index = 0; }
      expect(await run(next)).toBe(changed.expected);
      expect(calc).toHaveBeenCalledTimes(2);

      const sidereal = { ...source, params:{ ...source.params, hsys:0, zodiacal:1, siderealAyanamsa:'lahiri', lotReversal:0 }, settings:{ [key]:variant.opts } };
      if (isZr) { tree = oracle.localTrees[variant.tree]; index = 0; }
      expect(await run(sidereal)).toBe(variant.expected);
      expect(calc).toHaveBeenCalledTimes(3);
      expect(calc).toHaveBeenLastCalledWith('astrology', expect.objectContaining({ hsys:0, zodiacal:1, siderealAyanamsa:'lahiri', lotReversal:0 }), undefined);

      vi.advanceTimersByTime(60_000);
      if (isZr) index = 0;
      expect(await run(sidereal)).toBe(variant.expected.replace('导出时刻：2026-11-10 12:30', '导出时刻：2026-11-10 12:31'));
      expect(calc).toHaveBeenCalledTimes(4);
    },
  );

  it('十年大运继承页面口径，档案显式选项优先，页面设置变化使缓存失效', async () => {
    const jupiter = oracle.decCases.find((value:any) => value.id === 'jupiter_l2');
    const saturn = oracle.decCases.find((value:any) => value.id === 'saturn_l3');
    const writePage = (opts:any) => {
      saveDecennialSetting('startMode', opts.startMode);
      saveDecennialSetting('orderType', opts.orderType);
      saveDecennialSetting('dayMethod', opts.dayMethod);
      saveDecennialSetting('calendarType', opts.calendarType);
    };
    const calc = vi.fn(async (kind:string, params:any) => ({ kind, params, result:natal }));
    const cache = createTechniqueComputationCache();
    const run = async (input:any) => {
      const result = await prepareSingleTechniqueResults(input, ['decennials'], { calculate:calc, cache });
      expect(result.self.decennials?.status, result.self.decennials?.content).toBe('ready');
      return result.self.decennials!.content;
    };

    writePage(jupiter.opts);
    const inherited = { ...source, settings:{ decennials:{ aiMode:'l2_in_l1', aiL1Idx:2 } } };
    expect(await run(inherited)).toBe(jupiter.expected);
    expect(await run(inherited)).toBe(jupiter.expected);
    expect(calc).toHaveBeenCalledTimes(1);
    saveDecennialSetting('orderType', 'zodiacal');
    const afterPageChange = await run(inherited);
    expect(afterPageChange).toContain('起运主星：木星');
    expect(afterPageChange).toContain('分配次序：实际黄道次序');
    expect(afterPageChange).not.toBe(jupiter.expected);
    expect(calc).toHaveBeenCalledTimes(2);

    writePage(jupiter.opts);
    saveDecennialSetting('startMode', 'Saturn');
    const partialOverride = { ...source, settings:{ decennials:{ startMode:'Jupiter', aiMode:'l2_in_l1', aiL1Idx:2 } } };
    expect(await run(partialOverride)).toBe(jupiter.expected);
    const explicit = { ...source, settings:{ decennials:saturn.opts } };
    expect(await run(explicit)).toBe(saturn.expected);
  });

  it.each([
    ['startMode', 'Saturn', '起运主星：土星'],
    ['dayMethod', 'valens', '日限体系：Valens（精确）'],
    ['calendarType', 'calendar_360', '时间口径：360天/年（按30天/月换算）'],
  ] as const)('页面 %s 改选使同一档案缓存失效', async (field, value, label) => {
    const jupiter = oracle.decCases.find((item:any) => item.id === 'jupiter_l2');
    saveDecennialSetting('startMode', jupiter.opts.startMode);
    saveDecennialSetting('orderType', jupiter.opts.orderType);
    saveDecennialSetting('dayMethod', jupiter.opts.dayMethod);
    saveDecennialSetting('calendarType', jupiter.opts.calendarType);
    const input = { ...source, settings:{ decennials:{ aiMode:'l2_in_l1', aiL1Idx:2 } } };
    const calc = vi.fn(async (kind:string, params:any) => ({ kind, params, result:natal }));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(input, ['decennials'], { calculate:calc, cache });
    expect(first.self.decennials?.content).toBe(jupiter.expected);
    saveDecennialSetting(field, value);
    const changed = await prepareSingleTechniqueResults(input, ['decennials'], { calculate:calc, cache });
    expect(changed.self.decennials?.status).toBe('ready');
    expect(changed.self.decennials?.content).toContain(label);
    expect(changed.self.decennials?.content).not.toBe(jupiter.expected);
    expect(calc).toHaveBeenCalledTimes(2);
  });

  it('计算途中页面设置改变不会把旧十年大运写入新设置的缓存', async () => {
    const jupiter = oracle.decCases.find((item:any) => item.id === 'jupiter_l2');
    saveDecennialSetting('startMode', jupiter.opts.startMode);
    saveDecennialSetting('orderType', jupiter.opts.orderType);
    saveDecennialSetting('dayMethod', jupiter.opts.dayMethod);
    saveDecennialSetting('calendarType', jupiter.opts.calendarType);
    const input = { ...source, settings:{ decennials:{ aiMode:'l2_in_l1', aiL1Idx:2 } } };
    const cache = createTechniqueComputationCache();
    let finish!: () => void;
    let calls = 0;
    const calc = vi.fn((kind:string, params:any) => ++calls === 1
      ? new Promise<any>(resolve => { finish = () => resolve({ kind, params, result:natal }); })
      : Promise.resolve({ kind, params, result:natal }));
    const previous = prepareSingleTechniqueResults(input, ['decennials'], { calculate:calc, cache });
    expect(calc).toHaveBeenCalledTimes(1);
    saveDecennialSetting('startMode', 'Saturn');
    finish();
    const stale = await previous;
    expect(stale.self.decennials?.content).toBe(jupiter.expected);
    expect(cache.get(input, 'decennials')).toBeUndefined();
    const current = await prepareSingleTechniqueResults(input, ['decennials'], { calculate:calc, cache });
    expect(current.self.decennials?.status).toBe('ready');
    expect(current.self.decennials?.content).toContain('起运主星：土星');
    expect(calc).toHaveBeenCalledTimes(2);
  });

  it.each(['zodialrelease', 'zodiacalrelease', 'decennials'] as const)(
    '%s：错误或不完整的真实盘回包不会挂载，也不会请求黄道释放期表', async key => {
      const { source:input, wrong } = natalIdentityFixture();
      let current = wrong[0];
      const calc = vi.fn(async (kind:string, params:any) => ({ kind, params, result:current }));
      const native = vi.spyOn(bridge, 'invokeUniversalBackendRpc');
      for (const invalid of wrong) {
        current = invalid;
        const result = await prepareSingleTechniqueResults(input, [key], { calculate:calc });
        expect(result.self[key]?.status).toBe('missing');
        expect(native).not.toHaveBeenCalled();
      }
    },
  );
});
