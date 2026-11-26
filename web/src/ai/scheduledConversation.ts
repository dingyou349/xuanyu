import type { ChatSession } from '../aiModelService';
import type { ScheduledTask } from './scheduledTaskStore';

/** A stable id makes repeated saves preserve any later conversation edits. */
export function saveScheduledConversation(task: ScheduledTask, sessions: ChatSession[], save: (session: ChatSession) => boolean) {
  const result = task.result;
  if (!result?.ok || result.skipped || !result.text?.trim() || !Number.isSafeInteger(result.at)
    || !/^[A-Za-z0-9_-]{1,128}$/.test(task.id)) throw Error('没有可保存的成功结果。');
  const id = `scheduled-${task.id.slice(0, 96)}-${result.at}`;
  const existing = sessions.find(item => item.id === id);
  if (existing) return { session: existing, saved: true, existing: true };
  const session: ChatSession = { id, title: `定时：${task.title}`.slice(0, 200), createdAt: result.at, updatedAt: result.at,
    messages: [
      { id: `${id}-question`.slice(0, 128), role: 'user', content: result.question ?? task.prompt, createdAt: result.at },
      { id: `${id}-answer`.slice(0, 128), role: 'assistant', content: result.text, createdAt: result.at },
    ] };
  if (!save(session)) throw Error('对话保存失败，请检查本机存储后重试。');
  return { session, saved: true, existing: false };
}
