import { webcrypto } from 'node:crypto';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GoalTasks } from '../src/ai/GoalTasks';
import { GoalTaskStore } from '../src/ai/goalTaskStore';
import { chooseSelectOption } from './helpers/select';

const owner = 'account:A';
const runtime = async () => ({ mode: 'custom' as const, identity: 'snapshot', modelLabel: '测试模型' });
beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

it('用户可设置并行数，切换账号不会继承其他账号的设置', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'parallel-ui');
  const { rerender } = render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  await screen.findByRole('combobox', { name: '目标任务并行数' });
  await waitFor(() => expect(screen.getByRole('combobox', { name: '目标任务并行数' })).toBeEnabled());
  chooseSelectOption('目标任务并行数', '同时运行 2 条');
  await waitFor(async () => expect(await store.getParallelLimit(owner)).toBe(2));
  await waitFor(() => expect(screen.getByRole('combobox', { name: '目标任务并行数' })).toBeEnabled());
  chooseSelectOption('目标任务并行数', '不限 · 接口可能限流');
  await waitFor(async () => expect(await store.getParallelLimit(owner)).toBe(0));
  rerender(<GoalTasks owner="account:B" store={store} loadRuntime={runtime} locksAvailable />);
  await waitFor(() => expect(screen.getByRole('combobox', { name: '目标任务并行数' })).toHaveAttribute('data-value', '1'));
});

it('切换账号时不会显示前一个账号的目标', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'parallel-account-switch');
  await store.create({ id: 'private-goal', owner, goal: '账号 A 的目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot',
    maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
  const { rerender } = render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  expect(await screen.findByRole('article', { name: '账号 A 的目标' })).toBeVisible();
  rerender(<GoalTasks owner="account:B" store={store} loadRuntime={runtime} locksAvailable />);
  expect(screen.queryByRole('article', { name: '账号 A 的目标' })).not.toBeInTheDocument();
  await screen.findByText('暂无目标任务。');
});

it('切换账号时不保留前一个账号未保存的目标草稿', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'goal-draft-account-switch');
  const { rerender } = render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  await screen.findByText('暂无目标任务。');
  fireEvent.click(screen.getByRole('button', { name: '新建目标任务' }));
  fireEvent.change(screen.getByLabelText('目标'), { target: { value: '账号 A 的目标草稿' } });
  fireEvent.change(screen.getByLabelText('完成判据'), { target: { value: '账号 A 的判据' } });
  rerender(<GoalTasks owner="account:B" store={store} loadRuntime={runtime} locksAvailable />);
  expect(screen.queryByLabelText('目标')).not.toBeInTheDocument();
  await screen.findByText('暂无目标任务。');
  fireEvent.click(screen.getByRole('button', { name: '新建目标任务' }));
  expect(screen.getByLabelText('目标')).toHaveValue('');
  expect(screen.getByLabelText('完成判据')).toHaveValue('');
});

it('用户明确启动目标，能看到限制并暂停、继续与取消', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'ui');
  render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  expect(await screen.findByText(/不能修改档案或执行外部操作/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '新建目标任务' }));
  fireEvent.change(screen.getByLabelText('目标'), { target: { value: '整理合成材料' } });
  fireEvent.change(screen.getByLabelText('完成判据'), { target: { value: '列出三点' } });
  fireEvent.click(screen.getByRole('button', { name: '开始目标任务' }));
  const item = await screen.findByRole('article', { name: '整理合成材料' });
  expect(item).toHaveTextContent('等待运行');
  expect((await store.list(owner))[0]).toMatchObject({ goal: '整理合成材料', criteria: '列出三点', maxTurns: 3, maxCalls: 6 });
  fireEvent.click(within(item).getByRole('button', { name: '暂停目标 整理合成材料' }));
  await waitFor(() => expect(item).toHaveTextContent('已暂停'));
  fireEvent.change(within(item).getByLabelText('补充信息或纠偏'), { target: { value: '新增条件' } });
  fireEvent.click(within(item).getByRole('button', { name: '继续目标 整理合成材料' }));
  await waitFor(() => expect(item).toHaveTextContent('等待运行'));
  expect((await store.list(owner))[0].pendingSteer).toBe('新增条件');
  fireEvent.click(within(item).getByRole('button', { name: '取消目标 整理合成材料' }));
  await waitFor(() => expect(item).toHaveTextContent('已取消'));
});

it('选择档案时保存内容摘要，并在创建前检查账号和档案', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'source-ui');
  const readSource = vi.fn(async () => ({ id: 'one', name: '合成盘', kind: 'astrology', params: {}, result: { value: '事实' } } as any));
  render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable readSource={readSource}
    loadSources={async () => ({ options: [{ key: 'local:one', label: '合成盘 · 本机命盘' }] })} />);
  fireEvent.click(await screen.findByRole('button', { name: '新建目标任务' }));
  fireEvent.change(screen.getByLabelText('目标'), { target: { value: '分析所选盘' } });
  await waitFor(() => expect(screen.getByRole('combobox', { name: '目标任务的命盘或事盘' })).not.toHaveAttribute('aria-disabled', 'true'));
  chooseSelectOption('目标任务的命盘或事盘', '合成盘 · 本机命盘');
  fireEvent.click(screen.getByText(/选择技法/));
  fireEvent.change(screen.getByLabelText('搜索目标任务技法'), { target: { value: '星盘' } });
  fireEvent.click(screen.getByRole('checkbox', { name: '星盘' }));
  fireEvent.click(screen.getByRole('button', { name: '开始目标任务' }));
  await screen.findByRole('article', { name: '分析所选盘' });
  expect(readSource).toHaveBeenCalledWith('local:one');
  expect((await store.list(owner))[0]).toMatchObject({ sourceKey: 'local:one', sourceHash: expect.stringMatching(/^[a-f0-9]{64}$/), techniqueKeys: ['natal'] });
});

it('没有跨标签锁时不允许启动；已有回答可查看并保存', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'locked-ui'), save = vi.fn(() => '已保存');
  await store.create({ id: 'saved', owner, goal: '已有目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot',
    maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
  await store.claimNext(owner, 1001, 'run'); await store.reserveCall(owner, 'saved', 'run', 1002);
  await store.appendAnswer(owner, 'saved', 'run', '已有回答', 1003);
  await store.reserveCall(owner, 'saved', 'run', 1004);
  await store.recordVerdict(owner, 'saved', 'run', { status: 'done', reason: '模型认为完成' }, 1005);
  render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable={false} onSaveResult={save} />);
  expect(await screen.findByText(/当前浏览器不支持跨标签锁/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '新建目标任务' }));
  expect(screen.getByRole('button', { name: '开始目标任务' })).toBeDisabled();
  const item = await screen.findByRole('article', { name: '已有目标' });
  fireEvent.click(within(item).getByText(/查看每轮结果/));
  expect(within(item).getByText('已有回答')).toBeVisible();
  fireEvent.click(within(item).getByRole('button', { name: '保存目标 已有目标 为对话' }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'saved' }));
});

it('运行中的目标可提交补充，并显示将用于下一轮', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'steer-ui');
  await store.create({ id: 'active', owner, goal: '运行中的目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot',
    maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, 1000);
  await store.claimNext(owner, 1001, 'run');
  render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  const item = await screen.findByRole('article', { name: '运行中的目标' });
  fireEvent.change(within(item).getByLabelText('补充信息或纠偏'), { target: { value: '下一轮先列依据' } });
  fireEvent.click(within(item).getByRole('button', { name: '提交补充' }));
  await waitFor(async () => expect((await store.list(owner))[0].pendingSteer).toBe('下一轮先列依据'));
  expect(await screen.findByText(/下一轮生效/)).toBeVisible();
});

it('预算用完后，用户可调整上限并继续而不丢失回答', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'budget-ui');
  await store.create({ id: 'budget', owner, goal: '需要更多轮次', criteria: '', mode: 'custom', modelIdentity: 'snapshot',
    maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
  await store.claimNext(owner, 1001, 'run'); await store.reserveCall(owner, 'budget', 'run', 1002, 'work');
  await store.appendAnswer(owner, 'budget', 'run', '已保存的第一轮', 1003);
  await store.reserveCall(owner, 'budget', 'run', 1004, 'judge');
  await store.recordVerdict(owner, 'budget', 'run', { status: 'continue', reason: '继续分析' }, 1005);
  render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
  const item = await screen.findByRole('article', { name: '需要更多轮次' });
  fireEvent.click(within(item).getByText('调整预算'));
  fireEvent.change(within(item).getByLabelText('新的轮数上限'), { target: { value: '2' } });
  fireEvent.change(within(item).getByLabelText('新的模型调用上限'), { target: { value: '4' } });
  fireEvent.click(within(item).getByRole('button', { name: '调整预算并继续' }));
  await waitFor(() => expect(item).toHaveTextContent('等待运行'));
  expect((await store.list(owner))[0]).toMatchObject({ maxTurns: 2, maxCalls: 4, rounds: [{ answer: '已保存的第一轮' }] });
});
