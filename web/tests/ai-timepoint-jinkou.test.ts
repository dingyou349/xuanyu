import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { buildTimepointJinkouContext, hasCaseTechniqueCalculation, prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';

const { calculate } = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({
  ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate,
}));

const source = buildQuickMountSource('event', {
  date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4,
  cityName: '合成地点', name: '合成起课', gender: 'female',
}, 'synthetic');
const calendar = { nongli: { birth: '2001-02-03 04:05:06', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } } };

beforeEach(() => {
  vi.resetAllMocks();
  calculate.mockImplementation(async request => request.kind === 'liureng-gods'
    ? { result: { liureng: calendar } } : { result: { chart: { isDiurnal: false } } });
});

describe('AI 即时金口诀', () => {
  it('按同一时地的直接时间和真实昼夜起课，自动取时支及日干五行', async () => {
    const value = await buildTimepointJinkouContext(source);
    expect(value.status, value.content).toBe('ready');
    expect(value.sourceNote).toContain('默认金口诀');
    expect(value.content).toContain('日期：2001-02-03 04:05:06');
    expect(value.content).toContain('地分：寅');
    expect(value.content).toContain('十二长生五行：火');
    expect(value.content).toContain('夜占（真实地平·日出日落）');
    expect(value.content).toContain('[金口诀四位]');
    expect(value.content).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4,
      options: expect.objectContaining({ timeAlg: 1 }),
    }) }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({
      date: '2001-02-03', time: '04:05:06', zone: '+05:30', latitude: 39.9, longitude: 116.4,
    }) }));
  });

  it('四柱、真实昼夜或时地缺失时显示缺失，不用上一次结果或估计值', async () => {
    calculate.mockImplementationOnce(async () => ({ result: {} }));
    expect((await buildTimepointJinkouContext(source)).status).toBe('missing');
    calculate.mockImplementation(async request => request.kind === 'liureng-gods'
      ? { result: { liureng: calendar } } : { result: { chart: {} } });
    expect((await buildTimepointJinkouContext(source)).status).toBe('missing');
    expect((await buildTimepointJinkouContext({ ...source, params: { ...source.params, date: '2001-02-30' } })).status).toBe('missing');
  });

  it('作为即时或其他事盘的独立技法发布，不将默认重算当成已存金口诀盘', async () => {
    const other = { ...source, kind: 'taiyi', aiSource: { namespace: 'local', id: 'other' } };
    expect(hasCaseTechniqueCalculation(other, ['jinkou'])).toBe(true);
    const progress = vi.fn();
    const result = await prepareCaseTechniqueResults(other, ['jinkou'], { onProgress: progress });
    expect(result.self.jinkou.status, result.self.jinkou.content).toBe('ready');
    expect(result.self.jinkou.sourceNote).toContain('按事盘时间补算');
    expect(progress).toHaveBeenCalledTimes(1);
    const saved = { ...other, kind: 'jinkou' };
    expect(hasCaseTechniqueCalculation(saved, ['jinkou'])).toBe(true);
    expect((await prepareCaseTechniqueResults(saved, ['jinkou'])).self.jinkou.status).toBe('missing');
  });

  it('取消后丢弃迟到数据，不发布给当前来源', async () => {
    let release!: (value: unknown) => void;
    calculate.mockImplementation(request => request.kind === 'liureng-gods'
      ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ result: { chart: { isDiurnal: false } } }));
    const controller = new AbortController(), onProgress = vi.fn();
    const pending = prepareCaseTechniqueResults(source, ['jinkou'], { signal: controller.signal, onProgress });
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    controller.abort(); release({ result: { liureng: calendar } });
    await expect(pending).rejects.toThrow(/取消/);
    expect(onProgress).not.toHaveBeenCalled();
  });
});
