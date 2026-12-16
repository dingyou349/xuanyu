import type { ChatMessage } from '../aiModelService';
import { openingHelpTopic } from './aiOpeningPrompts';

export type AnswerContext = {
  kind: 'general' | 'software' | 'chart' | 'case';
  techniques?: string[];
  annualYear?: number;
};

const topics = ['流年', '事业', '财运', '婚恋', '学业', '应期', '方位', '择日', '用神', '导出', '挂载', '模型', '用量'];

export function followupQuestions(question: string, answer: ChatMessage): string[] {
  if (!question.trim() || !answer.content.trim() || answer.partial || answer.supersededBy ||
      (answer.orchestration && answer.orchestration.status !== 'done')) return [];
  const reply = answer.content;
  const topic = topics.find(word => question.includes(word) && reply.includes(word)) ??
    topics.find(word => question.includes(word));
  const toolSteps = Array.isArray(answer.agentSteps) ? answer.agentSteps.filter(step => step?.state === 'sent' || step?.state === 'approved') : [];
  const software = answer.turnContext?.kind === 'software' || Boolean(openingHelpTopic(question) &&
    /玄语|问策|工作台|界面|软件|按钮|挂载|导出/.test(question)) || toolSteps.some(step => step.label.includes('使用手册'));
  if (software) {
    if (topic === '挂载') return ['怎么确认案例已挂载？', '在哪里核对发送的内容？', '可以同时挂载双盘合参吗？'];
    if (topic === '导出') return ['怎么在界面里找到导出入口？', '导出前要核对哪些内容？', '导出文件包含哪些盘面数据？'];
    return ['能按界面顺序演示一次吗？', topic ? `${topic}出错时怎么排查？` : '如何确认操作已经生效？', '有哪些容易忽略的前提设置？'];
  }
  const kind = answer.turnContext?.kind ?? 'general';
  const technique = answer.turnContext?.techniques?.find(label => label.length <= 16 && reply.includes(label));
  if (kind === 'case') return [
    topic ? `事盘里哪些结果支持${topic}判断？` : '这张事盘的主要判断依据是什么？',
    '需要补充哪些条件才能缩小范围？',
    technique ? `${technique}的结果有哪些限制？` : '按时间节点看，最先应验的关键阶段是什么？',
  ];
  if (kind === 'chart') {
    const year = answer.turnContext?.annualYear;
    return [
      year ? `${year}年的关键时点怎么核对？` : topic ? `哪些盘面结果支持${topic}判断？` : '这条结论主要依据哪些盘面结果？',
      technique ? `${technique}能进一步核对什么？` : '这一步判断还缺哪些信息？',
      '有哪些具体可执行的趋避建议？',
    ];
  }
  if (toolSteps.some(step => /资料|参考|文献/.test(step.label))) return ['哪段资料支持上面的判断？', '还有哪些资料需要补充？', '可以结合命盘一起交叉印证吗？'];
  return [
    topic ? `能举一个与${topic}有关的例子吗？` : '能用一个例子解释上面的说法吗？',
    /步骤|建议|操作/.test(reply) ? '第一步该如何开始？' : '上面的判断有哪些适用条件？',
    '如果从另一个角度核对，还需要注意什么？',
  ];
}
