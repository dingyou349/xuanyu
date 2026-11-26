import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, listUpstreamModels } from '../src/aiModelService';
import { readModelRouting } from '../src/ai/modelRouting';
import { chooseSelectValue } from './helpers/select';

vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  listUpstreamModels: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  vi.mocked(listUpstreamModels).mockReset();
});

it('保存接口后自动获取上游模型并在对话框中用于下一次请求', async () => {
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: 'custom', endpoint: '', apiKey: '', model: '' }));
  vi.mocked(listUpstreamModels).mockResolvedValue(['upstream-model-a', 'upstream-model-b']);
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const settings = screen.getByRole('dialog', { name: 'AI 设置' });
  fireEvent.click(within(settings).getByRole('button', { name: /端点与鉴权设置/ }));
  const config = screen.getByRole('dialog', { name: /用户自定义 API 接入配置/ });
  fireEvent.change(within(config).getByLabelText(/API Base URL/), { target: { value: 'https://example.test/v1' } });
  fireEvent.change(within(config).getByLabelText(/API Key/), { target: { value: 'fixture-key' } });
  fireEvent.click(within(config).getByRole('button', { name: '保存并使用' }));
  await waitFor(() => expect(vi.mocked(listUpstreamModels)).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://example.test/v1', apiKey: 'fixture-key' }), expect.anything()));
  await waitFor(() => expect(within(settings).getByText(/已获取 2 个上游模型/)).toBeVisible());
  fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  chooseSelectValue('对话模型', 'model:upstream-model-b');
  expect(readModelRouting().state.routes.final?.model).toBe('upstream-model-b');
  view.unmount();
});

it('从本机模式保存并使用接口后切换到自定义模型模式', async () => {
  vi.mocked(listUpstreamModels).mockResolvedValue(['fixture-model']);
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const settings = screen.getByRole('dialog', { name: 'AI 设置' });
  fireEvent.click(within(settings).getByRole('button', { name: '配置接口' }));
  const config = screen.getByRole('dialog', { name: /用户自定义 API 接入配置/ });
  fireEvent.change(within(config).getByLabelText(/API Base URL/), { target: { value: 'https://example.test/v1' } });
  fireEvent.change(within(config).getByLabelText(/API Key/), { target: { value: 'fixture-key' } });
  fireEvent.click(within(config).getByRole('button', { name: '保存并使用' }));
  await waitFor(() => expect(localStorage.getItem('horosa.ai.mode')).toBe('custom'));
  expect(within(settings).getByRole('radio', { name: /自定义 API/ })).toBeChecked();
  view.unmount();
});

it('切换接口后忽略旧请求的迟到结果', async () => {
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: 'custom', endpoint: 'https://old.example/v1', apiKey: 'old-key', model: '' }));
  let resolveOld!: (models: string[]) => void;
  let resolveNew!: (models: string[]) => void;
  vi.mocked(listUpstreamModels).mockImplementation(config => new Promise(resolve => {
    if (config.endpoint.includes('old')) resolveOld = resolve; else resolveNew = resolve;
  }));
  const view = render(<AIPanel currentChart={null} />);
  await waitFor(() => expect(resolveOld).toBeDefined());
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const settings = screen.getByRole('dialog', { name: 'AI 设置' });
  fireEvent.click(within(settings).getByRole('button', { name: /端点与鉴权设置/ }));
  const config = screen.getByRole('dialog', { name: /用户自定义 API 接入配置/ });
  fireEvent.change(within(config).getByLabelText(/API Base URL/), { target: { value: 'https://new.example/v1' } });
  fireEvent.change(within(config).getByLabelText(/API Key/), { target: { value: 'new-key' } });
  fireEvent.click(within(config).getByRole('button', { name: '保存并使用' }));
  await waitFor(() => expect(resolveNew).toBeDefined());
  await act(async () => resolveNew(['new-model']));
  await act(async () => resolveOld(['old-model']));
  await waitFor(() => expect(within(settings).getByText(/已获取 1 个上游模型/)).toBeVisible());
  fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  fireEvent.click(screen.getByRole('combobox', { name: '对话模型' }));
  expect(screen.getByRole('option', { name: 'new-model' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'old-model' })).toBeNull();
  view.unmount();
});

it('获取失败时保留手动输入并允许刷新', async () => {
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: 'custom', endpoint: 'https://example.test/v1', apiKey: 'fixture-key', model: 'manual-model' }));
  vi.mocked(listUpstreamModels).mockRejectedValueOnce(new Error('获取模型列表失败（HTTP 401）')).mockResolvedValueOnce(['recovered']);
  const view = render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '打开 AI 设置' }));
  const settings = screen.getByRole('dialog', { name: 'AI 设置' });
  await waitFor(() => expect(within(settings).getByText(/HTTP 401/)).toHaveTextContent('仍可手动输入模型'));
  fireEvent.click(within(settings).getByRole('button', { name: '刷新模型' }));
  await waitFor(() => expect(within(settings).getByText(/已获取 1 个上游模型/)).toBeVisible());
  fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
  fireEvent.click(screen.getByRole('button', { name: '选择模型和推理程度' }));
  fireEvent.click(screen.getByRole('combobox', { name: '对话模型' }));
  expect(screen.getByRole('option', { name: 'manual-model' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'recovered' })).toBeInTheDocument();
  view.unmount();
});
