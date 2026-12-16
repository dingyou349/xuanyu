import {type ChatMessage,type CustomApiConfig,type ThinkingLevel} from '../aiModelService';
import { estimateHistoryTokens } from './aiHistoryWindow';
import type { AiSendContextResult } from './aiSendContext';
import { AI_WORKSPACE_LIMITS } from './aiWorkspaceStore';
import {streamAiText} from './piTextCompletion';
import { resolveModelContextWindow, type UpstreamModelMetadata } from './providerTelemetry';
import { mainlineMessages } from './aiReview';

export interface CompactSummary {
  summary:string;
  throughId:string;
  coveredCount:number;
  model:string;
  auto?:boolean;
  createdAt?:number;
}

export interface ContextUsageBreakdown {
  systemAndChart: number;
  history: number;
  draft: number;
}

export interface ContextUsageMetrics {
  usedTokens: number;
  windowTokens: number;
  windowSource: "upstream" | "estimated";
  usageExact: boolean;
  usageRatio: number;
  usagePercent: number;
  breakdown: ContextUsageBreakdown;
}

const DEFAULT_AUTO_COMPACT_THRESHOLD_PERCENT = AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.default;

export function messagesAfterCompact(messages:ChatMessage[],compact:CompactSummary|null){
  if(!compact)return mainlineMessages(messages);const index=messages.findIndex(message=>message.id===compact.throughId);return index<0?mainlineMessages(messages):mainlineMessages(messages).filter(message=>messages.indexOf(message)>index);
}

/**
 * Evaluates current turn context usage against the active model's context window.
 * Shared by both the composer capacity meter and pre-send auto-compaction so UI and behavior never drift.
 */
export function evaluateContextUsage(input: {
  model: string;
  modelMeta?: UpstreamModelMetadata;
  sendContext?: Pick<AiSendContextResult, "systemPrompt" | "history"> | null;
  draftText: string;
  fallbackHistoryTokens?: number;
  conversationMessages: ChatMessage[];
  compact?: CompactSummary | null;
}): ContextUsageMetrics {
  const windowInfo = resolveModelContextWindow(input.model, input.modelMeta);
  const draftTokens = estimateHistoryTokens(input.draftText);
  const systemAndChartTokens = input.sendContext
    ? estimateHistoryTokens(input.sendContext.systemPrompt)
    : 0;
  const historyTokens = input.sendContext
    ? Math.max(0, input.sendContext.history.estimatedTokens - draftTokens)
    : Math.max(0, input.fallbackHistoryTokens ?? 0);
  const estimatedTotal = systemAndChartTokens + historyTokens + draftTokens;

  const lastMessage = input.conversationMessages.at(-1);
  const lastGeneratedAfterCompact =
    !input.compact?.createdAt ||
    !lastMessage ||
    (typeof lastMessage.createdAt === "number" && lastMessage.createdAt >= input.compact.createdAt);
  const exactPrevPrompt =
    lastGeneratedAfterCompact &&
    lastMessage?.role === "assistant" &&
    !lastMessage.modelInfo?.usageEstimated &&
    typeof lastMessage.modelInfo?.promptTokens === "number" &&
    lastMessage.modelInfo.promptTokens > 0
      ? lastMessage.modelInfo.promptTokens + (lastMessage.modelInfo.completionTokens ?? 0)
      : null;

  const systemOutgrewPrev =
    exactPrevPrompt !== null && systemAndChartTokens > exactPrevPrompt * 1.5 + 1000;
  const usageExact =
    exactPrevPrompt !== null &&
    !systemOutgrewPrev &&
    (input.sendContext?.history.droppedCount ?? 0) === 0;
  const usedTokens = usageExact ? exactPrevPrompt + draftTokens : estimatedTotal;
  const usageRatio = windowInfo.tokens > 0 ? Math.max(0, usedTokens / windowInfo.tokens) : 0;
  const usagePercent = Math.min(100, Math.round(usageRatio * 100));

  return {
    usedTokens,
    windowTokens: windowInfo.tokens,
    windowSource: windowInfo.source,
    usageExact,
    usageRatio,
    usagePercent,
    breakdown: {
      systemAndChart: systemAndChartTokens,
      history: usageExact ? Math.max(0, exactPrevPrompt - systemAndChartTokens) : historyTokens,
      draft: draftTokens,
    },
  };
}

export function isAtAutoCompactThreshold(
  usedTokens: number,
  windowTokens: number,
  thresholdPercent: number = DEFAULT_AUTO_COMPACT_THRESHOLD_PERCENT,
): boolean {
  if (!Number.isFinite(usedTokens) || !Number.isFinite(windowTokens) || windowTokens <= 0) {
    return false;
  }
  const threshold = Math.min(
    AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.max,
    Math.max(AI_WORKSPACE_LIMITS.autoCompactThresholdPercent.min, Math.floor(thresholdPercent)),
  );
  return usedTokens * 100 >= windowTokens * threshold;
}

export function countCompactableMessages(conversationMessages: ChatMessage[]): number {
  return mainlineMessages(conversationMessages).filter(
    (message) => message.role === "user" || message.role === "assistant",
  ).length;
}

export function shouldAutoCompactContext(input: {
  enabled: boolean;
  thresholdPercent: number;
  usedTokens: number;
  windowTokens: number;
  conversationMessages: ChatMessage[];
  selectedHistoryCount: number;
}): boolean {
  if (!input.enabled) return false;
  if (input.selectedHistoryCount < 1) return false;
  if (countCompactableMessages(input.conversationMessages) < 2) return false;
  return isAtAutoCompactThreshold(input.usedTokens, input.windowTokens, input.thresholdPercent);
}

const COMPACT_HISTORY_MAX_CHARS = 24_000;
const COMPACT_HISTORY_HEAD_CHARS = 4_000;
const COMPACT_HISTORY_TAIL_CHARS = COMPACT_HISTORY_MAX_CHARS - COMPACT_HISTORY_HEAD_CHARS;

function formatCompactHistorySlice(rawHistory: string, hasPreviousSummary: boolean): string {
  if (rawHistory.length <= COMPACT_HISTORY_MAX_CHARS) return rawHistory;
  if (hasPreviousSummary) return rawHistory.slice(-COMPACT_HISTORY_MAX_CHARS);
  return `${rawHistory.slice(0, COMPACT_HISTORY_HEAD_CHARS)}\n[...中间较早对话已省略...]\n${rawHistory.slice(-COMPACT_HISTORY_TAIL_CHARS)}`;
}

export async function runUtilityTask(kind:'compact'|'init'|'memory',input:{messages:ChatMessage[];config:CustomApiConfig;mode?:'custom'|'server';serverModel?:string;instruction?:string;previousSummary?:string;thinkingLevel?:ThinkingLevel;signal:AbortSignal}){
  const system=kind==='compact'
    ? ['你是对话压缩器。把下面这段命理分析对话压成一段摘要,供后续对话作为「之前的对话摘要」使用。','必须保留:① 关键判断与结论(含依据要点)② 命主事实(生辰/地点/关系/已确认的信息)③ 用户的约束与偏好(流派/口径/不要做什么)④ 未决问题 ⑤ 已经做过的动作(建档/改设置等)。','去掉:寒暄、重复、过程性措辞。用要点式,不超过 600 字;不要编造对话里没有的内容;不要输出前言后语。'].join('\n')
    : kind==='init' ? '你是「个人口径」草稿撰写器。根据用户最近的提问方式与常用技法，写一份≤600字的个人口径草稿，分四节：流派偏好 / 术语与称谓 / 禁忌 / 输出格式。只写材料中能看出的偏好；看不出来写「(待补)」；不要编造事实，不要输出前言后语。'
    : '你是记忆提炼器。只从对话中提取用户明确说过、将来仍有用的事实或偏好，每条不超过60字。不要推测，不要把排盘结论当成事实。只输出 JSON：{"items":[{"subject":"user|chart|global","text":"内容"}]}；没有合适内容时输出 {"items":[]}。';
  const selected=mainlineMessages(input.messages).filter(message=>kind==='init'?message.role==='user':message.role==='user'||message.role==='assistant');
  const rawHistory=selected.map(message=>`[${message.role}] ${message.content}`).join('\n');
  const history=kind==='compact'
    ? formatCompactHistorySlice(rawHistory, Boolean(input.previousSummary?.trim()))
    : rawHistory.slice(-COMPACT_HISTORY_MAX_CHARS);
  const controller=new AbortController();let timedOut=false;
  const abort=()=>controller.abort();if(input.signal.aborted)abort();else input.signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>{timedOut=true;controller.abort();},60000);
  let content:string;
  const mode=input.mode??'custom';
  try{content=await streamAiText({mode,serverModel:input.serverModel,customConfig:mode==='custom'?input.config:undefined,task:'utility',signal:controller.signal,onChunk:()=>{},
    sampling:{temperature:null,topP:null,thinkingLevel:input.thinkingLevel},
    messages:[{role:'system',content:system+(input.instruction?`\n用户对这次${kind==='compact'?'压缩':'口径草稿'}的附加要求(优先满足,但不得违背上面的保留清单):${input.instruction.replace(/\s+/g,' ').trim().slice(0,300)}`:'')},{role:'user',content:[input.previousSummary?`此前摘要：${input.previousSummary}`:'',history].filter(Boolean).join('\n')}],
  });}catch(error){if(timedOut)throw Error('辅助调用超时，原会话已保留');throw error;}finally{clearTimeout(timer);input.signal.removeEventListener('abort',abort);}
  if(timedOut)throw Error('辅助调用超时，原会话已保留');
  if(input.signal.aborted)throw new DOMException('任务已取消','AbortError');
  if(!content.trim())throw Error('辅助模型返回空内容，原会话已保留');
  return content.trim().slice(0,kind==='compact'?4000:6000);
}
