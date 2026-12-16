import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { SanShiUnitedPanel } from '../src/renderers/sanshi/SanShiUnitedPanel';
import * as engine from '../src/platform/sanshi/compute';
import * as snapshots from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { createCaseTechniqueCache, prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';
import { buildAiExportDocument } from '../src/platform/aiExport';
import { chooseSelectOption } from './helpers/select';
const base = process.env.XUANYU_MOUNT_TEST_URL;
function source(id = 'sanshi-live') {
  return { kind: 'sanshi', name: '三式合成冻结验收', recordType: 'case', id,
    calculatedAt: '2020-06-01T04:34:56Z', params: { date: '2020-06-01', time: '12:34:56', zone: '+08:00',
      latitude: 30, longitude: 120, gender: 'female', question: '三式合成保存问题',
      options: { timeAlg: 1, taiyiTimeBasis: 'trueSolar', after23NewDay: 0, lateZiHourUseNextDay: 0,
        sex: 0, taiyiStyle: 2, taiyiAccum: 1, school: '飞盘', fenZhouYe: 'maoyou', keepExisting: 'kept' } }, result: {} } as any;
}
function panel(chart: any) { return <SanShiUnitedPanel chart={chart} dateStr={chart.params.date} timeStr={chart.params.time}
  zone={chart.params.zone} lat={chart.params.latitude} lon={chart.params.longitude} question={chart.params.question} />; }
async function complete() {
  await waitFor(() => {
    const record = snapshots.loadTechniqueSnapshot('sanshiunited');
    expect(record?.meta?.sanshiWorkspace).toBeTruthy();
    expect(record?.invalidated).not.toBe(true);
  }, { timeout: 30_000 });
  return snapshots.loadTechniqueSnapshot('sanshiunited')!;
}
let fixture: any;
beforeAll(async () => {
  if (!base) return;
  window.XUANYU_API_BASE_URL = base;
  const chart = source('sanshi-fixture'); render(panel(chart));
  const record = await complete();
  const { sanshiCaseForArchive } = await import('../src/platform/sanshiCase');
  fixture = { ...sanshiCaseForArchive(chart, record), id: 'saved-sanshi-fixture' };
  cleanup();
}, 60_000);
beforeEach(() => { localStorage.clear(); snapshots.__resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
afterAll(() => { delete window.XUANYU_API_BASE_URL; });
describe.runIf(Boolean(base))('3.14 三式完整事盘保存', () => {
  it('saves minute-precision time input and restores its complete body without recasting', async () => {
    const chart = source('sanshi-minute-time'); chart.params.time = '12:34';
    render(panel(chart));
    const record = await complete();
    const helper = await import('../src/platform/sanshiCase');
    const saved = helper.sanshiCaseForArchive(chart, record);
    expect(saved.params.time).toBe('12:34');
    expect(record.meta?.sanshiWorkspace).toMatchObject({ computed: { snapshotData: { time: '12:34:00' } } });
    cleanup(); snapshots.__resetTechniqueSnapshots();
    const network = vi.spyOn(globalThis, 'fetch'); const recast = vi.spyOn(engine, 'computeSanshiUnited');
    render(panel(saved));
    expect((await complete()).content).toBe(record.content);
    expect((await prepareCaseTechniqueResults(saved, ['sanshiunited'])).self.sanshiunited).toEqual({ status: 'ready', content: record.content });
    expect(network).not.toHaveBeenCalled(); expect(recast).not.toHaveBeenCalled();
  }, 60_000);

  it('freezes the complete actual three-board result, settings and selected palace; reopening never recasts it', async () => {
    const chart = source(); render(panel(chart));
    fireEvent.click(within(screen.getByRole('tablist', { name: '三式信息分类' })).getByRole('tab', { name: '遁甲' }));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '遁甲八宫' })).getByRole('radio', { name: '兑' }));
    const record = await complete();
    expect(record.meta?.sourceSignature).toBe(sourceSignature(chart));
    const helper = await import('../src/platform/sanshiCase');
    const frozen: any = { ...helper.sanshiCaseForArchive(chart, record), id: 'saved-complete-sanshi' };
    expect(frozen.params).toMatchObject({ question: chart.params.question, options: { keepExisting: 'kept', sex: 0,
      taiyiStyle: 2, taiyiAccum: 1, school: '飞盘', timeAlg: 1, taiyiTimeBasis: 'trueSolar',
      sanshiInfoTab: 'qimen-palaces', sanshiPalace: '兑' } });
    expect(frozen.result.workspace.computed).toMatchObject({ ok: true, taiyiSource: 'backend', yuejiangSource: 'chart', unavailable: [] });
    expect(record.content).toContain('三式合成保存问题');
    expect(record.content).toContain('【太乙】'); expect(record.content).toContain('【大六壬】'); expect(record.content).toContain('【紫微四化】');
    cleanup(); snapshots.__resetTechniqueSnapshots();
    const network = vi.spyOn(globalThis, 'fetch'); const recast = vi.spyOn(engine, 'computeSanshiUnited');
    render(panel(frozen));
    expect(screen.getByLabelText('三式性别')).toHaveTextContent('女');
    expect(screen.getByLabelText('三式太乙计类')).toHaveTextContent('日計太乙');
    expect(screen.getByRole('radio', { name: '兑' })).toHaveAttribute('aria-checked', 'true');
    expect((await complete()).content).toBe(record.content);
    expect((await prepareCaseTechniqueResults(frozen, ['sanshiunited'])).self.sanshiunited).toEqual({ status: 'ready', content: record.content });
    expect(buildAiExportDocument({ kind: 'sanshi', chart: frozen }).text).toContain(record.content);
    expect(network).not.toHaveBeenCalled(); expect(recast).not.toHaveBeenCalled();
  }, 60_000);

  it('rejects corrupted or differently timed frozen material and never falls back to another page body', async () => {
    const frozen = structuredClone(fixture); const original = JSON.stringify(frozen);
    const changed = structuredClone(frozen); changed.params.time = '12:35:56';
    snapshots.saveTechniqueSnapshot('sanshiunited', '其他旧盘合参正文');
    for (const input of [changed, { ...frozen, result: {} }, (() => { const b = structuredClone(frozen); b.result.workspace.computed.taiyi = null; return b; })()]) {
      expect((await prepareCaseTechniqueResults(input, ['sanshiunited'])).self.sanshiunited.status).toBe('missing');
      expect(buildAiExportDocument({ kind: 'sanshi', chart: input }).hasSnapshot).toBe(false);
    }
    const cache = createCaseTechniqueCache();
    expect((await prepareCaseTechniqueResults(frozen, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('ready');
    expect((await prepareCaseTechniqueResults(changed, ['sanshiunited'], { cache })).self.sanshiunited.status).toBe('missing');
    expect(JSON.stringify(frozen)).toBe(original);
    const controller = new AbortController(); controller.abort();
    await expect(prepareCaseTechniqueResults(frozen, ['sanshiunited'], { signal: controller.signal })).rejects.toThrow(/取消/);
  });

  it('defaults the actual AI page to the complete frozen case without an external model call', async () => {
    const frozen = structuredClone(fixture); vi.stubGlobal('indexedDB', new IDBFactory());
    const { AIPanel } = await import('../src/AIPanel'); const network = vi.spyOn(globalThis, 'fetch');
    render(<AIPanel currentChart={frozen} />);
    const toolbar = screen.getByRole('region', { name: '案例与技法选择' });
    await waitFor(() => expect(within(toolbar).getAllByRole('button', { name: /^移除技法 / })).toHaveLength(1));
    fireEvent.click(within(toolbar).getByRole('button', { name: '关联设置 (1)' }));
    const dialog = await screen.findByRole('dialog', { name: '关联设置' });
    const preview = within(dialog).getByRole('region', { name: '本轮参考资料预览' });
    await waitFor(() => expect(preview).toHaveTextContent('三式合成保存问题'), { timeout: 20_000 });
    expect(preview).toHaveTextContent('【太乙】'); expect(preview).toHaveTextContent('【大六壬】');
    expect(preview).not.toHaveTextContent('未提供：');
    expect(network.mock.calls.some(([url]) => /\/ai\/chat|\/chat\/completions/.test(String(url)))).toBe(false);
  }, 40_000);
  it('keeps reading changes local, then replaces the frozen result only after an explicit calculation input changes', async () => {
    const frozen = structuredClone(fixture); const helper = await import('../src/platform/sanshiCase');
    const network = vi.spyOn(globalThis, 'fetch'); const recast = vi.spyOn(engine, 'computeSanshiUnited');
    render(panel(frozen)); await complete();
    fireEvent.change(screen.getByLabelText('三式占问'), { target: { value: '仅修改保存问题' } });
    fireEvent.click(within(screen.getByRole('tablist', { name: '三式信息分类' })).getByRole('tab', { name: '紫微四化' }));
    for (const name of ['三式四化大运', '三式四化流年']) {
      const select = screen.getByRole('combobox', { name });
      fireEvent.click(select);
      const label = screen.getAllByRole('option')[1].textContent!;
      fireEvent.keyDown(select, { key: 'Escape' });
      chooseSelectOption(name, label);
    }
    const local = await complete();
    expect(local.content).toContain('仅修改保存问题'); expect(network).not.toHaveBeenCalled(); expect(recast).not.toHaveBeenCalled();
    const selection = helper.sanshiCaseForArchive(frozen, local);
    expect(selection.params.options).toMatchObject({ sanshiInfoTab: 'ziwei-sihua', sanshiDaxianIdx: 1, sanshiLiunianIdx: 1 });
    cleanup(); snapshots.__resetTechniqueSnapshots();
    render(panel(selection));
    expect((await complete()).content).toBe(local.content);
    expect(buildAiExportDocument({ kind: 'sanshi', chart: selection }).text).toContain(local.content);
    expect(network).not.toHaveBeenCalled(); expect(recast).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '三式时间向后' }));
    const pending = snapshots.resolveTechniqueSnapshotForChart('sanshiunited', selection);
    expect(() => helper.sanshiCaseForArchive(selection, pending)).toThrow(/完整|更新/);
    const fresh = await complete();
    const saved = helper.sanshiCaseForArchive(selection, fresh);
    expect(saved.params.time).toBe('12:38:56'); expect(saved.params).toMatchObject({ question: '仅修改保存问题' });
    expect(fresh.content).toContain('12:38:56'); expect(network).toHaveBeenCalled(); expect(recast).toHaveBeenCalled();
  }, 60_000);

  it('clears an old visible board for a corrupted replacement identity without silently calculating a substitute', async () => {
    const frozen = structuredClone(fixture); const view = render(panel(frozen)); await complete();
    const network = vi.spyOn(globalThis, 'fetch'); const recast = vi.spyOn(engine, 'computeSanshiUnited');
    const broken = structuredClone(frozen); broken.id = 'different-broken-case'; broken.result.workspace.computed.lrLayout = null;
    view.rerender(panel(broken));
    expect(screen.getByRole('alert')).toHaveTextContent('已存三式盘面与参数不一致');
    expect(snapshots.resolveTechniqueSnapshotForChart('sanshiunited', broken)).toBeNull();
    expect(network).not.toHaveBeenCalled(); expect(recast).not.toHaveBeenCalled();
  });

});
