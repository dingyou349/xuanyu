import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { closeAiSettings, openAiSettingsTab } from './helpers/aiWorkspaceNavigation';
import { getDefaultCustomConfig, streamChatCompletion } from '../src/aiModelService';
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings, saveMaterials } from '../src/ai/aiWorkspaceStore';
import { updateModelRoute } from '../src/ai/modelRouting';
import { archiveRepository } from '../src/archive/repository';
import { saveDeniedTools } from '../src/ai/taskSchedule';

vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
const action = '```xuanyu-action\n' + JSON.stringify({ __xuanyuType: 'action', __schema: 1,
  calls: [{ id: 'c1', name: 'read_enabled_materials', args: {} }] }) + '\n```';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.mocked(streamChatCompletion).mockReset();
  vi.mocked(archiveRepository.listLocal).mockReset().mockResolvedValue([]);
  vi.mocked(archiveRepository.getLocal).mockReset();
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test' }));
  saveMaterials([{ id: 'one', name: '启用文档', folderId: null, content: '私有资料', enabled: true, createdAt: 1, updatedAt: 1 }]);
});

it('真实面板先批准档案目录，再读取并逐轮批准本机详情', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const row = { id, name: '合成事盘', kind: 'qimen', recordType: 'case', updatedAt: '2026-11-01T00:00:00Z',
    notes: '不可出现在目录里的备注', chart: { params: { date: '2000-01-01' }, result: { hidden: '不发送盘面' } } };
  vi.mocked(archiveRepository.listLocal).mockImplementation(async query => query && typeof query !== 'string' && query.recordType === 'chart' ? [] : [row as never]);
  vi.mocked(archiveRepository.getLocal).mockResolvedValue(row as never);
  const tool = (callId: string, name: string, args: object) => '```xuanyu-action\n' + JSON.stringify({
    __xuanyuType: 'action', __schema: 1, calls: [{ id: callId, name, args }],
  }) + '\n```';
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true });
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(tool('r1', 'list_records', {}))
    .mockResolvedValueOnce(tool('r2', 'get_record_detail', { recordId: `local:${id}` })).mockResolvedValueOnce('档案总结');
  render(<AIPanel currentChart={null} />);
  await waitFor(() => expect(archiveRepository.listLocal).toHaveBeenCalled());
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(dialog).toHaveTextContent('合成事盘'));
  expect(dialog).not.toHaveTextContent('不可出现在目录里的备注');
  expect(archiveRepository.getLocal).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await waitFor(() => expect(dialog).toHaveTextContent('不可出现在目录里的备注'));
  expect(archiveRepository.getLocal).toHaveBeenCalledWith(id);
  expect(streamChatCompletion).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[1][0].messages)).not.toContain('不可出现在目录里的备注');
  expect(dialog).not.toHaveTextContent('不发送盘面');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('档案总结');
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[2][0].messages)).toContain('不可出现在目录里的备注');
});
const open = () => {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/tools 分析资料' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
};

it('只读工具命令也受工具前置规则约束，不读取或回传被拒绝资料', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  saveDeniedTools('anonymous', 'read_enabled_materials');
  const stream = vi.mocked(streamChatCompletion).mockResolvedValueOnce(action);
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('本机规则已拒绝执行此工具');
  expect(stream).toHaveBeenCalledOnce();
  expect(dialog).not.toHaveTextContent('私有资料');
});

it('默认发送资料并继续，模型需要补充时才等待用户输入', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  const followup = '```xuanyu-action\n' + JSON.stringify({ __xuanyuType: 'action', __schema: 1,
    calls: [{ id: 'q1', name: 'ask_user', args: { question: '想侧重哪个年份？' } }] }) + '\n```';
  const stream = vi.mocked(streamChatCompletion).mockResolvedValueOnce(action)
    .mockResolvedValueOnce(followup).mockResolvedValueOnce('资料总结结果');
  render(<StrictMode><AIPanel currentChart={null} /></StrictMode>);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  expect(await within(dialog).findByText('想侧重哪个年份？')).toBeVisible();
  expect(stream).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(stream.mock.calls[0][0].messages)).not.toContain('私有资料');
  expect(JSON.stringify(stream.mock.calls[1][0].messages)).toContain('私有资料');
  expect(within(dialog).queryByRole('button', { name: '批准并继续' })).toBeNull();
  const submit = within(dialog).getByRole('button', { name: '发送回答' });
  expect(submit).toBeDisabled();
  fireEvent.change(within(dialog).getByRole('textbox', { name: '你的回答' }), { target: { value: '明年' } });
  fireEvent.click(submit);
  await within(dialog).findByText('资料总结结果');
  expect(stream).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(stream.mock.calls[2][0].messages)).toContain('明年');
  fireEvent.click(within(dialog).getByRole('button', { name: '加入对话' }));
  expect(await screen.findByText('资料总结结果')).toBeVisible();
  expect(localStorage.getItem('xuanyu.ai.sessions.v2')).not.toContain('私有资料');
});

it.each(['停止', '资料变化'] as const)('%s 后不自动发送迟到的工具结果', async reason => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  let finishRequest!: (response: string) => void;
  const stream = vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finishRequest = resolve; }));
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  await waitFor(() => expect(stream).toHaveBeenCalledOnce());
  if (reason === '停止') fireEvent.click(within(dialog).getByRole('button', { name: '停止' }));
  else saveMaterials([]);
  await act(async () => finishRequest(action));
  if (reason === '资料变化') expect(within(dialog).getByRole('alert')).toHaveTextContent('已变化');
  expect(stream).toHaveBeenCalledTimes(1);
  expect(dialog).not.toHaveTextContent('私有资料');
});

it('真实面板检索完整已启用资料，批准后才发送预算内的命中片段', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true, materialBudgetChars: 250, maxMaterialsPerSend: 1 });
  saveMaterials([{ id: 'one', name: '合成资料', folderId: null, content: '前文'.repeat(1000) + '紫微星盘合成命中', enabled: true, createdAt: 1, updatedAt: 1 },
    { id: 'two', name: '超限资料', folderId: null, content: '紫微星盘不可发送', enabled: true, createdAt: 1, updatedAt: 1 }]);
  const search = '```xuanyu-action\n' + JSON.stringify({ __xuanyuType: 'action', __schema: 1,
    calls: [{ id: 's1', name: 'search_materials', args: { query: '紫微星盘' } }] }) + '\n```';
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(search).mockResolvedValueOnce('资料检索总结');
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(dialog).toHaveTextContent('紫微星盘合成命中'));
  expect(dialog).not.toHaveTextContent('紫微星盘不可发送');
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages)).not.toContain('紫微星盘合成命中');
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('资料检索总结');
  expect(vi.mocked(streamChatCompletion).mock.calls[1][0].messages).toEqual(preview);
});

it('检索片段待批准时本机资料发生变化，不发送旧片段', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true });
  const search = '```xuanyu-action\n' + JSON.stringify({ __xuanyuType: 'action', __schema: 1,
    calls: [{ id: 's1', name: 'search_materials', args: { query: '私有' } }] }) + '\n```';
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(search);
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(dialog).toHaveTextContent('私有资料'));
  saveMaterials([]);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('已变化');
  expect(streamChatCompletion).toHaveBeenCalledTimes(1);
});

it('资料注入关闭时，检索工具不显示或发送本机资料', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true, materialInjectionEnabled: false });
  const search = '```xuanyu-action\n' + JSON.stringify({ __xuanyuType: 'action', __schema: 1,
    calls: [{ id: 's1', name: 'search_materials', args: { query: '私有' } }] }) + '\n```';
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(search).mockResolvedValueOnce('没有资料');
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(dialog).toHaveTextContent('disabled'));
  expect(dialog).not.toHaveTextContent('私有资料');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('没有资料');
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls)).not.toContain('私有资料');
});

it('开关关闭时不调用模型；开启后经逐轮批准才发送资料并保存结果', async () => {
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(action).mockResolvedValueOnce('资料总结结果');
  render(<AIPanel currentChart={null} />);
  open();
  expect(screen.getByRole('alert')).toHaveTextContent('只读计划');
  expect(streamChatCompletion).not.toHaveBeenCalled();
  const settings = await openAiSettingsTab(/进阶/);
  fireEvent.click(within(settings).getByRole('checkbox', { name: 'AI 只读计划' }));
  const review = within(settings).getByRole('checkbox', { name: '发送工具结果前确认' });
  expect(review).not.toBeChecked();
  fireEvent.click(review);
  await closeAiSettings();
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('私有资料');
  expect(streamChatCompletion).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages)).not.toContain('私有资料');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('资料总结结果');
  expect(JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[1][0].messages)).toContain('私有资料');
  fireEvent.click(within(dialog).getByRole('button', { name: '加入对话' }));
  await screen.findByText('资料总结结果');
  const sessions = JSON.parse(localStorage.getItem('xuanyu.ai.sessions.v2') || '[]');
  expect(sessions[0].messages.at(-1)).toMatchObject({ role: 'assistant', content: '资料总结结果' });
  expect(JSON.stringify(sessions[0].messages)).not.toContain('私有资料');
});

it('等待批准期间模型方案变化时不发送资料，保留输入', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true });
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(action);
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('私有资料');
  act(() => { updateModelRoute('final', { model: 'changed-model' }); });
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('已变化'));
  expect(streamChatCompletion).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/tools 分析资料');
});

it('另一个标签改动资料后，即使事件尚未处理也不发送旧快照', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, reviewToolResults: true });
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(action);
  render(<AIPanel currentChart={null} />);
  open();
  const dialog = screen.getByRole('dialog', { name: '只读工具对话' });
  fireEvent.click(within(dialog).getByRole('button', { name: '开始只读工具对话' }));
  await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('私有资料');
  saveMaterials([]);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('已变化');
  expect(streamChatCompletion).toHaveBeenCalledTimes(1);
});

it('模型设置与协议冲突时保留输入并阻止任何请求', () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true, jsonOutput: true });
  render(<AIPanel currentChart={null} />);
  open();
  expect(screen.getByRole('alert')).toHaveTextContent('JSON');
  expect(screen.queryByRole('dialog', { name: '只读工具对话' })).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/tools 分析资料');
  expect(streamChatCompletion).not.toHaveBeenCalled();
});

it('自定义额外请求体可能扩展外部能力时阻止工具对话', () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test', extraBodyJson: '{"enable_search":true}' }));
  render(<AIPanel currentChart={null} />);
  open();
  expect(screen.getByRole('alert')).toHaveTextContent('额外请求体');
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/tools 分析资料');
  expect(streamChatCompletion).not.toHaveBeenCalled();
});
