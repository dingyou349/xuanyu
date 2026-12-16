import { webcrypto } from 'node:crypto';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalTasks } from '../src/ai/GoalTasks';
import { GoalTaskStore, GOAL_LEASE_MS, GOAL_TASK_EVENT, type NewGoalTask } from '../src/ai/goalTaskStore';
import { ScheduledNotices } from '../src/ai/ScheduledNotices';
import { ScheduledTasks } from '../src/ai/ScheduledTasks';
import { ScheduledTaskStore, type NewScheduledTask } from '../src/ai/scheduledTaskStore';
import { readDeniedTools, toolDenialKey } from '../src/ai/taskSchedule';
import { useScheduledNoticeCount } from '../src/ai/useScheduledNoticeCount';
import { chooseSelectOption } from './helpers/select';

const owner = 'account:A', other = 'account:B', due = 2_000_000;
const goalDraft = (id: string): NewGoalTask => ({ id, owner, goal: `目标 ${id}`, criteria: '', mode: 'custom', modelIdentity: 'model', maxTurns: 3, maxCalls: 6, maxMinutes: 10 });
async function recordGoalVerdict(store: GoalTaskStore, id: string, status: 'done' | 'blocked', now: number) {
  await store.create(goalDraft(id), now); await store.claimNext(owner, now + 1, `run-${id}`);
  await store.reserveCall(owner, id, `run-${id}`, now + 2, 'work'); await store.appendAnswer(owner, id, `run-${id}`, '合成回答', now + 3);
  await store.reserveCall(owner, id, `run-${id}`, now + 4, 'judge'); await store.recordVerdict(owner, id, `run-${id}`, { status, reason: '合成自检' }, now + 5);
}
const scheduledDraft = (id: string, notify = true): NewScheduledTask => ({ id, owner, title: `任务 ${id}`, prompt: '问题', schedule: { type: 'once', at: due }, missedPolicy: 'catch-up', notify, mode: 'server', modelIdentity: 'hash' });
async function completeScheduled(store: ScheduledTaskStore, id: string, notify = true, ok = true) {
  await store.create(scheduledDraft(id, notify), due - 1000); await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, `run-${id}`); await store.finish(owner, id, `run-${id}`, { ok, text: `结果 ${id}` }, due + 1);
}

describe('AI 目标任务通知与混合徽章', () => {
  it('目标完成、受阻、预算耗尽和中断写入所属账号的通知，迟到结果不会重复记录', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'goal-notices');
    await recordGoalVerdict(store, 'done', 'done', 1000); await recordGoalVerdict(store, 'blocked', 'blocked', 2000);
    await store.create({ ...goalDraft('budget'), maxCalls: 1 }, 3000); await store.claimNext(owner, 3001, 'run-budget');
    await store.reserveCall(owner, 'budget', 'run-budget', 3002, 'work'); await store.appendAnswer(owner, 'budget', 'run-budget', '已有回答', 3003);
    await store.reserveCall(owner, 'budget', 'run-budget', 3004, 'judge');
    await store.create(goalDraft('expired'), 4000); await store.claimNext(owner, 4001, 'run-expired'); await store.claimNext(owner, 4002 + GOAL_LEASE_MS, 'other-run');
    expect(await store.recordVerdict(owner, 'done', 'run-done', { status: 'done', reason: '迟到' }, 5000)).toBeNull();
    const notices = await store.listNotices(owner);
    expect(notices.map(item => item.title)).toEqual(expect.arrayContaining([
      '目标任务自检完成：目标 done', '目标任务需要补充：目标 blocked', '目标任务预算已用尽：目标 budget', '目标任务已中断：目标 expired',
    ]));
    expect(notices).toHaveLength(4); expect(await store.listNotices(other)).toEqual([]);
    expect(await store.markNoticeRead(other, notices[0].id)).toBe(false);
    await store.markNoticeRead(owner, notices[0].id);
    expect((await store.listNotices(owner)).filter(item => !item.read)).toHaveLength(3);
  });

  it('升级旧目标任务数据库时保留已有任务', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('old-goals', 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('tasks', { keyPath: 'id' }).add({ ...goalDraft('old'), status: 'queued', rounds: [], calls: 0, elapsedMs: 0, createdAt: 1000, updatedAt: 1000 }); };
      request.onsuccess = () => { request.result.close(); resolve(); }; request.onerror = () => reject(request.error);
    });
    const store = new GoalTaskStore(factory, 'old-goals');
    expect((await store.list(owner))[0].id).toBe('old'); expect(await store.listNotices(owner)).toEqual([]);
  });

  it('通知列表和入口计数汇集定时与目标任务，并支持全部已读', async () => {
    const goals = new GoalTaskStore(new IDBFactory(), 'goal-ui'), scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-ui');
    await recordGoalVerdict(goals, 'combined', 'done', 1000);
    await scheduled.create({ id: 'scheduled', owner, title: '定时示例', prompt: '问题', schedule: { type: 'once', at: 2000 }, missedPolicy: 'catch-up', notify: true, mode: 'custom', modelIdentity: 'model' }, 1000);
    await scheduled.setEnabled(owner, true, 1999); await scheduled.claimDue(owner, 2000, 'scheduled-run');
    await scheduled.finish(owner, 'scheduled', 'scheduled-run', { ok: true, text: '定时结果' }, 2001);
    function Badge({ activeOwner }: { activeOwner: string }) { return <span>未读数：{useScheduledNoticeCount(scheduled, activeOwner, undefined, goals)}</span>; }
    const view = render(<><Badge activeOwner={owner} /><ScheduledNotices owner={owner} store={scheduled} goalStore={goals} /></>);
    const region = await screen.findByRole('region', { name: '通知' });
    expect(await within(region).findByText('2 条未读')).toBeVisible(); expect(await screen.findByText('未读数：2')).toBeVisible();
    expect(within(region).getByText('目标任务自检完成：目标 combined')).toBeVisible();
    fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
    await waitFor(() => expect(within(region).queryByText(/条未读/)).not.toBeInTheDocument());
    expect(await screen.findByText('未读数：0')).toBeVisible();
    expect((await goals.listNotices(owner)).every(i => i.read)).toBe(true); expect((await scheduled.listNotices(owner)).every(i => i.read)).toBe(true);
    view.rerender(<><Badge activeOwner={other} /><ScheduledNotices owner={other} store={scheduled} goalStore={goals} /></>);
    expect(screen.getByText('未读数：0')).toBeVisible(); expect(within(region).queryByText('目标任务自检完成：目标 combined')).not.toBeInTheDocument();
  });

  it('目标通知暂时读不到时仍显示定时通知，并可在存储恢复后刷新', async () => {
    const goals = new GoalTaskStore(new IDBFactory(), 'goal-read-failure'), scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-read-failure');
    await recordGoalVerdict(goals, 'recover', 'blocked', 1000);
    await scheduled.create({ id: 'scheduled', owner, title: '仍可查看', prompt: '问题', schedule: { type: 'once', at: 2000 }, missedPolicy: 'catch-up', notify: true, mode: 'custom', modelIdentity: 'model' }, 1000);
    await scheduled.setEnabled(owner, true, 1999); await scheduled.claimDue(owner, 2000, 'run');
    await scheduled.finish(owner, 'scheduled', 'run', { ok: true, text: '定时结果' }, 2001);
    const listGoals = goals.listNotices.bind(goals); let unavailable = true;
    vi.spyOn(goals, 'listNotices').mockImplementation(activeOwner => unavailable ? Promise.reject(Error('存储不可用')) : listGoals(activeOwner));
    function Badge() { return <span>未读数：{useScheduledNoticeCount(scheduled, owner, undefined, goals)}</span>; }
    render(<><Badge /><ScheduledNotices owner={owner} store={scheduled} goalStore={goals} /></>);
    expect(await screen.findByText('定时任务完成：仍可查看')).toBeVisible();
    expect(await screen.findByText('未读数：1')).toBeVisible(); expect(await screen.findByText('无法读取部分任务通知，请检查本机存储。')).toBeVisible();
    unavailable = false; window.dispatchEvent(new Event(GOAL_TASK_EVENT));
    expect(await screen.findByText('目标任务需要补充：目标 recover')).toBeVisible(); expect(await screen.findByText('未读数：2')).toBeVisible();
  });

  it('全部已读遇到部分存储失败时保留未写入的通知并允许重试', async () => {
    const goals = new GoalTaskStore(new IDBFactory(), 'goal-mark-failure'), scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-mark-failure');
    await recordGoalVerdict(goals, 'retry', 'done', 1000);
    vi.spyOn(goals, 'markNoticeRead').mockRejectedValueOnce(Error('存储不可用'));
    render(<ScheduledNotices owner={owner} store={scheduled} goalStore={goals} />);
    const region = await screen.findByRole('region', { name: '通知' });
    fireEvent.click(await within(region).findByRole('button', { name: '全部已读' }));
    expect(await screen.findByText('通知状态保存失败，请重试。')).toBeVisible(); expect((await goals.listNotices(owner))[0].read).toBe(false);
    fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
    await waitFor(async () => expect((await goals.listNotices(owner))[0].read).toBe(true));
  });
});

describe('AI 目标任务面板交互', () => {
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
    chooseSelectOption('目标任务并行数', '不限 · 服务可能限流');
    await waitFor(async () => expect(await store.getParallelLimit(owner)).toBe(0));
    rerender(<GoalTasks owner="account:B" store={store} loadRuntime={runtime} locksAvailable />);
    await waitFor(() => expect(screen.getByRole('combobox', { name: '目标任务并行数' })).toHaveAttribute('data-value', '1'));
  });

  it('切换账号时不会显示前一个账号的目标', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'parallel-account-switch');
    await store.create({ id: 'private-goal', owner, goal: '账号 A 的目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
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
    expect(screen.getByLabelText('目标')).toHaveValue(''); expect(screen.getByLabelText('完成判据')).toHaveValue('');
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
    fireEvent.click(screen.getByText(/选择技法/)); fireEvent.change(screen.getByLabelText('搜索目标任务技法'), { target: { value: '星盘' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '星盘' })); fireEvent.click(screen.getByRole('button', { name: '开始目标任务' }));
    await screen.findByRole('article', { name: '分析所选盘' }); expect(readSource).toHaveBeenCalledWith('local:one');
    expect((await store.list(owner))[0]).toMatchObject({ sourceKey: 'local:one', sourceHash: expect.stringMatching(/^[a-f0-9]{64}$/), techniqueKeys: ['natal'] });
  });

  it('没有跨标签锁时不允许启动；已有回答可查看并保存', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'locked-ui'), save = vi.fn(() => '已保存');
    await store.create({ id: 'saved', owner, goal: '已有目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
    await store.claimNext(owner, 1001, 'run'); await store.reserveCall(owner, 'saved', 'run', 1002); await store.appendAnswer(owner, 'saved', 'run', '已有回答', 1003);
    await store.reserveCall(owner, 'saved', 'run', 1004); await store.recordVerdict(owner, 'saved', 'run', { status: 'done', reason: '模型认为完成' }, 1005);
    render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable={false} onSaveResult={save} />);
    expect(await screen.findByText(/当前浏览器不支持跨标签锁/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '新建目标任务' })); expect(screen.getByRole('button', { name: '开始目标任务' })).toBeDisabled();
    const item = await screen.findByRole('article', { name: '已有目标' });
    fireEvent.click(within(item).getByText(/查看每轮结果/)); expect(within(item).getByText('已有回答')).toBeVisible();
    fireEvent.click(within(item).getByRole('button', { name: '保存目标 已有目标 为对话' })); expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'saved' }));
  });

  it('运行中的目标可提交补充，并显示将用于下一轮', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'steer-ui');
    await store.create({ id: 'active', owner, goal: '运行中的目标', criteria: '', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, 1000);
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
    await store.create({ id: 'budget', owner, goal: '需要更多轮次', criteria: '', mode: 'custom', modelIdentity: 'snapshot', maxTurns: 1, maxCalls: 2, maxMinutes: 10 }, 1000);
    await store.claimNext(owner, 1001, 'run'); await store.reserveCall(owner, 'budget', 'run', 1002, 'work'); await store.appendAnswer(owner, 'budget', 'run', '已保存的第一轮', 1003);
    await store.reserveCall(owner, 'budget', 'run', 1004, 'judge'); await store.recordVerdict(owner, 'budget', 'run', { status: 'continue', reason: '继续分析' }, 1005);
    render(<GoalTasks owner={owner} store={store} loadRuntime={runtime} locksAvailable />);
    const item = await screen.findByRole('article', { name: '需要更多轮次' });
    fireEvent.click(within(item).getByText('调整预算'));
    fireEvent.change(within(item).getByLabelText('新的轮数上限'), { target: { value: '2' } });
    fireEvent.change(within(item).getByLabelText('新的模型调用上限'), { target: { value: '4' } });
    fireEvent.click(within(item).getByRole('button', { name: '调整预算并继续' }));
    await waitFor(() => expect(item).toHaveTextContent('等待运行'));
    expect((await store.list(owner))[0]).toMatchObject({ maxTurns: 2, maxCalls: 4, rounds: [{ answer: '已保存的第一轮' }] });
  });
});

describe('AI 定时任务通知与徽章', () => {
  it('完成和失败产生账号隔离的通知，关闭通知和迟到结果不会产生记录', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'notices');
    await completeScheduled(store, 'success'); await completeScheduled(store, 'failure', true, false); await completeScheduled(store, 'quiet', false);
    expect(await store.finish(owner, 'success', 'run-success', { ok: true, text: '迟到' }, due + 2)).toBe(false);
    const notices = await store.listNotices(owner);
    expect(notices).toHaveLength(2);
    expect(notices).toEqual(expect.arrayContaining([
      expect.objectContaining({ taskId: 'success', title: '定时任务完成：任务 success', body: '结果 success', read: false }),
      expect.objectContaining({ taskId: 'failure', title: '定时任务失败：任务 failure', body: '结果 failure', read: false }),
    ]));
    expect(await store.listNotices(other)).toEqual([]); expect(await store.markNoticeRead(other, notices[0].id)).toBe(false);
    expect((await store.listNotices(owner)).every(n => !n.read)).toBe(true);
    await store.markNoticeRead(owner, notices[0].id); expect((await store.listNotices(owner)).filter(n => !n.read)).toHaveLength(1);
    await store.markNoticeRead(owner, 'all'); expect((await store.listNotices(owner)).every(n => n.read)).toBe(true);
  });

  it('升级已有任务库时保留原任务并增加通知存储', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('old', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('tasks', { keyPath: 'id' }); request.result.createObjectStore('meta', { keyPath: 'owner' });
        request.transaction!.objectStore('tasks').add({ ...scheduledDraft('old'), status: 'scheduled', nextAt: due, createdAt: 1, updatedAt: 1 });
      };
      request.onsuccess = () => { request.result.close(); resolve(); }; request.onerror = () => reject(request.error);
    });
    const store = new ScheduledTaskStore(factory, 'old');
    expect((await store.list(owner))[0].id).toBe('old');
    await store.setEnabled(owner, true, due - 1); await store.claimDue(owner, due, 'old-run');
    await store.finish(owner, 'old', 'old-run', { ok: true, text: '升级后结果' }, due + 1);
    expect(await store.listNotices(owner)).toEqual([expect.objectContaining({ body: '升级后结果', read: false })]);
  });

  it('任务中心显示未读通知并允许逐条或全部标记已读', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'notice-ui');
    await completeScheduled(store, 'one'); await completeScheduled(store, 'two', true, false);
    render(<ScheduledNotices owner={owner} store={store} />);
    const region = await screen.findByRole('region', { name: '通知' });
    expect(await within(region).findByText('2 条未读')).toBeVisible();
    fireEvent.click(within(region).getByRole('button', { name: '标记定时任务完成：任务 one为已读' }));
    expect(await within(region).findByText('1 条未读')).toBeVisible();
    fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
    await waitFor(() => expect(within(region).queryByText(/条未读/)).not.toBeInTheDocument());
    expect((await store.listNotices(owner)).every(n => n.read)).toBe(true);
  });

  it('任务入口实时显示当前账号未读数，切换账号后不显示旧账号数量', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'notice-badge'); await completeScheduled(store, 'one');
    function Badge({ activeOwner }: { activeOwner: string }) { return <span>未读数：{useScheduledNoticeCount(store, activeOwner)}</span>; }
    const view = render(<Badge activeOwner={owner} />);
    expect(await screen.findByText('未读数：1')).toBeVisible();
    await store.markNoticeRead(owner, 'all'); expect(await screen.findByText('未读数：0')).toBeVisible();
    await completeScheduled(store, 'two'); expect(await screen.findByText('未读数：1')).toBeVisible();
    view.rerender(<Badge activeOwner={other} />); expect(screen.getByText('未读数：0')).toBeVisible();
  });

  it('会话变更后旧的已读操作不会阻塞或解锁新操作', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'notice-session'); await completeScheduled(store, 'one');
    let finishOld!: (v: boolean) => void, finishNew!: (v: boolean) => void, oldCurrent = true;
    vi.spyOn(store, 'markNoticeRead').mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve; }));
    const view = render(<ScheduledNotices owner={owner} store={store} isCurrent={() => oldCurrent} />);
    const button = await screen.findByRole('button', { name: '全部已读' });
    fireEvent.click(button); oldCurrent = false;
    view.rerender(<ScheduledNotices owner={owner} store={store} isCurrent={() => true} />);
    await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button);
    await waitFor(() => expect(finishNew).toBeDefined()); await act(async () => finishOld(true));
    expect(button).toBeDisabled(); await act(async () => finishNew(true));
    await waitFor(() => expect(button).toBeEnabled());
  });
});

describe('AI 定时任务面板交互', () => {
  const loadRuntime = vi.fn(async () => ({ mode: 'custom' as const, identity: 'model-hash', modelLabel: '测试模型' }));
  function renderScheduledView(locksAvailable = true, onSaveResult?: (task: any) => string) {
    const store = new ScheduledTaskStore(new IDBFactory(), 'ui');
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable={locksAvailable} onSaveResult={onSaveResult} />);
    return store;
  }

  it('创建自定义定时问题，默认不自动运行，可以暂停和继续', async () => {
    const store = renderScheduledView(); await screen.findByText('暂无定时任务。');
    expect(await store.isEnabled(owner)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
    fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '日常问题' } });
    fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '这只是测试问题' } });
    chooseSelectOption('重复方式', '每天'); fireEvent.change(screen.getByLabelText('执行时间'), { target: { value: '09:30' } });
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    const item = await screen.findByRole('article', { name: '日常问题' });
    expect(item).toHaveTextContent('等待执行');
    expect((await store.list(owner))[0]).toMatchObject({ prompt: '这只是测试问题', mode: 'custom', modelIdentity: 'model-hash', schedule: { type: 'daily', time: '09:30' } });
    expect(await store.isEnabled(owner)).toBe(false);
    fireEvent.click(within(item).getByRole('button', { name: '暂停 日常问题' })); await waitFor(() => expect(item).toHaveTextContent('已暂停'));
    fireEvent.click(within(item).getByRole('button', { name: '继续 日常问题' })); await waitFor(() => expect(item).toHaveTextContent('等待执行'));
    fireEvent.click(screen.getByRole('checkbox', { name: '开启自动运行' })); await waitFor(async () => expect(await store.isEnabled(owner)).toBe(true));
  });

  it('从任务中心创建事件规则，只在开启后接收匹配事件并记录失败', async () => {
    const store = renderScheduledView();
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '合成事件规则' } });
    fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '本次仅使用合成提示词' } });
    chooseSelectOption('重复方式', '事件触发'); chooseSelectOption('触发事件', '问策回复完成');
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    const row = await screen.findByRole('article', { name: '合成事件规则' }); expect(row).toHaveTextContent('等待事件');
    const now = Date.now();
    expect(await store.queueEvent(owner, 'chat-completed', now)).toBe(0); await store.setEnabled(owner, true, now);
    expect(await store.queueEvent(owner, 'record-saved', now)).toBe(0); expect(await store.queueEvent(owner, 'chat-completed', now)).toBe(1);
    expect(await store.queueEvent(owner, 'chat-completed', now)).toBe(0);
    const started = await store.claimDue(owner, now, 'event-run'); expect(started?.status).toBe('running'); expect(row).toHaveTextContent('事件触发');
    await store.finish(owner, started!.id, 'event-run', { ok: false, text: '合成接口失败' }, now + 1);
    await waitFor(() => expect(row).toHaveTextContent('失败'));
    expect(await store.queueEvent(owner, 'chat-completed', now + 1)).toBe(0);
    await store.pause(owner, started!.id, now + 2); expect(await store.queueEvent(owner, 'chat-completed', now + 120_000)).toBe(0);
  });

  it('无跨标签锁时不能开启自动运行，已有结果可查看，存储错误会告知用户', async () => {
    const onSaveResult = vi.fn(() => '已保存到对话'), store = renderScheduledView(false, onSaveResult);
    const checkbox = await screen.findByRole('checkbox', { name: '开启自动运行' }); expect(checkbox).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(checkbox); expect(await store.isEnabled(owner)).toBe(false); expect(screen.getByText(/当前浏览器不支持跨标签锁/)).toBeVisible();
    const now = Date.now();
    await store.create({ id: 'job', owner, title: '结果任务', prompt: '测试', mode: 'server', modelIdentity: 'hash', schedule: { type: 'once', at: now + 1000 }, missedPolicy: 'catch-up', notify: false }, now);
    await store.setEnabled(owner, true, now); await store.claimDue(owner, now + 1000, 'run');
    await store.finish(owner, 'job', 'run', { ok: true, text: '合成结果', question: '实际发送的定时问题' }, now + 1001);
    const item = await screen.findByRole('article', { name: '结果任务' });
    fireEvent.click(within(item).getByText('查看最近结果')); expect(within(item).getByText('合成结果')).toBeVisible();
    fireEvent.click(within(item).getByText('查看发送内容')); expect(within(item).getByText('实际发送的定时问题')).toBeVisible();
    fireEvent.click(within(item).getByRole('button', { name: '保存 结果任务 为对话' }));
    expect(onSaveResult).toHaveBeenCalledWith(expect.objectContaining({ owner, result: expect.objectContaining({ text: '合成结果' }) }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).not.toHaveAttribute('aria-disabled', 'true'));
    fireEvent.click(screen.getByRole('checkbox', { name: '开启自动运行' }));
    await waitFor(async () => expect(await store.isEnabled(owner)).toBe(false));
  });

  it('软件启动事件可配置为纯本机提醒，且只在自动运行开启时入队', async () => {
    const store = renderScheduledView();
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    chooseSelectOption('任务类型', '择日到期提醒'); chooseSelectOption('重复方式', '事件触发'); chooseSelectOption('触发事件', '软件启动');
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('article', { name: '择日到期提醒' })).toHaveTextContent('等待事件');
    expect((await store.list(owner))[0]).toMatchObject({ mode: 'local', schedule: { type: 'event', event: 'app-start' } });
    expect(await store.queueEvent(owner, 'app-start')).toBe(0); await store.setEnabled(owner, true);
    expect(await store.queueEvent(owner, 'app-start')).toBe(1); expect(await store.queueEvent(owner, 'app-start')).toBe(0);
  });

  it('档案事件的命盘或事盘条件持久化，跨标签只排队一次且过期会话不能排队', async () => {
    const store = renderScheduledView();
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    chooseSelectOption('任务类型', '择日到期提醒'); chooseSelectOption('重复方式', '事件触发'); chooseSelectOption('档案类型', '事盘');
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('article', { name: '择日到期提醒' })).toHaveTextContent('事盘');
    expect((await store.list(owner))[0].schedule).toEqual({ type: 'event', event: 'record-saved', recordType: 'case' });
    const now = Date.now(); await store.setEnabled(owner, true, now);
    expect(await store.queueEvent(owner, { trigger: 'record-saved', recordType: 'chart' }, now)).toBe(0);
    const event = { trigger: 'record-saved', recordType: 'case' } as const;
    expect(await store.queueEvent(owner, event, now, () => false)).toBe(0);
    expect((await Promise.all([store.queueEvent(owner, event, now), store.queueEvent(owner, event, now)])).sort()).toEqual([0, 1]);
  });

  it('任务中心保存和禁用工具前置规则，反映当前账号在另一标签的更新', async () => {
    renderScheduledView(); const key = toolDenialKey(owner);
    try {
      fireEvent.click(await screen.findByText('工具执行前规则'));
      const field = screen.getByLabelText('拒绝执行的工具标识');
      fireEvent.change(field, { target: { value: 'search_web，read_web_page' } });
      fireEvent.click(screen.getByRole('button', { name: '保存工具前置规则' }));
      await waitFor(() => expect(readDeniedTools(owner)).toEqual(['search_web', 'read_web_page']));
      expect(readDeniedTools('account:B')).toEqual([]);
      await waitFor(() => expect(screen.getByRole('button', { name: '保存工具前置规则' })).toBeEnabled());
      localStorage.setItem(key, JSON.stringify(['read_external_mcp_tool']));
      fireEvent(window, new StorageEvent('storage', { key })); expect(field).toHaveValue('read_external_mcp_tool');
      fireEvent.change(field, { target: { value: '' } }); fireEvent.click(screen.getByRole('button', { name: '保存工具前置规则' }));
      await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    } finally { localStorage.removeItem(key); }
  });

  it('模型快照读取失败时不创建任务并给出提示', async () => {
    const failing = vi.fn().mockRejectedValue(new Error('请先配置模型')), store = new ScheduledTaskStore(new IDBFactory(), 'failure');
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={failing} locksAvailable />);
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '问题' } });
    fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '测试' } });
    chooseSelectOption('重复方式', '每天'); fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('请先配置模型'); expect(await store.list(owner)).toEqual([]);
  });

  it('可创建不挂载个人命盘的每日简报', async () => {
    const store = renderScheduledView();
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    chooseSelectOption('任务类型', '每日简报');
    expect(screen.queryByLabelText('定时问题')).not.toBeInTheDocument();
    expect(screen.getByText(/每次运行时计算当前通用天象；可选择已存盘面/)).toBeVisible();
    expect(screen.getByRole('combobox', { name: '命盘或事盘' })).toHaveTextContent('不挂载盘面');
    chooseSelectOption('重复方式', '每天'); fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('article', { name: '每日简报' })).toBeVisible();
    expect((await store.list(owner))[0]).toMatchObject({ kind: 'daily-brief', prompt: '' });
    expect((await store.list(owner))[0].sourceKey).toBeUndefined();
  });

  it('择日提醒不需要模型配置，按选择的天数建立本机任务', async () => {
    loadRuntime.mockClear(); const store = renderScheduledView();
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    chooseSelectOption('任务类型', '择日到期提醒'); fireEvent.change(screen.getByLabelText('提前提醒天数'), { target: { value: '10' } });
    chooseSelectOption('重复方式', '每天'); fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('article', { name: '择日到期提醒' })).toBeVisible();
    expect((await store.list(owner))[0]).toMatchObject({ kind: 'zeri-reminder', daysAhead: 10, mode: 'local' });
    expect(loadRuntime).not.toHaveBeenCalled();
  });

  it('可为定时问题选择已存命盘与技法，并在保存前验证完整档案', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'source-ui');
    const readSource = vi.fn(async () => ({ id: 'one', name: '示例甲', kind: 'astrology', params: { date: '2000-01-01' }, result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } } as any));
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable
      loadSources={async () => ({ options: [{ key: 'local:one', label: '示例甲 · 本机命盘' }] })} readSource={readSource} />);
    fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
    fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '请分析这张盘' } }); chooseSelectOption('重复方式', '每天');
    await waitFor(() => expect(screen.getByRole('combobox', { name: '命盘或事盘' })).not.toHaveAttribute('aria-disabled', 'true'));
    chooseSelectOption('命盘或事盘', '示例甲 · 本机命盘'); fireEvent.click(screen.getByText(/选择技法/));
    fireEvent.change(screen.getByLabelText('搜索技法'), { target: { value: '星盘' } }); fireEvent.click(screen.getByRole('checkbox', { name: '星盘' }));
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    expect(await screen.findByRole('article', { name: '自定义定时问题' })).toBeVisible();
    expect(readSource).toHaveBeenCalledWith('local:one'); expect((await store.list(owner))[0]).toMatchObject({ sourceKey: 'local:one', techniqueKeys: ['natal'] });
  });

  it('重新打开任务中心时显示已挂载档案的名称，无需先打开创建表单', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'source-label-ui');
    await store.create({ id: 'saved', owner, title: '已保存任务', prompt: '测试', sourceKey: 'local:one', techniqueKeys: ['natal'],
      mode: 'custom', modelIdentity: 'model-hash', schedule: { type: 'daily', time: '09:00' }, missedPolicy: 'skip', notify: false });
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable loadSources={async () => ({ options: [{ key: 'local:one', label: '示例甲 · 本机命盘' }] })} />);
    const task = await screen.findByRole('article', { name: '已保存任务' });
    await waitFor(() => expect(task).toHaveTextContent('已挂载：示例甲 · 本机命盘')); expect(task).toHaveTextContent('所选技法 · 星盘');
  });

  it('切换账号时不沿用自动运行状态或未保存的任务表单', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'switch-owner-ui'); await store.setEnabled(owner, true);
    const originalRead = store.isEnabled.bind(store); let finishNew!: (value: boolean) => void;
    vi.spyOn(store, 'isEnabled').mockImplementation(value => value === 'account:B' ? new Promise(resolve => { finishNew = resolve; }) : originalRead(value));
    const { rerender } = render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable />);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toBeChecked());
    fireEvent.click(screen.getByRole('button', { name: '新建定时任务' })); fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '账号 A 的草稿' } });
    rerender(<ScheduledTasks owner="account:B" store={store} loadRuntime={loadRuntime} locksAvailable />);
    const toggle = screen.getByRole('checkbox', { name: '开启自动运行' });
    expect(toggle).not.toBeChecked(); expect(toggle).toHaveAttribute('aria-disabled', 'true'); expect(screen.queryByLabelText('定时问题')).not.toBeInTheDocument();
    await waitFor(() => expect(finishNew).toBeDefined()); finishNew(false);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).not.toHaveAttribute('aria-disabled', 'true'));
    fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
    expect(screen.getByLabelText('定时问题')).toHaveValue(''); expect(await originalRead(owner)).toBe(true);
  });

  it('读取自动运行状态失败时禁用开关并允许重试', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'read-failure-ui'); await store.setEnabled(owner, true);
    const originalRead = store.isEnabled.bind(store);
    vi.spyOn(store, 'isEnabled').mockRejectedValueOnce(new Error('storage failed')).mockImplementation(originalRead);
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable />);
    expect(await screen.findByText('无法读取定时任务，请检查浏览器存储。')).toBeVisible(); expect(screen.queryByText('暂无定时任务。')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('button', { name: '重试读取定时任务' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toBeChecked());
  });
});
