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
  localStorage.clear();
  sessionStorage.clear();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  getLocal.mockResolvedValue(null);
  listLocal.mockResolvedValue([]);
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue('回答');
});
afterEach(() => vi.restoreAllMocks());

async function send(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: question } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  return vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages[0].content;
}

it('旧口径保持启用，未保存的修改不会进入预览或发送；保存和关闭后状态可恢复', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v1', '旧口径：先说明依据');
  const panel = render(<AIPanel currentChart={null} />);
  await openAiSettingsTab(/进阶/);
  const editor = screen.getByRole('textbox', { name: '个人口径' });
  expect(editor).toHaveValue('旧口径：先说明依据');
  expect(screen.getByRole('checkbox', { name: '启用个人口径注入' })).toBeChecked();
  fireEvent.change(editor, { target: { value: '新口径：结论分点' } });
  await closeAiSettings();
  openAiContextPreview();
  expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('旧口径：先说明依据');
  expect(screen.getByTestId('ai-send-system-preview')).not.toHaveTextContent('新口径：结论分点');
  expect(await send('第一问')).toContain('旧口径：先说明依据');

  await openAiSettingsTab(/进阶/);
  expect(screen.getByRole('textbox', { name: '个人口径' })).toHaveValue('新口径：结论分点');
  fireEvent.click(screen.getByRole('button', { name: '保存个人口径' }));
  await closeAiSettings();
  openAiContextPreview();
  const preview = screen.getByTestId('ai-send-system-preview').textContent;
  expect(preview).toContain('新口径：结论分点');
  expect(await send('第二问')).toContain(preview!);

  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('checkbox', { name: '启用个人口径注入' }));
  await closeAiSettings();
  openAiContextPreview();
  expect(screen.getByTestId('ai-send-system-preview')).not.toHaveTextContent('新口径：结论分点');
  expect(await send('第三问')).not.toContain('新口径：结论分点');
  panel.unmount();

  render(<AIPanel currentChart={null} />);
  await openAiSettingsTab(/进阶/);
  expect(screen.getByRole('textbox', { name: '个人口径' })).toHaveValue('新口径：结论分点');
  expect(screen.getByRole('checkbox', { name: '启用个人口径注入' })).not.toBeChecked();
});

it('新口径默认不注入，显式启用后才发送；保存失败不会替换已生效的口径', async () => {
  render(<AIPanel currentChart={null} />);
  await openAiSettingsTab(/进阶/);
  fireEvent.change(screen.getByRole('textbox', { name: '个人口径' }), { target: { value: '只使用古典术语' } });
  fireEvent.click(screen.getByRole('button', { name: '保存个人口径' }));
  expect(screen.getByRole('checkbox', { name: '启用个人口径注入' })).not.toBeChecked();
  await closeAiSettings();
  expect(await send('关闭时')).not.toContain('只使用古典术语');
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('checkbox', { name: '启用个人口径注入' }));
  fireEvent.change(screen.getByRole('textbox', { name: '个人口径' }), { target: { value: '尚未保存' } });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  fireEvent.click(screen.getByRole('button', { name: '保存个人口径' }));
  expect(await screen.findByText(/个人口径保存失败/)).toBeVisible();
  vi.restoreAllMocks();
  await closeAiSettings();
  const sent = await send('启用时');
  expect(sent).toContain('只使用古典术语');
  expect(sent).not.toContain('尚未保存');
});

it('其他标签页关闭注入会立即生效且不覆盖本页未保存的编辑', async () => {
  const key = 'xuanyu.ai.personalStyle.v2';
  localStorage.setItem(key, JSON.stringify({ text: '旧口径', enabled: true }));
  render(<AIPanel currentChart={null} />);
  await openAiSettingsTab(/进阶/);
  fireEvent.change(screen.getByRole('textbox', { name: '个人口径' }), { target: { value: '本页未保存' } });
  const value = JSON.stringify({ text: '其他页面保存', enabled: false });
  localStorage.setItem(key, value);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key, newValue: value })));
  expect(screen.getByRole('textbox', { name: '个人口径' })).toHaveValue('本页未保存');
  expect(screen.getByRole('checkbox', { name: '启用个人口径注入' })).not.toBeChecked();
  await closeAiSettings();
  const sent = await send('其他页面停用后');
  expect(sent).not.toContain('旧口径');
  expect(sent).not.toContain('其他页面保存');
  expect(sent).not.toContain('本页未保存');
});

it('新设置损坏时不回退发送旧口径', async () => {
  localStorage.setItem('xuanyu.ai.personalStyle.v1', '旧私人口径');
  localStorage.setItem('xuanyu.ai.personalStyle.v2', '{broken');
  render(<AIPanel currentChart={null} />);
  await openAiSettingsTab(/进阶/);
  expect(screen.getByRole('checkbox', { name: '启用个人口径注入' })).not.toBeChecked();
  await closeAiSettings();
  expect(await send('损坏后')).not.toContain('旧私人口径');
});
