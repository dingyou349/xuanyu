import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import App from '../src/App';
import { getSession, getSessionGeneration } from '../src/api';
import { archiveRepository } from '../src/archive/repository';
import { loadWorkbenchView, saveWorkbenchView } from '../src/routes/workbenchSession';
import { readSanshiWorkspace } from '../src/platform/sanshiCase';
import * as engine from '../src/platform/sanshi/compute';
import * as snapshots from '../src/ai/techniqueSnapshots';
import * as aiExport from '../src/platform/aiExport';
const base = process.env.XUANYU_MOUNT_TEST_URL;
beforeAll(() => { if (base) window.XUANYU_API_BASE_URL = base; });
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); snapshots.__resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); history.replaceState(null, '', '/'); });
afterAll(() => { delete window.XUANYU_API_BASE_URL; });
it.runIf(Boolean(base))('keeps a complete same-parameter result across an actual App refresh, then saves that workspace from the top bar', async () => {
  const chart = { kind: 'sanshi', name: '三式刷新合成验收', recordType: 'case', coreVersion: 'test', calculatedAt: '2020-06-01T04:34:56Z',
    params: { date: '2020-06-01', time: '12:34:56', zone: '+08:00', latitude: 30, longitude: 120, gender: 'female', question: '初始问题',
      options: { timeAlg: 1, taiyiTimeBasis: 'trueSolar', sex: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 } }, result: {} } as any;
  const viewId = 'sanshi-complete-refresh';
  saveWorkbenchView(viewId, { chart, provenance: { origin: 'anonymous' } });
  const route = { page: 'chart', step: 'result', menu: 'sanshi', viewId };
  history.replaceState({ xuanyu: route }, '', '/#chart/result/sanshi');
  const first = render(<App />);
  await waitFor(() => expect(snapshots.loadTechniqueSnapshot('sanshiunited')?.meta?.sanshiWorkspace).toBeTruthy(), { timeout: 45_000 });
  fireEvent.change(screen.getByLabelText('三式占问'), { target: { value: '刷新必须保留完整三盘' } });
  fireEvent.click(within(screen.getByRole('tablist', { name: '三式信息分类' })).getByRole('tab', { name: '太乙' }));
  await waitFor(() => {
    const restored = loadWorkbenchView(viewId, getSession()?.user.id, getSessionGeneration())?.chart;
    expect(readSanshiWorkspace(restored)?.state.question).toBe('刷新必须保留完整三盘');
    expect(restored?.params.options).toMatchObject({ sanshiInfoTab: 'taiyi-overview' });
  }, { timeout: 10_000 });
  first.unmount(); snapshots.__resetTechniqueSnapshots();
  const recast = vi.spyOn(engine, 'computeSanshiUnited');
  const save = vi.spyOn(archiveRepository, 'saveLocal').mockResolvedValue({ id: 'saved-sanshi-v314' } as any);
  render(<App />);
  expect(await screen.findByLabelText('三式占问', {}, { timeout: 30_000 })).toHaveValue('刷新必须保留完整三盘');
  expect(screen.getByRole('tab', { name: '太乙', selected: true })).toBeVisible();
  await waitFor(() => expect(snapshots.loadTechniqueSnapshot('sanshiunited')?.meta?.sanshiWorkspace).toBeTruthy());
  expect(recast).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '保存' }));
  fireEvent.click(await screen.findByRole('button', { name: '保存到本地' }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const saved = save.mock.calls[0][0];
  expect(readSanshiWorkspace(saved)?.state.question).toBe('刷新必须保留完整三盘');
  expect(readSanshiWorkspace(saved)?.computed.taiyiSource).toBe('backend');
}, 90_000);

it.runIf(Boolean(base))('opens AI with the edited inputs while a replacement is pending, without the saved old body', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const chart = { kind: 'sanshi', name: '三式待计算合成验收', recordType: 'case', coreVersion: 'test', calculatedAt: '2020-06-01T04:34:56Z',
    params: { date: '2020-06-01', time: '12:34:56', zone: '+08:00', latitude: 30, longitude: 120,
      gender: 'female', question: '待计算不得用旧正文', options: { timeAlg: 1, taiyiTimeBasis: 'trueSolar', sex: 0 } }, result: {} } as any;
  const viewId = 'sanshi-pending-ai';
  expect(saveWorkbenchView(viewId, { chart, provenance: { origin: 'anonymous' } })).toBe(true);
  history.replaceState({ xuanyu: { page: 'chart', step: 'result', menu: 'sanshi', viewId } }, '', '/#chart/result/sanshi');
  const first = render(<App />);
  await waitFor(() => expect(readSanshiWorkspace(loadWorkbenchView(viewId, getSession()?.user.id, getSessionGeneration())?.chart)).toBeTruthy(), { timeout: 45_000 });
  first.unmount(); snapshots.__resetTechniqueSnapshots();
  render(<App />);
  await screen.findByLabelText('三式占问', {}, { timeout: 30_000 });
  await waitFor(() => expect(snapshots.loadTechniqueSnapshot('sanshiunited')?.meta?.sanshiWorkspace).toBeTruthy());
  // Hold the replacement transport so the actual AI route is reached before it can finish.
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => {}));
  const copied = vi.spyOn(aiExport, 'copyAiExportText').mockResolvedValue(true);
  fireEvent.click(screen.getByRole('button', { name: '三式时间向后' }));
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: 'AI 导出' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /^复制判读文本/ }));
  await waitFor(() => expect(copied).toHaveBeenCalled());
  expect(copied.mock.calls[0][0]).toContain('12:38:56');
  expect(copied.mock.calls[0][0]).not.toContain('【起盘信息】');
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '问 AI' }));
  const mountSettings = await screen.findByRole('button', { name: /^关联设置/ }, { timeout: 30_000 });
  await waitFor(() => expect(mountSettings).toHaveAccessibleName('关联设置 (1)'));
  fireEvent.click(mountSettings);
  const preview = within(await screen.findByRole('dialog', { name: '关联设置' })).getByRole('region', { name: '本轮参考资料预览' });
  await waitFor(() => expect(preview).toHaveTextContent('12:38:56'));
  await waitFor(() => expect(preview).toHaveTextContent('未提供：已存三式完整盘面缺失'));
  expect(preview).not.toHaveTextContent('【起盘信息】');
}, 90_000);
