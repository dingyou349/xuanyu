import { AiOutcomeUncertainError, AiPreDispatchError } from "../../aiModelService";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";

export type CompanionPerspectiveId = "plain" | "literal" | "history" | "natal";

export interface CompanionPerspectiveDef {
  id: CompanionPerspectiveId;
  label: string;
  shortHint: string;
}

export const COMPANION_PERSPECTIVES: readonly CompanionPerspectiveDef[] = [
  { id: "plain", label: "白话精讲", shortHint: "通俗拆解核心含义与现代启发" },
  { id: "literal", label: "逐句直译", shortHint: "紧贴原文逐字释义与生僻词注音" },
  { id: "history", label: "史源考据", shortHint: "时代背景、流派脉络与关联典籍" },
  { id: "natal", label: "结合我的命盘", shortHint: "对照你当前档案的现实参考视角" },
];

export interface DianShiAiCompanionRequest {
  label: string;
  prompt: string;
  followups?: readonly string[];
  bookId?: string;
  bookTitle?: string;
  chapter?: number;
  chapterTitle?: string;
  paraNo?: number;
  quote?: string;
  initialPerspective?: CompanionPerspectiveId;
}

export interface CompanionTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  perspective?: CompanionPerspectiveId;
  modelLabel?: string;
  createdAt: number;
  partial?: boolean;
  savedNote?: boolean;
}

export type CompanionErrorKind = "auth" | "config" | "network" | "busy" | "generic";

export interface CompanionErrorState {
  message: string;
  kind: CompanionErrorKind;
  canRetry: boolean;
}

export const DEFAULT_COMPANION_FOLLOWUPS: readonly string[] = [
  "用更通俗的大白话举个例子",
  "和现代排盘有什么实际联系？",
  "同代还有哪些值得对读的经典？",
];

const SESSION_CACHE_KEY = "xuanyu.dianshi.companion.sessions.v1";
const MAX_CACHED_TOPICS = 10;

interface CachedTopicRecord {
  key: string;
  turns: CompanionTurn[];
  perspective: CompanionPerspectiveId;
  updatedAt: number;
}

export function companionTopicKey(req: DianShiAiCompanionRequest): string {
  if (req.bookId && req.paraNo != null) {
    return `book:${req.bookId}:ch${req.chapter ?? 0}:p${req.paraNo}`;
  }
  return `topic:${req.label.trim().slice(0, 80)}`;
}

export function loadCachedCompanionTopic(key: string): CachedTopicRecord | null {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as CachedTopicRecord[];
    if (!Array.isArray(list)) return null;
    return list.find((item) => item && item.key === key && Array.isArray(item.turns)) ?? null;
  } catch {
    return null;
  }
}

export function saveCachedCompanionTopic(
  key: string,
  turns: CompanionTurn[],
  perspective: CompanionPerspectiveId,
): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    const prev: CachedTopicRecord[] = raw ? (JSON.parse(raw) as CachedTopicRecord[]) : [];
    const safePrev = Array.isArray(prev) ? prev.filter((item) => item && item.key !== key) : [];
    const next: CachedTopicRecord[] = [
      { key, turns: turns.slice(-16), perspective, updatedAt: Date.now() },
      ...safePrev,
    ].slice(0, MAX_CACHED_TOPICS);
    window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota */
  }
}

export function clearCachedCompanionTopic(key: string): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return;
    const prev = JSON.parse(raw) as CachedTopicRecord[];
    if (!Array.isArray(prev)) return;
    window.sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify(prev.filter((item) => item && item.key !== key)),
    );
  } catch {
    /* noop */
  }
}

export function buildCompanionSystemPrompt(
  perspective: CompanionPerspectiveId,
  profile?: UserProfile | null,
): string {
  const base =
    "你是玄语典籍书房与中国玄学史的随身伴读助手「灵枢」。请站在普通读者视角，用清晰自然、条理分明的中文白话解答你关于中外术数典籍、东西方占星史、古文原句与历代人物的疑问。统一称呼读者为「你」，善用小标题、要点列表与重点加粗，少堆砌晦涩行话，不虚构未查实的典籍出处。";

  if (perspective === "literal") {
    return `${base}\n当前视角为「逐句直译」：请先按句分段给出贴合原意的流畅白话直译，再挑出 2–4 个关键古词/术语做简短白话注解，最后用 2 句话总结这段话的核心立意。`;
  }
  if (perspective === "history") {
    return `${base}\n当前视角为「史源考据」：请重点讲清所涉朝代背景、作者或人物生平渊源、在术数流派演进中的位置，以及 1–2 部值得对照延展阅读的同代或后世名著。`;
  }
  if (perspective === "natal") {
    const profileLine =
      profile && !isSampleProfile(profile)
        ? `读者当前档案为「${profile.name}」（${profile.gender === "female" ? "女" : "男"}，${profile.date} ${profile.time.slice(0, 5)}${profile.cityName ? `，${profile.cityName}` : ""}）。注意：本伴读卡片未附带完整实算盘面，切勿编造具体星盘度数或八字排盘结果；请结合上述生辰信息与这段典籍/史事的思想方法，告诉你在看自己的命盘或日常复盘时应重点留意哪些维度，并提示如需精确逐项实算可转入「完整问策」。`
        : "读者尚未填写本人真实生辰档案。请先用通俗方式讲清这段典籍/史事的法则在普通人看自己命盘时可以如何对照应用，并温和提示填写生辰或转入「完整问策」即可结合实盘精解。";
    return `${base}\n当前视角为「结合我的命盘」：${profileLine}`;
  }
  return `${base}\n当前视角为「白话精讲」：请先用 1 句话点明主旨，再分 2–3 个清晰小节拆解核心看点与现代理解方式，兼顾可读性与历史准确度。`;
}

export function buildPerspectiveSwitchPrompt(
  perspective: CompanionPerspectiveId,
  req: DianShiAiCompanionRequest,
): string {
  const subject = req.quote
    ? `「${req.label}」原文：「${req.quote}」`
    : `当前阅读主题「${req.label}」`;
  if (perspective === "literal") {
    return `请切换到「逐句直译」视角，紧贴原文为我逐句白话直译并注解关键术语：${subject}`;
  }
  if (perspective === "history") {
    return `请切换到「史源考据」视角，梳理它的朝代背景、术数流派渊源与关联经典：${subject}`;
  }
  if (perspective === "natal") {
    return `请切换到「结合我的命盘」视角，说明这段内容的方法与思路在对照我自身命盘与日常决策时该如何参考：${subject}`;
  }
  return req.prompt;
}

export const PERSPECTIVE_SWITCH_LABELS: Record<CompanionPerspectiveId, string> = {
  plain: "按「白话精讲」视角重新梳理",
  literal: "按「逐句直译」视角逐字白话直译",
  history: "按「史源考据」视角讲讲背景与流派",
  natal: "结合我当前命盘档案给些参考视角",
};

export function makeCompanionTurnId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildCompanionMessages(
  request: DianShiAiCompanionRequest,
  perspective: CompanionPerspectiveId,
  prevTurns: CompanionTurn[],
  cleanPrompt: string,
  isInitial: boolean,
  profile?: UserProfile | null,
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: buildCompanionSystemPrompt(perspective, profile) },
  ];
  if (!isInitial && prevTurns.length === 0) {
    messages.push({ role: "user", content: request.prompt });
  }
  for (const turn of prevTurns.slice(-6)) {
    messages.push({ role: turn.role, content: turn.content.slice(0, 1800) });
  }
  messages.push({ role: "user", content: cleanPrompt });
  return messages;
}

export function trimBaseTurnsForRetry(turns: CompanionTurn[], isInitial: boolean): CompanionTurn[] {
  if (isInitial) return [];
  const lastTurn = turns[turns.length - 1];
  if (lastTurn?.role === "assistant" && lastTurn.partial) {
    return turns.slice(0, -2);
  }
  if (lastTurn?.role === "user") {
    return turns.slice(0, -1);
  }
  return turns;
}

export function buildCompanionHandoffPrompt(
  request: DianShiAiCompanionRequest,
  turns: CompanionTurn[],
): string {
  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant");
  if (!lastAssistant) return request.prompt;
  return `${request.prompt}\n\n（刚在灵枢伴读中已初步梳理要点：${lastAssistant.content.slice(0, 320)}……请在此基础上帮我做更深入的延伸推演。）`;
}

export function waitAbortable(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      resolve(false);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * 将底层流式异常转译为面向终端用户的清晰中文提示（不泄露内部协议或实现术语）。
 */
export function formatCompanionError(error: unknown, hasPartialText: boolean): CompanionErrorState {
  if (error instanceof AiPreDispatchError) {
    if (error.code === "AI_NOT_CONFIGURED") {
      return {
        kind: "config",
        canRetry: false,
        message: "云端模型服务尚未配置完成。你可以点上方切换为自定义模型，或前往设置检查模型配置。",
      };
    }
    if (error.code === "AI_TRIAL_DISABLED") {
      return {
        kind: "auth",
        canRetry: false,
        message: "当前暂未开放免登录试用，请先登录账号，或在上方切换为你自己的自定义模型。",
      };
    }
    if (error.code === "AI_MODEL_CATALOG_UNAVAILABLE") {
      return {
        kind: "busy",
        canRetry: true,
        message: "云端模型列表暂时同步繁忙（本次未发出且未消耗额度）。你可以稍候重试，或点上方切换其他模型。",
      };
    }
    return {
      kind: "busy",
      canRetry: error.retryable,
      message: "当前请求较多，服务暂时繁忙（本次未发出且未消耗额度）。请稍候重试，或切换其他模型。",
    };
  }
  if (error instanceof AiOutcomeUncertainError) {
    return {
      kind: "network",
      canRetry: true,
      message: hasPartialText
        ? "刚才的连接中途断开了，已为你保留上面已生成的段落。你可以直接重试，或换一个模型继续讲完。"
        : "这次请求暂时没有收到完整回复，可能是当前模型繁忙或网络波动。你可以稍候重试，或点上方切换其他模型。",
    };
  }
  const raw = error instanceof Error ? error.message.trim() : "";
  if (/登录/.test(raw)) {
    return {
      kind: "auth",
      canRetry: false,
      message: "请先登录账号，或在上方切换为你自己的自定义模型后再体验实时伴读。",
    };
  }
  if (/自定义模型|服务地址|密钥|未配置/.test(raw)) {
    return {
      kind: "config",
      canRetry: false,
      message: "当前模型配置尚未完善或已失效。你可以点上方切换到其他可用模型，或前往设置检查模型配置。",
    };
  }
  if (/频繁|额度|限流|429/.test(raw)) {
    return {
      kind: "busy",
      canRetry: true,
      message: "当前请求较忙或可用次数已达上限，请稍后再试，或切换其他可用模型继续伴读。",
    };
  }
  if (/超时|中断|网络|fetch|timeout/i.test(raw)) {
    return {
      kind: "network",
      canRetry: true,
      message: hasPartialText
        ? "网络波动导致回复提前中断，已保留已生成的内容，点下方可继续重试。"
        : "连接暂时不太稳定，未能收到模型回复。你可以重试，或切换到响应更快的模型。",
    };
  }
  return {
    kind: "generic",
    canRetry: true,
    message: raw && !/上游|额度结算|HTTP|fetch|ECONN/i.test(raw)
      ? raw
      : "暂时未能获取灵枢回复，请重试或换一个模型再试试。",
  };
}
