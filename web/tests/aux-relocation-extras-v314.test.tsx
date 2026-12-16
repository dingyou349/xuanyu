import React from 'react';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuxiliaryDerivedLabs } from '../src/renderers/auxiliary/AuxiliaryDerivedLabs';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { detailSettings, notifyChartDetailSettingsChanged } from '../src/renderers/deck/astroChartDetailSettings';
import { v315DerivedSnapshotExpected } from './support/westernSnapshotReference';
// @ts-expect-error shared reference module has no declarations
import { persistEgyptSchool } from '../src/renderers/astroEgypt/egyptianSchools';
import { resetStudioPreferencesForTest } from '../src/hooks/useStudioPreferences';

const { native, universal, inspected } = vi.hoisted(() => ({ native: vi.fn(), universal: vi.fn(), inspected: vi.fn() }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: native }));
vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: universal, isTauri: () => false }));
vi.mock('../src/renderers/astro/AstroWheel', () => ({ AstroWheel: () => <div>重置轮盘</div> }));
vi.mock('../src/renderers/astro/AstroInfoDeck', () => ({ AstroInfoDeck: ({ chartData }: any) => { inspected(chartData); return <div>重置资料</div>; } }));
vi.mock('../src/components/workbench/ResponsiveWorkbench', () => ({ ResponsiveWorkbench: ({ desktopContent }: any) => <div>{desktopContent}</div> }));
vi.mock('../src/components/CityPickerModal', () => ({ CityPickerModal: ({ onConfirm }: any) => <button onClick={() => onConfirm({ latitude: 51.5, longitude: -7 / 60, city: '伦敦' })}>选择伦敦</button> }));

const item = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-relocation-mount-v314-oracle.json.gz')).toString('utf8')).cases[0];
const chart = { id: 'relocation-page-synthetic', kind: 'astrology', params: item.params, result: item.natal };
let active = false, visible = true;
function panel() {
  return <TechniqueVisibility.Provider value={visible}><AuxiliaryDerivedLabs method="relocation" chart={chart} sourceChart={chart} chartParams={item.params} active={active} /></TechniqueVisibility.Provider>;
}
async function openLondon() {
  const view = render(panel());
  fireEvent.click(screen.getAllByRole('button', { name: /出生地/ })[0]);
  fireEvent.click(screen.getByRole('button', { name: '选择伦敦' }));
  active = true; view.rerender(panel());
  await screen.findByText('重置轮盘');
  const deckTab = screen.queryByRole('tab', { name: '完整古典盘面' });
  if (deckTab) fireEvent.click(deckTab);
  return view;
}
beforeEach(() => {
  active = false; visible = true; localStorage.clear(); resetStudioPreferencesForTest({ auxiliary: { mode: 'pro', pinned: true } }); __resetTechniqueSnapshots(); vi.clearAllMocks();
  native.mockImplementation(async (_endpoint, { method, params }) => method === 'relocation' ? structuredClone(item.result)
    : params.detailTable === 'perfections' ? { perfections: structuredClone(item.details.perfections) } : structuredClone(item.details));
  universal.mockResolvedValue({ ResultCode: 0, Result: structuredClone(item.classical) });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); __resetTechniqueSnapshots(); });

describe('重置盘页面完整快照', () => {
  it('轮盘先显示，导出准备等待细节，并与无头参考全文一致', async () => {
    const normal = native.getMockImplementation()!;
    let finish!: (value: unknown) => void;
    native.mockImplementation((endpoint, request) => request.method === 'chartdetails' && request.params.detailTable !== 'perfections'
      ? new Promise(resolve => { finish = resolve; }) : normal(endpoint, request));
    await openLondon();
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('relocation', chart)).toBeNull();
    const detail = { module: 'relocation', sourceSignature: sourceSignature(chart), pending: [] as Promise<void>[] };
    window.dispatchEvent(new CustomEvent('xuanyu:prepare-module-snapshot', { detail }));
    expect(detail.pending).toHaveLength(1);
    let prepared = false;
    const pending = Promise.all(detail.pending).then(() => { prepared = true; });
    await act(async () => { await Promise.resolve(); });
    expect(prepared).toBe(false);
    await act(async () => { finish(structuredClone(item.details)); await pending; });
    const snapshot = resolveTechniqueSnapshotForChart('relocation', chart)!;
    expect(snapshot.content).toBe(v315DerivedSnapshotExpected(item.expected));
    expect(snapshot.meta?.partial).toBe(false);
    expect(inspected.mock.calls.at(-1)?.[0].result.predict).toEqual({ PlanetSign: item.natal.predict.PlanetSign });
  });

  it('口径更改后只重取细节，旧快照立即失效', async () => {
    await openLondon();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)).not.toBeNull());
    const initial = native.mock.calls.filter(([, request]) => request.method === 'relocation').length;
    const normal = native.getMockImplementation()!;
    let finish!: (value: unknown) => void;
    native.mockImplementation((endpoint, request) => request.method === 'chartdetails' && request.params.detailTable !== 'perfections'
      ? new Promise(resolve => { finish = resolve; }) : normal(endpoint, request));
    act(() => { detailSettings.save({ detailVariant: 'classic' }); notifyChartDetailSettingsChanged(); });
    expect(resolveTechniqueSnapshotForChart('relocation', chart)).toBeNull();
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    await act(async () => finish({ ...structuredClone(item.details), variant: 'classic' }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)).not.toBeNull());
    expect(native.mock.calls.filter(([, request]) => request.method === 'relocation')).toHaveLength(initial);
  });

  it('隐藏页面不发请求，隐藏后的迟到结果不写快照，恢复时可重取', async () => {
    visible = false; active = true;
    const view = render(panel());
    expect(native).not.toHaveBeenCalled();
    active = false; visible = true; view.rerender(panel());
    fireEvent.click(screen.getAllByRole('button', { name: /出生地/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: '选择伦敦' }));
    const normal = native.getMockImplementation()!;
    let finish!: (value: unknown) => void;
    native.mockImplementation((endpoint, request) => request.method === 'chartdetails' && request.params.detailTable !== 'perfections'
      ? new Promise(resolve => { finish = resolve; }) : normal(endpoint, request));
    active = true; view.rerender(panel());
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    visible = false; view.rerender(panel());
    await act(async () => finish(structuredClone(item.details)));
    expect(resolveTechniqueSnapshotForChart('relocation', chart)).toBeNull();
    native.mockImplementation(normal);
    visible = true; view.rerender(panel());
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)).not.toBeNull());
  });

  it('缓存盘面在全局正文口径更改后重新组稿，不重算几何', async () => {
    await openLondon();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)).not.toBeNull());
    const calls = native.mock.calls.filter(([, request]) => request.method === 'relocation').length;
    act(() => { persistEgyptSchool({ decanNaming: 'coptic' }); window.dispatchEvent(new Event('xuanyu:egypt-school-changed')); });
    expect(resolveTechniqueSnapshotForChart('relocation', chart)).toBeNull();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)?.content).toContain('旬名录传统=科普特-希腊名'));
    expect(native.mock.calls.filter(([, request]) => request.method === 'relocation')).toHaveLength(calls);
  });

  it('独立失败保留成功段落，重试后更新完整快照', async () => {
    universal.mockRejectedValue(Error('synthetic unavailable'));
    await openLondon();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)?.meta?.partial).toBe(true));
    expect(resolveTechniqueSnapshotForChart('relocation', chart)?.content).toContain('[盘面细节]');
    expect(resolveTechniqueSnapshotForChart('relocation', chart)?.content).toContain('[古典格局未提供]');
    universal.mockResolvedValue({ ResultCode: 0, Result: structuredClone(item.classical) });
    fireEvent.click(screen.getByRole('button', { name: '重试完整资料' }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('relocation', chart)?.meta?.partial).toBe(false));
  });
});
