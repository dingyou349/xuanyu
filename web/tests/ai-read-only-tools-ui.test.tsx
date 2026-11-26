import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import type { AiRequestMessage } from '../src/ai/aiSendContext';
import type { ReadOnlyToolCall, ReadOnlyToolData } from '../src/ai/readOnlyTools';
import { readTaskToolData } from '../src/ai/taskReadTools';

const makeSource = () => ({ sourceText: '不可发送的命盘', sourceEnabled: false,
  materialsText: '已批准资料', materialsEnabled: true, records: [{ name: '甲', label: '本机' }] });
const action = (id: string, name: string) => `申请读取。\n\`\`\`horosa-action\n${JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id, name, args: {} }],
})}\n\`\`\``;
const setup = (request: (messages: AiRequestMessage[], signal: AbortSignal, onChunk: (delta: string) => void) => Promise<string>, isCurrent = () => true,
  loadTaskData?: (calls: ReadOnlyToolCall[]) => Promise<ReadOnlyToolData[]>) => {
  const close = vi.fn(), complete = vi.fn();
  const view = render(<AiReadOnlyToolsDialog goal="分析资料" source={makeSource()} model="测试模型" contextBlocked={false}
    isCurrent={isCurrent} request={request} loadTaskData={loadTaskData} onComplete={complete} onClose={close} />);
  return { view, close, complete };
};

it('每轮单独批准并展示完整快照，最后才将回答加入对话', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('c1', 'read_enabled_materials'))
    .mockResolvedValueOnce(action('c2', 'list_records')).mockResolvedValueOnce('结合资料后的回答');
  const { complete } = setup(request);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  let dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText('已批准资料');
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(request.mock.calls[0][0])).not.toContain('已批准资料');
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][0]).toEqual(preview);
  expect(JSON.stringify(request.mock.calls[1][0])).toContain('已批准资料');
  expect(JSON.stringify(request.mock.calls[1][0])).not.toContain('甲（本机）');
  expect(dialog).toHaveTextContent('已批准资料'); // this will be sent again alongside the new result
  expect(dialog).toHaveTextContent('甲（本机）');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('结合资料后的回答');
  expect(request).toHaveBeenCalledTimes(3);
  const sent = JSON.stringify(request.mock.calls[2][0]);
  expect(sent).toContain('已批准资料');
  expect(sent).toContain('甲（本机）');
  expect(sent).not.toContain('不可发送的命盘');
  expect(complete).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: '加入对话' }));
  expect(complete).toHaveBeenCalledWith('结合资料后的回答', ['已启用资料', '可选命盘目录'], false);
});

it('任务资料先由当前账号读取和预览，批准之前不发送', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('t1', 'list_tasks')).mockResolvedValueOnce('任务进度');
  const content = JSON.stringify({ items: [{ taskId: 'goal:example', title: '本账号任务快照' }], total: 1, offset: 0, limit: 40, nextOffset: null });
  const load = vi.fn().mockResolvedValue([{ tool: 'list_tasks', label: '任务摘要', content, taskIds: ['goal:example'] }]);
  setup(request, () => true, load);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText(content);
  expect(load).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(request.mock.calls[0][0])).not.toContain('本账号任务快照');
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('任务进度');
  expect(request.mock.calls[1][0]).toEqual(preview);
});

it('未批准任务目录时，模型不能直接读取任务详情', async () => {
  const detail = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 't1', name: 'get_task', args: { taskId: 'goal:example' } }] }) + '\n```';
  const request = vi.fn().mockResolvedValue(detail);
  const load = vi.fn().mockResolvedValue([{ tool: 'get_task', label: '任务详情', content: '私人结果' }]);
  setup(request, () => true, load);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('目录');
  expect(load).not.toHaveBeenCalled();
  expect(screen.queryByText('私人结果')).toBeNull();
});

it('批准任务目录后才读取详情，详情仍须单独批准才能发送', async () => {
  const detail = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 't2', name: 'get_task', args: { taskId: 'goal:example' } }] }) + '\n```';
  const request = vi.fn().mockResolvedValueOnce(action('t1', 'list_tasks')).mockResolvedValueOnce(detail).mockResolvedValueOnce('任务总结');
  const listGoals = vi.fn().mockResolvedValue([{ id: 'example', owner: 'owner', goal: '合成任务', criteria: '合成标准', status: 'paused',
    createdAt: 1, updatedAt: 2, calls: 1, maxCalls: 4, maxTurns: 2, rounds: [{ answer: '合成任务私有结果', at: 2 }] }]);
  const listScheduled = vi.fn().mockResolvedValue([]);
  const load = vi.fn((calls: ReadOnlyToolCall[], approvedIds: string[]) =>
    readTaskToolData(calls, 'owner', { listGoals, listScheduled }, approvedIds));
  const close = vi.fn(), complete = vi.fn();
  render(<AiReadOnlyToolsDialog goal="分析任务" source={makeSource()} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} loadTaskData={load} onComplete={complete} onClose={close} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await waitFor(() => expect(dialog).toHaveTextContent('合成任务'));
  expect(dialog).not.toHaveTextContent('合成任务私有结果');
  expect(listGoals).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await waitFor(() => expect(dialog).toHaveTextContent('合成任务私有结果'));
  expect(listGoals).toHaveBeenCalledTimes(2);
  expect(load.mock.calls[1][1]).toEqual(['goal:example']);
  expect(JSON.stringify(request.mock.calls[1][0])).not.toContain('合成任务私有结果');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('任务总结');
  expect(JSON.stringify(request.mock.calls[2][0])).toContain('合成任务私有结果');
});

it('读取任务期间账号变化时丢弃结果且不发送', async () => {
  let current = true, finish!: (value: ReadOnlyToolData[]) => void;
  const request = vi.fn().mockResolvedValueOnce(action('t1', 'list_tasks'));
  const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
  setup(request, () => current, load);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  current = false;
  await act(async () => finish([{ tool: 'list_tasks', label: '任务摘要', content: '旧账号任务' }]));
  expect(screen.queryByText('旧账号任务')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('已变化');
  expect(request).toHaveBeenCalledTimes(1);
});

it('停止读取任务后，迟到的快照不会展示或发送', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  const request = vi.fn().mockResolvedValueOnce(action('t1', 'list_tasks'));
  const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
  setup(request, () => true, load);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  await act(async () => finish([{ tool: 'list_tasks', label: '任务摘要', content: '迟到的任务快照' }]));
  expect(screen.queryByText('迟到的任务快照')).toBeNull();
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it('取消审批不会发送数据，失效后不再允许继续', async () => {
  let current = true;
  const request = vi.fn().mockResolvedValue(action('c1', 'read_enabled_materials'));
  const { close, view } = setup(request, () => current);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText('已批准资料');
  current = false;
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(request).toHaveBeenCalledTimes(1);
  expect(within(dialog).getByRole('alert')).toHaveTextContent('已变化');
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
  expect(close).toHaveBeenCalledTimes(1);
  view.unmount();
});

it('停止会中断请求并保留未完成片段供用户审阅，不执行其中动作', async () => {
  let signal!: AbortSignal;
  const request = vi.fn((_messages, activeSignal, onChunk) => new Promise<string>((_resolve, reject) => {
    signal = activeSignal; onChunk('未完成片段');
    activeSignal.addEventListener('abort', () => reject(new DOMException('停止', 'AbortError')), { once: true });
  }));
  const { complete } = setup(request);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  expect(signal.aborted).toBe(true);
  expect(await screen.findByText('未完成片段')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '保存未完成片段' }));
  expect(complete).toHaveBeenCalledWith('未完成片段', [], true);
});

it('来源在模型请求期间变化时丢弃返回，不展示待批准数据', async () => {
  let current = true, resolve!: (value: string) => void;
  const request = vi.fn(() => new Promise<string>(done => { resolve = done; }));
  setup(request, () => current);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  current = false;
  await act(async () => resolve(action('c1', 'read_enabled_materials')));
  expect(screen.queryByText('已批准资料')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('已变化');
});

it('模型追问由用户回答，确认前不会发送，预览与实际内容一致', async () => {
  const ask = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 'q1', name: 'ask_user', args: { question: '出生时辰是否准确？', inputType: 'choice', options: ['准确', '不清楚'] } }] }) + '\n```';
  const request = vi.fn().mockResolvedValueOnce(ask).mockResolvedValueOnce('收到补充');
  setup(request);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText('出生时辰是否准确？');
  const approve = within(dialog).getByRole('button', { name: '批准并继续' });
  expect(approve).toBeDisabled();
  expect(request).toHaveBeenCalledTimes(1);
  const answers = within(dialog).getByRole('radiogroup', { name: '出生时辰是否准确？' });
  fireEvent.click(within(answers).getByRole('radio', { name: '不清楚' }));
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  expect(JSON.stringify(preview)).toContain('不清楚');
  fireEvent.click(approve);
  await within(dialog).findByText('收到补充');
  expect(request.mock.calls[1][0]).toEqual(preview);
});

it('追问期间来源变化时，用户回答不会被发送', async () => {
  let current = true;
  const ask = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 'q1', name: 'ask_user', args: { question: '请补充地点' } }] }) + '\n```';
  const request = vi.fn().mockResolvedValueOnce(ask);
  setup(request, () => current);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await screen.findByText('请补充地点');
  fireEvent.change(screen.getByLabelText('你的回答'), { target: { value: '示例地点' } });
  current = false;
  fireEvent.click(screen.getByRole('button', { name: '批准并继续' }));
  expect(screen.getByRole('alert')).toHaveTextContent('已变化');
  expect(request).toHaveBeenCalledTimes(1);
});
