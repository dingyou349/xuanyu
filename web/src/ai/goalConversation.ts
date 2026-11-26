import type { ChatMessage, ChatSession } from '../aiModelService';
import type { GoalTask } from './goalTaskStore';

/** A stable snapshot id preserves subsequent edits when the same result is saved twice. */
export function saveGoalConversation(task: GoalTask, sessions: ChatSession[], save: (session: ChatSession) => boolean) {
  const last = task.rounds.at(-1);
  if (!last?.answer?.trim() || !Number.isSafeInteger(last.at) || !/^[A-Za-z0-9_-]{1,128}$/.test(task.id))
    throw Error('没有可保存的目标结果。');
  const id = `goal-${task.id.slice(0, 78)}-${task.rounds.length}-${last.at}-${last.verdict ? 'judged' : 'pending'}`;
  const existing = sessions.find(item => item.id === id);
  if (existing) return { session: existing, existing: true };
  const messages: ChatMessage[] = [{ id: `${id}-goal`.slice(0, 128), role: 'user', createdAt: task.createdAt,
    content: [`目标：${task.goal}`, task.criteria ? `完成判据：${task.criteria}` : '',
      task.sourceKey ? '原任务运行时附带了所选档案；继续对话前请重新选择需要的盘面。' : '原任务未附带盘面。',
      '目标任务只执行分析，模型自检结果需要自行核对。'].filter(Boolean).join('\n') }];
  task.rounds.forEach((round, index) => {
    if (index > 0) messages.push({ id: `${id}-user-${index}`.slice(0, 128), role: 'user', createdAt: round.at,
      content: round.instruction ? `继续目标。用户补充：${round.instruction}` : '任务自动继续分析上一轮目标。' });
    const verdict = round.verdict ? `\n\n【模型自检，仅供参考】${round.verdict.status}：${round.verdict.reason}${round.verdict.nextStep ? `；下一步：${round.verdict.nextStep}` : ''}` : '\n\n【尚未完成模型自检】';
    messages.push({ id: `${id}-answer-${index}`.slice(0, 128), role: 'assistant', content: `${round.answer}${verdict}`, createdAt: round.at });
  });
  const session: ChatSession = { id, title: `目标：${task.goal}`.slice(0, 200), createdAt: task.createdAt, updatedAt: last.at, messages };
  if (!save(session)) throw Error('对话保存失败，请检查本机存储后重试。');
  return { session, existing: false };
}
