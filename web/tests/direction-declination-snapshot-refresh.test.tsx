import React from 'react';
import {act, render, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {AstroDeclinationOriginalPanel} from '../src/direction/AstroDeclinationOriginalPanel';
import {setProgressionTime} from './helpers/progressionTime';
import {__resetTechniqueSnapshots, resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import fixtures from './fixtures/ai-minor-fixtures.json';

const api = vi.hoisted(() => ({invoke: vi.fn()}));
vi.mock('../src/platform/tauriBridge', () => ({invokeUniversalBackendRpc: api.invoke}));
const source = (fixtures as any).cases.jaynesprog;
const chart = {params: source.chartObj.params, result: {chart: source.chartObj.chart}};
const result = source.result;
const dispatch = () => {
  const detail = {module: 'jaynesprog', snapshotText: ''};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot', {detail}));
  return detail;
};

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.removeItem('horosa.direction.settings.v1');
  api.invoke.mockReset().mockResolvedValue(result);
});

it('刷新重新请求当前参数，返回完整正文并更新可用快照', async () => {
  render(<AstroDeclinationOriginalPanel chart={chart} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)).not.toBeNull());
  const count = api.invoke.mock.calls.length;
  const detail = dispatch();
  await waitFor(() => expect(detail.snapshotText).toContain('[赤纬推运（Declination）]'));
  expect(api.invoke).toHaveBeenCalledTimes(count + 1);
  expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({method:'jaynesprog', params:expect.objectContaining({minorVariant:'synodic',orb:1,allowBackward:true})}));
  expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)?.content).toBe(detail.snapshotText.trim());
});

it('刷新失败后旧快照不可用于 AI', async () => {
  render(<AstroDeclinationOriginalPanel chart={chart} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)).not.toBeNull());
  api.invoke.mockRejectedValueOnce(new Error('offline'));
  const detail = dispatch();
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)).toBeNull());
  expect(detail.snapshotText).toBe('');
});

it('日期改变后，迟到的旧刷新不能覆盖新结果', async () => {
  render(<AstroDeclinationOriginalPanel chart={chart} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)).not.toBeNull());
  let resolveOld!: (value: typeof result) => void;
  const old = new Promise<typeof result>(resolve => { resolveOld = resolve; });
  api.invoke.mockReturnValueOnce(old).mockResolvedValue(result);
  const detail = dispatch();
  setProgressionTime('赤纬推运', '2030-06-15');
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)?.content).toContain('目标日期：2030-06-15'));
  await act(async () => { resolveOld(result); await old; });
  expect(detail.snapshotText).toBe('');
  expect(resolveTechniqueSnapshotForChart('jaynesprog', chart)?.content).toContain('目标日期：2030-06-15');
});
