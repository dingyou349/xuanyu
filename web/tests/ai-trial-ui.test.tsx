import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { api, setSession } from '../src/api';
import { streamChatCompletion } from '../src/aiModelService';
import { chooseSelectValue } from './helpers/select';

vi.mock('../src/api', async original => ({ ...await original<typeof import('../src/api')>(), api: vi.fn(async () => []), apiV2: vi.fn(async (path: string) => { if (path === '/ai/mode') return { mode: 'legacy', paused: false }; throw new Error(`Unexpected v2 request: ${path}`); }) }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion: vi.fn(async () => '试用回复') }));
vi.mock('../src/ai/TrialChallenge', () => ({ TrialChallenge: ({ onToken }: { onToken: (token: string | null) => void }) =>
  <button type="button" onClick={() => onToken('synthetic-challenge')}>完成测试验证</button> }));

beforeEach(() => {
  localStorage.clear(); setSession(null); vi.stubEnv('VITE_TRIAL_SITEKEY', 'synthetic-site-key');
  vi.mocked(streamChatCompletion).mockClear(); vi.mocked(api).mockClear();
});

it('requires verification for every anonymous send and uses the server trial request', async () => {
  const view = render(<AIPanel session={null} currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  chooseSelectValue('对话模型', 'server');
  expect(screen.getByRole('button', { name: '选择模型和推理程度' })).toHaveTextContent('免登录试用');
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '测试试用' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '完成测试验证' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledOnce());
  expect(vi.mocked(streamChatCompletion).mock.calls[0]?.[0]).toMatchObject({ mode: 'server',
    trial: { device: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), token: 'synthetic-challenge' } });
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '第二次' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
  view.unmount();
});

it('keeps an oversized trial prompt and its verification available for correction', async () => {
  const view = render(<AIPanel session={null} currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  chooseSelectValue('对话模型', 'server');
  fireEvent.click(screen.getByRole('button', { name: '完成测试验证' }));
  const input = screen.getByRole('textbox', { name: '输入研判问题' });
  const longPrompt = '长'.repeat(64_001);
  fireEvent.change(input, { target: { value: longPrompt } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  expect(streamChatCompletion).not.toHaveBeenCalled();
  expect(screen.getByText(/试用单次发送内容不能超过 64000 个字符/)).toBeInTheDocument();
  expect(input).toHaveValue(longPrompt);
  fireEvent.change(input, { target: { value: '较短的问题' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledOnce());
  view.unmount();
});
