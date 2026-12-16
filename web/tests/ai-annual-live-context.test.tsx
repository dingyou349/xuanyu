import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async (original) => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '测试回答') }));

it('实际计算的指定年份事实进入这一轮请求', async () => {
  localStorage.clear();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  const chart = { id: 'fixture', name: '测试命盘', kind: 'astrology',
    params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 31.23, longitude: 121.47, gender: 'male' }, result: { objects: {} } };
  render(<AIPanel session={null} currentChart={chart as any} />);
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/流年 2027' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1), { timeout: 10000 });
  const payload = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages);
  expect(payload).toContain('流年：2027年 丁未');
  expect(payload).toContain('【紫微斗数】');
  expect(payload).toContain('目标年：2027');
  expect(payload).toContain('流年命宫');
}, 15000);
