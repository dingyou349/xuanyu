import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { ScheduledTasks } from '../src/ai/ScheduledTasks';
import { ScheduledTaskStore } from '../src/ai/scheduledTaskStore';
import { chooseSelectOption } from './helpers/select';

const owner = 'account:A';
const loadRuntime = vi.fn(async () => ({ mode: 'custom' as const, identity: 'model-hash', modelLabel: '测试模型' }));
function view(locksAvailable = true, onSaveResult?: (task: any) => string) {
  const store = new ScheduledTaskStore(new IDBFactory(), 'ui');
  render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable={locksAvailable} onSaveResult={onSaveResult} />);
  return store;
}

it('创建自定义定时问题，默认不自动运行，可以暂停和继续', async () => {
  const store = view();
  await screen.findByText('暂无定时任务。');
  expect(await store.isEnabled(owner)).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
  fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '日常问题' } });
  fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '这只是测试问题' } });
  chooseSelectOption('重复方式', '每天');
  fireEvent.change(screen.getByLabelText('执行时间'), { target: { value: '09:30' } });
  fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
  const item = await screen.findByRole('article', { name: '日常问题' });
  expect(item).toHaveTextContent('等待执行');
  expect((await store.list(owner))[0]).toMatchObject({ prompt: '这只是测试问题', mode: 'custom', modelIdentity: 'model-hash',
    schedule: { type: 'daily', time: '09:30' } });
  expect(await store.isEnabled(owner)).toBe(false);
  fireEvent.click(within(item).getByRole('button', { name: '暂停 日常问题' }));
  await waitFor(() => expect(item).toHaveTextContent('已暂停'));
  fireEvent.click(within(item).getByRole('button', { name: '继续 日常问题' }));
  await waitFor(() => expect(item).toHaveTextContent('等待执行'));
  fireEvent.click(screen.getByRole('checkbox', { name: '开启自动运行' }));
  await waitFor(async () => expect(await store.isEnabled(owner)).toBe(true));
});

it('无跨标签锁时不能开启自动运行，已有结果可查看，存储错误会告知用户', async () => {
  const onSaveResult = vi.fn(() => '已保存到对话');
  const store = view(false, onSaveResult);
  const checkbox = await screen.findByRole('checkbox', { name: '开启自动运行' });
  expect(checkbox).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(checkbox);
  expect(await store.isEnabled(owner)).toBe(false);
  expect(screen.getByText(/当前浏览器不支持跨标签锁/)).toBeVisible();
  const now = Date.now();
  await store.create({ id: 'job', owner, title: '结果任务', prompt: '测试', mode: 'server', modelIdentity: 'hash',
    schedule: { type: 'once', at: now + 1000 }, missedPolicy: 'catch-up', notify: false }, now);
  await store.setEnabled(owner, true, now);
  await store.claimDue(owner, now + 1000, 'run');
  await store.finish(owner, 'job', 'run', { ok: true, text: '合成结果', question: '实际发送的定时问题' }, now + 1001);
  const item = await screen.findByRole('article', { name: '结果任务' });
  fireEvent.click(within(item).getByText('查看最近结果'));
  expect(within(item).getByText('合成结果')).toBeVisible();
  fireEvent.click(within(item).getByText('查看发送内容'));
  expect(within(item).getByText('实际发送的定时问题')).toBeVisible();
  fireEvent.click(within(item).getByRole('button', { name: '保存 结果任务 为对话' }));
  expect(onSaveResult).toHaveBeenCalledWith(expect.objectContaining({ owner, result: expect.objectContaining({ text: '合成结果' }) }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).not.toHaveAttribute('aria-disabled', 'true'));
  fireEvent.click(screen.getByRole('checkbox', { name: '开启自动运行' }));
  await waitFor(async () => expect(await store.isEnabled(owner)).toBe(false));
});

it('模型快照读取失败时不创建任务并给出提示', async () => {
  const failing = vi.fn().mockRejectedValue(new Error('请先配置模型'));
  const store = new ScheduledTaskStore(new IDBFactory(), 'failure');
  render(<ScheduledTasks owner={owner} store={store} loadRuntime={failing} locksAvailable />);
  fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
  fireEvent.change(screen.getByLabelText('任务名称'), { target: { value: '问题' } });
  fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '测试' } });
  chooseSelectOption('重复方式', '每天');
  fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('请先配置模型');
  expect(await store.list(owner)).toEqual([]);
});

it('可创建不挂载个人命盘的每日简报', async () => {
  const store = view();
  fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
  chooseSelectOption('任务类型', '每日简报');
  expect(screen.queryByLabelText('定时问题')).not.toBeInTheDocument();
  expect(screen.getByText(/每次运行时计算当前通用天象；可选择已存盘面/)).toBeVisible();
  expect(screen.getByRole('combobox', { name: '命盘或事盘' })).toHaveTextContent('不挂载盘面');
  chooseSelectOption('重复方式', '每天');
  fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
  expect(await screen.findByRole('article', { name: '每日简报' })).toBeVisible();
  expect((await store.list(owner))[0]).toMatchObject({ kind: 'daily-brief', prompt: '' });
  expect((await store.list(owner))[0].sourceKey).toBeUndefined();
});

it('择日提醒不需要模型配置，按选择的天数建立本机任务', async () => {
  loadRuntime.mockClear();
  const store = view();
  fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
  chooseSelectOption('任务类型', '择日到期提醒');
  fireEvent.change(screen.getByLabelText('提前提醒天数'), { target: { value: '10' } });
  chooseSelectOption('重复方式', '每天');
  fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
  expect(await screen.findByRole('article', { name: '择日到期提醒' })).toBeVisible();
  expect((await store.list(owner))[0]).toMatchObject({ kind: 'zeri-reminder', daysAhead: 10, mode: 'local' });
  expect(loadRuntime).not.toHaveBeenCalled();
});

it('可为定时问题选择已存命盘与技法，并在保存前验证完整档案', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'source-ui');
  const readSource = vi.fn(async () => ({ id: 'one', name: '示例甲', kind: 'astrology', params: { date: '2000-01-01' },
    result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } } as any));
  render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable
    loadSources={async () => ({ options: [{ key: 'local:one', label: '示例甲 · 本机命盘' }] })} readSource={readSource} />);
  fireEvent.click(await screen.findByRole('button', { name: '新建定时任务' }));
  fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '请分析这张盘' } });
  chooseSelectOption('重复方式', '每天');
  await waitFor(() => expect(screen.getByRole('combobox', { name: '命盘或事盘' })).not.toHaveAttribute('aria-disabled', 'true'));
  chooseSelectOption('命盘或事盘', '示例甲 · 本机命盘');
  fireEvent.click(screen.getByText(/选择技法/));
  fireEvent.change(screen.getByLabelText('搜索技法'), { target: { value: '星盘' } });
  fireEvent.click(screen.getByRole('checkbox', { name: '星盘' }));
  fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
  expect(await screen.findByRole('article', { name: '自定义定时问题' })).toBeVisible();
  expect(readSource).toHaveBeenCalledWith('local:one');
  expect((await store.list(owner))[0]).toMatchObject({ sourceKey: 'local:one', techniqueKeys: ['natal'] });
});

it('重新打开任务中心时显示已挂载档案的名称，无需先打开创建表单', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'source-label-ui');
  await store.create({ id: 'saved', owner, title: '已保存任务', prompt: '测试', sourceKey: 'local:one', techniqueKeys: ['natal'],
    mode: 'custom', modelIdentity: 'model-hash', schedule: { type: 'daily', time: '09:00' }, missedPolicy: 'skip', notify: false });
  render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable
    loadSources={async () => ({ options: [{ key: 'local:one', label: '示例甲 · 本机命盘' }] })} />);
  const task = await screen.findByRole('article', { name: '已保存任务' });
  await waitFor(() => expect(task).toHaveTextContent('已挂载：示例甲 · 本机命盘'));
  expect(task).toHaveTextContent('所选技法 · 星盘');
});

it('切换账号时不沿用自动运行状态或未保存的任务表单', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'switch-owner-ui');
  await store.setEnabled(owner, true);
  const originalRead = store.isEnabled.bind(store);
  let finishNew!: (value: boolean) => void;
  vi.spyOn(store, 'isEnabled').mockImplementation(value => value === 'account:B'
    ? new Promise(resolve => { finishNew = resolve; }) : originalRead(value));
  const { rerender } = render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable />);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toBeChecked());
  fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
  fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '账号 A 的草稿' } });

  rerender(<ScheduledTasks owner="account:B" store={store} loadRuntime={loadRuntime} locksAvailable />);
  const toggle = screen.getByRole('checkbox', { name: '开启自动运行' });
  expect(toggle).not.toBeChecked();
  expect(toggle).toHaveAttribute('aria-disabled', 'true');
  expect(screen.queryByLabelText('定时问题')).not.toBeInTheDocument();
  await waitFor(() => expect(finishNew).toBeDefined());
  finishNew(false);
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).not.toHaveAttribute('aria-disabled', 'true'));
  fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
  expect(screen.getByLabelText('定时问题')).toHaveValue('');
  expect(await originalRead(owner)).toBe(true);
});

it('读取自动运行状态失败时禁用开关并允许重试', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'read-failure-ui');
  await store.setEnabled(owner, true);
  const originalRead = store.isEnabled.bind(store);
  vi.spyOn(store, 'isEnabled').mockRejectedValueOnce(new Error('storage failed')).mockImplementation(originalRead);
  render(<ScheduledTasks owner={owner} store={store} loadRuntime={loadRuntime} locksAvailable />);

  expect(await screen.findByText('无法读取定时任务，请检查浏览器存储。')).toBeVisible();
  expect(screen.queryByText('暂无定时任务。')).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('button', { name: '重试读取定时任务' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '开启自动运行' })).toBeChecked());
});
