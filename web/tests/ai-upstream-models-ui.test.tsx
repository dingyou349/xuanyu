import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import {
  getDefaultCustomConfig, listUpstreamModels, loadCustomApiProfiles, saveCustomApiProfiles, saveStoredCustomConfig,
  streamChatCompletion,
} from '../src/aiModelService';
import { openSelect } from './helpers/select';

const { mockListUpstream } = vi.hoisted(() => ({ mockListUpstream: vi.fn() }));
vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  listUpstreamModels: mockListUpstream,
  listUpstreamModelsWithMeta: (config: any, opts?: any) =>
    Promise.resolve(mockListUpstream(config, opts)).then((ids: string[]) => ids.map((id) => ({ id }))),
  streamChatCompletion: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  vi.mocked(listUpstreamModels).mockReset();
  vi.mocked(streamChatCompletion).mockReset();
});
afterEach(() => vi.unstubAllGlobals());

function openModelPopover() {
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
}
function manageProviders() {
  openModelPopover();
  fireEvent.click(screen.getByRole('button', { name: '配置模型' }));
  return within(screen.getByRole('dialog', { name: '管理供应商' }));
}

it('仅保存从目录勾选的模型，保存后保留本机模式', async () => {
  vi.mocked(listUpstreamModels).mockResolvedValue(['upstream-a', 'upstream-b', 'unchecked']);
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  fireEvent.click(config.getByRole('button', { name: '新增供应商' }));
  fireEvent.change(config.getByLabelText('服务地址'), { target: { value: 'https://example.test/v1' } });
  fireEvent.change(config.getByLabelText(/令牌密钥|API Key/), { target: { value: 'fixture-key' } });
  fireEvent.click(config.getByRole('button', { name: '获取模型' }));
  fireEvent.click(await config.findByRole('checkbox', { name: '选择模型 upstream-a' }));
  fireEvent.click(config.getByRole('checkbox', { name: '选择模型 upstream-b' }));
  fireEvent.click(config.getByRole('button', { name: '将 upstream-b 设为默认' }));
  fireEvent.click(config.getByRole('button', { name: '保存' }));
  expect(loadCustomApiProfiles().state.profiles[0]).toMatchObject({ models: ['upstream-a', 'upstream-b'], config: { model: 'upstream-b' } });
  expect(vi.mocked(listUpstreamModels)).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent(/离线真盘速览|云端/);
  openModelPopover();
  expect(screen.getByRole('button', { name: /upstream-a/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /upstream-b/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /unchecked/ })).toBeNull();
});

it('目录获取失败后保留已添加的模型与手动草稿', async () => {
  vi.mocked(listUpstreamModels).mockResolvedValueOnce(['selected']).mockRejectedValueOnce(new Error('获取模型列表失败（HTTP 401）'));
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', apiKey: 'fixture-key', model: 'manual-model' });
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  fireEvent.click(config.getByRole('button', { name: '获取模型' }));
  fireEvent.click(await config.findByRole('checkbox', { name: '选择模型 selected' }));
  const manual = config.getByRole('textbox', { name: '模型 ID' });
  fireEvent.change(manual, { target: { value: 'unsaved-manual-id' } });
  fireEvent.click(config.getByRole('button', { name: '刷新模型' }));
  expect(await config.findByRole('alert')).toHaveTextContent('HTTP 401');
  expect(manual).toHaveValue('unsaved-manual-id');
  expect(config.getByRole('list', { name: '已添加模型' })).toHaveTextContent('selected');
  expect(config.getByRole('list', { name: '已添加模型' })).toHaveTextContent('manual-model');
});

it('目录保留跨页选择和键盘焦点，搜索从第一页更新结果', async () => {
  vi.mocked(listUpstreamModels).mockResolvedValue(Array.from({ length: 12 }, (_, index) => `model-${index + 1}`));
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'manual' });
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  fireEvent.click(config.getByRole('button', { name: '获取模型' }));
  const first = await config.findByRole('checkbox', { name: '选择模型 model-1' });
  fireEvent.click(first);
  const next = config.getByRole('button', { name: '可选模型下一页' });
  next.focus();
  fireEvent.click(next);
  expect(next).toHaveFocus();
  expect(config.queryByRole('checkbox', { name: '选择模型 model-1' })).toBeNull();
  fireEvent.click(config.getByRole('checkbox', { name: '选择模型 model-10' }));
  fireEvent.click(config.getByRole('button', { name: '可选模型上一页' }));
  expect(config.getByRole('checkbox', { name: '选择模型 model-1' })).toBeChecked();
  fireEvent.change(config.getByRole('textbox', { name: '搜索模型' }), { target: { value: 'model-10' } });
  expect(config.getByRole('checkbox', { name: '选择模型 model-10' })).toBeChecked();
  expect(config.queryByRole('button', { name: '可选模型下一页' })).toBeNull();
});

it('切换供应商和改地址会取消旧操作，迟到结果和原凭据保持隔离', async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: 'https://old.example.test/v1', apiKey: 'old-key', model: 'old-model', extraHeadersJson: '{"x-tenant":"old-token"}' });
  const read = loadCustomApiProfiles();
  saveCustomApiProfiles({ ...read.state, profiles: [...read.state.profiles, { id: 'new', name: '另一个供应商', models: ['new-model'],
    config: { ...getDefaultCustomConfig(), endpoint: 'https://other.example.test/v1', apiKey: 'other-key', model: 'new-model' } }] }, read.snapshot);
  let resolveDirectory!: (models: string[]) => void;
  let resolveProbe!: (text: string) => void;
  vi.mocked(listUpstreamModels).mockImplementationOnce(() => new Promise(resolve => { resolveDirectory = resolve; }));
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { resolveProbe = resolve; }));
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  fireEvent.click(config.getByRole('button', { name: '获取模型' }));
  fireEvent.click(config.getByRole('button', { name: '测试流式 old-model' }));
  fireEvent.click(config.getByRole('button', { name: /另一个供应商/ }));
  expect(vi.mocked(listUpstreamModels).mock.calls[0][1]?.signal?.aborted).toBe(true);
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].signal?.aborted).toBe(true);
  await act(async () => { resolveDirectory(['old-result']); resolveProbe('old reply'); });
  expect(config.queryByText('old-result')).toBeNull();
  expect(config.queryByText(/流式测试通过/)).toBeNull();
  fireEvent.click(config.getByRole('button', { name: /当前服务|当前接口/ }));
  fireEvent.change(config.getByLabelText('服务地址'), { target: { value: 'https://replacement.example.test/v1' } });
  vi.mocked(listUpstreamModels).mockResolvedValueOnce(['recent']);
  fireEvent.click(config.getByRole('button', { name: '获取模型' }));
  expect(await config.findByRole('checkbox', { name: '选择模型 recent' })).toBeInTheDocument();
  expect(vi.mocked(listUpstreamModels).mock.calls[1][0]).toMatchObject({ apiKey: '', extraHeadersJson: '', endpoint: 'https://replacement.example.test/v1' });
  fireEvent.click(config.getByRole('button', { name: '取消' }));
  expect(loadCustomApiProfiles().state.profiles[0].config.apiKey).toBe('old-key');
});

it('单模型测试可取消，另一个模型仍能完成自己的测试', async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'slow' });
  let resolve!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(done => { resolve = done; }))
    .mockResolvedValueOnce('OK');
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  const model = config.getByRole('textbox', { name: '模型 ID' });
  fireEvent.change(model, { target: { value: 'fast' } });
  fireEvent.keyDown(model, { key: 'Enter' });
  fireEvent.click(config.getByRole('button', { name: '测试流式 slow' }));
  fireEvent.click(config.getByRole('button', { name: '测试流式 fast' }));
  fireEvent.click(config.getByRole('button', { name: '停止测试 slow' }));
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].signal?.aborted).toBe(true);
  expect(vi.mocked(streamChatCompletion).mock.calls[1][0].customConfig?.model).toBe('fast');
  await act(async () => resolve('late reply'));
  expect(await config.findByText('已停止测试')).toBeInTheDocument();
  expect(config.getAllByText(/流式测试通过/)).toHaveLength(1);
});

it('窄屏从列表进入详情，返回后焦点和未保存草稿都保留', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ media: query, matches: query === '(max-width: 767px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const viewport = Object.assign(new EventTarget(), { height: 420, offsetTop: 16, scale: 1 });
  vi.stubGlobal('visualViewport', viewport);
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'manual' });
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  const overlay = document.querySelector<HTMLElement>('.ai-config-overlay')!;
  expect(overlay.style.getPropertyValue('--ai-provider-viewport-height')).toBe('420px');
  viewport.scale = 2;
  viewport.dispatchEvent(new Event('resize'));
  expect(overlay.style.getPropertyValue('--ai-provider-viewport-height')).toBe('100dvh');
  expect(config.queryByLabelText('服务地址')).toBeNull();
  fireEvent.click(config.getByRole('button', { name: /当前服务|当前接口/ }));
  const back = config.getByRole('button', { name: '返回供应商列表' });
  await waitFor(() => expect(back).toHaveFocus());
  fireEvent.change(config.getByLabelText('供应商名称'), { target: { value: '新的供应商名称' } });
  fireEvent.change(config.getByRole('textbox', { name: '模型 ID' }), { target: { value: '尚未添加的模型' } });
  fireEvent.click(back);
  const row = config.getByRole('button', { name: /新的供应商名称.*example.test.*1 个模型/ });
  await waitFor(() => expect(row).toHaveFocus());
  fireEvent.click(row);
  expect(config.getByLabelText('供应商名称')).toHaveValue('新的供应商名称');
  expect(config.getByRole('textbox', { name: '模型 ID' })).toHaveValue('尚未添加的模型');
  fireEvent.click(config.getByRole('button', { name: '保存' }));
  expect(loadCustomApiProfiles().state.profiles[0].name).toBe('新的供应商名称');
});

it('保存校验定位到出错的字段，补齐后清除错误', () => {
  render(<AIPanel currentChart={null} />);
  const config = manageProviders();
  fireEvent.click(config.getByRole('button', { name: '新增供应商' }));
  fireEvent.click(config.getByRole('button', { name: '保存' }));
  const endpoint = config.getByLabelText('服务地址');
  expect(endpoint).toHaveFocus();
  expect(endpoint).toHaveAccessibleDescription('请填写有效的服务地址。');
  expect(endpoint).toBeInvalid();
  fireEvent.change(endpoint, { target: { value: 'https://example.test/v1' } });
  expect(config.queryByRole('alert')).toBeNull();
  expect(endpoint).toBeValid();
});
