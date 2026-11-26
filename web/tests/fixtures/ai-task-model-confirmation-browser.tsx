import { IDBFactory } from 'fake-indexeddb';
import { createRoot } from 'react-dom/client';
import { GoalTasks } from '../../src/ai/GoalTasks';
import { ScheduledTasks } from '../../src/ai/ScheduledTasks';
import { GoalTaskStore } from '../../src/ai/goalTaskStore';
import { ScheduledTaskStore } from '../../src/ai/scheduledTaskStore';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';

// All data is synthetic and held in memory; this preview never calls a model.
const owner = 'preview', now = Date.now(), legacy = 'a'.repeat(64);
const scheduled = new ScheduledTaskStore(new IDBFactory(), 'model-confirmation-scheduled-preview');
const goals = new GoalTaskStore(new IDBFactory(), 'model-confirmation-goal-preview');
await scheduled.create({ id: 'old-schedule', owner, title: '示例定时任务', prompt: '合成问题', mode: 'custom', modelIdentity: legacy,
  schedule: { type: 'once', at: now + 60_000 }, missedPolicy: 'catch-up', notify: false }, now);
await scheduled.pause(owner, 'old-schedule', now + 1);
await goals.create({ id: 'old-goal', owner, goal: '示例目标任务', criteria: '', mode: 'custom', modelIdentity: legacy,
  maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, now);
await goals.pause(owner, 'old-goal', now + 1);
const loadRuntime = async () => ({ mode: 'custom' as const, identity: `v2:${'b'.repeat(64)}`, modelLabel: '示例模型' });
createRoot(document.getElementById('root')!).render(<main className="ai-side-panel ai-task-center">
  <ScheduledTasks owner={owner} store={scheduled} loadRuntime={loadRuntime} locksAvailable />
  <GoalTasks owner={owner} store={goals} loadRuntime={loadRuntime} locksAvailable />
</main>);
