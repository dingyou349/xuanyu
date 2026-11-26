import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { pairComputationSignature } from '../src/ai/pairContext';
import { loadMountedSource } from '../src/ai/pairSources';

const { listLocal, getLocal, calculate } = vi.hoisted(() => ({ listLocal: vi.fn(), getLocal: vi.fn(), calculate: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal } }));
vi.mock('../src/ai/pairComputation', async original => ({ ...await original<typeof import('../src/ai/pairComputation')>(), prepareSingleTechniqueResults: calculate }));

const profiles = [
  { id: 'first', name: '测试甲', date: '1991-02-03', time: '04:05:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male', cityName: '杭州', createdAt: 1, updatedAt: 1 },
  { id: 'second', name: '测试乙', date: '1998-08-18', time: '09:15:00', zone: '+08:00', latitude: 31.23, longitude: 121.47, gender: 'female', cityName: '上海', createdAt: 2, updatedAt: 2 },
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('horosa.user_profiles', JSON.stringify(profiles));
  vi.clearAllMocks();
  listLocal.mockResolvedValue([]);
});

describe('AI 页面直接选择生辰档案', () => {
  it('列出生辰档案，切换后只显示新档案结果，旧计算迟到不能覆盖', async () => {
    const pending: Array<{ chart: any; keys: string[]; signal: AbortSignal; resolve: (result: any) => void }> = [];
    calculate.mockImplementation((chart, keys, { signal }) => new Promise(resolve => pending.push({ chart, keys, signal, resolve })));
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getByRole('button', { name: /命盘与实况/ }));
    const select = screen.getByLabelText('本人命盘');
    await within(select).findByRole('option', { name: /生辰档案.*测试甲.*1991-02-03/ });
    expect(within(select).getByRole('option', { name: /生辰档案.*测试乙.*1998-08-18/ })).toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'profile:first' } });
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(within(screen.getByTestId('ai-send-context-preview')).getByText(/命盘.*技法.*计算中/)).toBeVisible();
    expect(pending[0].chart).toMatchObject({ name: '测试甲', params: { date: '1991-02-03', longitude: 120 }, aiSource: { namespace: 'profile', id: 'first' } });
    fireEvent.change(select, { target: { value: 'profile:second' } });
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(pending[0].signal.aborted).toBe(true);
    const finish = (item: typeof pending[number], content: string) => item.resolve({ signature: pairComputationSignature(item.chart, null, item.keys), self: { bazi: { status: 'ready', content } }, partner: {}, relationships: [] });
    await act(async () => finish(pending[1], '乙档案的四柱'));
    await act(async () => finish(pending[0], '甲档案的迟到四柱'));
    const sendPreview = screen.getByTestId('ai-send-context-preview');
    fireEvent.click(within(sendPreview).getByRole('button', { name: '查看命盘与技法全文' }));
    expect(within(sendPreview).getByTestId('ai-send-source-full')).toHaveTextContent('乙档案的四柱');
    expect(within(sendPreview).getByTestId('ai-send-source-full')).not.toHaveTextContent('甲档案的迟到四柱');
    fireEvent.click(within(sendPreview).getByRole('button', { name: '详情' }));
    const preview = screen.getByTestId('ai-send-system-preview');
    expect(preview).toHaveTextContent('乙档案的四柱');
    expect(preview).not.toHaveTextContent('甲档案的迟到四柱');
    expect(screen.getByLabelText('本人命盘')).toHaveValue('profile:second');
    expect(location.hash).not.toBe('#history');
  });

  it('档案更改或删除后刷新已挂载来源，不继续使用旧资料', async () => {
    calculate.mockImplementation(async (chart, keys) => ({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }));
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getByRole('button', { name: /命盘与实况/ }));
    const select = screen.getByLabelText('本人命盘');
    await within(select).findByRole('option', { name: /测试甲/ });
    fireEvent.change(select, { target: { value: 'profile:first' } });
    await waitFor(() => expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '1991-02-03' }) }), expect.anything(), expect.anything()));
    const changed = [{ ...profiles[0], date: '1993-03-04', updatedAt: 3 }, profiles[1]];
    localStorage.setItem('horosa.user_profiles', JSON.stringify(changed));
    await act(async () => window.dispatchEvent(new CustomEvent('horosa:profiles_changed')));
    await waitFor(() => expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '1993-03-04' }) }), expect.anything(), expect.anything()));
    localStorage.setItem('horosa.user_profiles', JSON.stringify([profiles[1]]));
    await act(async () => window.dispatchEvent(new CustomEvent('horosa:profiles_changed')));
    await waitFor(() => expect(screen.getByLabelText('本人命盘')).toHaveValue(''));
    expect(screen.getByRole('alert')).toHaveTextContent(/无法刷新|已卸载/);
  });

  it('读取档案时拒绝缺失、损坏或无效的生辰资料', async () => {
    await expect(loadMountedSource('profile:missing', null)).rejects.toThrow();
    localStorage.setItem('horosa.user_profiles', JSON.stringify([{ ...profiles[0], date: '1991-02-30' }]));
    await expect(loadMountedSource('profile:first', null)).rejects.toThrow();
    localStorage.setItem('horosa.user_profiles', '{broken');
    await expect(loadMountedSource('profile:first', null)).rejects.toThrow();
  });

  it('标记夏令时的档案显示实际计算偏移，避免重复折算或静默误算', async () => {
    localStorage.setItem('horosa.user_profiles', JSON.stringify([
      { ...profiles[0], date: '1990-07-01', isDst: true, zone: '+08:00' },
      { ...profiles[1], date: '1990-07-02', isDst: true, zone: '+09:00' },
    ]));
    calculate.mockImplementation(async (chart, keys) => ({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }));
    render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getByRole('button', { name: /命盘与实况/ }));
    const self = screen.getByLabelText('本人命盘');
    await within(self).findByRole('option', { name: /测试甲/ });
    fireEvent.change(self, { target: { value: 'profile:first' } });
    expect(await screen.findByText(/本人.*标记夏令时.*\+08:00/)).toHaveTextContent('请确认');
    expect((await loadMountedSource('profile:first', null)).params.zone).toBe('+08:00');
    fireEvent.change(screen.getByLabelText('合盘对方'), { target: { value: 'profile:second' } });
    expect(await screen.findByText(/对方.*标记夏令时.*\+09:00/)).toHaveTextContent('请确认');
    expect((await loadMountedSource('profile:second', null)).params.zone).toBe('+09:00');
  });
});
