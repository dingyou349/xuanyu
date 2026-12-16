import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { WangJiBoard } from '../src/renderers/divination/WangJiBoard';
import * as snapshots from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { createCaseTechniqueCache, prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';
import { buildAiExportDocument } from '../src/platform/aiExport';
import oracle from './fixtures/ai-huangji-mount-v3132-oracle.json';
const base = process.env.XUANYU_MOUNT_TEST_URL;
let liveSelected: any;

function source(id = 'selected', live = false) {
  const item = oracle.cases.find(entry => entry.id === id)!;
  return { chart: { kind: 'wangji', name: '皇极合成保存验收', recordType: 'case', id: 'source-' + id,
    calculatedAt: '2020-06-01T04:34:56Z', params: { date: item.date, time: item.time, zone: '+08:00',
      latitude: 30, longitude: 120, gender: 'male', options: item.options }, result: structuredClone(live ? liveSelected : item.pan) } as any, item };
}
async function choose(label: string, name: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const option = await screen.findByRole('option', { name });
  fireEvent.pointerDown(option, { pointerType: 'mouse' }); fireEvent.click(option);
}
async function ready() {
  await waitFor(() => expect(snapshots.loadTechniqueSnapshot('huangji')?.meta?.sourceSignature).toBeTruthy());
  return snapshots.loadTechniqueSnapshot('huangji')!;
}
beforeEach(() => { localStorage.clear(); snapshots.__resetTechniqueSnapshots(); });
beforeAll(async () => {
  if (!base) return;
  window.XUANYU_API_BASE_URL = base;
  const { calculateChartNative } = await import('../src/platform/tauriBridge');
  const chart = source().chart;
  const { classicSectionIndex: _, ...options } = chart.params.options;
  const actual = await calculateChartNative<any>({ kind: 'wangji', name: chart.name, params: { ...chart.params, options } });
  liveSelected = actual.result;
  expect(liveSelected.raw).toBeTruthy();
}, 120_000);
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
afterAll(() => { delete window.XUANYU_API_BASE_URL; });

describe('3.14 皇极事盘完整工作台', () => {
  it.runIf(Boolean(base))('saves the selected chapter, catalog and information tab with the actual native reading', async () => {
    const { chart, item } = source('selected', true);
    render(<WangJiBoard chart={chart} result={chart.result} />);
    await choose('典籍章节', String((item.pan.classics.sections as any[])[1].title));
    await choose('典籍显示', '章节目录');
    fireEvent.click(within(screen.getByRole('tablist', { name: '皇极信息' })).getByRole('tab', { name: '经典' }));
    const record = await ready();
    expect(record.meta?.sourceSignature).toBe(sourceSignature(chart));
    expect(record.content).toBe(item.expected);
    const helper = await import('../src/platform/huangjiCase');
    const saved: any = { ...helper.huangjiCaseForArchive(chart, record), id: 'saved-huangji' };
    cleanup(); snapshots.__resetTechniqueSnapshots();
    const network = vi.spyOn(globalThis, 'fetch');
    const reopened = render(<WangJiBoard chart={saved} result={saved.result} />);
    expect(screen.getByRole('combobox', { name: '典籍章节' })).toHaveTextContent((item.pan.classics.sections as any[])[1].title);
    expect(screen.getByRole('combobox', { name: '典籍显示' })).toHaveTextContent('章节目录');
    expect(screen.getByRole('tab', { name: '经典' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('上卦数')).toHaveValue(7);
    expect((await ready()).content).toBe(item.expected);
    expect((await prepareCaseTechniqueResults(saved, ['huangji'])).self.huangji).toMatchObject({ status: 'ready', content: item.expected });
    expect(buildAiExportDocument({ kind: 'wangji', chart: saved }).text).toContain(item.expected);
    expect(network).not.toHaveBeenCalled();
    const other = { ...chart, id: 'another-source' };
    reopened.rerender(<WangJiBoard chart={other} result={other.result} />);
    expect(screen.getByRole('tab', { name: '概览' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: '典籍显示' })).toHaveTextContent('选中章节');
  });

  it.each(['selected', 'xinyi_datetime', 'xinyi_direction', 'xinyi_character', 'lunar_year_boundary'])('reads legacy frozen %s without recasting or using cached page text', async id => {
    const { chart, item } = source(id); const before = JSON.stringify(chart);
    snapshots.saveTechniqueSnapshot('huangji', '无关旧盘');
    const network = vi.spyOn(globalThis, 'fetch');
    const result = (await prepareCaseTechniqueResults(chart, ['huangji'])).self.huangji;
    expect(result.status, result.content).toBe('ready');
    expect(result.content).toContain(item.expected);
    expect(buildAiExportDocument({ kind: 'wangji', chart }).text).toContain(result.content);
    expect(network).not.toHaveBeenCalled(); expect(JSON.stringify(chart)).toBe(before);
  });

  it('defaults the actual AI page to the saved Huangji body and never calls an external model', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const { AIPanel } = await import('../src/AIPanel');
    const { chart, item } = source(); const network = vi.spyOn(globalThis, 'fetch');
    render(<AIPanel currentChart={chart} />);
    expect(screen.getByRole('region', { name: '灵枢智能体中枢' })).toBeInTheDocument();
    const previewCard = screen.getByTestId('ai-send-context-preview');
    await waitFor(() => expect(previewCard).toHaveTextContent(/命盘 \/ 技法 \d+ 字/), { timeout: 20_000 });
    fireEvent.click(within(previewCard).getByRole('button', { name: '详情' }));
    const sysPreview = await screen.findByTestId('ai-send-system-preview');
    await waitFor(() => expect(sysPreview).toHaveTextContent(item.expected.slice(0, 90).replace(/\s+/g, ' ')), { timeout: 20_000 });
    expect(sysPreview).not.toHaveTextContent('未提供：');
    expect(network.mock.calls.some(([url]) => /\/ai\/chat|\/chat\/completions/.test(String(url)))).toBe(false);
  }, 40_000);

  it('invalidates the case cache when its frozen result changes and honors cancellation', async () => {
    const { chart } = source(); const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(chart, ['huangji'], { cache })).self.huangji.status).toBe('ready');
    const broken = structuredClone(chart); broken.result.xinyi.method = 'datetime';
    expect((await prepareCaseTechniqueResults(broken, ['huangji'], { cache })).self.huangji.status).toBe('missing');
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(chart, ['huangji'], { cache, signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it.runIf(Boolean(base))('invalidates the visible reading as soon as inputs change or calculation is pending', async () => {
    const { chart } = source('selected', true); const view = render(<WangJiBoard chart={chart} result={chart.result} />);
    await ready();
    fireEvent.change(screen.getByLabelText('上卦数'), { target: { value: '' } });
    expect(snapshots.resolveTechniqueSnapshotForChart('huangji', chart)).toBeNull();
    view.rerender(<WangJiBoard chart={chart} result={chart.result} calculating />);
    expect(snapshots.resolveTechniqueSnapshotForChart('huangji', chart)).toBeNull();
  });

  it.runIf(Boolean(base))('rejects damaged saved material and another result identity despite an old matching-time snapshot', async () => {
    const { chart } = source('selected', true); render(<WangJiBoard chart={chart} result={chart.result} />);
    const record = await ready();
    const helper = await import('../src/platform/huangjiCase');
    const saved: any = helper.huangjiCaseForArchive(chart, record);
    const wrong = structuredClone(saved); wrong.params.options.upperNum = 8;
    expect((await prepareCaseTechniqueResults(wrong, ['huangji'])).self.huangji.status).toBe('missing');
    expect(buildAiExportDocument({ kind: 'wangji', chart: wrong }).hasSnapshot).toBe(false);
    const broken = structuredClone(saved); broken.result.classics.sections = [];
    expect((await prepareCaseTechniqueResults(broken, ['huangji'])).self.huangji.status).toBe('missing');
    expect(buildAiExportDocument({ kind: 'wangji', chart: broken }).hasSnapshot).toBe(false);
    expect(snapshots.resolveTechniqueSnapshotForChart('huangji', { ...chart, id: 'other' })).toBeNull();
  });
});
