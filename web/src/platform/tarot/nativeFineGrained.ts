/**
 * 塔罗细粒度 native 端点适配器（result/README：只消费真实 Rust 引擎）。
 *
 * 服务端 /api/v1/predict/native 与桌面 Tauri `universal_backend_rpc` 已支持
 * 10 个 tarot internal 端点；本适配器只封装前端确实需要、且能真实展示的细分能力：
 *
 * - tarot/card-meaning    单卡释义（system + 13 逆位读法；full-report 只给原始字段）
 * - tarot/verdict         对当前真实 draws 的八法 Yes/No + 四口径精华牌（full-report 只给所选一法）
 * - tarot/timing          同一抽牌的五法计时（full-report 只给所选一法）
 * - tarot/opening-of-key  开钥换计数表重算（full-report 只给当前设置的一张表）
 *
 * 其余 6 个 internal 端点不接：
 * - etteilla/oracle36/oracle52-reading：对应 full-report 已内嵌同一份 reading；
 * - marseille-pairs：full-report reading.pairs 已结构化返回同一份对读；
 * - reading-core：full-report 已产出 draws/summary/ook/pairs；本适配器改用
 *   card-meaning/verdict/timing 三个细分端点，避免为同一批牌重复洗牌重算；
 * - spread-draw：只返回位置与 cardId、不含牌对象，无法独立展示牌义，且与主链 draws 重复。
 *
 * 双通道：
 * - Tauri：进程内 `universal_backend_rpc(endpoint, params)`；
 * - 浏览器：直接 POST 同源 /api/v1/predict/native（不经过 tauriBridge 的旧白名单，
 *   否则 internal 端点会被 fail-closed 拦下）。
 *
 * 失败语义：HTTP 非 2xx、ResultCode !== 0、缺 Result、返回结构不符 → 一律抛错；
 * 调用方必须显示「未取数」，绝不回退到本地示例或前端代算。
 */
import { invokeUniversalBackendRpc, isTauri } from "../tauriBridge";
import { apiFetch } from "../apiTransport";

export interface TarotNativeEnvelope {
  ResultCode?: number;
  Result?: unknown;
  code?: string;
  message?: string;
  error?: string;
}

/** 可用细分牌义/判定的 CORE78 牌组（Rust source_card id 0..78 与抽牌 cardId 同池）。 */
const CORE78_DECKS = new Set(["rws", "tdm", "thoth", "golden_dawn", "bota"]);
/** tarot/timing 的引擎白名单（不含 BOTA / 历史牌组）。 */
const TIMING_DECKS = new Set(["rws", "tdm", "thoth", "golden_dawn"]);
/** Opening of the Key 只在原版 Golden Dawn / Thoth 两支牌组可用。 */
const OPENING_DECKS = new Set(["golden_dawn", "thoth"]);

export function supportsCore78FineGrained(deckId: string): boolean {
  return CORE78_DECKS.has(deckId);
}
export function supportsTimingFineGrained(deckId: string): boolean {
  return TIMING_DECKS.has(deckId);
}
export function supportsOpeningOfKeyFineGrained(deckId: string): boolean {
  return OPENING_DECKS.has(deckId);
}

function errorText(value: unknown): string {
  if (value instanceof Error) return value.message;
  return String(value);
}

async function requestTarotNative(endpoint: string, params: Record<string, unknown>): Promise<unknown> {
  if (isTauri()) {
    return await invokeUniversalBackendRpc<unknown>(endpoint, params);
  }
  let response: Response;
  try {
    response = await apiFetch("/predict/native", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint, params }),
    });
  } catch (reason) {
    console.error(`[Tarot] ${endpoint} 本地服务不可达:`, reason);
    throw new Error("塔罗排盘服务暂未响应，请稍后重试");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const record = data && typeof data === "object" ? data as Record<string, unknown> : null;
    const detail = typeof record?.message === "string" && record.message
      ? record.message
      : typeof record?.code === "string" && record.code ? record.code : "";
    console.error(`[Tarot] ${endpoint} 请求失败（HTTP ${response.status}）:`, detail);
    throw new Error(detail ? `塔罗排盘暂未完成：${detail}` : "塔罗排盘暂未完成，请稍后重试");
  }
  return data;
}

function unwrapResult<T>(payload: unknown, endpoint: string): T {
  const envelope = payload as TarotNativeEnvelope | null;
  if (!envelope || typeof envelope !== "object") {
    console.error(`[Tarot] ${endpoint} 未返回 JSON 对象`);
    throw new Error("塔罗排盘暂未完成，请稍后重试");
  }
  if (envelope.ResultCode !== 0) {
    const detail = envelope.message || envelope.error || envelope.code || "";
    console.error(`[Tarot] ${endpoint} 返回错误（ResultCode=${String(envelope.ResultCode)}）:`, detail);
    throw new Error(detail ? `塔罗排盘暂未完成：${detail}` : "塔罗排盘暂未完成，请稍后重试");
  }
  if (envelope.Result === undefined || envelope.Result === null) {
    console.error(`[Tarot] ${endpoint} 缺少 Result`);
    throw new Error("塔罗排盘返回结果不完整，请稍后重试");
  }
  return envelope.Result as T;
}

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/* ------------------------------------------------------------------ */
/* tarot/card-meaning                                                  */
/* ------------------------------------------------------------------ */

export interface TarotCardMeaningRequest {
  cardId: number;
  system?: string;
  reversalMode?: string;
  reversed?: boolean;
}

export interface TarotCardMeaning {
  cardId: number;
  system: string;
  reversalMode: string;
  reversed: boolean;
  meaning: string;
  card: Record<string, unknown>;
  source: string;
}

export async function fetchTarotCardMeaning(
  request: TarotCardMeaningRequest,
): Promise<TarotCardMeaning> {
  if (!positiveInteger(request.cardId) || request.cardId > 78) {
    throw new Error("牌面编号无效，请重新选牌");
  }
  const result = unwrapResult<Partial<TarotCardMeaning>>(
    await requestTarotNative("tarot/card-meaning", {
      cardId: request.cardId,
      system: request.system,
      reversalMode: request.reversalMode,
      reversed: request.reversed === true,
    }),
    "tarot/card-meaning",
  );
  if (result?.cardId !== request.cardId || typeof result.meaning !== "string") {
    console.error("[Tarot] card-meaning 返回结构不可用:", result);
    throw new Error("塔罗牌义暂未生成，请稍后重试");
  }
  return result as TarotCardMeaning;
}

/* ------------------------------------------------------------------ */
/* tarot/verdict                                                       */
/* ------------------------------------------------------------------ */

export interface TarotVerdictDraw {
  cardId: number;
  isReversed: boolean;
  position?: Record<string, unknown>;
}

export interface TarotYesNoRow {
  mode: string;
  result: { verdict: string; score: number; mode: string; note?: string | null };
}

export interface TarotQuintRow {
  mode: string;
  includeCourts: boolean;
  cardId: number | null;
}

export interface TarotTheosophicalSlot {
  cardId: number;
  card?: Record<string, unknown>;
}

export interface TarotVerdictBundle {
  yesNo: TarotYesNoRow[];
  quint: TarotQuintRow[];
  theosophical: Record<string, TarotTheosophicalSlot | null> | null;
}

export async function fetchTarotVerdict(draws: TarotVerdictDraw[]): Promise<TarotVerdictBundle> {
  if (!Array.isArray(draws) || draws.length === 0) {
    throw new Error("请先抽取塔罗牌后再进行定局判断");
  }
  for (const draw of draws) {
    if (!positiveInteger(draw?.cardId) || draw.cardId > 78) {
      throw new Error("抽牌数据异常，请重新抽牌");
    }
  }
  // Rust verdict 引擎只读取 cardId / isReversed / position.anchor；不额外传牌对象。
  const payload = draws.map((draw) => ({
    cardId: draw.cardId,
    isReversed: draw.isReversed === true,
    ...(draw.position ? { position: draw.position } : {}),
  }));
  const result = unwrapResult<Partial<TarotVerdictBundle>>(
    await requestTarotNative("tarot/verdict", { draws: payload }),
    "tarot/verdict",
  );
  if (!Array.isArray(result?.yesNo) || !Array.isArray(result.quint)) {
    console.error("[Tarot] verdict 返回结构不可用（缺 yesNo/quint）");
    throw new Error("塔罗定局结果暂未生成，请稍后重试");
  }
  for (const row of result.yesNo) {
    if (!row || typeof row.mode !== "string" || typeof row.result?.verdict !== "string") {
      console.error("[Tarot] verdict 返回结构不可用（yesNo 行不合法）");
      throw new Error("塔罗定局结果暂未生成，请稍后重试");
    }
  }
  for (const row of result.quint) {
    if (!row || typeof row.mode !== "string" || typeof row.includeCourts !== "boolean") {
      console.error("[Tarot] verdict 返回结构不可用（quint 行不合法）");
      throw new Error("塔罗定局结果暂未生成，请稍后重试");
    }
    if (row.cardId !== null && !positiveInteger(row.cardId)) {
      console.error("[Tarot] verdict 返回结构不可用（quint cardId 不合法）");
      throw new Error("塔罗定局结果暂未生成，请稍后重试");
    }
  }
  if (result.yesNo.length !== 8 || result.quint.length !== 4) {
    console.error("[Tarot] verdict 返回结构不可用（应含八法 + 四口径精华牌）");
    throw new Error("塔罗定局结果暂未生成，请稍后重试");
  }
  return result as TarotVerdictBundle;
}

/* ------------------------------------------------------------------ */
/* tarot/timing                                                        */
/* ------------------------------------------------------------------ */

export interface TarotTimingRequest {
  seed: string;
  deckId: string;
  spreadType: string;
  settings: Record<string, unknown>;
}

export interface TarotTimingResult {
  seed: string;
  deckId: string;
  spreadType: string;
  lines: string[];
  method: string;
  fullReadingAvailable: boolean;
}

export async function fetchTarotTiming(request: TarotTimingRequest): Promise<TarotTimingResult> {
  if (typeof request.seed !== "string" || !request.seed) {
    throw new Error("请先完成抽牌后再进行应期计时");
  }
  if (!supportsTimingFineGrained(request.deckId)) {
    throw new Error("当前牌组暂不支持应期计时");
  }
  const result = unwrapResult<Partial<TarotTimingResult>>(
    await requestTarotNative("tarot/timing", {
      seed: request.seed,
      deckId: request.deckId,
      spreadType: request.spreadType,
      settings: request.settings,
    }),
    "tarot/timing",
  );
  if (!Array.isArray(result?.lines) || typeof result.method !== "string"
    || result.seed !== request.seed || result.deckId !== request.deckId
    || result.spreadType !== request.spreadType) {
    console.error("[Tarot] timing 返回结构不可用（种子/牌组/牌阵或 lines 不符）");
    throw new Error("塔罗应期计时暂未生成，请稍后重试");
  }
  if (typeof request.settings.timingMethod === "string"
    && result.method !== request.settings.timingMethod) {
    console.error("[Tarot] timing 返回的计时法与请求不符");
    throw new Error("塔罗应期计时与所选方式不一致，请重试");
  }
  return result as TarotTimingResult;
}

/* ------------------------------------------------------------------ */
/* tarot/opening-of-key                                                */
/* ------------------------------------------------------------------ */

export interface TarotOpeningRequest {
  deckId: string;
  seed: string;
  sigId: number | null;
  table?: "standard" | "sephira";
  includeBlank?: boolean;
}

export interface TarotOpeningCardLink {
  card: Record<string, unknown>;
  isReversed: boolean;
}

export interface TarotOpeningOperation {
  op: number;
  name: string;
  pileLabel: string;
  pileIndex: number;
  pileSize: number;
  chain: TarotOpeningCardLink[];
  pairs: Array<{
    a: Record<string, unknown>;
    b: Record<string, unknown> | null;
    aRev: boolean;
    bRev: boolean;
    strength: unknown;
    notes: string;
    center?: boolean;
  }>;
}

export interface TarotOpeningResult {
  sigId: number;
  operations: TarotOpeningOperation[];
  op5: { op: number; name: string; summary: string };
}

export interface TarotOpeningSourceError {
  error: string;
}

export async function fetchTarotOpeningOfKey(
  request: TarotOpeningRequest,
): Promise<TarotOpeningResult | TarotOpeningSourceError> {
  if (!supportsOpeningOfKeyFineGrained(request.deckId)) {
    throw new Error("当前牌组暂不支持开钥推演");
  }
  if (typeof request.seed !== "string" || !request.seed) {
    throw new Error("请先完成抽牌后再进行开钥推演");
  }
  const result = unwrapResult<TarotOpeningResult | TarotOpeningSourceError>(
    await requestTarotNative("tarot/opening-of-key", {
      deckId: request.deckId,
      seed: request.seed,
      sigId: request.sigId,
      table: request.table ?? "standard",
      includeBlank: request.includeBlank === true,
    }),
    "tarot/opening-of-key",
  );
  if (!result || typeof result !== "object") {
    console.error("[Tarot] opening-of-key 返回结构不可用");
    throw new Error("塔罗开钥结果暂未生成，请稍后重试");
  }
  if ("error" in result) {
    if (typeof result.error !== "string" || !result.error) {
      console.error("[Tarot] opening-of-key 返回结构不可用（error 为空）");
      throw new Error("塔罗开钥结果暂未生成，请稍后重试");
    }
    // 原版对「未选指示牌 / 牌组不含指示牌」返回合法 error 对象，不是传输失败。
    return result;
  }
  if (!Array.isArray(result.operations) || !result.op5 || typeof result.op5.summary !== "string") {
    console.error("[Tarot] opening-of-key 返回结构不可用（缺 operations/op5）");
    throw new Error("塔罗开钥结果暂未生成，请稍后重试");
  }
  if (request.sigId !== null && result.sigId !== request.sigId) {
    console.error("[Tarot] opening-of-key 返回的指示牌与请求不符");
    throw new Error("塔罗开钥指示牌与当前选择不一致，请重试");
  }
  return result;
}
