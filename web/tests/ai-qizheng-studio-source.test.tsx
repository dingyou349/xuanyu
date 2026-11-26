import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { QiZhengStudio } from '../src/renderers/qizheng/QiZhengStudio';

vi.mock('../src/platform/tauriBridge', () => ({ calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn() }));
vi.mock('../src/renderers/qizheng/QiZhengMoiraPanel', () => ({
  QiZhengMoiraPanel: ({ snapshotSourceSignature }: { snapshotSourceSignature?: string }) =>
    <output data-testid="qizheng-source">{snapshotSourceSignature || '未确认来源'}</output>,
}));
vi.mock('../src/renderers/qizheng/qizhengFullChart', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/renderers/qizheng/qizhengFullChart')>()),
  useGuolaoFullChart: () => ({ status: 'ready', value: { guolaoSource: 'full-astrology', chart: { objects: [] } }, params: {}, error: '' }),
}));
vi.mock('../src/renderers/liuyao/LiuYaoTimePlace', () => ({
  LiuYaoTimePlace: ({ label, value, onChange }: any) =>
    <button onClick={() => onChange({ ...value, date: '1991-05-18' }, 'edit')}>修改{label}草稿</button>,
}));

const chart = { kind: 'qizheng', name: '合成甲', params: {
  date: '1990-05-18', time: '16:30:00', zone: '+08:00', longitude: 116.4, latitude: 39.9, chartStyle: 'moira',
} };

afterEach(() => { cleanup(); __resetTechniqueSnapshots(); });

it('工作台只将已保存的同参命盘传给快照，修改草稿后立即取消归属', () => {
  saveTechniqueSnapshot('guolao', '此前的果老盘', { sourceSignature: sourceSignature(chart) });
  const onRecalculate = vi.fn();
  render(<QiZhengStudio chart={chart} onRecalculate={onRecalculate} />);
  expect(screen.getByTestId('qizheng-source')).toHaveTextContent(sourceSignature(chart));
  fireEvent.click(screen.getByRole('button', { name: '修改七政草稿' }));
  expect(screen.getByTestId('qizheng-source')).toHaveTextContent('未确认来源');
  expect(loadTechniqueSnapshot('guolao')?.invalidated).toBe(true);
  expect(onRecalculate).not.toHaveBeenCalled();
});
