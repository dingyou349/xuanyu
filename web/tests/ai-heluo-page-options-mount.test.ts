import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { heluoSnapshotFromNative } from '../src/ai/original/shusuan/adapters-b';
import oracle from './fixtures/ai-shusuan-mount-reference-expanded.json';
import heluoNative from './fixtures/heluo-native-auto-birth-original-ui.json';
import heluoFull from './fixtures/heluo-full-snapshot-original-ui.json';

const previousTimezone = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Shanghai'; });
afterAll(() => {
  if (previousTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = previousTimezone;
});

describe('河洛页面设置进入命盘挂载', () => {
  it('保留页面使用的流年次步字段', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'liunianStep2-sequential')!;
    const source = { id: 'page-step', params: item.params,
      settings: { heluo: { liuNianStep2: 'sequential' } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toBe(item.expected);
  });

  it('更高层的流年次步覆盖较低层的旧拼写', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'liunianStep2-sequential')!;
    for (const [older, newer] of [
      [{ liunianStep2: 'ying' }, { liuNianStep2: 'sequential' }],
      [{ liuNianStep2: 'ying' }, { liunianStep2: 'sequential' }],
    ]) {
      const source = { id: 'page-step-layered', params: { ...item.params, options: older },
        settings: { heluo: newer }, result: {} };
      const result = await prepareSingleTechniqueResults(source, ['heluo']);
      expect(result.self.heluo?.content).toBe(item.expected);
    }
  });

  it('保留页面接受的黄帝纪年偏移 0', async () => {
    const item = oracle.heluo.find(case_ => case_.id === 'huangdiOffset-2698')!;
    const source = { id: 'page-offset', params: item.params,
      settings: { heluo: { huangdiOffset: '0' } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo']);
    expect(result.self.heluo?.status).toBe('ready');
    // 1985-01-01 falls in the previous 干支 year; the reference's jiNian
    // calculates 黄帝纪年 = 干支年 + offset and explicitly accepts zero.
    expect(result.self.heluo?.content).toContain('纪年：黄帝1984年');
  });

  it('高级手工四柱与阴阳令使用工作台的原生计算和快照', async () => {
    const item = oracle.heluo[0]!;
    const { fourPillars: _fourPillars, ...nativeParts } = heluoNative.expected;
    const native = { ...nativeParts, completeShusuanReportAvailable: false };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>, _signal?: AbortSignal) => ({ ResultCode: 0, Result: native }));
    const source = { id: 'manual-page', params: { ...item.params, options: {
      heluoAdvanced: true, heluoSourceMode: 'manual', heluoYearPillar: '甲子',
      heluoMonthPillar: '丙寅', heluoDayPillar: '辛丑', heluoHourPillar: '戊子',
      heluoYangLing: 'yin', ziShuMode: 'single', jiGongMode: 'legacy', huangdiOffset: '0',
    } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo'], { calculate });
    expect(calculate).toHaveBeenCalledWith('heluo-native-manual', expect.objectContaining({
      fourPillars: { year: '甲子', month: '丙寅', day: '辛丑', hour: '戊子' },
      monthZhi: '寅', hourZhi: '子', monthYangLing: false,
      opts: expect.objectContaining({ ziShuMode: 'single', jiGongMode: 'legacy', huangdiOffset: 0 }),
    }), undefined);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toContain('四柱来源：手工指定');
    expect(result.self.heluo?.content).toContain('甲子 丙寅 辛丑 戊子');
    expect(result.self.heluo?.content).toContain('节气阴阳令：强制阴令');
    expect(result.self.heluo?.content).toContain(heluoSnapshotFromNative(native, calculate.mock.calls[0]![1]));
  });

  it('高级手工四柱不完整时拒绝使用本命四柱冒充结果', async () => {
    const item = oracle.heluo[0]!;
    const calculate = vi.fn();
    const source = { id: 'manual-incomplete', params: { ...item.params, options: {
      heluoAdvanced: true, heluoSourceMode: 'manual', heluoYearPillar: '甲子',
      heluoMonthPillar: '', heluoDayPillar: '辛丑', heluoHourPillar: '戊子',
    } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo'], { calculate });
    expect(result.self.heluo?.status).toBe('missing');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('高级出生选项保留经纬度、日界、南半球月柱与时间取法', async () => {
    const item = oracle.heluo[0]!;
    const { fourPillars, ...nativeParts } = heluoNative.expected;
    const native = { ...nativeParts, completeShusuanReportAvailable: false,
      birth: { fourPillars, ganzhiYearBase: 1990,
        rawParts: { year: 1990, month: 5, day: 18, hour: 23, minute: 30, second: 0 } },
      analysisStatus: 'verified', originalFullSnapshot: heluoFull.expected.base };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>, _signal?: AbortSignal) => ({ ResultCode: 0, Result: native }));
    const source = { id: 'advanced-birth', params: { ...item.params, date: '1990-05-18', time: '23:30:00', options: {
      heluoAdvanced: true, heluoSourceMode: 'birth', heluoTimeAlg: '3', heluoZone: '-05:00',
      heluoLongitude: '-74.006', heluoLatitude: '-33.87', heluoSouthMonth: 'chong',
      heluoAfter23NewDay: '0', heluoLateZiHourUseNextDay: '1', heluoYangLing: 'yang',
    } }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo'], { calculate });
    expect(calculate).toHaveBeenCalledWith('heluo-native-birth', expect.objectContaining({
      zone: '-05:00', timeAlg: 3, lon: -74.006, lat: '-33.87', southMonth: 'chong',
      after23NewDay: 0, lateZiHourUseNextDay: 1, monthYangLing: true,
    }), undefined);
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toContain('1990-05-18 23:30:00，时区 -05:00');
    expect(result.self.heluo?.content).toContain('时间取法：平太阳时（经度）');
    expect(result.self.heluo?.content).toContain('节气阴阳令：强制阳令');
    expect(result.self.heluo?.content).toContain(heluoFull.expected.base.trim());
  });

  it.each([
    [{ after23NewDay: '', lateZiHourUseNextDay: null }, 0, 1],
    [{ heluoAfter23NewDay: 1, heluoLateZiHourUseNextDay: 0 }, 1, 0],
  ])('高级出生模式按河洛、八字、随盘的顺序继承日界', async (heluo, after23NewDay, lateZiHourUseNextDay) => {
    const calculate = vi.fn(async () => ({ ResultCode: 1 }));
    const source = { id: 'heluo-inherited-day-rules', params: { ...oracle.heluo[0]!.params,
      after23NewDay: 1, lateZiHourUseNextDay: 0, options: { heluoAdvanced: true } },
      settings: { bazi: { after23NewDay: 0, lateZiHourUseNextDay: 1 }, heluo } };
    await prepareSingleTechniqueResults(source, ['heluo'], { calculate });
    expect(calculate).toHaveBeenCalledWith('heluo-native-birth', expect.objectContaining({ after23NewDay, lateZiHourUseNextDay }), undefined);
  });

  it('高级出生模式拒绝返回另一出生时间的原生报告', async () => {
    const { fourPillars, ...nativeParts } = heluoNative.expected;
    const native = { ...nativeParts, completeShusuanReportAvailable: false,
      birth: { fourPillars, ganzhiYearBase: 1990,
        rawParts: { year: 1990, month: 5, day: 19, hour: 23, minute: 30, second: 0 } },
      analysisStatus: 'verified', originalFullSnapshot: heluoFull.expected.base };
    const result = await prepareSingleTechniqueResults({ id: 'wrong-birth', params: {
      ...heluoNative.request, options: { heluoAdvanced: true, heluoSourceMode: 'birth' },
    } }, ['heluo'], { calculate: vi.fn(async () => ({ ResultCode: 0, Result: native })) });
    expect(result.self.heluo?.status).toBe('missing');
    expect(result.self.heluo?.content).not.toContain(heluoFull.expected.base.trim());
  });

  it('原生完整报告损坏时拒绝伪装成已就绪', async () => {
    const { fourPillars, ...nativeParts } = heluoNative.expected;
    const native = { ...nativeParts, completeShusuanReportAvailable: false,
      birth: { fourPillars, ganzhiYearBase: 1990,
        rawParts: { year: 1990, month: 5, day: 18, hour: 23, minute: 30, second: 0 } },
      analysisStatus: 'verified', originalFullSnapshot: '[起命] 不完整报告' };
    const result = await prepareSingleTechniqueResults({ id: 'damaged-report', params: {
      ...heluoNative.request, options: { heluoAdvanced: true, heluoSourceMode: 'birth' },
    } }, ['heluo'], { calculate: vi.fn(async () => ({ ResultCode: 0, Result: native })) });
    expect(result.self.heluo?.status).toBe('missing');
  });

  it('超出已验证节气范围时保留选运并明确标明命运判断缺失', async () => {
    const { fourPillars, ...nativeParts } = heluoNative.expected;
    const native = { ...nativeParts, completeShusuanReportAvailable: false,
      birth: { fourPillars, ganzhiYearBase: 1700,
        rawParts: { year: 1700, month: 5, day: 18, hour: 23, minute: 30, second: 0 } },
      analysisStatus: 'outside_verified_solar_term_range_1801_2398', originalFullSnapshot: null };
    const source = { id: 'outside-range', params: { ...heluoNative.request, date: '1700-05-18',
      options: { heluoAdvanced: true, heluoSourceMode: 'birth' } } };
    const result = await prepareSingleTechniqueResults(source, ['heluo'], {
      calculate: vi.fn(async () => ({ ResultCode: 0, Result: native })),
    });
    expect(result.self.heluo?.status).toBe('ready');
    expect(result.self.heluo?.content).toContain('节气化工及命运判断不在可信计算范围');
    expect(result.self.heluo?.content).toContain('[大限·岁运]');
    expect(result.self.heluo?.content).not.toContain('[命运篇]');
  });

  it('随盘南半球月柱选项使用支持该选项的原生计算', async () => {
    const item = oracle.heluo[0]!;
    const { fourPillars, ...nativeParts } = heluoNative.expected;
    const calculate = vi.fn(async (_kind: string, _params: Record<string, any>, _signal?: AbortSignal) => ({
      ResultCode: 0, Result: { ...nativeParts, completeShusuanReportAvailable: false,
        birth: { fourPillars, ganzhiYearBase: 1990,
          rawParts: { year: 1990, month: 5, day: 18, hour: 23, minute: 30, second: 0 } },
        analysisStatus: 'verified', originalFullSnapshot: heluoFull.expected.base },
    }));
    const source = { id: 'south-month', params: { ...item.params, date: '1990-05-18', time: '23:30:00', southMonth: 'chong' }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['heluo'], { calculate });
    expect(calculate).toHaveBeenCalledWith('heluo-native-birth', expect.objectContaining({ southMonth: 'chong' }), undefined);
    expect(result.self.heluo?.status).toBe('ready');
  });
});
