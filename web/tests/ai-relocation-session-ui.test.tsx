import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';

const { prepareSingle, listLocal } = vi.hoisted(() => ({ prepareSingle: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));
vi.mock('../src/ai/pairComputation', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/ai/pairComputation')>();
  const { pairComputationSignature } = await import('../src/ai/pairContext');
  return { ...actual, prepareSingleTechniqueResults: async (chart: any, keys: string[]) => {
    prepareSingle(chart, keys);
    const target = chart.__aiRelocationTarget;
    return { signature: pairComputationSignature(chart, null, keys),
      self: Object.fromEntries(keys.map(key => [key, key === 'relocation' && target
        ? { status: 'ready', content: `目标：${target.relocLat},${target.relocLon}` }
        : { status: 'missing', content: '未提供目标' }])), partner: {}, relationships: [] };
  } };
});

const chart = { id: 'synthetic-a', name: '甲', kind: 'astrology', params: {
  date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male',
}, result: {} } as any;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); prepareSingle.mockClear(); listLocal.mockResolvedValue([]); });

it('重置地点只应用于本轮所选命盘，草稿不能当作已应用值', async () => {
  const { rerender } = render(<AIPanel currentChart={chart} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: '清空技法' }));
  const menu = within(bar).getByLabelText('选择命盘技法');
  fireEvent.mouseDown(menu); fireEvent.click(menu);
  fireEvent.click(await screen.findByRole('option', { name: '重置盘' }));
  fireEvent.keyDown(menu, { key: 'Escape' });
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '请分析重置盘' } });
  const send = screen.getByRole('button', { name: '发送消息' });
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  const lat = within(sheet).getByLabelText('本人重置纬度');
  const lon = within(sheet).getByLabelText('本人重置经度');
  fireEvent.change(lat, { target: { value: '0' } });
  fireEvent.change(lon, { target: { value: '0' } });
  expect(within(sheet).getByText(/重置地点修改尚未应用/)).toBeVisible();
  expect(send).toBeDisabled();
  expect(send).toHaveAttribute('title', '请先应用或取消重置地点修改');
  expect(prepareSingle.mock.calls.every(([candidate]) => !candidate.__aiRelocationTarget)).toBe(true);
  fireEvent.click(within(sheet).getByRole('button', { name: '应用地点' }));
  await waitFor(() => expect(prepareSingle.mock.calls.some(([candidate]) =>
    candidate.__aiRelocationTarget?.relocLat === '0' && candidate.__aiRelocationTarget?.relocLon === '0')).toBe(true));
  await waitFor(() => expect(within(sheet).getByRole('region', { name: '本轮挂载上下文预览' })).toHaveTextContent('目标：0,0'));
  await waitFor(() => expect(send).toBeEnabled());
  expect(chart).not.toHaveProperty('__aiRelocationTarget');
  expect(chart.params).not.toHaveProperty('relocLat');
  const next = { ...chart, id: 'synthetic-b', name: '乙', params: { ...chart.params, date: '1995-01-01' } };
  rerender(<AIPanel currentChart={next} />);
  await waitFor(() => expect(within(sheet).getByLabelText('本人重置纬度')).toHaveValue(''));
  await waitFor(() => expect(prepareSingle.mock.calls.some(([candidate]) =>
    candidate.id === 'synthetic-b' && !candidate.__aiRelocationTarget)).toBe(true));
});
