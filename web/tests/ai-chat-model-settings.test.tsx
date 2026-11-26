import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, streamChatCompletion } from '../src/aiModelService';
import { readModelRouting, updateModelRoute } from '../src/ai/modelRouting';
import { chooseSelectValue } from './helpers/select';

vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion: vi.fn(async () => '测试回答'),
}));

const measureElement = HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
  // Base UI aligns the thumb inside the track from measured geometry; jsdom has no layout.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.dataset.slot === 'slider-control') return new DOMRect(0, 0, 230, 28);
    if (this.dataset.slot === 'slider-thumb') return new DOMRect(0, 0, 28, 28);
    return measureElement.call(this);
  });
  localStorage.clear();
  vi.mocked(streamChatCompletion).mockClear();
});
afterEach(() => vi.restoreAllMocks());

it('对话中的模型和推理选择进入下一次发送，并保留其他路由', async () => {
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: 'openai', model: 'o3' }));
  updateModelRoute('review', { model: 'review-model' });
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  chooseSelectValue('对话模型', 'model:o3-mini');
  fireEvent.change(await screen.findByRole('slider', { name: '推理程度' }), { target: { value: '3' } });
  expect(screen.getByRole('slider', { name: '推理程度' })).toHaveAttribute('aria-valuetext', '高');
  const reasoning = screen.getByRole('slider', { name: '推理程度' });
  fireEvent.keyDown(reasoning, { key: 'ArrowLeft' });
  expect(reasoning).toHaveAttribute('aria-valuetext', '中');
  fireEvent.keyDown(reasoning, { key: 'ArrowRight' });
  expect(reasoning).toHaveAttribute('aria-valuetext', '高');
  expect(readModelRouting().state.routes.review?.model).toBe('review-model');
  expect(readModelRouting().state.routes.final).toMatchObject({ model: 'o3-mini', thinkingLevel: 'high' });
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '测试模型切换' } });
  const preview = screen.getByTestId('ai-send-context-preview');
  fireEvent.click(within(preview).getByRole('button', { name: '详情' }));
  expect(preview).toHaveTextContent('思考档 高');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)?.[0].routeOverride).toMatchObject({ model: 'o3-mini', thinkingLevel: 'high' }));
  view.unmount();
});

it('不支持推理档位的模型显示不可调，切换模型不改写已保存的推理选择', async () => {
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: 'openai', model: 'o3' }));
  updateModelRoute('final', { thinkingLevel: 'high' });
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  chooseSelectValue('对话模型', 'model:gpt-4o');
  expect(await screen.findByRole('slider', { name: '推理程度' })).toBeDisabled();
  expect(screen.getByText(/当前模型不支持调节推理程度/)).toBeInTheDocument();
  expect(readModelRouting().state.routes.final?.thinkingLevel).toBe('high');
  view.unmount();
});

it('独立 AI 设置面板收纳原工作区配置并保留对话草稿', () => {
  const view = render(<AIPanel currentChart={null} />);
  const input = screen.getByRole('textbox', { name: '输入研判问题' });
  fireEvent.change(input, { target: { value: '保留的草稿' } });
  expect(screen.queryByRole('tablist', { name: 'AI 工作区' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const dialog = screen.getByRole('dialog', { name: 'AI 设置' });
  expect(within(dialog).getByText('模型接入设置')).toBeVisible();
  fireEvent.click(within(dialog).getByRole('tab', { name: '资料' }));
  expect(within(dialog).getByRole('region', { name: /资料/ })).toBeVisible();
  fireEvent.click(within(dialog).getByRole('tab', { name: '进阶' }));
  expect(within(dialog).getByRole('region', { name: '进阶设置' })).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  expect(screen.queryByRole('dialog', { name: 'AI 设置' })).toBeNull();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('保留的草稿');
  view.unmount();
});

it('设置分类键盘切换并连接各自面板', async () => {
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const dialog = screen.getByRole('dialog', { name: 'AI 设置' });
  const list = within(dialog).getByRole('tablist', { name: 'AI 设置分类' });
  const tabs = within(list).getAllByRole('tab');
  expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1);
  for (const tab of tabs) {
    const panel = document.getElementById(tab.getAttribute('aria-controls') || '');
    expect(panel).toHaveAttribute('role', 'tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tab.id);
  }
  const current = within(list).getByRole('tab', { name: '模型与接口' });
  current.focus();
  fireEvent.keyDown(current, { key: 'ArrowDown' });
  const advanced = within(list).getByRole('tab', { name: '进阶' });
  await waitFor(() => expect(advanced).toHaveFocus());
  expect(advanced).toHaveAttribute('aria-selected', 'true');
  expect(within(dialog).getByRole('region', { name: '进阶设置' })).toBeVisible();
  view.unmount();
});
it('窄屏设置分类以水平方向导航', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ media: query, matches: query === '(max-width: 767px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  try {
    const view = render(<AIPanel currentChart={null} />);
    fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
    const dialog = screen.getByRole('dialog', { name: 'AI 设置' });
    const list = within(dialog).getByRole('tablist', { name: 'AI 设置分类' });
    const current = within(list).getByRole('tab', { name: '模型与接口' });
    current.focus();
    fireEvent.keyDown(current, { key: 'ArrowRight' });
    const advanced = within(list).getByRole('tab', { name: '进阶' });
    await waitFor(() => expect(advanced).toHaveFocus());
    expect(advanced).toHaveAttribute('aria-selected', 'true');
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
