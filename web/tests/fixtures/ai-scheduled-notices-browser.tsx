import { IDBFactory } from 'fake-indexeddb';
import { createRoot } from 'react-dom/client';
import { ScheduledNotices } from '../../src/ai/ScheduledNotices';
import { ScheduledTaskStore } from '../../src/ai/scheduledTaskStore';
import { GoalTaskStore } from '../../src/ai/goalTaskStore';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';

// A private, in-memory database keeps the preview separate from application data.
const store = new ScheduledTaskStore(new IDBFactory(), 'notice-preview');
const goals = new GoalTaskStore(new IDBFactory(), 'goal-notice-preview');
const owner = 'preview', now = Date.now(), due = now + 1000;
for (const [id, title, body, ok] of [
  ['one', '择日到期提醒', '未来 7 天内有 2 个择日方案起始：\n天星择日「示例方案」下周一开始。', true],
  ['two', '每月简报', '请检查模型配置后重试。', false],
] as const) {
  await store.create({ id, owner, title, prompt: '仅用于界面预览', schedule: { type: 'once', at: due },
    missedPolicy: 'catch-up', notify: true, mode: 'custom', modelIdentity: 'preview' }, now);
  await store.setEnabled(owner, true, now);
  await store.claimDue(owner, due, `run-${id}`);
  await store.finish(owner, id, `run-${id}`, { ok, text: body }, due + 1);
}
await goals.create({ id: 'goal-preview', owner, goal: '整理合成示例的要点', criteria: '', mode: 'custom',
  modelIdentity: 'preview', maxTurns: 2, maxCalls: 4, maxMinutes: 10 }, now);
await goals.claimNext(owner, now + 1, 'preview-run');
await goals.reserveCall(owner, 'goal-preview', 'preview-run', now + 2, 'work');
await goals.appendAnswer(owner, 'goal-preview', 'preview-run', '这是合成的示例结果。', now + 3);
await goals.reserveCall(owner, 'goal-preview', 'preview-run', now + 4, 'judge');
await goals.recordVerdict(owner, 'goal-preview', 'preview-run', { status: 'blocked', reason: '需要更多信息' }, now + 5);
createRoot(document.getElementById('root')!).render(<main className="ai-side-panel ai-task-center">
  <h2>任务中心</h2><ScheduledNotices owner={owner} store={store} goalStore={goals} />
</main>);
