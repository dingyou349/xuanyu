import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, getStoredCustomConfig, loadCustomApiProfiles, saveCustomApiProfiles, streamChatCompletion } from '../src/aiModelService';
import { readModelRouting, updateModelRoute } from '../src/ai/modelRouting';
import { openAiSettingsDialog } from './helpers/aiWorkspaceNavigation';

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

function saveModels() {
  const read = loadCustomApiProfiles();
  saveCustomApiProfiles({ ...read.state, profiles: [{ id: 'test', name: '示例供应商', models: ['o3', 'o3-mini', 'gpt-4o'],
    config: { ...getDefaultCustomConfig(), providerPreset: 'openai', model: 'o3' } }],
    selection: { providerId: 'test', modelId: 'o3' } }, read.snapshot);
}

it('对话中的模型和推理选择进入下一次发送，并保留其他路由', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  saveModels();
  updateModelRoute('review', { model: 'review-model' });
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  fireEvent.click(screen.getByRole('button', { name: '示例供应商 · o3-mini' }));
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  const reasoningGroup = await screen.findByRole('radiogroup', { name: '选择思考深度' });
  expect(within(reasoningGroup).getByRole('radio', { name: '自动' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(within(reasoningGroup).getByRole('radio', { name: '中' }));
  expect(within(reasoningGroup).getByRole('radio', { name: '中' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(within(reasoningGroup).getByRole('radio', { name: '高' }));
  expect(within(reasoningGroup).getByRole('radio', { name: '高' })).toHaveAttribute('aria-checked', 'true');
  expect(readModelRouting().state.routes.review?.model).toBe('review-model');
  expect(getStoredCustomConfig().model).toBe('o3-mini');
  expect(readModelRouting().state.routes.final).toEqual({ thinkingLevel: 'high' });
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '测试模型切换' } });
  const preview = await screen.findByTestId('ai-send-context-preview');
  fireEvent.click(within(preview).getByRole('button', { name: '详情' }));
  expect(await screen.findByRole('dialog', { name: '发送预览详情' })).toHaveTextContent('思考档 高');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)?.[0]).toMatchObject({
    customConfig: { model: 'o3-mini' }, routeOverride: { thinkingLevel: 'high' },
  }));
  view.unmount();
});

it('不支持推理档位的模型显示不可调，切换模型不改写已保存的推理选择', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  saveModels();
  updateModelRoute('final', { thinkingLevel: 'high' });
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  fireEvent.click(screen.getByRole('button', { name: '示例供应商 · gpt-4o' }));
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  expect(screen.queryByRole('radiogroup', { name: '选择思考深度' })).toBeNull();
  expect(screen.getByText(/不支持调节/)).toBeInTheDocument();
  expect(readModelRouting().state.routes.final?.thinkingLevel).toBe('high');
  view.unmount();
});

it('独立 AI 设置面板收纳原工作区配置并保留对话草稿', async () => {
  const view = render(<AIPanel currentChart={null} />);
  const input = screen.getByRole('textbox', { name: '输入研判问题' });
  fireEvent.change(input, { target: { value: '保留的草稿' } });
  expect(screen.queryByRole('tablist', { name: 'AI 工作区' })).toBeNull();
  const dialog = await openAiSettingsDialog();
  expect(within(dialog).getByRole('heading', { name: '设置' })).toBeVisible();
  const dataTab = within(dialog).getByRole('tab', { name: '资料与数据' });
  fireEvent.pointerDown(dataTab, { pointerType: 'mouse' });
  fireEvent.click(dataTab);
  expect(within(dialog).getByRole('region', { name: /资料/ })).toBeVisible();
  const modelTab = within(dialog).getByRole('tab', { name: '模型与推演' });
  fireEvent.pointerDown(modelTab, { pointerType: 'mouse' });
  fireEvent.click(modelTab);
  expect(within(dialog).getByRole('region', { name: '进阶设置' })).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  expect(screen.queryByRole('dialog', { name: /^设置$/ })).toBeNull();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('保留的草稿');
  view.unmount();
});

it('设置分类键盘切换并连接各自面板', async () => {
  const view = render(<AIPanel currentChart={null} />);
  const dialog = await openAiSettingsDialog();
  const list = within(dialog).getByRole('tablist', { name: '灵枢设置分类' });
  const tabs = within(list).getAllByRole('tab');
  expect(tabs).toHaveLength(8);
  expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1);
  for (const tab of tabs) {
    fireEvent.pointerDown(tab, { pointerType: 'mouse' });
    fireEvent.click(tab);
    const panel = document.getElementById(tab.getAttribute('aria-controls') || '');
    expect(panel).toHaveAttribute('role', 'tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tab.id);
  }
  const current = within(list).getByRole('tab', { name: '模型与推演' });
  fireEvent.pointerDown(current, { pointerType: 'mouse' });
  fireEvent.click(current);
  current.focus();
  fireEvent.keyDown(current, { key: 'ArrowRight' });
  const nextTab = within(list).getByRole('tab', { name: '个性化' });
  await waitFor(() => expect(nextTab).toHaveFocus());
  expect(nextTab).toHaveAttribute('aria-selected', 'true');
  expect(within(dialog).getByRole('heading', { name: '个性化' })).toBeVisible();
  view.unmount();
});
it('窄屏设置分类以水平方向导航', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ media: query, matches: query === '(max-width: 767px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  try {
    const view = render(<AIPanel currentChart={null} />);
    const dialog = await openAiSettingsDialog();
    const list = within(dialog).getByRole('tablist', { name: '灵枢设置分类' });
    const current = within(list).getByRole('tab', { name: '模型与推演' });
    current.focus();
    fireEvent.keyDown(current, { key: 'ArrowRight' });
    const nextTab = within(list).getByRole('tab', { name: '个性化' });
    await waitFor(() => expect(nextTab).toHaveFocus());
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});
