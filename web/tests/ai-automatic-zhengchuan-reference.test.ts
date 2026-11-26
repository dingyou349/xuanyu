import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { computeZhengchuanReferenceMount, computeZhengchuanSnapshot } from '../src/ai/zhengchuanComputation';
import oracle from './fixtures/ai-zhengchuan-mount-v313-oracle.json';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ invokeChartRpc: rpc }));
const cases: any[] = oracle.cases;

beforeEach(() => {
  rpc.mockReset();
  rpc.mockImplementation(async (action, payload) => {
    const item = cases.find(candidate => candidate.request && JSON.stringify(candidate.request) === JSON.stringify(payload?.params));
    if (action !== 'shusuan/shaozi-natal' || !item) throw Error('unexpected native request');
    return { ResultCode: 0, Result: { completeShusuanReportAvailable: false, ...item.referenceResult } };
  });
});

describe('神数正传自动挂载对照参考端', () => {
  const lateBirth = { date: '2026-01-15', time: '23:30:00', zone: '+08:00',
    lon: 120, lat: 30, gender: 'female', timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };

  it.each(cases)('各流派的参考正文逐字匹配，铁板实际四柱单列 %#', async item => {
    const result = await computeZhengchuanReferenceMount(item.params, item.settings);
    expect(result.content).toBe(item.expected);
    if (item.pillars) {
      expect(result.sourceNote).toContain(item.pillars.join(' '));
      expect(result.content).toContain('| 四柱 | — |');
      expect(await computeZhengchuanSnapshot(item.params, item.settings))
        .toContain(`| 四柱 | ${item.pillars.join(' ')} |`);
    }
  });

  it.each(['tieban', 'liuqin'])('%s 自动挂载使用子初换日的农历及所得内容', async school => {
    const text = await computeZhengchuanSnapshot(lateBirth, { zcSchool: school });
    expect(text).toContain('| 农历 | 11月28日 |');
    if (school === 'tieban') {
      expect(text).toContain('| 本命数 | 478 |');
      expect(text).toContain('| 十二辟卦 | 大壯 |');
      expect(text).toContain('| 性格 | 1242 |');
    }
    const civil = await computeZhengchuanSnapshot({ ...lateBirth, after23NewDay: 0 }, { zcSchool: school });
    expect(civil).toContain('| 农历 | 11月27日 |');
  });

  it.each([
    ['2026-02-16', '| 农历 | 1月1日 |'],
    ['2025-07-24', '| 农历 | 6月1日（闰） |'],
    ['2025-08-22', '| 农历 | 7月1日 |'],
  ])('铁板自动挂载在 23 时跨月或跨闰月 %s', async (date, expected) => {
    const text = await computeZhengchuanSnapshot({ ...lateBirth, date }, { zcSchool: 'tieban' });
    expect(text).toContain(expected);
  });

  it('邵子自动挂载向原生计算传入换日后的农历和闰月', async () => {
    const item = cases.find(candidate => candidate.request);
    rpc.mockImplementationOnce(async (_action, payload) => {
      const output = structuredClone(item.referenceResult);
      output.reading.input = payload.params;
      return { ResultCode: 0, Result: { completeShusuanReportAvailable: false, ...output } };
    });
    const text = await computeZhengchuanSnapshot({ ...lateBirth, date: '2025-07-24' }, { zcSchool: 'shaozi' });
    expect(rpc).toHaveBeenCalledWith('shusuan/shaozi-natal', { params: expect.objectContaining({
      lunarMonth: 6, lunarDay: 1, isLeapMonth: true,
    }) });
    expect(text).toContain('| 农历 | 6月1日（闰） |');
  });

  it.each([
    { zcFatherAge: '11' }, { zcMotherAge: '100' }, { zcFatherAge: '' }, { zcFatherAge: '27.5' },
  ])('邵子自动挂载拒绝无效父母年龄 %#', async options => {
    await expect(computeZhengchuanSnapshot(lateBirth, { zcSchool: 'shaozi', ...options }))
      .rejects.toThrow('父母年龄须为 12 至 99 的整数');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('邵子自动挂载拒绝无效元运', async () => {
    await expect(computeZhengchuanSnapshot(lateBirth, { zcSchool: 'shaozi', zcYuan: 'invalid' }))
      .rejects.toThrow('请选择有效的元运');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('旧盘保存的无效邵子年龄不会经自动挂载绕过页面校验', async () => {
    const source = { id: 'old-record', params: { ...lateBirth, options: {
      zhengchuanSchool: 'shaozi', zhengchuanFatherAge: '11', zhengchuanMotherAge: '26',
    } } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('missing');
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ zcDadingYear: '2025' }, '所推流年应为 2026 至 2146 的整数'],
    [{ zcDadingYear: '2147' }, '所推流年应为 2026 至 2146 的整数'],
    [{ zcAge: '121' }, '虚岁应为 1 至 120 的整数'],
    [{ zcAge: '0' }, '虚岁应为 1 至 120 的整数'],
    [{ zcDayun: '甲丑' }, '大运须填写有效干支'],
  ] as const)('大定自动挂载拒绝无效手订参数 %#', async (options, error) => {
    await expect(computeZhengchuanSnapshot(lateBirth, { zcSchool: 'dading', ...options })).rejects.toThrow(error);
  });

  it('大定参考端自动挂载的数字零保留未选择的默认语义', async () => {
    const baseline = await computeZhengchuanSnapshot(lateBirth, { zcSchool: 'dading' });
    expect(await computeZhengchuanSnapshot(lateBirth, { zcSchool: 'dading', zcDadingYear: 0, zcAge: 0 }))
      .toBe(baseline);
  });

  it.each(cases)('按档案与所选流派生成完整正文 %#', async item => {
    const source = { id: 'synthetic', params: item.params, settings: { zhengchuan: item.settings }, result: {} };
    const calculate = vi.fn();
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan'], { calculate });
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toBe(item.expected);
    if (item.pillars) expect(result.self.zhengchuan?.sourceNote).toContain(item.pillars.join(' '));
    expect(calculate).not.toHaveBeenCalled();
    if (item.request) expect(rpc).toHaveBeenCalledWith('shusuan/shaozi-natal', { params: item.request });
    else expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    { index: 3, options: { zhengchuanSchool: 'shaozi', zhengchuanFatherAge: '38', zhengchuanMotherAge: '34', zhengchuanYuan: 'xia' } },
    { index: 4, options: { zhengchuanSchool: 'dading', zhengchuanDadingYear: '2026' } },
    { index: 5, options: { zhengchuanSchool: 'dading', zhengchuanDadingDayun: '辛巳', zhengchuanDadingXiaoyun: '甲子', zhengchuanDadingSuijun: '甲辰', zhengchuanDadingAge: '45' } },
    { index: 7, options: { zhengchuanSchool: 'liuqin', zhengchuanLiuqinHour: '午', zhengchuanLiuqinEnv: '明' } },
    { index: 9, options: { zhengchuanSchool: 'xinyi', zhengchuanXinyiItem: '兄弟', zhengchuanXinyiSound: '月', zhengchuanXinyiKe: '三刻', zhengchuanXinyiGong: '坤', zhengchuanXinyiZhi: '午', zhengchuanXinyiYushu: '3' } },
  ])('真实工作台保存的参数进入自动挂载 %#', async ({ index, options }) => {
    const item = cases[index];
    const source = { id: 'workbench', params: { ...item.params, options }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toBe(item.expected);
  });

  it('真实工作台的铁板求测时辰进入自动挂载', async () => {
    const item = cases[1];
    const params = { ...item.params, options: { zhengchuanSchool: 'tieban', zhengchuanAskGz: '乙丑' } };
    const page = await prepareSingleTechniqueResults({ id: 'workbench-tieban', params }, ['zhengchuan']);
    const reference = await prepareSingleTechniqueResults({ id: 'reference-tieban', params: item.params,
      settings: { zhengchuan: { zcSchool: 'tieban', zcAskGz: '乙丑' } } }, ['zhengchuan']);
    expect(page.self.zhengchuan?.status).toBe('ready');
    expect(page.self.zhengchuan?.content).toContain('| 求测时辰 | 乙丑 |');
    expect(page.self.zhengchuan?.content).toBe(reference.self.zhengchuan?.content);
  });

  it.each([
    { index: 1, options: { zhengchuanSchool: 'xinyi', zhengchuanAskGz: '乙丑' } },
    { index: 3, options: { zhengchuanSchool: 'tieban', zhengchuanFatherAge: '40', zhengchuanMotherAge: '41', zhengchuanYuan: 'shang' } },
    { index: 4, options: { zhengchuanSchool: 'tieban', zhengchuanDadingYear: '2025' } },
    { index: 7, options: { zhengchuanSchool: 'tieban', zhengchuanLiuqinHour: '子', zhengchuanLiuqinEnv: '晴' } },
    { index: 9, options: { zhengchuanSchool: 'tieban', zhengchuanXinyiItem: '父母', zhengchuanXinyiSound: '日', zhengchuanXinyiKe: '一刻', zhengchuanXinyiGong: '乾', zhengchuanXinyiZhi: '子', zhengchuanXinyiYushu: '1' } },
  ])('专属设置优先于同一参数的工作台保存值 %#', async ({ index, options }) => {
    const item = cases[index];
    const source = { id: 'overrides', params: { ...item.params, options }, settings: { zhengchuan: item.settings }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toBe(item.expected);
  });

  it('铁板专属求测时辰覆盖工作台已保存值', async () => {
    const item = cases[1];
    const source = { id: 'tieban-override', params: { ...item.params,
      options: { zhengchuanSchool: 'tieban', zhengchuanAskGz: '甲子' } },
      settings: { zhengchuan: { zcSchool: 'tieban', zcAskGz: '乙丑' } } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toContain('| 求测时辰 | 乙丑 |');
  });

  it('显式清空的专属求测时辰沿用本命时柱，不回退到页面保存值', async () => {
    const item = cases[1];
    const source = { id: 'tieban-clear', params: { ...item.params,
      options: { zhengchuanSchool: 'tieban', zhengchuanAskGz: '乙丑' } },
      settings: { zhengchuan: { zcSchool: 'tieban', zcAskGz: '' } } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toContain('| 求测时辰 | 甲子 |');
  });

  it('较高层的工作台字段覆盖较低层的参考字段，显式清空仍生效', async () => {
    const item = cases[1];
    const source = { id: 'workbench-override', params: { ...item.params,
      options: { zcSchool: 'xinyi', zcAskGz: '乙丑' } },
      settings: { zhengchuan: { zhengchuanSchool: 'tieban', zhengchuanAskGz: '' } } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toContain('| 求测时辰 | 甲子 |');
    expect(result.self.zhengchuan?.content).not.toContain('铁算心易');
  });

  it('同一层两种字段并存时采用参考字段，包括空值清除', async () => {
    const item = cases[1];
    const source = { id: 'same-layer', params: item.params, settings: { zhengchuan: {
      zcSchool: 'tieban', zhengchuanSchool: 'xinyi', zcAskGz: '', zhengchuanAskGz: '乙丑',
    } } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(result.self.zhengchuan?.content).toContain('| 求测时辰 | 甲子 |');
    expect(result.self.zhengchuan?.content).not.toContain('铁算心易');
  });

  it('同一命盘保存的工作台流派改变后不会复用旧挂载缓存', async () => {
    const item = cases[0];
    const cache = createTechniqueComputationCache();
    const source = (school: string) => ({ id: 'same-chart', params: { ...item.params,
      options: { zhengchuanSchool: school } } });
    const first = await prepareSingleTechniqueResults(source('xinyi'), ['zhengchuan'], { cache });
    const second = await prepareSingleTechniqueResults(source('liuqin'), ['zhengchuan'], { cache });
    expect(first.self.zhengchuan?.status).toBe('ready');
    expect(first.self.zhengchuan?.content).toContain('| 流派 | 铁算心易（查询层） |');
    expect(second.self.zhengchuan?.status).toBe('ready');
    expect(second.self.zhengchuan?.content).toContain('| 流派 | 六亲属相姓氏断 |');
    expect(second.self.zhengchuan?.content).not.toBe(first.self.zhengchuan?.content);
  });

  it('双盘分别使用本人的性别、四柱和各自设置，不串用结果', async () => {
    const selected = cases.filter(item => item.request);
    const source = (item: any, id: string) => ({ id, params: item.params, settings: { zhengchuan: item.settings } });
    const result = await preparePairTechniqueResults(source(selected[0], 'self'), source(selected[1], 'other'), ['zhengchuan']);
    expect(result.self.zhengchuan?.content).toBe(selected[0].expected);
    expect(result.partner.zhengchuan?.content).toBe(selected[1].expected);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('铁板挂载保留参考端空白字段，并在附注显示实际计算四柱', async () => {
    const item = cases.find(candidate => candidate.pillars);
    const source = { id: 'synthetic', params: item.params, settings: { zhengchuan: item.settings } };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.content).toContain('| 四柱 | — |');
    expect(result.self.zhengchuan?.sourceNote).toContain(item.pillars.join(' '));
  });

  it('后端返回另一份输入或缺失结果时保持缺失状态', async () => {
    const item = cases.find(candidate => candidate.request);
    const source = { id: 'synthetic', params: item.params, settings: { zhengchuan: item.settings } };
    const wrong = structuredClone(item.referenceResult);
    wrong.reading.input.fatherAge++;
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: { completeShusuanReportAvailable: false, ...wrong } });
    expect((await prepareSingleTechniqueResults(source, ['zhengchuan'])).self.zhengchuan?.status).toBe('missing');
    rpc.mockResolvedValueOnce({ ResultCode: 0, Result: {} });
    expect((await prepareSingleTechniqueResults(source, ['zhengchuan'])).self.zhengchuan?.status).toBe('missing');
  });
});
