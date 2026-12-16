import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../src/App';
import { archiveRepository } from '../src/archive/repository';
import { saveWorkbenchView } from '../src/routes/workbenchSession';
import { buildSavedTaiyiContext } from '../src/ai/savedTaiyiContext';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import * as aiExport from '../src/platform/aiExport';
import { IDBFactory } from 'fake-indexeddb';

// api.ts captures its HTTP origin at module initialization.
const base = vi.hoisted(() => {
  const url = process.env.XUANYU_MOUNT_TEST_URL;
  if (url) window.XUANYU_API_BASE_URL = url;
  return url;
});
beforeAll(() => { if (base) window.XUANYU_API_BASE_URL = base; });
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); history.replaceState(null, '', '/'); });
afterAll(() => { delete window.XUANYU_API_BASE_URL; });

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const item = await screen.findByRole('option', { name: option });
  fireEvent.pointerDown(item, { pointerType: 'mouse' });
  fireEvent.click(item);
}

it.runIf(Boolean(base))('saves the visible Taiyi result and edited options through the actual App top bar', async () => {
  const chart = { kind: 'taiyi', name: '太乙顶栏合成验收', recordType: 'case', coreVersion: 'test', calculatedAt: '2020-06-01T04:34:56Z',
    params: { date: '2020-06-01', time: '12:34:56', zone: '+08:00', latitude: 30, longitude: 120, gender: 'female',
      options: { style: 2, tn: 2, sex: 0, timeBasis: 'direct', after23NewDay: 0, lateZiHourUseNextDay: 0, gameTheory: 0 } }, result: {} } as any;
  const viewId = 'taiyi-topbar-complete';
  expect(saveWorkbenchView(viewId, { chart, provenance: { origin: 'anonymous' } })).toBe(true);
  history.replaceState({ xuanyu: { page: 'chart', step: 'result', menu: 'taiyi', viewId } }, '', '/#chart/result/taiyi');
  const save = vi.spyOn(archiveRepository, 'saveLocal').mockResolvedValue({ id: 'saved-taiyi-v314' } as any);
  const view = render(<App />);
  await screen.findByTestId('taiyi-backend-conclusion', {}, { timeout: 20_000 });
  await choose('太乙时间基准', '真太阳时');
  await screen.findByTestId('taiyi-backend-conclusion', {}, { timeout: 45_000 });
  await choose('太乙流派 计神方向', '逆行·古法');
  await waitFor(() => expect(screen.getByRole('button', { name: '保存事盘' })).toBeEnabled());
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '保存' }));
  fireEvent.click(await screen.findByRole('button', { name: '保存到本地' }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const [saved, metadata] = save.mock.calls[0];
  const context = buildSavedTaiyiContext({ ...saved, settings: metadata?.settings });
  expect(context.status).toBe('ready');
  expect(saved.params.options).toMatchObject({ style: 2, tn: 2, sex: 0, timeBasis: 'trueSolar', after23NewDay: 0, lateZiHourUseNextDay: 0 });
  expect(metadata?.settings).toMatchObject({ schema: 'taiyi-case-v1', source: 'backend', school: { jishen: '逆' } });
  expect((saved.result as any).palace16).toHaveLength(17);
  expect(context.content).toContain('真太阳时');
  expect(context.content).toContain('日计太乙');
  view.unmount(); __resetTechniqueSnapshots();
  // An archive must remain exportable before its workbench has ever been reopened.
  const exported = aiExport.buildAiExportDocument({ kind: 'taiyi', chart: saved as any });
  expect(exported.hasSnapshot).toBe(true);
  expect(exported.text).toContain('日计太乙');
  const restoredId = 'taiyi-topbar-restored';
  expect(saveWorkbenchView(restoredId, { chart: saved as any, provenance: { origin: 'anonymous' } })).toBe(true);
  history.replaceState({ xuanyu: { page: 'chart', step: 'result', menu: 'taiyi', viewId: restoredId } }, '', '/#chart/result/taiyi');
  const network = vi.spyOn(globalThis, 'fetch');
  render(<App />);
  await screen.findByTestId('taiyi-backend-conclusion');
  expect(screen.getByRole('combobox', { name: '太乙时间基准' })).toHaveTextContent('真太阳时');
  expect(screen.getByRole('combobox', { name: '太乙流派 计神方向' })).toHaveTextContent('逆行·古法');
  expect(network.mock.calls.filter(([url]) => String(url).includes('/charts/calculate'))).toEqual([]);
  vi.stubGlobal('indexedDB', new IDBFactory());
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '问 AI' }));
  fireEvent.click(await screen.findByRole('button', { name: '关联设置 (1)' }, { timeout: 30_000 }));
  const preview = within(await screen.findByRole('dialog', { name: '关联设置' })).getByRole('region', { name: '本轮参考资料预览' });
  await waitFor(() => expect(preview).toHaveTextContent('已就绪'));
  expect(preview).toHaveTextContent('真太阳时');
  expect(preview).toHaveTextContent('日计太乙');
  expect(preview).toHaveTextContent('计神=逆');
}, 90_000);

it.runIf(Boolean(base))('opens AI with the edited time while a Taiyi replacement is pending, without the old pan', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  const chart = { kind: 'taiyi', name: '太乙待计算合成验收', recordType: 'case', coreVersion: 'test', calculatedAt: '2020-06-01T04:34:56Z',
    params: { date: '2020-06-01', time: '12:34:56', zone: '+08:00', latitude: 30, longitude: 120, gender: 'female',
      options: { style: 2, tn: 2, sex: 0, timeBasis: 'trueSolar', after23NewDay: 0, lateZiHourUseNextDay: 0, gameTheory: 0 } }, result: {} } as any;
  expect(saveWorkbenchView('taiyi-pending', { chart, provenance: { origin: 'anonymous' } })).toBe(true);
  history.replaceState({ xuanyu: { page: 'chart', step: 'result', menu: 'taiyi', viewId: 'taiyi-pending' } }, '', '/#chart/result/taiyi');
  render(<App />);
  await screen.findByTestId('taiyi-backend-conclusion', {}, { timeout: 20_000 });
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => {}));
  const copied = vi.spyOn(aiExport, 'copyAiExportText').mockResolvedValue(true);
  fireEvent.click(screen.getByRole('button', { name: '太乙时间向后' }));
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: 'AI 导出' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /^复制判读文本/ }));
  await waitFor(() => expect(copied).toHaveBeenCalled());
  expect(copied.mock.calls[0][0]).toContain('12:38:56');
  expect(copied.mock.calls[0][0]).not.toContain('[太乙盘]');
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', { name: '问 AI' }));
  fireEvent.click(await screen.findByRole('button', { name: '关联设置 (1)' }, { timeout: 30_000 }));
  const preview = within(await screen.findByRole('dialog', { name: '关联设置' })).getByRole('region', { name: '本轮参考资料预览' });
  await waitFor(() => expect(preview).toHaveTextContent('12:38:56'));
  expect(preview).not.toHaveTextContent('[太乙盘]');
}, 90_000);
