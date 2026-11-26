import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveChatSessions, streamChatCompletion } from '../src/aiModelService';
import { updateModelRoute } from '../src/ai/modelRouting';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn() }));

const input = () => screen.getByRole('textbox', { name: '输入研判问题' });
function send(text: string) {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(),
    endpoint: 'https://alice:password@model.example.test/private-path?token=query-secret',
    model: 'base-model', apiKey: 'sk-example-private-secret' }));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

it('诊断只复制可确认的状态，不包含密钥、地址路径和对话正文', async () => {
  updateModelRoute('final', { model: 'stable-model' });
  saveChatSessions([{ id: 'old', title: '私密会话标题', createdAt: 1, updatedAt: 1,
    messages: [{ id: 'one', role: 'user', content: '不可外发的对话正文', createdAt: 1 }] }]);
  render(<AIPanel currentChart={null} />);
  send('/doctor');
  const dialog = await screen.findByRole('dialog', { name: '诊断' });
  expect(dialog).toHaveTextContent('自定义 API');
  expect(dialog).toHaveTextContent('stable-model');
  expect(dialog).toHaveTextContent('https://model.example.test');
  expect(dialog).toHaveTextContent('只读计划与逐轮工具可在进阶设置中开启');
  expect(dialog).not.toHaveTextContent('对话工具规划与调用尚未接入');
  expect(dialog).toHaveTextContent('目标任务与定时任务可在任务中心使用');
  expect(dialog).toHaveTextContent('仅本机');
  for (const secret of ['alice', 'password', 'private-path', 'query-secret', 'sk-example-private-secret', '私密会话标题', '不可外发的对话正文']) {
    expect(dialog).not.toHaveTextContent(secret);
  }
  fireEvent.click(within(dialog).getByRole('button', { name: '复制诊断' }));
  await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1));
  const copied = vi.mocked(navigator.clipboard.writeText).mock.calls[0][0];
  expect(copied).toContain('stable-model');
  for (const secret of ['alice', 'password', 'private-path', 'query-secret', 'sk-example-private-secret', '私密会话标题', '不可外发的对话正文']) {
    expect(copied).not.toContain(secret);
  }
  expect(streamChatCompletion).not.toHaveBeenCalled();
});

it('生成过程中可打开诊断，原回答继续完成', async () => {
  let finish!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<AIPanel currentChart={null} />);
  send('正在生成的提问');
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  send('/诊断');
  const dialog = await screen.findByRole('dialog', { name: '诊断' });
  expect(streamChatCompletion).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭诊断' }));
  await act(async () => finish('原回答完成'));
  expect(await screen.findByText('原回答完成')).toBeVisible();
});
