import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { collectAiSnapshots, __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { QiZhengMoiraPanel } from '../src/renderers/qizheng/QiZhengMoiraPanel';
import { invokeUniversalBackendRpc } from '../src/platform/tauriBridge';

vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: vi.fn() }));

const first = { kind: 'qizheng', params: { date: '1990-05-18', time: '16:30:00', zone: '+08:00', longitude: 116.4, latitude: 39.9 } };
const second = { ...first, params: { ...first.params, date: '1991-05-18' } };
const result = { guolaoSource: 'full-astrology', chart: {
  objects: [{ id: 'Sun', lon: 195.4 }, { id: 'Moon', lon: 48.6 }],
  nongli: { bazi: { year: '庚午', month: '辛巳', day: '戊子', time: '庚申' } },
} };
const kinResult = { snapshot: '坚七政本命盘正文', qizheng: { chart: {}, planets: [{ id: 'Sun', lon: 195.4 }], houses: [], shensha: {} } };

afterEach(() => { cleanup(); __resetAiSnapshots(); __resetTechniqueSnapshots(); });

it('页面取得果老结果时给持久化和挂载快照标记同一来源', () => {
  render(<QiZhengMoiraPanel rootValue={result} params={first.params} snapshotSourceSignature={sourceSignature(first)} />);
  expect(loadTechniqueSnapshot('guolao')?.meta?.sourceSignature).toBe(sourceSignature(first));
  expect(collectAiSnapshots(first).some(snapshot => snapshot.id === 'qizheng.chart')).toBe(true);
  expect(collectAiSnapshots(second).some(snapshot => snapshot.id === 'qizheng.chart' || snapshot.id === 'guolao')).toBe(false);
});

it('无法确认盘面来源时不覆盖已保存的可归属快照', () => {
  const view = render(<QiZhengMoiraPanel rootValue={result} params={first.params} snapshotSourceSignature={sourceSignature(first)} />);
  view.rerender(<QiZhengMoiraPanel rootValue={result} params={second.params} />);
  expect(loadTechniqueSnapshot('guolao')?.meta?.sourceSignature).toBe(sourceSignature(first));
  expect(collectAiSnapshots(second).some(snapshot => snapshot.id === 'qizheng.chart' || snapshot.id === 'guolao')).toBe(false);
});

it('坚七政页面保存的契约正文也带有来源', () => {
  render(<QiZhengMoiraPanel rootValue={kinResult} params={first.params} snapshotSourceSignature={sourceSignature(first)} />);
  expect(loadTechniqueSnapshot('qizhengkin')?.meta?.sourceSignature).toBe(sourceSignature(first));
  expect(collectAiSnapshots(first).some(snapshot => snapshot.id.startsWith('qizhengkin'))).toBe(true);
  expect(collectAiSnapshots(second).some(snapshot => snapshot.id.startsWith('qizhengkin'))).toBe(false);
});

it('切换出生参数时，在新本命盘返回前不能把旧盘保存成新盘', async () => {
  vi.mocked(invokeUniversalBackendRpc).mockReset()
    .mockResolvedValueOnce({ Result: { chart: { ascendant: 109.81 },
      planets: [{ id: 'Sun', name: '太阳', longitude: 152.3456 }], houses: [] } })
    .mockReturnValueOnce(new Promise(() => {}));
  const view = render(<QiZhengMoiraPanel rootValue={{}} params={first.params} snapshotSourceSignature={sourceSignature(first)} />);
  await waitFor(() => expect(loadTechniqueSnapshot('qizhengkin')?.meta?.sourceSignature).toBe(sourceSignature(first)));
  view.rerender(<QiZhengMoiraPanel rootValue={{}} params={second.params} snapshotSourceSignature={sourceSignature(second)} />);
  expect(loadTechniqueSnapshot('qizhengkin')?.meta?.sourceSignature).toBe(sourceSignature(first));
  expect(collectAiSnapshots(second).some(snapshot => snapshot.id.startsWith('qizhengkin'))).toBe(false);
});
