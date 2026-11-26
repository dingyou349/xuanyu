import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyAppTheme } from '../../src/design/theme';
import { AiReadOnlyToolsDialog } from '../../src/ai/AiReadOnlyToolsDialog';
import { readTaskToolData } from '../../src/ai/taskReadTools';
import { readMaterialToolData } from '../../src/ai/materialReadTools';
import '../../src/styles/entry';
import '../../src/ai/aiChatLayout.css';

// Match the root theme injection performed by the app.
applyAppTheme(new URLSearchParams(window.location.search).get('theme') || 'paper');

// Synthetic input and replies only; no browser storage or model requests.
let round = 0;
const questionScenario = new URLSearchParams(window.location.search).get('scenario') === 'question';
const taskScenario = new URLSearchParams(window.location.search).get('scenario') === 'tasks';
const materialScenario = new URLSearchParams(window.location.search).get('scenario') === 'materials';
const placeScenario = new URLSearchParams(window.location.search).get('scenario') === 'place';
const xuanshiScenario = new URLSearchParams(window.location.search).get('scenario') === 'xuanshi';
const zeriScenario = new URLSearchParams(window.location.search).get('scenario') === 'zeri';
const celebrityScenario = new URLSearchParams(window.location.search).get('scenario') === 'celebrity';
const action = (id: string, name: string, args: Record<string, unknown> = {}) => `申请读取示例数据。\n\`\`\`horosa-action\n${JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id, name, args }],
})}\n\`\`\``;
const question = `需要你补充信息。\n\`\`\`horosa-action\n${JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id: 'q1', name: 'ask_user',
    args: { question: '示例出生时辰是否准确？', inputType: 'choice', options: ['准确', '不清楚'] } }],
})}\n\`\`\``;
function Demo() {
  const [open, setOpen] = useState(true);
  const [result, setResult] = useState('');
  return <main><h1>只读工具验证</h1><p>{result}</p>
    {!open && <button type="button" onClick={() => { round = 0; setOpen(true); }}>重新打开</button>}
    {open && <AiReadOnlyToolsDialog goal="总结示例资料" model="示例模型" contextBlocked={false} isCurrent={() => true}
      source={{ sourceText: '', sourceEnabled: false, materialsText: '这是一段用于验证的合成资料。', materialsEnabled: true,
        records: [{ name: '示例命盘', label: '本机' }] }}
      materialBudgetChars={400}
      request={async () => (celebrityScenario ? [
        action('ce1', 'search_celebrities', { query: 'Einstein', scope: 'name', limit: 5 }),
        action('ce2', 'get_celebrity', { name: 'Albert Einstein', maxChars: 500 }),
        '这是基于随包名人库的示例回答。',
      ] : zeriScenario ? [
        action('z1', 'list_zeri_conditions', { school: 'huangli' }),
        action('z2', 'search_zeri', { school: 'huangli', start: '2026-10-17', end: '2026-10-23', conditions: { type: 'week_day', params: { values: ['六', '日'] } } }),
        action('z3', 'explain_zeri', { school: 'huangli', at: '2026-10-17', conditions: { type: 'week_day', params: { values: ['六', '日'] } } }),
        '这是基于黄历的示例回答。',
      ] : xuanshiScenario ? [action('x1', 'search_xuanshi', { query: '周公', kind: 'events' }), action('x2', 'get_xuanshi_item', { kind: 'event', id: 'SANGUO-031' }), '这是基于随包资料的示例回答。'] : placeScenario ? [action('p1', 'resolve_place', { query: '北京', dateStr: '2000-01-01' }), '请确认示例地点。'] : materialScenario ? [action('s1', 'search_materials', { query: '星盘' }), '这是基于示例片段的回答。'] : questionScenario ? [question, '已收到示例回答。'] : taskScenario
        ? [action('t1', 'list_tasks'), action('t2', 'get_task', { taskId: 'goal:example' }), '这是示例任务进度。']
        : [action('c1', 'read_enabled_materials'), action('c2', 'list_records'), '这是基于示例资料的回答。'])[round++] || ''}
      loadTaskData={(calls, approvedIds) => readTaskToolData(calls, 'synthetic', {
        listGoals: async () => [{ id: 'example', owner: 'synthetic', goal: '整理示例研究', criteria: '完成一段摘要', status: 'paused',
          createdAt: 1, updatedAt: 2, calls: 1, maxCalls: 5, maxTurns: 3, rounds: [{ answer: '这是合成的任务结果。', at: 2 }] }],
        listScheduled: async () => [{ id: 'example', owner: 'synthetic', title: '示例每日提醒', prompt: '这是合成问题。', status: 'scheduled',
          createdAt: 1, updatedAt: 3, nextAt: 4 }],
      }, approvedIds)}
      loadMaterialData={(calls, previousChars) => readMaterialToolData(calls, [
        { id: 'synthetic', name: '示例资料', folderId: null, content: '这是合成资料。星盘中的行星位置可作为示例分析素材。', enabled: true, createdAt: 1, updatedAt: 1 },
        { id: 'hidden', name: '禁用资料', folderId: null, content: '星盘：这段不应发送。', enabled: false, createdAt: 1, updatedAt: 1 },
      ], { enabled: true, budgetChars: 400, maxMaterials: 2 }, previousChars)}
      onClose={() => setOpen(false)} onComplete={(text, labels, partial) => { setResult(`${partial ? '未完成：' : '已加入：'}${text}（${labels.join('、')}）`); setOpen(false); }} />}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
