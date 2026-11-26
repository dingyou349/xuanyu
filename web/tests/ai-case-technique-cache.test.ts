import { beforeEach, expect, it, vi } from 'vitest';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { pairComputationSignature } from '../src/ai/pairContext';
import { cachedCaseTechniqueResults, createCaseTechniqueCache, hasCaseTechniqueCalculation, prepareCaseTechniqueResults, TIMEPOINT_BATCH_TECHNIQUES } from '../src/ai/caseTechniqueComputation';
import { writeGlobalSettings } from '../src/shell/globalSettings';

const { liureng, calculate, guiceRpc } = vi.hoisted(() => ({ liureng: vi.fn(), calculate: vi.fn(), guiceRpc: vi.fn() }));
vi.mock('../src/ai/savedLiurengContext', () => ({ buildSavedLiurengContext: liureng }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/renderers/cnyibuNativeRpc', () => ({ invokeCnyibuNativeResult: guiceRpc }));

const source = buildQuickMountSource('event', { date: '2001-02-03', time: '04:05:06', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, cityName: '合成地点', name: '合成起课', gender: 'female' }, 'synthetic');
const ready = (content: string) => ({ status: 'ready' as const, content });

beforeEach(() => { vi.resetAllMocks(); liureng.mockResolvedValue(ready('六壬结果')); });

it('即时皇极轨策按占时起卦，缓存随日界更新且不会用于存档', async () => {
  const event = buildQuickMountSource('event', { date: '2020-06-01', time: '12:00:00', zone: '+08:00',
    latitude: 30, longitude: 120, cityName: '', name: '轨策对照', gender: 'male' }, 'guice-reference');
  const qi = { up: '艮', lo: '坎', dongYao: 4, fa: 'time' };
  const pan = { gua: qi, yan: {}, bian: {}, duan: {}, ying: {} };
  guiceRpc.mockResolvedValueOnce(qi).mockResolvedValueOnce(pan).mockResolvedValueOnce('[占事直断]\n山水蒙');
  const cache = createCaseTechniqueCache();
  try {
    expect(hasCaseTechniqueCalculation(event, ['guice'])).toBe(true);
    expect(TIMEPOINT_BATCH_TECHNIQUES).toContain('guice');
    expect((await prepareCaseTechniqueResults(event, ['guice'], { cache })).self.guice).toMatchObject(ready('[占事直断]\n山水蒙'));
    expect(guiceRpc.mock.calls.map(([endpoint, request]) => [endpoint, request.method])).toEqual([
      ['cnyibu/guice-complete-native', 'qiGua'], ['cnyibu/guice-full-pan-native', 'buildGuicePan'],
      ['cnyibu/guice-full-pan-native', 'buildGuiceSnapshotText'],
    ]);
    expect(guiceRpc.mock.calls[0][1].args).toEqual(['time', expect.objectContaining({
      year: 2020, yearZhi: '子', monthZhi: '巳', lunarMonth: 4, lunarDay: 10, hourZhi: '午',
    })]);
    expect(guiceRpc.mock.calls[2][1].args).toEqual([pan, {}]);
    await prepareCaseTechniqueResults(event, ['guice'], { cache });
    expect(guiceRpc).toHaveBeenCalledTimes(3);
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    expect(cachedCaseTechniqueResults(cache, event, ['guice']).self.guice).toBeUndefined();
    const archive = { ...event, kind: 'guice', aiSource: { namespace: 'archive', id: 'guice-saved' }, result: {} };
    expect((await prepareCaseTechniqueResults(archive, ['guice'], { cache })).self.guice.status).toBe('missing');
    const foreign = { ...archive, kind: 'qimen' };
    expect(hasCaseTechniqueCalculation(foreign, ['guice'])).toBe(false);
    expect((await prepareCaseTechniqueResults(foreign, ['guice'], { cache })).self.guice).toBeUndefined();
    expect(guiceRpc).toHaveBeenCalledTimes(3);
  } finally {
    localStorage.removeItem('globalSetup');
  }
});

it('新增技法时立即展示已有结果，只计算新增项，缓存中的缺失可以重试', async () => {
  const cache = createCaseTechniqueCache();
  await prepareCaseTechniqueResults(source, ['liureng'], { cache });
  let release!: (value: unknown) => void;
  calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
  const keys = ['liureng', 'taiyi'];
  expect(cachedCaseTechniqueResults(cache, source, keys)).toMatchObject({
    signature: pairComputationSignature(source, null, keys), self: { liureng: ready('六壬结果') },
  });
  const progress = vi.fn();
  const pending = prepareCaseTechniqueResults(source, keys, { cache, onProgress: progress });
  await vi.waitFor(() => expect(calculate).toHaveBeenCalled());
  expect(progress).toHaveBeenCalledWith(expect.objectContaining({ self: { liureng: ready('六壬结果') } }));
  expect(liureng).toHaveBeenCalledTimes(1);
  release({ result: {} });
  expect((await pending).self.taiyi.status).toBe('missing');
  liureng.mockResolvedValueOnce({ status: 'missing', content: '暂时不可用' });
  const other = { ...source, params: { ...source.params, time: '05:05:06' } };
  await prepareCaseTechniqueResults(other, ['liureng'], { cache });
  expect((await prepareCaseTechniqueResults(other, ['liureng'], { cache })).self.liureng.status).toBe('ready');
  expect(liureng).toHaveBeenCalledTimes(3);
});

it('时地、计算选项、盘面结果、来源类别和独立会话变化不会共享结果', async () => {
  const cache = createCaseTechniqueCache();
  const variants = [source,
    { ...source, params: { ...source.params, time: '05:05:06' } },
    { ...source, params: { ...source.params, options: { timeAlg: 1 } } },
    { ...source, result: { different: true } },
    { ...source, aiSource: { ...source.aiSource, namespace: 'archive' } },
  ];
  for (const chart of variants) await prepareCaseTechniqueResults(chart, ['liureng'], { cache });
  expect(liureng).toHaveBeenCalledTimes(variants.length);
  await prepareCaseTechniqueResults(variants.at(-1), ['liureng'], { cache: createCaseTechniqueCache() });
  expect(liureng).toHaveBeenCalledTimes(variants.length + 1);
  expect(pairComputationSignature(source, null, ['liureng']))
    .not.toBe(pairComputationSignature(variants.at(-1), null, ['liureng']));
});

it('切盘后迟到结果不能污染缓存，即使来源又切回原盘', async () => {
  const cache = createCaseTechniqueCache();
  let release!: (value: unknown) => void;
  liureng.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
  const controller = new AbortController();
  const old = prepareCaseTechniqueResults(source, ['liureng'], { cache, signal: controller.signal });
  await vi.waitFor(() => expect(liureng).toHaveBeenCalledTimes(1));
  const other = { ...source, params: { ...source.params, time: '05:05:06' } };
  await prepareCaseTechniqueResults(other, ['liureng'], { cache });
  liureng.mockResolvedValueOnce(ready('新盘结果'));
  await prepareCaseTechniqueResults(source, ['liureng'], { cache });
  controller.abort(); release(ready('迟到的旧结果'));
  await expect(old).rejects.toThrow(/取消/);
  expect(cachedCaseTechniqueResults(cache, source, ['liureng']).self.liureng.content).toBe('新盘结果');
  expect(liureng).toHaveBeenCalledTimes(3);
});

it('没有取消信号的旧请求也不能覆盖后来切回的同一来源', async () => {
  const cache = createCaseTechniqueCache();
  let release!: (value: unknown) => void;
  liureng.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
  const old = prepareCaseTechniqueResults(source, ['liureng'], { cache });
  await vi.waitFor(() => expect(liureng).toHaveBeenCalledTimes(1));
  await prepareCaseTechniqueResults({ ...source, result: { changed: true } }, ['liureng'], { cache });
  liureng.mockResolvedValueOnce(ready('当前结果'));
  await prepareCaseTechniqueResults(source, ['liureng'], { cache });
  release(ready('过期结果'));
  await old;
  expect(cachedCaseTechniqueResults(cache, source, ['liureng']).self.liureng.content).toBe('当前结果');
});
