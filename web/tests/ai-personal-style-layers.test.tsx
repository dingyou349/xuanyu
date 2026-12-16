import { openAiHistory, openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '回答') }));
const chart = (id: string, name: string) => ({ id, name, kind: 'astrology', params: {}, result: {}, coreVersion: 'test', calculatedAt: '' } as any);
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); getLocal.mockResolvedValue(null); listLocal.mockResolvedValue([]);
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([{ id: 'chat-a', title: '第一会话', createdAt: 1, updatedAt: 2,
    messages: [{ id: 'u', role: 'user', content: '原问题', createdAt: 1 }] }]));
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue('回答');
});
afterEach(() => vi.restoreAllMocks());
async function advanced() { await openAiSettingsTab(/进阶/); }
async function chat() { await closeAiSettings(); }
async function composeQuestion(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: text } });
  return waitFor(() => {
    const button = screen.getByRole('button', { name: '发送消息' });
    expect(button).toBeEnabled();
    return button;
  });
}

async function submitQuestion(button: HTMLElement) {
  await act(async () => fireEvent.click(button));
  return vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages[0].content;
}

async function send(text: string) { return submitQuestion(await composeQuestion(text)); }

it('全局、命主、技法、会话按顺序叠加，关闭总开关后全部停止发送', async () => {
  const panel = render(<AIPanel currentChart={chart('a', '甲')} />); await advanced();
  fireEvent.change(screen.getByRole('textbox', { name: '个人口径' }), { target: { value: '全局说明' } });
  fireEvent.click(screen.getByRole('button', { name: '保存个人口径' }));
  fireEvent.click(screen.getByRole('radio', { name: '命主' }));
  fireEvent.change(screen.getByRole('textbox', { name: '命主口径' }), { target: { value: '甲的口径' } });
  fireEvent.click(screen.getByRole('button', { name: '保存命主口径' }));
  fireEvent.click(screen.getByRole('radio', { name: '技法' }));
  fireEvent.change(screen.getByRole('textbox', { name: '技法口径' }), { target: { value: '本命技法口径' } });
  fireEvent.click(screen.getByRole('button', { name: '保存技法口径' }));
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  fireEvent.change(screen.getByRole('textbox', { name: '会话口径' }), { target: { value: '本次对话口径' } });
  fireEvent.click(screen.getByRole('button', { name: '保存会话口径' }));
  await chat(); expect(await send('关闭时')).not.toMatch(/全局说明|甲的口径|本命技法口径|本次对话口径/);
  await advanced(); fireEvent.click(screen.getByRole('checkbox', { name: '启用个人口径注入' }));
  await chat();
  fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
  const sendButton = await composeQuestion('开启时');
  const visible = screen.getByTestId('ai-send-system-preview').textContent || '';
  expect(visible).toMatch(/全局说明[\s\S]*甲的口径[\s\S]*本命技法口径[\s\S]*本次对话口径/);
  expect(await submitQuestion(sendButton)).toContain(visible);
  await advanced(); fireEvent.click(screen.getByRole('checkbox', { name: '启用个人口径注入' }));
  await chat(); expect(await send('再次关闭')).not.toMatch(/全局说明|甲的口径|本命技法口径|本次对话口径/);
  panel.unmount(); render(<AIPanel currentChart={chart('a', '甲')} />); await advanced();
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  expect(screen.getByRole('textbox', { name: '会话口径' })).toHaveValue('本次对话口径');
});

it('命主、技法与会话各自隔离，未保存的内容不注入', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v2', JSON.stringify({ text: '全局', enabled: true }));
  localStorage.setItem('xuanyu.ai.personalStyle.layers.v1', JSON.stringify({ bySubject: { 'chart:a': '甲专属', 'chart:b': '乙专属' }, byTechnique: { natal: '本命专属', not_selected: '未选技法' } }));
  const sessions = JSON.parse(localStorage.getItem('xuanyu.ai.sessions.v2')!); sessions[0].persona = '会话 A';
  sessions.push({ id: 'chat-b', title: '第二会话', createdAt: 3, updatedAt: 4, persona: '会话 B', messages: [{ id: 'v', role: 'user', content: '另一问题', createdAt: 3 }] });
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify(sessions));
  const panel = render(<AIPanel currentChart={chart('a', '甲')} />); await advanced();
  fireEvent.click(screen.getByRole('radio', { name: '命主' }));
  fireEvent.change(screen.getByRole('textbox', { name: '命主口径' }), { target: { value: '未保存草稿' } });
  await chat(); let actual = await send('甲的问题');
  expect(actual).toMatch(/甲专属[\s\S]*本命专属[\s\S]*会话 A/);
  expect(actual).not.toMatch(/乙专属|未选技法|会话 B|未保存草稿/);
  panel.rerender(<AIPanel currentChart={chart('b', '乙')} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '切换或编辑命主档案' })).toHaveTextContent('乙'));
  await openAiHistory();
  fireEvent.click(screen.getByRole('button', { name: '第二会话' }));
  actual = await send('乙的问题');
  expect(actual).toContain('乙专属'); expect(actual).toContain('会话 B');
  expect(actual).not.toMatch(/甲专属|会话 A|未保存草稿/);
});

it('会话口径保存失败时保留草稿并继续使用原值', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v2', JSON.stringify({ text: '', enabled: true }));
  const sessions = JSON.parse(localStorage.getItem('xuanyu.ai.sessions.v2')!); sessions[0].persona = '原会话口径';
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify(sessions));
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  fireEvent.change(screen.getByRole('textbox', { name: '会话口径' }), { target: { value: '尚未保存的口径' } });
  const realSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'xuanyu.ai.sessions.v2') throw new Error('quota');
    return realSet.call(this, key, value);
  });
  fireEvent.click(screen.getByRole('button', { name: '保存会话口径' }));
  expect(screen.getByRole('textbox', { name: '会话口径' })).toHaveValue('尚未保存的口径');
  expect(await screen.findByText(/会话口径保存失败/)).toBeVisible();
  vi.restoreAllMocks(); await chat();
  const actual = await send('之后的问题');
  expect(actual).toContain('原会话口径'); expect(actual).not.toContain('尚未保存的口径');
});

it('损坏的分层口径不会覆盖或发送，其他标签关闭总开关立即生效', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v2', JSON.stringify({ text: '全局', enabled: true }));
  localStorage.setItem('xuanyu.ai.personalStyle.layers.v1', JSON.stringify({ bySubject: { 'chart:a': '甲专属' }, byTechnique: {} }));
  render(<AIPanel currentChart={chart('a', '甲')} />); await advanced();
  const layerKey = 'xuanyu.ai.personalStyle.layers.v1'; localStorage.setItem(layerKey, '{broken');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: layerKey, newValue: '{broken' })));
  expect(screen.getByText(/本机分层口径无法读取/)).toBeVisible();
  await chat(); const actual = await send('损坏后'); expect(actual).toContain('全局'); expect(actual).not.toContain('甲专属');
  const key = 'xuanyu.ai.personalStyle.v2'; const value = JSON.stringify({ text: '全局', enabled: false });
  localStorage.setItem(key, value); act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue: value })));
  expect(await send('关闭后')).not.toContain('全局');
  expect(localStorage.getItem(layerKey)).toBe('{broken');
});

it('其他标签更新当前匿名会话后，预览和发送使用最新口径并保留最新消息', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v2', JSON.stringify({ text: '', enabled: true }));
  const key = 'xuanyu.ai.sessions.v2';
  const before = JSON.parse(localStorage.getItem(key)!);
  before[0].persona = '旧口径';
  localStorage.setItem(key, JSON.stringify(before));
  render(<AIPanel currentChart={null} />);
  const updated = structuredClone(before);
  updated[0].persona = '另一个标签的新口径';
  updated[0].messages.push({ id: 'other', role: 'assistant', content: '另一个标签的新消息', createdAt: 3 });
  const newValue = JSON.stringify(updated);
  localStorage.setItem(key, newValue);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue })));
  fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
  expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('另一个标签的新口径');
  expect(await send('接着问')).toContain('另一个标签的新口径');
  const saved = JSON.parse(localStorage.getItem(key)!)[0];
  expect(saved.messages.some((item: { id: string }) => item.id === 'other')).toBe(true);
  expect(saved.persona).toBe('另一个标签的新口径');
});

it('流式回复期间其他标签修改同一对话时，两边消息分别保留', async () => {
  const key = 'xuanyu.ai.sessions.v2';
  const original = JSON.parse(localStorage.getItem(key)!)[0];
  let finish!: (value: string) => void;
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(<AIPanel currentChart={null} />);
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '当前标签的问题' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
  const external = { ...original, persona: '另一标签口径', messages: [...original.messages,
    { id: 'external', role: 'user', content: '另一标签的问题', createdAt: 3 }] };
  const newValue = JSON.stringify([external]);
  localStorage.setItem(key, newValue);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue })));
  await act(async () => finish('当前标签的回复'));
  await waitFor(() => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    expect(saved.some((s: any) => s.messages.some((m: any) => m.content === '另一标签的问题'))).toBe(true);
    expect(saved.some((s: any) => s.messages.some((m: any) => m.content === '当前标签的回复'))).toBe(true);
    expect(saved.length).toBe(2);
  });
});
