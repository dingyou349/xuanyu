import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../src/App';
import { archiveRepository } from '../src/archive/repository';
import { loadWorkbenchView, saveWorkbenchView } from '../src/routes/workbenchSession';
import { getSession, getSessionGeneration } from '../src/api';
import { writeGlobalSettings } from '../src/shell/globalSettings';

const choose = async (label: string, option: string) => {
  fireEvent.click(screen.getByRole('combobox', {name: label}));
  const item = await screen.findByRole('option', {name: option});
  fireEvent.pointerDown(item, {pointerType: 'mouse'});
  fireEvent.click(item);
};

const chart = {
  kind: 'sanshi', name: '三式合成测试', coreVersion: 'test', calculatedAt: '2026-11-05T00:00:00Z',
  params: { date: '2026-05-27', time: '23:30:00', zone: '+08:00', longitude: 90, latitude: 23,
    gender: 'male', options: { keepExisting: 'kept' } }, result: {},
} as any;

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  vi.stubGlobal('fetch', async () => Response.json([]));
  saveWorkbenchView('sanshi-save-test', {chart, provenance: {origin: 'anonymous'}});
  const route = {page: 'chart', step: 'result', menu: 'sanshi', viewId: 'sanshi-save-test'};
  history.replaceState({horosa: route}, '', '/#chart/result/sanshi');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('当前三式草稿刷新保留设置，但后端缺失时不保存不完整事盘', async () => {
  const save = vi.spyOn(archiveRepository, 'saveLocal').mockResolvedValue({id:'saved-sanshi'} as any);
  const first = render(<App />);
  await screen.findByRole('button', {name: '太乙流派'}, {timeout: 30000});
  for (const name of ['太乙流派', '奇门流派', '六壬流派']) {
    fireEvent.click(screen.getByRole('button', {name}));
  }
  await choose('三式太乙时间基准', '真太阳时');
  await choose('三式奇门时间算法', '直接时间');
  await choose('三式日界点', '24点算第二天');
  await choose('三式奇门盘类', '命盘');
  fireEvent.change(screen.getByLabelText('三式相关人员生年干'), {target: {value: '甲，乙'}});
  await choose('三式性别', '女');
  await choose('三式太乙计类', '日計太乙');
  await choose('三式六壬昼夜', '卯酉分昼夜');
  fireEvent.change(screen.getByLabelText('三式占问'), {target: {value: '测试占问'}});
  fireEvent.click(screen.getByRole('button', {name: '三式时间向后'}));
  first.unmount();
  const resumed = render(<App />);
  expect(await screen.findByLabelText('三式太乙时间基准', {}, {timeout: 30000})).toHaveTextContent('真太阳时');
  expect(screen.getByLabelText('三式日界点')).toHaveTextContent('24点算第二天');
  expect(screen.getByLabelText('三式性别')).toHaveTextContent('女');
  expect(screen.getByLabelText('三式占问')).toHaveValue('测试占问');
  expect(screen.getByTestId('sanshi-rail')).toHaveTextContent('23:34:00');
  act(() => writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'today' }));
  await waitFor(() => expect(screen.getByLabelText('三式晚子时时干')).toHaveTextContent('当日日干起子时'));
  expect(screen.getByLabelText('三式日界点')).toHaveTextContent('24点算第二天');
  // Time stepping opens the recalculated view. Refresh restores that history entry.
  const viewId = history.state?.horosa?.viewId;
  expect(viewId).toEqual(expect.any(String));
  const draft = loadWorkbenchView(viewId, getSession()?.user.id, getSessionGeneration())?.chart;
  expect(draft?.params.options).toMatchObject({keepExisting:'kept', timeAlg:1, taiyiTimeBasis:'trueSolar', after23NewDay:0,
    lateZiHourUseNextDay:0, sanshiDayFollowsGlobal:false, sanshiLateZiFollowsGlobal:true, chartCategory:'ming', faRelatedPeople:'甲，乙'});
  expect(draft?.params).toMatchObject({date:'2026-05-27', time:'23:34:00', gender:'female', question:'测试占问',
    options:{sex:0, taiyiStyle:2, fenZhouYe:'maoyou'}});
  resumed.unmount();
  render(<App />);
  expect(await screen.findByLabelText('三式晚子时时干', {}, {timeout: 30000})).toHaveTextContent('当日日干起子时');
  expect(screen.getByLabelText('三式日界点')).toHaveTextContent('24点算第二天');
  expect(chart.params.options).toEqual({keepExisting:'kept'});
  fireEvent.click(within(screen.getByTestId('topbar-actions')).getByRole('button', {name: '保存'}));
  expect(await screen.findByText(/三式尚未取得完整同源结果|三式盘尚未更新完成/)).toBeVisible();
  expect(save).not.toHaveBeenCalled();
}, 60000);
