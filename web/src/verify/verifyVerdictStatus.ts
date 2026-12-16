import type { VerifyRunRecord } from "./certMatch";

export const VERDICT_TEXT = Object.freeze({
  holds: "支持",
  refuted: "有反例",
  not_supported: "看不出关系",
  insufficient: "还判不了",
});

export const VERDICT_TONE = Object.freeze({
  holds: "ok",
  refuted: "bad",
  not_supported: "muted",
  insufficient: "warn",
  partial: "muted",
} as const);

export type VerdictTone = (typeof VERDICT_TONE)[keyof typeof VERDICT_TONE];
export type ClaimVerdictKey = "holds" | "refuted" | "not_supported" | "insufficient" | "partial" | "none";
export type ClaimFilterKey = ClaimVerdictKey | "unrefuted";

export interface CastFailureSummary {
  technique: string;
  ok: number;
  failed: number;
  codes: Record<string, number>;
  reason: string;
}

export function verdictLabel(kind: string, verdict: string | undefined): string {
  if (verdict === "holds") return kind === "implication" ? "未见反例" : "显著支持";
  if (verdict === "refuted") return "有反例";
  if (verdict === "not_supported") return "看不出关系";
  if (verdict === "insufficient") return "还判不了";
  return verdict || "尚未验证";
}

const CAST_REASON: Record<string, string> = {
  E_TOOL_NOT_FOUND: "起盘工具未就绪",
  E_TOOL_DISABLED: "起盘工具未启用",
  E_CAST_BACKEND_FAILED: "本机起盘计算未返回结果",
  NO_DATE: "样本缺少出生日期",
};

export function castFailureReason(codes?: Record<string, number> | null): string {
  const keys = Object.keys(codes || {}).sort(
    (x, y) => ((codes?.[y] || 0) - (codes?.[x] || 0)) || (x < y ? -1 : 1),
  );
  if (!keys.length) return "原因不明";
  return CAST_REASON[keys[0]] || `错误码 ${keys[0]}`;
}

export function castFailures(run: VerifyRunRecord | null | undefined): CastFailureSummary[] {
  const cs = run?.cellStats || {};
  return Object.keys(cs)
    .map((technique) => {
      const item = cs[technique] || { ok: 0, failed: 0, truncated: 0, codes: {} };
      const codes = item.codes && typeof item.codes === "object" ? item.codes : {};
      return {
        technique,
        ok: Number(item.ok) || 0,
        failed: Number(item.failed) || 0,
        codes,
        reason: castFailureReason(codes),
      };
    })
    .filter((item) => item.failed > 0);
}

export function castBlocked(run: VerifyRunRecord | null | undefined): boolean {
  return castFailures(run).some((item) => item.ok === 0);
}

export function runIsPartial(run: VerifyRunRecord | null | undefined): boolean {
  return Boolean(
    run && (run.trial === true || run.aborted === true || (run.capped && typeof run.capped === "object")),
  );
}

export function runConclusive(run: VerifyRunRecord | null | undefined): boolean {
  if (!run || !Array.isArray(run.statements) || !run.statements.length) return false;
  if (runIsPartial(run)) return false;
  if (castBlocked(run)) return false;
  return true;
}

export function partialReason(run: VerifyRunRecord | null | undefined): string {
  if (!run) return "";
  if (run.trial) return `试跑：仅抽检前 ${run.cases} 人，用来核对判据写法，不作结论`;
  if (run.aborted) return `中途停止：仅统计停下前算完的 ${run.cases} 人`;
  if (run.capped) {
    return `命题要求 ${run.capped.want === "all" ? "全部符合条件的人" : `${run.capped.want} 人`}，本机单次上限为 ${run.capped.ran} 人`;
  }
  return "";
}

export function claimVerdict(entry: { lastRun?: VerifyRunRecord | null } | null | undefined): ClaimVerdictKey {
  const run = entry?.lastRun;
  const st = run?.statements?.[0];
  if (!st?.verdict) return "none";
  return runConclusive(run) ? (st.verdict as ClaimVerdictKey) : "partial";
}

export function claimVerdictText(entry: { lastRun?: VerifyRunRecord | null } | null | undefined): string {
  const run = entry?.lastRun;
  const st = run?.statements?.[0];
  if (!st?.verdict) return "尚未验证";
  if (!runConclusive(run)) return "未跑完 · 不作结论";
  return verdictLabel(st.kind, st.verdict);
}

export function claimFilterKey(entry: { lastRun?: VerifyRunRecord | null } | null | undefined): ClaimFilterKey {
  const v = claimVerdict(entry);
  if (v !== "holds") return v;
  const st = entry?.lastRun?.statements?.[0];
  return st?.kind === "implication" ? "unrefuted" : "holds";
}
