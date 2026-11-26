import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, streamChatCompletion } from '../src/aiModelService';
import { readModelRouting, saveModelProfile, updateModelRoute } from '../src/ai/modelRouting';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '完成') }));
const input = () => screen.getByRole('textbox', { name: '输入研判问题' });
function send(text: string) { fireEvent.change(input(), { target: { value: text } }); fireEvent.click(screen.getByRole('button', { name: '发送消息' })); }
beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify(getDefaultCustomConfig()));
  updateModelRoute('final', { model: 'model-a' }); saveModelProfile('审慎');
  updateModelRoute('final', { model: 'model-b' }); saveModelProfile('快速');
});
it('命令切换与退出方案标记，普通回答走终稿槽', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.change(input(), { target: { value: '/profile 审' } });
  expect(screen.getByRole('listbox', { name: '斜杠命令与参数补全' })).toHaveTextContent('审慎');
  send('/profile 审慎');
  await waitFor(() => expect(readModelRouting().state).toMatchObject({ active: '审慎', routes: { final: { model: 'model-a' } } }));
  expect(streamChatCompletion).not.toHaveBeenCalled();
  send('/profile 现状');
  await waitFor(() => expect(readModelRouting().state.active).toBe(''));
  expect(readModelRouting().state.routes.final?.model).toBe('model-a');
  send('普通问题');
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe('final');
});
it('未知方案保留输入，不触发模型请求', async () => {
  render(<AIPanel currentChart={null} />);
  send('/profile 不存在');
  await screen.findByText(/没有.*不存在/);
  expect(input()).toHaveValue('/profile 不存在');
  expect(streamChatCompletion).not.toHaveBeenCalled();
});
