import { IDBFactory } from 'fake-indexeddb';
import { createRoot } from 'react-dom/client';
import { GoalTasks } from '../../src/ai/GoalTasks';
import { GoalTaskStore } from '../../src/ai/goalTaskStore';
import { GoalTaskRunner } from '../../src/ai/goalTaskRunner';
import type { Chart } from '../../src/types';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';

// Synthetic records and an in-memory model; no user archives or external requests.
const store = new GoalTaskStore(new IDBFactory(), 'goal-preview');
const chart = { id: 'example', name: '示例命盘', kind: 'astrology', params: {},
  result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } } as Chart;
const runner = new GoalTaskRunner({ store, owner: 'preview', withLock: async (_owner, work) => { await work(); return true; },
  work: async () => '这是合成的第一轮分析结果。', judge: async () => ({ status: 'done', reason: '合成自检认为已完成。' }) });
async function mountPreview() {
  await store.create({ id: 'budget-example', owner: 'preview', goal: '合成预算示例', criteria: '', mode: 'custom',
    modelIdentity: 'preview', maxTurns: 1, maxCalls: 2, maxMinutes: 10 });
  await store.claimNext('preview', Date.now(), 'preview-run');
  await store.reserveCall('preview', 'budget-example', 'preview-run', Date.now(), 'work');
  await store.appendAnswer('preview', 'budget-example', 'preview-run', '这是合成的示例回答。');
  await store.reserveCall('preview', 'budget-example', 'preview-run', Date.now(), 'judge');
  await store.recordVerdict('preview', 'budget-example', 'preview-run', { status: 'continue', reason: '可继续分析' });
  runner.start();
  createRoot(document.getElementById('root')!).render(<main className="ai-side-panel ai-task-center">
    <h2>任务中心</h2><GoalTasks owner="preview" store={store} locksAvailable
      loadRuntime={async () => ({ mode: 'custom', identity: 'preview', modelLabel: '预览模型' })}
      loadSources={async () => ({ options: [{ key: 'local:example', label: '示例命盘 · 本机命盘' }] })}
      readSource={async () => chart} />
  </main>);
}
void mountPreview();
