/**
 * Strict client contract for the source-verified Grand Etteilla Rust report.
 * No frontend re-shuffle, synthetic reading, or golden fixture runtime fallback.
 */
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";

export const ETTEILLA_SPREADS = [
  { value: "single", label: "单张（核心）" },
  { value: "three", label: "三张" },
  { value: "three_sit", label: "三张情境" },
  { value: "horseshoe", label: "马蹄七张" },
  { value: "celtic", label: "凯尔特十字" },
  { value: "relation", label: "关系牌阵" },
  { value: "first_reversal", label: "首张逆位" },
] as const;

export type EtteillaSpread = (typeof ETTEILLA_SPREADS)[number]["value"];
export type EtteillaReversal = "shuffle" | "fingers3" | "all";
export type EtteillaTiming =
  | "suit_unit" | "major_number" | "major_zodiac" | "decan_full" | "ace_hunt";

export interface EtteillaSettings {
  question: string;
  reversals: boolean;
  reversalGen: EtteillaReversal;
  showBottomCard: boolean;
  showCutCard: boolean;
  majorsOverlay: boolean;
  timingMethod: EtteillaTiming;
  sig: { mode: "none" | "etteilla"; gender?: "male" | "female" };
}

export interface EtteillaRequest {
  deckId: "etteilla";
  spreadType: EtteillaSpread;
  seed: string;
  settings: EtteillaSettings;
  reportOptions: { clarifier: boolean };
}

export interface EtteillaNativeCard {
  id: number;
  sid: string;
  name_cn: string;
  name_en: string;
}
export interface EtteillaNativeDraw {
  cardId: number;
  isReversed: boolean;
  position: { i: number; label: string; meaning?: string };
  card: EtteillaNativeCard;
  crossed?: boolean;
}
export interface EtteillaNativeReport {
  reading: {
    deckId: "etteilla";
    seed: string;
    spreadType: string;
    spreadTitle: string;
    draws: EtteillaNativeDraw[];
  };
  reportPreview: string;
  completeEtteillaReportAvailable: true;
  completeReportAvailable: false;
}

export function makeEtteillaRequest(
  spreadType: EtteillaSpread,
  seed: string,
  settings: EtteillaSettings,
  clarifier: boolean,
): EtteillaRequest {
  return {
    deckId: "etteilla",
    spreadType,
    seed,
    settings,
    reportOptions: { clarifier },
  };
}

/** Reject absent/partial/error results instead of treating arbitrary JSON as a reading. */
export function parseEtteillaNativeReport(
  response: unknown,
  request: EtteillaRequest,
): EtteillaNativeReport {
  const wrapper = response as { ResultCode?: number; Result?: unknown } | null;
  if (!wrapper || wrapper.ResultCode !== 0) {
    throw new Error("原生塔罗引擎返回失败状态");
  }
  const result = wrapper.Result as EtteillaNativeReport | undefined;
  const reading = result?.reading;
  if (
    result?.completeEtteillaReportAvailable !== true ||
    reading?.deckId !== "etteilla" ||
    reading?.seed !== request.seed ||
    reading?.spreadType !== request.spreadType ||
    typeof result.reportPreview !== "string" ||
    result.reportPreview.length === 0 ||
    !Array.isArray(reading.draws) ||
    reading.draws.some((draw) =>
      !Number.isInteger(draw.cardId) ||
      draw.cardId < 0 || draw.cardId >= 78 ||
      !draw.card ||
      !Number.isInteger(draw.card.id) ||
      draw.card.id !== draw.cardId ||
      typeof draw.card.name_cn !== "string" ||
      typeof draw.position?.label !== "string" ||
      typeof draw.isReversed !== "boolean"
    )
  ) {
    throw new Error("原生埃蒂拉完整报告结构无效，已拒绝展示");
  }
  const cardIds = reading.draws.map(draw => draw.cardId);
  if (new Set(cardIds).size !== cardIds.length) {
    throw new Error("原生排盘包含重复牌，已拒绝展示");
  }
  if (reading.draws.length && !result.reportPreview.startsWith("[牌阵综览]")) {
    throw new Error("原生报告缺失牌阵综览段落");
  }
  const expectedLength: Partial<Record<EtteillaSpread, number>> = {
    single: 1,
    three: 3,
    three_sit: 3,
    horseshoe: 7,
    celtic: 10,
    relation: 5,
  };
  if (expectedLength[request.spreadType] !== undefined &&
    reading.draws.length !== expectedLength[request.spreadType]) {
    throw new Error("原生排盘牌位不完整，已拒绝展示");
  }
  if (request.spreadType === "first_reversal" && reading.draws.length > 1) {
    throw new Error("首张逆位牌阵结构无效");
  }
  if (reading.draws.length === 0 && request.spreadType !== "first_reversal") {
    throw new Error("原生排盘未返回牌阵");
  }
  return result;
}

export async function requestNativeEtteillaReport(
  request: EtteillaRequest,
): Promise<EtteillaNativeReport> {
  // Same contract on desktop and web: Tauri command in-process, or the local
  // Rust service /predict/native whitelist in a browser.
  const response = await invokeUniversalBackendRpc<unknown>(
    "tarot/etteilla-full-report",
    request,
  );
  return parseEtteillaNativeReport(response, request);
}

export function createEtteillaTextExport(result: EtteillaNativeReport): string {
  return [
    "玄语 · Grand Etteilla 原生塔罗报告",
    "牌阵：" + result.reading.spreadTitle,
    "种子：" + result.reading.seed,
    "原生牌系：Etteilla 78",
    "",
    result.reportPreview,
    "",
  ].join("\n");
}