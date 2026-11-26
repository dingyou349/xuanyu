import { webcrypto } from 'node:crypto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, streamChatCompletion } from '../src/aiModelService';
import { goalTaskStore } from '../src/ai/goalTaskStore';
import { setSession } from '../src/api';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn() }));
vi.mock('../src/ai/goalTaskStore', async original => {
  const actual = await original<typeof import('../src/ai/goalTaskStore')>();
  const { IDBFactory } = await import('fake-indexeddb');
  return { ...actual, goalTaskStore: new actual.GoalTaskStore(new IDBFactory(), 'goal-command-ui') };
});

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  vi.stubGlobal('crypto', webcrypto);
  Object.defineProperty(navigator, 'locks', { value: { request: vi.fn() }, configurable: true });
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test-model' }));
});
afterEach(() => { setSession(null); delete (navigator as any).locks; vi.unstubAllGlobals(); });

it('目标命令只预填任务，关闭保留原输入，实际创建后才清空原命令', async () => {
  render(<AIPanel currentChart={null} />);
  const input = screen.getByRole('textbox', { name: '输入研判问题' });
  fireEvent.change(input, { target: { value: '/goal 整理三条合成事实' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  let panel = await screen.findByRole('dialog', { name: '任务中心' });
  expect(within(panel).getByLabelText('目标')).toHaveValue('整理三条合成事实');
  expect(panel).toHaveTextContent('不能修改档案或执行外部操作');
  expect(await goalTaskStore.list('anonymous')).toHaveLength(0);
  expect(streamChatCompletion).not.toHaveBeenCalled();
  fireEvent.click(within(panel).getByRole('button', { name: '关闭任务中心' }));
  expect(input).toHaveValue('/goal 整理三条合成事实');
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  panel = await screen.findByRole('dialog', { name: '任务中心' });
  fireEvent.click(within(panel).getByRole('button', { name: '开始目标任务' }));
  await waitFor(async () => expect((await goalTaskStore.list('anonymous'))[0]).toMatchObject({ goal: '整理三条合成事实', status: 'queued' }));
  await waitFor(() => expect(input).toHaveValue(''));
  expect(streamChatCompletion).not.toHaveBeenCalled();
});
