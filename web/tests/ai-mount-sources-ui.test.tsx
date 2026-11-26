import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPairMountPanel } from '../src/ai/AiPairMountPanel';

const { getLocal } = vi.hoisted(() => ({ getLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal } }));

const self = { id: 'self', kind: 'astrology', name: '甲', params: { date: '2000-01-01' }, result: {} } as any;
const partner = { id: 'other', kind: 'astrology', name: '乙', params: { date: '2001-01-01' }, result: {} } as any;
const choices = [
  { key: 'current', id: 'self', name: '甲', label: '当前', birth: '', recordType: 'chart' },
  { key: 'local:other', id: 'other', name: '乙', label: '本机', birth: '', recordType: 'chart' },
  { key: 'local:case', id: 'case', name: '测试事盘', label: '本机', birth: '', recordType: 'case' },
] as any;

beforeEach(() => vi.resetAllMocks());

describe('AI 案例切换', () => {
  it('挂载设置中可选择另一张命盘，并排除主体和事盘', async () => {
    const onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: 'other', name: '乙', recordType: 'chart', chart: partner, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={null} choices={choices} disabled={false}
      onSelf={vi.fn()} onPartner={onPartner} selectedTechniques={[]} onToggleTechnique={vi.fn()} onOpenSettings={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /挂载设置/ }));
    const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
    const select = within(sheet).getByLabelText('挂载设置：合盘对方');
    expect(within(select).queryByRole('option', { name: /测试事盘|甲/ })).toBeNull();
    fireEvent.change(select, { target: { value: 'local:other' } });
    await waitFor(() => expect(onPartner).toHaveBeenCalledWith(expect.objectContaining({ id: 'other', name: '乙' })));
  });

  it('事盘可选作主体，切换后卸载对方；事盘不会出现在对方候选', async () => {
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: 'case', name: '测试事盘', recordType: 'case', chart: { ...self, kind: 'guazhan' }, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={partner} choices={choices} disabled={false} onSelf={onSelf} onPartner={onPartner} />);
    expect(within(screen.getByLabelText('合盘对方')).queryByRole('option', { name: /测试事盘/ })).toBeNull();
    onPartner.mockClear();
    fireEvent.change(screen.getByLabelText('本人命盘'), { target: { value: 'local:case' } });
    await waitFor(() => expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ name: '测试事盘', recordType: 'case' })));
    expect(onPartner).toHaveBeenCalledWith(null);
  });

  it('主体选择原来的对方时自动卸载对方', async () => {
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue({ id: 'other', name: '乙', recordType: 'chart', chart: partner, settings: {} });
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={partner} choices={choices} disabled={false} onSelf={onSelf} onPartner={onPartner} />);
    onPartner.mockClear();
    fireEvent.change(screen.getByLabelText('本人命盘'), { target: { value: 'local:other' } });
    await waitFor(() => expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ id: 'other' })));
    expect(onPartner).toHaveBeenCalledWith(null);
  });

  it('会话在读取途中变化时，不应用迟到的盘面', async () => {
    let resolve!: (value: unknown) => void;
    let current = true;
    getLocal.mockReturnValue(new Promise(done => { resolve = done; }));
    const onSelf = vi.fn(), onLoadingChange = vi.fn();
    render(<AiPairMountPanel currentChart={self} activeChart={self} partnerChart={null} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={vi.fn()} isCurrent={() => current} onLoadingChange={onLoadingChange} />);
    fireEvent.change(screen.getByLabelText('本人命盘'), { target: { value: 'local:other' } });
    expect(onLoadingChange).toHaveBeenLastCalledWith(true);
    current = false;
    resolve({ id: 'other', name: '乙', recordType: 'chart', chart: partner, settings: {} });
    await waitFor(() => expect(onLoadingChange).toHaveBeenLastCalledWith(false));
    expect(onSelf).not.toHaveBeenCalled();
  });

  it('刷新时重新读取已挂载的两份档案，再应用最新内容', async () => {
    const savedSelf = { ...self, aiSource: { namespace: 'local', id: 'self' } };
    const savedPartner = { ...partner, aiSource: { namespace: 'local', id: 'other' } };
    const onSelf = vi.fn(), onPartner = vi.fn(), onRefresh = vi.fn(), onLoadingChange = vi.fn();
    getLocal.mockImplementation(async (id: string) => ({ id, name: id === 'self' ? '甲更新' : '乙更新', recordType: 'chart', chart: id === 'self' ? self : partner, settings: {} }));
    render(<AiPairMountPanel currentChart={null} activeChart={savedSelf} partnerChart={savedPartner} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={onPartner} onRefresh={onRefresh} onLoadingChange={onLoadingChange} />);
    fireEvent.click(screen.getByRole('button', { name: '刷新档案' }));
    await waitFor(() => expect(onLoadingChange).toHaveBeenLastCalledWith(false));
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(onSelf).toHaveBeenCalledWith(expect.objectContaining({ name: '甲更新' }));
    expect(onPartner).toHaveBeenCalledWith(expect.objectContaining({ name: '乙更新' }));
  });

  it('刷新时已挂载档案不存在，清除旧档案并提示', async () => {
    const savedSelf = { ...self, aiSource: { namespace: 'local', id: 'self' } };
    const onSelf = vi.fn(), onPartner = vi.fn();
    getLocal.mockResolvedValue(null);
    render(<AiPairMountPanel currentChart={null} activeChart={savedSelf} partnerChart={partner} choices={choices} disabled={false}
      onSelf={onSelf} onPartner={onPartner} onRefresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '刷新档案' }));
    await screen.findByRole('alert');
    expect(onSelf).toHaveBeenCalledWith(null);
    expect(onPartner).toHaveBeenCalledWith(null);
  });
});
