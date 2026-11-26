import { openAiHistory } from "./helpers/aiWorkspaceNavigation";
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getChatSessions, getDefaultCustomConfig, streamChatCompletion } from '../src/aiModelService';
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings, saveBundles, saveMaterials, saveTemplates } from '../src/ai/aiWorkspaceStore';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '测试回答') }));

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test' }));
  saveMaterials([
    { id: 'old', name: '原资料', content: '旧资料正文', enabled: true, folderId: null, createdAt: 1, updatedAt: 1 },
    { id: 'direct', name: '直接资料', content: '直接资料正文', enabled: false, folderId: null, createdAt: 1, updatedAt: 1 },
    { id: 'bundle-material', name: '组合资料', content: '组合资料正文', enabled: false, folderId: null, createdAt: 1, updatedAt: 1 },
  ]);
  saveTemplates([{ id: 'template', name: '组合模版', content: '模版指令 {{user_prompt}}', createdAt: 1, updatedAt: 1 }]);
  saveBundles([{ id: 'bundle', name: '示例组合', materialIds: ['bundle-material'], templateId: 'template', techniqueKeys: [], mode: 'custom', settings: DEFAULT_ADVANCED_SETTINGS, systemPrompt: '组合提示正文', createdAt: 1 }]);
});

it('多选资料及组合后，预览和真实请求包含相同的资料、模板和系统提示', async () => {
  render(<AIPanel currentChart={null} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  fireEvent.click(within(sheet).getByLabelText('资料 原资料'));
  fireEvent.click(within(sheet).getByLabelText('资料 直接资料'));
  fireEvent.click(within(sheet).getByLabelText('组合 示例组合'));
  fireEvent.change(within(sheet).getByLabelText('本轮系统提示'), { target: { value: '会话专用要求' } });
  fireEvent.click(within(sheet).getByRole('button', { name: '详情' }));
  fireEvent.click(within(sheet).getByText('查看本轮实际系统提示词（含已开启实况）'));
  const preview = within(sheet).getByTestId('ai-send-system-preview').textContent || '';
  for (const text of ['直接资料正文', '组合资料正文', '组合提示正文', '模版指令', '会话专用要求']) expect(preview).toContain(text);
  expect(preview).not.toContain('旧资料正文');
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '请分析' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  const system = vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content;
  for (const text of ['直接资料正文', '组合资料正文', '组合提示正文', '模版指令', '会话专用要求']) expect(system).toContain(text);
  expect(system).not.toContain('旧资料正文');
  await waitFor(() => expect(getChatSessions()[0]?.sessionSystemPrompt).toBe('会话专用要求'));
  expect(getChatSessions()[0]?.mountReferenceIds).toEqual(['material:direct', 'bundle:bundle']);
});

it('已有会话修改后即保存，切换到新对话不沿用该提示，返回会话可恢复', async () => {
  localStorage.setItem('horosa.ai.sessions.v2', JSON.stringify([{ id: 'history1', title: '历史会话', createdAt: 1, updatedAt: 2, messages: [{ id: 'msg', role: 'user', content: '旧问题', createdAt: 1 }] }]));
  render(<AIPanel currentChart={null} />);
  let history = await openAiHistory();
  fireEvent.click(await within(history).findByRole('button', { name: '历史会话' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  let sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  fireEvent.click(within(sheet).getByLabelText('资料 直接资料'));
  fireEvent.change(within(sheet).getByLabelText('本轮系统提示'), { target: { value: '已修改的提示' } });
  fireEvent.blur(within(sheet).getByLabelText('本轮系统提示'));
  await waitFor(() => expect(getChatSessions().find(item => item.id === 'history1')?.sessionSystemPrompt).toBe('已修改的提示'));
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: '新对话' }));
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByLabelText('本轮系统提示')).toHaveValue('');
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  history = await openAiHistory();
  fireEvent.click(await within(history).findByRole('button', { name: '历史会话' }));
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByLabelText('本轮系统提示')).toHaveValue('已修改的提示');
  expect(within(sheet).getByLabelText('资料 直接资料')).toBeChecked();
});

it('刷新后自动打开历史会话时恢复其挂载资料与系统提示', async () => {
  localStorage.setItem('horosa.ai.sessions.v2', JSON.stringify([{ id: 'resume', title: '恢复测试', createdAt: 1, updatedAt: 2,
    mountReferenceIds: ['material:direct'], sessionSystemPrompt: '恢复后的要求', messages: [{ id: 'msg', role: 'user', content: '旧问题', createdAt: 1 }] }]));
  render(<AIPanel currentChart={null} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByLabelText('本轮系统提示')).toHaveValue('恢复后的要求');
  expect(within(sheet).getByLabelText('资料 直接资料')).toBeChecked();
  expect(within(sheet).getByLabelText('资料 原资料')).not.toBeChecked();
});

it('资料注入关闭时，所选资料不会进入预览或实际请求', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, materialInjectionEnabled: false });
  render(<AIPanel currentChart={null} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  fireEvent.click(within(sheet).getByLabelText('组合 示例组合'));
  expect(within(sheet).getByText('资料注入已在进阶关闭')).toBeVisible();
  fireEvent.click(within(sheet).getByRole('button', { name: '完成' }));
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '请分析' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  const system = vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content;
  expect(system).not.toContain('组合资料正文');
  expect(system).toContain('组合提示正文');
});

it('可一键清空资料和组合，旧会话里已删除的引用也有提示', async () => {
  localStorage.setItem('horosa.ai.sessions.v2', JSON.stringify([{ id: 'missing', title: '失效引用', createdAt: 1, updatedAt: 2,
    mountReferenceIds: ['material:direct', 'bundle:missing'], messages: [{ id: 'msg', role: 'user', content: '旧问题', createdAt: 1 }] }]));
  render(<AIPanel currentChart={null} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  expect(within(sheet).getByText(/所选组合已删除或不在本机/)).toBeVisible();
  fireEvent.click(within(sheet).getByRole('button', { name: '清空参考' }));
  expect(within(sheet).getByLabelText('资料 直接资料')).not.toBeChecked();
  expect(within(sheet).queryByText(/所选组合已删除或不在本机/)).toBeNull();
  expect(getChatSessions().find(item => item.id === 'missing')?.mountReferenceIds).toEqual([]);
});

it('其他标签同时修改系统提示时保留两份会话', async () => {
  const initial = { id: 'concurrent', title: '并发测试', createdAt: 1, updatedAt: 2,
    sessionSystemPrompt: '原提示', messages: [{ id: 'msg', role: 'user', content: '旧问题', createdAt: 1 }] };
  localStorage.setItem('horosa.ai.sessions.v2', JSON.stringify([initial]));
  render(<AIPanel currentChart={null} />);
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  fireEvent.click(within(bar).getByRole('button', { name: /挂载设置/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  fireEvent.change(within(sheet).getByLabelText('本轮系统提示'), { target: { value: '本页提示' } });
  const other = { ...initial, updatedAt: 3, sessionSystemPrompt: '另一页提示' };
  localStorage.setItem('horosa.ai.sessions.v2', JSON.stringify([other]));
  window.dispatchEvent(new StorageEvent('storage', { key: 'horosa.ai.sessions.v2' }));
  expect(within(sheet).getByLabelText('本轮系统提示')).toHaveValue('本页提示');
  fireEvent.blur(within(sheet).getByLabelText('本轮系统提示'));
  await waitFor(() => expect(getChatSessions()).toHaveLength(2));
  expect(getChatSessions().find(item => item.id === 'concurrent')?.sessionSystemPrompt).toBe('另一页提示');
  expect(getChatSessions().find(item => item.id !== 'concurrent')?.sessionSystemPrompt).toBe('本页提示');
});
