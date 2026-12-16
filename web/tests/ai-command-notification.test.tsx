import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { sourceSignature } from '../src/ai/sourceIdentity';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion: vi.fn(async () => '测试简报'),
}));
beforeEach(()=>{localStorage.clear();sessionStorage.clear();vi.clearAllMocks();});
afterEach(()=>vi.useRealTimers());

it('内置简报在实际请求中使用参考端的四段结构和字数限制', async () => {
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  const chart = { id: 'brief-example', name: '合成命盘', kind: 'astrology',
    params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00' }, result: {} } as const;
  render(<AIPanel currentChart={chart as any} requiredSourceSignature={sourceSignature(chart)} />);
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/简报' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledOnce());
  const prompt = vi.mocked(streamChatCompletion).mock.calls[0]?.[0].messages.at(-1);
  expect(prompt?.role).toBe('user');
  for (const phrase of ['命局特点（3 条）', '当前大运/大限要点（2 条）', '近期注意（2 条）', '一句话总评', '不超过 400 字']) {
    expect(prompt?.content).toContain(phrase);
  }
});

it('命令反馈浮在页面外，三秒后自动关闭，并保留输入',()=>{
  render(<AIPanel currentChart={null}/>);
  vi.useFakeTimers();
  fireEvent.change(screen.getByRole('textbox',{name:'输入研判问题'}),{target:{value:'/简报'}});
  fireEvent.click(screen.getByRole('button',{name:'发送消息'}));
  const notice=screen.getByRole('alert');
  expect(notice).toHaveTextContent('请先挂载本人命盘');
  expect(notice.closest('.xy-toast-stack')?.parentElement).toBe(document.body);
  expect(screen.getByRole('textbox',{name:'输入研判问题'})).toHaveValue('/简报');
  act(()=>vi.advanceTimersByTime(3000));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
