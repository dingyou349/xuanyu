import { IDBFactory } from 'fake-indexeddb';
import { createRoot } from 'react-dom/client';
import { ScheduledTasks } from '../../src/ai/ScheduledTasks';
import { ScheduledTaskStore } from '../../src/ai/scheduledTaskStore';
import type { Chart } from '../../src/types';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';

// Preview data is held in memory and never contacts a model or the user's archives.
const store = new ScheduledTaskStore(new IDBFactory(), 'scheduled-source-preview');
const chart = { id: 'example', name: '示例命盘', kind: 'astrology', params: {},
  result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } } as Chart;
createRoot(document.getElementById('root')!).render(<main className="ai-side-panel ai-task-center">
  <h2>任务中心</h2><ScheduledTasks owner="preview" store={store} locksAvailable
    loadRuntime={async () => ({ mode: 'custom', identity: 'preview', modelLabel: '预览模型' })}
    loadSources={async () => ({ options: [{ key: 'local:example', label: '示例命盘 · 本机命盘' }] })}
    readSource={async () => chart} />
</main>);
