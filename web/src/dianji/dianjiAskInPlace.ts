/**
 * Single non-streaming in-place Ask AI helper for Dianji study notes.
 * Routes through `xuanyu`'s `utility` model slot (falling back to active
 * `server`/`custom` model), supporting dual `server` + `custom` modes,
 * session-memory `ANSWERS` cache + `ASK_NONCE`, and verbatim `「」` quote audit.
 * Pure TypeScript, zero React.
 */
import { applicationApiBase, getSession } from "../api";
import {
  getStoredAiMode,
  loadCustomApiProfiles,
  resolveCustomApiSelection,
  resolveDefaultAiMode,
  type CustomApiConfig,
} from "../aiModelService";
import { readModelRouting, type ModelRoute } from "../ai/modelRouting";
import { streamAiText } from "../ai/piTextCompletion";
import { inPlaceAnswerParas, inPlaceQuoteChecks, type DianjiInPlaceQuoteCheck } from "./dianjiQuoteCheck";

export { inPlaceAnswerParas, inPlaceQuoteChecks };

export interface DianjiAskQuestionSpec {
  key: "explain" | "chart" | "compare" | "claim";
  label: string;
  text: (quote: string) => string;
}

export const DIANJI_ASK_EVENT = "xuanyu:dianji-ask";

export const DIANJI_ASK_QUESTIONS: readonly DianjiAskQuestionSpec[] = Object.freeze([
  { key: "explain", label: "这句怎么理解", text: (q) => `请解释这段原文的意思与术语：${q}` },
  { key: "chart", label: "套到当前命盘", text: (q) => `这段原文的说法套到当前挂载的命盘上，成立吗？请逐条对照盘面说明：${q}` },
  { key: "compare", label: "各书怎么说", text: (q) => `古籍里还有哪些地方讲到这一点？请列一张证据表（出处 | 原文 | 立场：支持 / 附条件 / 反对），原文照抄并标编号：${q}` },
  { key: "claim", label: "转成可验证的命题", text: (q) => `把这段原文的断语改写成可以在一批命例上检验的命题：写清「如果 … 那么 …」的判据各看哪个技法的哪一段、结果看什么资料；并说明哪些部分没法机械判定：${q}` },
]);

export const DIANJI_INPLACE_KEYS = ["explain", "claim"] as const;
export type DianjiInPlaceKey = (typeof DIANJI_INPLACE_KEYS)[number] | "free";

const isInPlaceSpec = (item: DianjiAskQuestionSpec) => (DIANJI_INPLACE_KEYS as readonly string[]).includes(item.key);
export const DIANJI_INPLACE_QUESTIONS: readonly DianjiAskQuestionSpec[] = Object.freeze(DIANJI_ASK_QUESTIONS.filter(isInPlaceSpec));
export const DIANJI_ELSEWHERE_QUESTIONS: readonly DianjiAskQuestionSpec[] = Object.freeze(DIANJI_ASK_QUESTIONS.filter((item) => !isInPlaceSpec(item)));

export const DIANJI_INPLACE_FREE_MAX = 500;
export const DIANJI_INPLACE_TIMEOUT_MS = 90_000;
export const DIANJI_INPLACE_OLLAMA_TIMEOUT_MS = 180_000;

export const DIANJI_INPLACE_SYSTEM = [
  "你在帮读者读一部中文古籍。只依据下面给出的这段原文作答，不引别的书，不编出处。",
  "「」只用来照抄原文：一字不改（中间可以用「…」省略）；你自己的改写、命题、术语、强调一律用“”，不要用「」或『』。原文没说到的就直说原文没说。",
  "用简体中文，分段写，不超过 400 字；不用 Markdown 记号（不写 **、#、- 之类）。",
].join("\n");

let pendingDianjiAsk: { prompt: string } | null = null;
export function takePendingDianjiAsk(): { prompt: string } | null {
  const next = pendingDianjiAsk;
  pendingDianjiAsk = null;
  return next;
}
export function requestDianjiAsk(prompt: string, navigate?: ((page: string) => void) | null): void {
  pendingDianjiAsk = { prompt: `${prompt || ""}` };
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DIANJI_ASK_EVENT, { detail: pendingDianjiAsk }));
  } catch { /* non-browser */ }
  if (typeof navigate === "function") navigate("aianalysis");
}

// ── Session-memory ANSWERS cache & ASK_NONCE ──

export interface DianjiInPlaceResult {
  ok: boolean;
  answer: string;
  model: string;
  mode?: "server" | "custom";
  slot?: "utility" | "active";
  error: string | null;
  timeoutMs?: number;
  checks: DianjiInPlaceQuoteCheck[];
}

export interface DianjiCachedAnswerEntry {
  free: string;
  res: DianjiInPlaceResult;
}

const ANSWERS = new Map<string, DianjiCachedAnswerEntry>();
let ASK_NONCE = 0;

export const inPlaceAnswerKey = (noteId: string, qkey: string): string => `${noteId}|${qkey}`;
export function nextAskNonce(): number { ASK_NONCE += 1; return ASK_NONCE; }
export const getCachedInPlaceAnswer = (noteId: string, qkey: string): DianjiCachedAnswerEntry | undefined => ANSWERS.get(inPlaceAnswerKey(noteId, qkey));
export function setCachedInPlaceAnswer(noteId: string, qkey: string, entry: DianjiCachedAnswerEntry): void {
  ANSWERS.set(inPlaceAnswerKey(noteId, qkey), entry);
}
export function __resetNoteStudyAnswers(): void { ANSWERS.clear(); ASK_NONCE = 0; }

// ── Prompt assembly & timeout rules ──

export function inPlaceTimeoutMs(config?: Pick<CustomApiConfig, "providerPreset" | "requestTimeoutMs"> | null): number {
  const own = Number(config?.requestTimeoutMs || 0);
  if (own > 0) return Math.min(Math.max(own, 1000), 600_000);
  return config?.providerPreset === "ollama" ? DIANJI_INPLACE_OLLAMA_TIMEOUT_MS : DIANJI_INPLACE_TIMEOUT_MS;
}

export function inPlaceQuestion(key: string, exact: string, free?: string): string {
  const spec = DIANJI_INPLACE_QUESTIONS.find((x) => x.key === key);
  const quote = `「${`${exact || ""}`.trim()}」`;
  if (spec) return spec.text("\u0000").replace(/「([^「」]*)」/g, "“$1”").replace("\u0000", quote);
  const t = `${free || ""}`.trim().slice(0, DIANJI_INPLACE_FREE_MAX);
  return t ? `关于${quote}：${t}` : "";
}

export function inPlaceUserText(input: {
  title?: string;
  chapterTitle?: string;
  paraNo?: number;
  label?: string;
  paragraph?: string;
  exact?: string;
  question: string;
}): string {
  const at = input.label || (input.paraNo ? `第 ${input.paraNo} 段` : "");
  const where = `《${input.title || ""}》${input.chapterTitle ? ` ${input.chapterTitle}` : ""}${at ? ` ${at}` : ""}`;
  return `原文（${where}）：\n${`${input.paragraph || ""}`.trim()}\n\n读者选的是：「${`${input.exact || ""}`.trim()}」\n\n${input.question}`;
}

// ── Dual-mode (server + custom) model resolution preferring `utility` slot ──

export interface ResolvedInPlaceModel {
  mode: "server" | "custom";
  model: string;
  slot: "utility" | "active";
  timeoutMs: number;
  serverModel?: string;
  customConfig?: CustomApiConfig;
  providerId?: string;
  routeOverride?: ModelRoute;
}

function readStoredServerModel(userId: string): string {
  try {
    if (typeof window === "undefined" || !window.localStorage) return "";
    return window.localStorage.getItem(`xuanyu.ai.server-model.v1:${applicationApiBase}:${userId}`)?.trim() || "";
  } catch {
    return "";
  }
}

export function resolveInPlaceModel(options: { serverModel?: string } = {}): ResolvedInPlaceModel | null {
  const session = getSession();
  const preferredMode = getStoredAiMode(resolveDefaultAiMode(Boolean(session)));
  const routing = readModelRouting();
  const utilityRoute: ModelRoute = routing.valid ? routing.state.routes.utility || {} : {};
  const providers = loadCustomApiProfiles();
  const customSelected = providers.valid ? resolveCustomApiSelection(providers.state) : null;

  const buildCustom = (): ResolvedInPlaceModel | null => {
    if (!customSelected?.endpoint.trim()) return null;
    const utilityModel = utilityRoute.model?.trim() || customSelected.utility?.model?.trim() || "";
    const effectiveModel = utilityModel || customSelected.model.trim();
    if (!effectiveModel) return null;
    return {
      mode: "custom",
      model: effectiveModel,
      slot: utilityModel ? "utility" : "active",
      timeoutMs: inPlaceTimeoutMs(customSelected),
      customConfig: customSelected,
      providerId: providers.state.selection?.legacyFinal ? undefined : providers.state.selection?.providerId,
      routeOverride: utilityRoute,
    };
  };

  const buildServer = (): ResolvedInPlaceModel | null => {
    if (!session) return null;
    const serverModel = options.serverModel?.trim() || readStoredServerModel(session.user.id) || undefined;
    return { mode: "server", model: serverModel || "云端模型", slot: "active", timeoutMs: DIANJI_INPLACE_TIMEOUT_MS, serverModel };
  };

  return preferredMode === "custom" ? buildCustom() ?? buildServer() : buildServer() ?? buildCustom();
}

export interface AskInPlaceInput {
  title?: string;
  chapterTitle?: string;
  paraNo?: number;
  label?: string;
  paragraph: string;
  exact: string;
  question: string;
  para?: number;
  texts?: readonly string[];
  fold?: ((s: string) => string) | null;
  signal?: AbortSignal;
  serverModel?: string;
  noteId?: string;
  qkey?: string;
  free?: string;
  forceRefresh?: boolean;
}

export interface AskInPlaceDeps {
  resolve?: () => ResolvedInPlaceModel | null | Promise<ResolvedInPlaceModel | null>;
  complete?: (req: { resolved: ResolvedInPlaceModel; system: string; user: string; signal: AbortSignal }) => Promise<string>;
}

async function defaultComplete(req: { resolved: ResolvedInPlaceModel; system: string; user: string; signal: AbortSignal }): Promise<string> {
  const { resolved, system, user, signal } = req;
  return streamAiText({
    mode: resolved.mode,
    serverModel: resolved.serverModel,
    customConfig: resolved.mode === "custom" ? resolved.customConfig : undefined,
    providerId: resolved.providerId,
    task: "utility",
    routeOverride: resolved.mode === "custom" ? resolved.routeOverride : undefined,
    signal,
    onChunk: () => {},
    sampling: { temperature: resolved.routeOverride?.temperature ?? null, topP: null, thinkingLevel: resolved.routeOverride?.thinkingLevel ?? "default" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
}

export async function askInPlace(input: AskInPlaceInput, deps: AskInPlaceDeps = {}): Promise<DianjiInPlaceResult> {
  if (!input.question?.trim()) return { ok: false, answer: "", model: "", error: "no_question", checks: [] };
  if (!input.forceRefresh && input.noteId && input.qkey && input.qkey !== "free") {
    const cached = getCachedInPlaceAnswer(input.noteId, input.qkey);
    if (cached?.res?.ok) return cached.res;
  }

  const resolve = deps.resolve ?? (() => resolveInPlaceModel({ serverModel: input.serverModel }));
  const complete = deps.complete ?? defaultComplete;
  let resolved: ResolvedInPlaceModel | null = null;
  try { resolved = await resolve(); } catch { resolved = null; }
  if (!resolved) return { ok: false, answer: "", model: "", error: "no_model", checks: [] };

  const base = { model: resolved.model, mode: resolved.mode, slot: resolved.slot };
  if (input.signal?.aborted) return { ok: false, answer: "", ...base, error: "aborted", checks: [] };

  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  input.signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, resolved.timeoutMs);

  let raw = "";
  try {
    raw = await complete({ resolved, system: DIANJI_INPLACE_SYSTEM, user: inPlaceUserText(input), signal: controller.signal });
  } catch (err) {
    if (timedOut) return { ok: false, answer: "", ...base, error: "timeout", timeoutMs: resolved.timeoutMs, checks: [] };
    if (input.signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      return { ok: false, answer: "", ...base, error: "aborted", checks: [] };
    }
    const msg = err instanceof Error ? err.message : `${err || "error"}`;
    return { ok: false, answer: "", ...base, error: /abort/i.test(msg) ? "timeout" : msg, timeoutMs: resolved.timeoutMs, checks: [] };
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onAbort);
  }

  const answer = `${raw || ""}`.trim();
  if (!answer) return { ok: false, answer: "", ...base, error: "empty", timeoutMs: resolved.timeoutMs, checks: [] };

  const res: DianjiInPlaceResult = {
    ok: true,
    answer,
    ...base,
    error: null,
    checks: inPlaceQuoteChecks(answer, { paragraph: input.paragraph, para: input.para ?? -1, texts: input.texts, fold: input.fold }),
  };
  if (input.noteId && input.qkey) setCachedInPlaceAnswer(input.noteId, input.qkey, { free: input.free || "", res });
  return res;
}

export function inPlaceErrorText(code: string | null | undefined, timeoutMs?: number): string {
  if (code === "no_model") return "还没有可用的模型：请先登录使用云端模型，或到「AI 分析」设置中配置自定义模型";
  if (code === "empty") return "模型没有返回内容，可以再问一次";
  if (code === "aborted") return "已取消";
  if (code === "timeout" || /abort/i.test(`${code || ""}`)) {
    const secs = Math.round((Number(timeoutMs) || DIANJI_INPLACE_TIMEOUT_MS) / 1000);
    return `等了 ${secs} 秒模型还没回复：可以再问一次，或换一个更快的辅助模型`;
  }
  if (code === "gone") return "这一卷已经不在书里了，没法带原文去问";
  if (code === "chapter") return "没取到那一卷的正文，请稍后再问一次";
  if (code === "lost") return "原处找不到这段原文了，没法只带这一段去问";
  return `没问成：${`${code || ""}`.slice(0, 160) || "网络或模型出错"}`;
}
