import { parseLocalDateTimeMs } from "../platform/calendar/dateTimeParse.js";
import type { ArchiveRecord, ArchiveSummary } from "./types";
import legacyArchiveFields from "../../../shared/archives/legacy-fields.json";

/**
 * 事盘「断语与结果」数据模型与预先登记口径（与星阙 v3.16.0 `caseOutcome.js` / `caseOutcomeStatus.js` 同源）。
 *
 * 存储键：序列化 JSON 存于 `record.memos[VERDICT_MEMO_KEY]`，因此无需改动 SQLite / IndexedDB 架构，
 * 并自动随本地数据库、版本历史与备份包完整流转；同时兼容读取导入自星阙 `horosa-local-cases` 的原始字段。
 */
export const VERDICT_MEMO_KEY = legacyArchiveFields.caseVerdictMemoKey;

export type OutcomeStatus = "pending" | "hit" | "partial" | "miss" | "undecidable";
export type OutcomeTone = "warn" | "ok" | "bad" | "muted";

export interface OutcomeStatusMeta {
  value: OutcomeStatus;
  label: string;
  tone: OutcomeTone;
}

export const OUTCOME_STATUS: readonly OutcomeStatusMeta[] = Object.freeze([
  { value: "pending", label: "待回访", tone: "warn" },
  { value: "hit", label: "应验", tone: "ok" },
  { value: "partial", label: "部分应验", tone: "ok" },
  { value: "miss", label: "不应验", tone: "bad" },
  { value: "undecidable", label: "无法判定", tone: "muted" },
]);

export const OUTCOME_LABEL: Readonly<Record<OutcomeStatus, string>> = Object.freeze(
  OUTCOME_STATUS.reduce((acc, item) => ({ ...acc, [item.value]: item.label }), {} as Record<OutcomeStatus, string>),
);

export const ASK_CATEGORIES = Object.freeze([
  "婚恋",
  "求职",
  "求财",
  "学业",
  "疾病",
  "官讼",
  "寻物",
  "出行",
  "家宅",
  "其他",
] as const);

export const JUDGMENT_MAX = 600;
export const OUTCOME_NOTE_MAX = 600;
const HISTORY_MAX = 20;

export interface CaseJudgmentHistoryItem {
  text: string;
  at: string;
}

export interface CaseJudgment {
  text: string;
  at: string;
  revisedAfterOutcome: boolean;
  history: CaseJudgmentHistoryItem[];
}

export interface CaseOutcome {
  status: OutcomeStatus;
  date: string;
  note: string;
  at: string;
  firstAt: string;
}

export interface CaseVerdict {
  askCategory: string;
  judgment: CaseJudgment | null;
  outcome: CaseOutcome;
  castEditedAfterOutcome: boolean;
  copyOf: string;
}

export interface SaveCaseVerdictInput {
  askCategory?: string;
  judgmentText?: string;
  status?: string;
  date?: string;
  note?: string;
  reviseJudgment?: boolean;
}

export interface VerdictSourceRecord {
  recordType?: string;
  recoveredFromId?: string;
  memos?: Record<string, string>;
  chart?: { params?: object };
  legacy?: { raw?: unknown; format?: string };
  askCategory?: unknown;
  judgment?: unknown;
  outcome?: unknown;
  castEditedAfterOutcome?: unknown;
  verdictCopyOf?: unknown;
  divTime?: unknown;
}

function trimMax(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function isOutcomeStatus(value: unknown): value is OutcomeStatus {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(OUTCOME_LABEL, value);
}

function formatLocalNow(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function parseYmd(text: string): { year: number; month: number; day: number } | null {
  const m = /^(-?\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(text.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDays = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
  if (day > maxDays) return null;
  return { year, month, day };
}

/** Proleptic Gregorian Julian Day Number for strict civil date ordering. */
function civilJdnOfDateStr(text: string): number {
  const p = parseYmd(text);
  if (!p) return NaN;
  const a = Math.floor((14 - p.month) / 12);
  const y = p.year + 4800 - a;
  const m = p.month + 12 * a - 3;
  return p.day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function datePartOf(text: string): string {
  const m = /^(-?\d{1,5}-\d{1,2}-\d{1,2})/.exec(String(text || "").trim());
  return m ? m[1] : "";
}

function extractRawVerdict(rec?: VerdictSourceRecord | null): Record<string, unknown> {
  if (!rec || typeof rec !== "object") return {};
  const memoRaw = rec.memos?.[VERDICT_MEMO_KEY];
  if (typeof memoRaw === "string" && memoRaw.trim()) {
    try {
      const parsed = JSON.parse(memoRaw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* fall through to legacy or top-level keys */
    }
  }
  const legacyRaw =
    rec.legacy && "raw" in rec.legacy && rec.legacy.raw && typeof rec.legacy.raw === "object" && !Array.isArray(rec.legacy.raw)
      ? (rec.legacy.raw as Record<string, unknown>)
      : null;
  if (
    legacyRaw &&
    (legacyRaw.askCategory !== undefined ||
      legacyRaw.judgment !== undefined ||
      legacyRaw.outcome !== undefined ||
      legacyRaw.castEditedAfterOutcome !== undefined ||
      legacyRaw.verdictCopyOf !== undefined)
  ) {
    return legacyRaw;
  }
  return rec as Record<string, unknown>;
}

/** 记录上的结果档位（没记过 / 认不出 = 待回访）。 */
export function outcomeStatusOf(rec?: VerdictSourceRecord | null): OutcomeStatus {
  const raw = extractRawVerdict(rec);
  const outcome = raw.outcome && typeof raw.outcome === "object" ? (raw.outcome as Record<string, unknown>) : null;
  const status = outcome?.status;
  return isOutcomeStatus(status) ? status : "pending";
}

/** 规整后的断语与结果（没记过的返回缺省：待回访）。 */
export function caseVerdictOf(rec?: VerdictSourceRecord | null): CaseVerdict {
  const raw = extractRawVerdict(rec);
  const rawCat = String(raw.askCategory ?? "");
  const askCategory = (ASK_CATEGORIES as readonly string[]).includes(rawCat) ? rawCat : "";
  const jr = raw.judgment && typeof raw.judgment === "object" ? (raw.judgment as Record<string, unknown>) : null;
  const jText = jr ? trimMax(jr.text, JUDGMENT_MAX) : "";
  const judgment: CaseJudgment | null = jText
    ? {
        text: jText,
        at: trimMax(jr?.at, 40),
        revisedAfterOutcome: jr?.revisedAfterOutcome === true,
        history: Array.isArray(jr?.history)
          ? jr.history
              .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && (item as Record<string, unknown>).text))
              .slice(-HISTORY_MAX)
              .map((item) => ({
                text: trimMax(item.text, JUDGMENT_MAX),
                at: trimMax(item.at, 40),
              }))
          : [],
      }
    : null;
  const o = raw.outcome && typeof raw.outcome === "object" ? (raw.outcome as Record<string, unknown>) : {};
  const status = isOutcomeStatus(o.status) ? o.status : "pending";
  const at = trimMax(o.at, 40);
  const firstAt = trimMax(o.firstAt, 40) || (status !== "pending" ? at : "");
  return {
    askCategory,
    judgment,
    outcome: {
      status,
      date: trimMax(o.date, 20),
      note: trimMax(o.note, OUTCOME_NOTE_MAX),
      at,
      firstAt,
    },
    castEditedAfterOutcome: raw.castEditedAfterOutcome === true,
    copyOf: (typeof raw.verdictCopyOf === "string" && raw.verdictCopyOf)
      || (typeof raw.copyOf === "string" && raw.copyOf) || rec?.recoveredFromId || "",
  };
}

/** 是否记录过除默认「待回访」之外的断语/类别/结果。 */
export function hasRecordedVerdict(v: CaseVerdict): boolean {
  return Boolean(
    v.askCategory ||
      v.judgment?.text ||
      v.outcome.status !== "pending" ||
      v.outcome.date ||
      v.outcome.note ||
      v.outcome.firstAt,
  );
}

/** 结果回填过（哪怕后来改回待回访）= 断语锁住。 */
export function judgmentLocked(v?: CaseVerdict | null): boolean {
  return Boolean(v && v.outcome && (v.outcome.firstAt || v.outcome.status !== "pending"));
}

/** 应期：写成 年-月-日（含负年份）；空着合法。 */
export function validOutcomeDate(text: unknown): boolean {
  const t = String(text ?? "").trim();
  if (!t) return true;
  return parseYmd(t) !== null;
}

/** 提取事盘的起课公历日期（YYYY-MM-DD）。 */
export function castDateOfRecord(rec?: VerdictSourceRecord | null): string {
  if (!rec) return "";
  const params = rec.chart?.params as Record<string, unknown> | undefined;
  const chartDate = params && typeof params.date === "string" ? params.date : "";
  if (datePartOf(chartDate)) return datePartOf(chartDate);
  if (typeof rec.divTime === "string" && datePartOf(rec.divTime)) return datePartOf(rec.divTime);
  const legacyRaw = rec.legacy && "raw" in rec.legacy && rec.legacy.raw && typeof rec.legacy.raw === "object"
    ? (rec.legacy.raw as Record<string, unknown>)
    : null;
  if (legacyRaw && typeof legacyRaw.divTime === "string" && datePartOf(legacyRaw.divTime)) {
    return datePartOf(legacyRaw.divTime);
  }
  return "";
}

/** 应期早于起课那天：不合理（事情应在问事之后）。 */
export function outcomeDateBeforeCast(rec: VerdictSourceRecord | null | undefined, text: unknown): boolean {
  const t = String(text ?? "").trim();
  if (!t || !validOutcomeDate(t)) return false;
  const castDate = castDateOfRecord(rec);
  if (!castDate) return false;
  const a = civilJdnOfDateStr(t);
  const b = civilJdnOfDateStr(castDate);
  return Number.isFinite(a) && Number.isFinite(b) && a < b;
}

/** 断语记下的那天晚于应期：后见之明，不算先断（同一天不排除）。 */
function judgedAfterEvent(v?: CaseVerdict | null): boolean {
  if (!v?.judgment?.at || !v.outcome?.date || !validOutcomeDate(v.outcome.date)) return false;
  const j = civilJdnOfDateStr(datePartOf(v.judgment.at));
  const e = civilJdnOfDateStr(v.outcome.date);
  return Number.isFinite(j) && Number.isFinite(e) && j > e;
}

/** 先断后验：断语早于第一次回填结果、不晚于应期，且回填后未改断语/起课。 */
export function judgedBeforehand(v?: CaseVerdict | null): boolean {
  if (!v?.judgment?.at || !v.outcome?.firstAt) return false;
  if (v.judgment.revisedAfterOutcome || v.castEditedAfterOutcome || judgedAfterEvent(v)) return false;
  const a = parseLocalDateTimeMs(v.judgment.at);
  const b = parseLocalDateTimeMs(v.outcome.firstAt);
  return Number.isFinite(a) && Number.isFinite(b) && a < b;
}

/** 这一条为什么不计入应验率（计入 = ''）。 */
export function statsExclusionReason(v?: CaseVerdict | null): string {
  if (!v || v.outcome.status === "pending" || v.outcome.status === "undecidable") return "";
  if (v.copyOf) return "是另一条事盘的副本（同一次问事只算一次）";
  if (!v.judgment) return "没写断语";
  if (v.judgment.revisedAfterOutcome) return "回填结果后改过断语";
  if (v.castEditedAfterOutcome) return "回填结果后改过起课";
  if (judgedAfterEvent(v)) return "断语写在应期之后";
  if (!judgedBeforehand(v)) return "断语与结果同时记下（补录）";
  return "";
}

/**
 * 纯函数计算断语与结果更新（供弹窗保存与单元测试共用）。
 * 返回 `nextMemos` 可直接传入 `archiveRepository.updateLocal(id, { memos: nextMemos })`。
 */
export function applyCaseVerdict(
  rec: VerdictSourceRecord,
  input: SaveCaseVerdictInput,
  nowText?: string,
): { ok: true; verdict: CaseVerdict; nextMemos: Record<string, string> } | { ok: false; reason: "date" | "before" } {
  const cur = caseVerdictOf(rec);
  const dateStr = trimMax(input.date, 20);
  if (!validOutcomeDate(dateStr)) return { ok: false, reason: "date" };
  if (outcomeDateBeforeCast(rec, dateStr)) return { ok: false, reason: "before" };
  const now = nowText || formatLocalNow();
  const askCategory = (ASK_CATEGORIES as readonly string[]).includes(String(input.askCategory ?? ""))
    ? String(input.askCategory)
    : "";
  const text = trimMax(input.judgmentText, JUDGMENT_MAX);
  let judgment: CaseJudgment | null = cur.judgment;
  if (!judgmentLocked(cur)) {
    judgment = text
      ? {
          text,
          at: cur.judgment && cur.judgment.text === text ? cur.judgment.at : now,
          revisedAfterOutcome: false,
          history: cur.judgment?.history ? [...cur.judgment.history] : [],
        }
      : null;
  } else if (input.reviseJudgment === true && text && (!cur.judgment || cur.judgment.text !== text)) {
    const history = (
      cur.judgment ? cur.judgment.history.concat([{ text: cur.judgment.text, at: cur.judgment.at }]) : []
    ).slice(-HISTORY_MAX);
    judgment = {
      text,
      at: now,
      revisedAfterOutcome: true,
      history,
    };
  }
  const status: OutcomeStatus = isOutcomeStatus(input.status) ? input.status : "pending";
  const outcome: CaseOutcome = {
    status,
    date: dateStr,
    note: trimMax(input.note, OUTCOME_NOTE_MAX),
    at: status === cur.outcome.status && cur.outcome.at ? cur.outcome.at : status === "pending" ? "" : now,
    firstAt: cur.outcome.firstAt || (status !== "pending" ? now : ""),
  };
  const verdict: CaseVerdict = {
    askCategory,
    judgment,
    outcome,
    castEditedAfterOutcome: cur.castEditedAfterOutcome,
    copyOf: cur.copyOf,
  };
  const nextMemos: Record<string, string> = { ...(rec.memos || {}) };
  nextMemos[VERDICT_MEMO_KEY] = JSON.stringify({
    askCategory: verdict.askCategory,
    judgment: verdict.judgment,
    outcome: verdict.outcome,
    ...(verdict.castEditedAfterOutcome ? { castEditedAfterOutcome: true } : {}),
    ...(verdict.copyOf ? { verdictCopyOf: verdict.copyOf } : {}),
  });
  return { ok: true, verdict, nextMemos };
}

/** 列表筛选：只筛事盘；'pending' = 没记过结果或档位为待回访。 */
export function caseMatchesOutcome(rec: VerdictSourceRecord, want: OutcomeStatus | ""): boolean {
  if (!want) return true;
  if (rec.recordType !== "case") return false;
  return outcomeStatusOf(rec) === want;
}
