import { beforeEach, expect, it, vi } from 'vitest';
import { prepareAnnualContext } from '../src/ai/annualContext';

const { computeBazi, getActiveSiHuaGan } = vi.hoisted(() => ({ computeBazi: vi.fn(), getActiveSiHuaGan: vi.fn() }));
vi.mock('../src/platform/offline/offlineBazi', () => ({ computeBazi }));
vi.mock('../src/platform/zeri/ZiweiCalc.js', () => ({ calcZiwei: () => ({ houses: Array(12).fill({}) }), deriveSanPan: (chart: unknown) => chart }));
vi.mock('../src/platform/zeri/ZWConst.js', () => ({ getActiveSiHuaGan }));
vi.mock('../src/renderers/ziwei/ziweiLuck', () => ({
  buildDaxianItems: () => [{ start: 30, end: 39, mingIndex: 0, ganzi: '甲子' }],
  buildLiunianItems: () => [{ year: 2027, mingIndex: 1, gan: '丁', ganzi: '丁未', age: 38 }],
  houseName: () => '命宫',
}));
vi.mock('../src/ai/original/eastern', () => ({ buildBaziSnapshotTextGuarded: () => '八字结果', buildZiWeiFieldAlignedGuarded: () => '紫微命盘' }));
vi.mock('../src/ai/pairComputation', () => ({
  sourceParams: () => ({}),
  ziweiPerson: () => ({ birth: { date: '1990-01-01', time: '10:00:00', gender: 1 }, opts: {}, sanPan: 'tian', sihua: { school: 'test' } }),
  withZiweiScope: (_person: unknown, fn: () => unknown) => fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  getActiveSiHuaGan.mockImplementation(() => { throw Error('四化计算失败'); });
});

it('两种技法均失败时拒绝返回可用结果', async () => {
  computeBazi.mockImplementation(() => { throw Error('八字计算失败'); });
  await expect(prepareAnnualContext({} as any, 2027)).rejects.toThrow(/无法计算/);
});

it('紫微未完成时只统计实际完成的八字流年', async () => {
  computeBazi.mockReturnValue({ bazi: { direction: [{ subDirect: [{ year: 2027 }] }] } });
  const result = await prepareAnnualContext({} as any, 2027);
  expect(result.readyYears).toBe(1);
  expect(result.text).toContain('【紫微斗数】未提供：四化计算失败');
});
