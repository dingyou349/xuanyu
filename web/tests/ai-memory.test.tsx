import { openAiSettingsTab, closeAiSettings, openAiContextPreview } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';

const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion: vi.fn(async () => '回答'),
}));

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  getLocal.mockResolvedValue(null); listLocal.mockResolvedValue([]);
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue('回答');
});
afterEach(() => vi.restoreAllMocks());

async function advanced() { await openAiSettingsTab(/资料与记忆/); }
async function chat() { await closeAiSettings(); }
function preview() {
  openAiContextPreview();
  return screen.getByTestId('ai-send-system-preview').textContent || '';
}
async function send(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: text } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  return vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages[0].content;
}

it('手动记忆默认不注入；启用后预览与实发一致，单条停用和删除可持久恢复', async () => {
  const panel = render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.change(screen.getByRole('textbox', { name: '新增记忆' }), { target: { value: '请使用简体中文' } });
  fireEvent.click(screen.getByRole('button', { name: '加入记忆' }));
  expect(screen.getByRole('checkbox', { name: '提问时自动附带记忆' })).not.toBeChecked();
  await chat(); expect(preview()).not.toContain('请使用简体中文');
  expect(await send('第一问')).not.toContain('请使用简体中文');
  await advanced(); fireEvent.click(screen.getByRole('checkbox', { name: '提问时自动附带记忆' }));
  await chat(); const visible = preview();
  expect(visible).toContain('请使用简体中文');
  expect(await send('第二问')).toContain(visible);
  await advanced(); fireEvent.click(screen.getByRole('checkbox', { name: '启用记忆：请使用简体中文' }));
  await chat(); expect(await send('第三问')).not.toContain('请使用简体中文');
  panel.unmount(); render(<AIPanel currentChart={null} />); await advanced();
  expect(screen.getByRole('checkbox', { name: '提问时自动附带记忆' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '启用记忆：请使用简体中文' })).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: '删除记忆：请使用简体中文' }));
  expect(screen.queryByText('请使用简体中文')).not.toBeInTheDocument();
});

it('自动提取只产生候选；确认后才允许随下一轮发送', async () => {
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.click(screen.getByRole('checkbox', { name: '提问时自动附带记忆' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '自动沉淀候选' }));
  await chat();
  expect(await send('请记住以后用简体中文')).not.toContain('【已确认的记忆');
  await advanced();
  expect(screen.getByRole('textbox', { name: '编辑候选记忆' })).toHaveValue('请记住以后用简体中文');
  fireEvent.change(screen.getByRole('textbox', { name: '编辑候选记忆' }), { target: { value: '以后请使用简体中文' } });
  fireEvent.click(screen.getByRole('button', { name: '确认记忆' }));
  await chat(); expect(await send('下一问')).toContain('以后请使用简体中文');
});

it('存储失败保留用户输入；其他页面关闭注入或数据损坏后不会发送记忆', async () => {
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.change(screen.getByRole('textbox', { name: '新增记忆' }), { target: { value: '待保存内容' } });
  const realSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'xuanyu.ai.memory.v1') throw new Error('quota');
    return realSet.call(this, key, value);
  });
  fireEvent.click(screen.getByRole('button', { name: '加入记忆' }));
  expect(screen.getByRole('textbox', { name: '新增记忆' })).toHaveValue('待保存内容');
  expect(await screen.findByText(/记忆保存失败/)).toBeVisible();
  vi.restoreAllMocks();
  fireEvent.click(screen.getByRole('button', { name: '加入记忆' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '提问时自动附带记忆' }));
  const key = 'xuanyu.ai.memory.v1';
  localStorage.setItem(key, '{broken');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue: '{broken' })));
  expect(screen.getByRole('checkbox', { name: '提问时自动附带记忆' })).not.toBeChecked();
  await chat(); expect(await send('损坏后')).not.toContain('待保存内容');
});

it('只为当前档案注入已确认且启用的记忆，候选和其他档案不会泄漏', async () => {
  const { buildMemoryDirective, memorySubject, newAiMemory } = await import('../src/ai/aiMemory');
  const own = newAiMemory('用户偏好', 'confirmed', memorySubject('user'));
  const current = newAiMemory('甲的记录', 'confirmed', memorySubject('chart', 'chart-a', '甲'));
  const other = newAiMemory('乙的记录', 'confirmed', memorySubject('chart', 'chart-b', '乙'));
  const candidate = newAiMemory('未经确认', 'candidate', memorySubject('user'));
  const disabled = { ...newAiMemory('已停用', 'confirmed', memorySubject('user')), enabled: false };
  const state = { inject: true, capture: false, items: [own, current, other, candidate, disabled] };
  expect(buildMemoryDirective(state, 'chart-a')).toContain('用户偏好');
  expect(buildMemoryDirective(state, 'chart-a')).toContain('甲的记录');
  expect(buildMemoryDirective(state, 'chart-a')).not.toMatch(/乙的记录|未经确认|已停用/);
  expect(buildMemoryDirective(state)).not.toMatch(/甲的记录|乙的记录/);
  expect(buildMemoryDirective({ ...state, inject: false }, 'chart-a')).toBe('');
});

it('其他标签页关闭注入后，下一轮不再发送原记忆', async () => {
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.change(screen.getByRole('textbox', { name: '新增记忆' }), { target: { value: '跨标签测试记忆' } });
  fireEvent.click(screen.getByRole('button', { name: '加入记忆' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '提问时自动附带记忆' }));
  const key = 'xuanyu.ai.memory.v1';
  const value = JSON.parse(localStorage.getItem(key)!); value.inject = false;
  const serialized = JSON.stringify(value); localStorage.setItem(key, serialized);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue: serialized })));
  expect(screen.getByRole('checkbox', { name: '提问时自动附带记忆' })).not.toBeChecked();
  await chat(); expect(await send('关闭后')).not.toContain('跨标签测试记忆');
});

it('从本会话调用辅助模型提炼，只创建可审阅的候选并保留原对话', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({ endpoint: 'https://model.example.test/v1', model: 'test' }));
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([{ id: 'history-1', title: '提炼测试', createdAt: 1, updatedAt: 2,
    messages: [{ id: 'u', role: 'user', content: '我喜欢简体中文', createdAt: 1 }, { id: 'a', role: 'assistant', content: '好的', createdAt: 2 }] }]));
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('```json\n{"items":[{"subject":"user","text":"偏好简体中文"}]}\n```');
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.click(screen.getByRole('checkbox', { name: '提问时自动附带记忆' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '从本会话提炼' })));
  expect(screen.getByRole('textbox', { name: '编辑候选记忆' })).toHaveValue('偏好简体中文');
  const call = vi.mocked(streamChatCompletion).mock.calls[0][0];
  expect(call).toMatchObject({ mode: 'custom', task: 'utility' });
  expect(call.messages[1].content).toContain('我喜欢简体中文');
  expect(JSON.parse(localStorage.getItem('xuanyu.ai.sessions.v2')!)[0].messages).toHaveLength(2);
  await chat(); expect(preview()).not.toContain('偏好简体中文');
  await advanced(); fireEvent.click(screen.getByRole('button', { name: '确认记忆' }));
  await chat(); expect(await send('下一问')).toContain('偏好简体中文');
});

it('提炼响应无法解析时保留现有记忆，不把文本直接注入', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({...getDefaultCustomConfig(), utility:{model:'utility-model'}}));
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([{ id: 'history-2', title: '提炼测试', createdAt: 1, updatedAt: 2,
    messages: [{ id: 'u', role: 'user', content: '问题', createdAt: 1 }] }]));
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('不是 JSON');
  render(<AIPanel currentChart={null} />); await advanced();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '从本会话提炼' })));
  expect(await screen.findByText(/记忆提炼结果无法解析/)).toBeVisible();
  expect(screen.queryByRole('textbox', { name: '编辑候选记忆' })).not.toBeInTheDocument();
});

it('取消提炼后，即使旧模型请求晚返回也不会创建候选', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({...getDefaultCustomConfig(), utility:{model:'utility-model'}}));
  localStorage.setItem('xuanyu.ai.sessions.v2', JSON.stringify([{ id: 'history-3', title: '提炼测试', createdAt: 1, updatedAt: 2,
    messages: [{ id: 'u', role: 'user', content: '问题', createdAt: 1 }] }]));
  let finish!: (value: string) => void;
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(<AIPanel currentChart={null} />); await advanced();
  fireEvent.click(screen.getByRole('button', { name: '从本会话提炼' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('button', { name: '停止提炼' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '停止提炼' }));
  await act(async () => finish('{"items":[{"subject":"user","text":"过期内容"}]}'));
  expect(screen.queryByRole('textbox', { name: '编辑候选记忆' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '从本会话提炼' })).not.toBeDisabled();
});

it('模型产生的命主候选仅能绑定当前已存档的命盘', async () => {
  const { memoryCandidatesFromModel, buildMemoryDirective } = await import('../src/ai/aiMemory');
  const output = '{"items":[{"subject":"chart","text":"这位命主的事实"},{"subject":"other","text":"未知主体"}]}';
  expect(memoryCandidatesFromModel(output, null)).toHaveLength(0);
  const candidates = memoryCandidatesFromModel(output, { id: 'a', name: '甲', type: 'chart' });
  expect(candidates).toHaveLength(1);
  const confirmed = { ...candidates[0], status: 'confirmed' as const };
  const state = { inject: true, capture: false, items: [confirmed] };
  expect(buildMemoryDirective(state, 'a')).toContain('这位命主的事实');
  expect(buildMemoryDirective(state, 'b')).toBe('');
});

it('已绑定甲的候选在切换到乙后确认，仍只属于甲', async () => {
  const item = { id: 'bound-candidate', text: '甲的事实', status: 'candidate', enabled: true,
    subject: { type: 'chart', cid: 'chart-a', title: '甲' }, updatedAt: 1 };
  localStorage.setItem('xuanyu.ai.memory.v1', JSON.stringify({ inject: true, capture: false, items: [item] }));
  const chart = { id: 'chart-b', name: '乙', kind: 'astrology', params: {}, result: {}, coreVersion: 'test', calculatedAt: '' } as any;
  render(<AIPanel currentChart={chart} />); await advanced();
  expect(screen.getByRole('combobox', { name: '候选记忆主体' })).toHaveTextContent('甲');
  fireEvent.click(screen.getByRole('button', { name: '确认记忆' }));
  const saved = JSON.parse(localStorage.getItem('xuanyu.ai.memory.v1')!).items[0];
  expect(saved.subject).toMatchObject({ type: 'chart', cid: 'chart-a', title: '甲' });
  const { buildMemoryDirective } = await import('../src/ai/aiMemory');
  expect(buildMemoryDirective({ inject: true, capture: false, items: [saved] }, 'chart-b')).not.toContain('甲的事实');
});

it('命盘与事盘标识相同时仍按类型隔离记忆', async () => {
  const { buildMemoryDirective, memorySubject, newAiMemory } = await import('../src/ai/aiMemory');
  const item = newAiMemory('事盘事实', 'confirmed', memorySubject('case', 'same-id', '事件'));
  const state = { inject: true, capture: false, items: [item] };
  expect(buildMemoryDirective(state, 'same-id', 'case')).toContain('事盘事实');
  expect(buildMemoryDirective(state, 'same-id', 'chart')).not.toContain('事盘事实');
});
