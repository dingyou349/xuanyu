import type { StatementHint, StatementResult } from "./verifyKernel";
import {
  CASE_FIELDS,
  COND_NAME,
  EXCLUDED_NAME,
  RESULT_NAME,
  claimStatements,
  eventTypeLabel,
  excludedKeys,
  sentenceNames,
  techniqueLabelOf,
  type VerifyCasesSpec,
  type VerifyClaimSpec,
  type VerifyPredicateExpr,
  type VerifyPredicateSpec,
  type VerifyStatementSpec,
  type VerifyTechniqueOption,
} from "./claimDraft";

export type PredicateKind = "technique" | "event" | "field" | "category" | "other" | "none";

export interface PredicatePhrase {
  text: string;
  empty: boolean;
  complex?: boolean;
}

export interface StatementPhrasePair {
  cond: string;
  result: string;
}

export function predKind(spec: VerifyPredicateSpec | null | undefined): PredicateKind {
  if (!spec || typeof spec !== "object") return "none";
  if (spec.technique !== undefined) return "technique";
  if (spec.event || (spec.field !== undefined && `${spec.field}`.startsWith("事件·"))) return "event";
  if (spec.category !== undefined) return "category";
  if (spec.field !== undefined) return "field";
  return "other";
}

export function wordsOf(spec: VerifyPredicateSpec | null | undefined): string[] {
  if (!spec) return [];
  const raw = Array.isArray(spec.contains) ? spec.contains : spec.contains ? [spec.contains] : [];
  return raw.map((w) => `${w || ""}`.trim()).filter(Boolean);
}

export const reEsc = (x: string): string => `${x}`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function wordsToRegex(text: string, wholeTag = false): string {
  const ws = `${text || ""}`
    .split(/[\s,，、|]+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (!ws.length) return "";
  const alt = ws.map(reEsc).join("|");
  return wholeTag ? `(^|、)(${alt})(、|$)` : alt;
}

export function wordsOfRegex(re: string | undefined): string {
  const cleaned = `${re || ""}`
    .replace(/^\(\^\|、\)\(/, "")
    .replace(/\)\(、\|\$\)$/, "");
  return cleaned ? cleaned.split("|").map((w) => w.replace(/\\(.)/g, "$1")).join(" ") : "";
}

function techName(key: string, techOptions?: readonly VerifyTechniqueOption[]): string {
  const hit = techOptions?.find((opt) => opt.value === key);
  return hit ? hit.label : techniqueLabelOf(key);
}

const joinWords = (ws: readonly string[]) => `「${ws.join("」「")}」`;
const orWords = (text: string) => `「${text.split(" ").filter(Boolean).join("」或「")}」`;

/** Renders any predicate spec into a concise, natural Chinese phrase. */
export function predPhrase(
  spec: VerifyPredicateSpec | null | undefined,
  techOptions?: readonly VerifyTechniqueOption[],
): PredicatePhrase {
  const kind = predKind(spec);
  if (kind === "technique" && spec) {
    const words = wordsOf(spec);
    const tail = words.length
      ? ` · 含${joinWords(words)}`
      : spec.regex
        ? ` · 匹配「${spec.regex}」`
        : spec.number
          ? " · 数值比较"
          : "";
    return {
      text: `${techName(String(spec.technique || ""), techOptions)}${spec.section ? ` · 「${spec.section}」段` : ""}${tail}`,
      empty: !words.length && !spec.regex && !spec.number,
    };
  }
  if (kind === "event" && spec) {
    if (spec.field !== undefined) {
      const label = `${spec.field}`.slice("事件·".length);
      return { text: label ? `人生事件里有「${label}」` : "", empty: !label };
    }
    const ty = `${spec.event?.type || ""}`.trim();
    return { text: ty ? `生平有「${eventTypeLabel(ty)}」` : "", empty: !ty };
  }
  if (kind === "category" && spec) {
    const cat = `${spec.category || ""}`.trim();
    return { text: cat ? `分类含「${cat}」` : "", empty: !cat };
  }
  if (kind === "field" && spec) {
    const f = CASE_FIELDS.find((item) => item.value === spec.field);
    const fLabel = f ? f.label : `${spec.field || ""}`;
    const fOp = f ? f.op : "是";
    if (spec.field === "summary") {
      const w = wordsOfRegex(spec.regex);
      return { text: w ? `简介里含${orWords(w)}` : "", empty: !w.trim() };
    }
    const val = spec.eq !== undefined ? `${spec.eq}` : `${spec.regex || ""}`;
    const mapped = f?.options?.find((o) => o.value === val)?.label || val;
    if (spec.gte !== undefined || spec.lte !== undefined) {
      const bounds = [spec.gte !== undefined ? `≥ ${spec.gte}` : "", spec.lte !== undefined ? `≤ ${spec.lte}` : ""]
        .filter(Boolean)
        .join(" 且 ");
      return { text: `${fLabel} ${bounds}`, empty: false };
    }
    return { text: `${fLabel}${fOp || "是"}「${mapped}」`, empty: !val.trim() };
  }
  if (kind === "none") return { text: "", empty: true };
  return { text: "复杂判据（在高级 JSON 中查看）", empty: false, complex: true };
}

export function statementPhrases(
  claim: VerifyClaimSpec | null | undefined,
  st: VerifyStatementSpec | null | undefined,
  techOptions?: readonly VerifyTechniqueOption[],
): StatementPhrasePair {
  const defs: Record<string, VerifyPredicateSpec> = claim?.define || {};
  const { cond, result } = sentenceNames(st);
  const one = (name: VerifyPredicateExpr | null | undefined, fallback: string) => {
    if (name === null || name === undefined) return "";
    const spec = typeof name === "string" ? defs[name] : name;
    const ph = spec ? predPhrase(spec, techOptions) : { text: "", empty: true };
    return ph.empty || ph.complex ? (typeof name === "string" ? `「${name}」` : fallback) : ph.text;
  };
  return { cond: one(cond, COND_NAME), result: one(result, RESULT_NAME) };
}

export function claimPhrases(
  claim: VerifyClaimSpec | null | undefined,
  techOptions?: readonly VerifyTechniqueOption[],
): Record<string, StatementPhrasePair> {
  const out: Record<string, StatementPhrasePair> = {};
  claimStatements(claim).forEach((st, idx) => {
    out[st.id || `s${idx + 1}`] = statementPhrases(claim, st, techOptions);
  });
  return out;
}

export function autoClaimTitle(
  claim: VerifyClaimSpec | null | undefined,
  techOptions?: readonly VerifyTechniqueOption[],
): string {
  const st = claimStatements(claim)[0];
  if (!st) return "";
  const defs: Record<string, VerifyPredicateSpec> = claim?.define || {};
  const { cond, result } = sentenceNames(st);
  const ph = (name: unknown): PredicatePhrase =>
    typeof name === "string" && defs[name] ? predPhrase(defs[name], techOptions) : { text: "", empty: true };
  const a = ph(cond);
  const b = ph(result);
  if (st.kind === "rate" && !cond) {
    return b.empty || b.complex ? "" : `${b.text} 占几成`.slice(0, 80);
  }
  if (a.empty || b.empty || a.complex || b.complex) return "";
  return `${a.text} → ${b.text}`.slice(0, 80);
}

const KIND_NAME: Record<string, string> = {
  association: "比较两组",
  implication: "是否全都",
  rate: "占几成",
};
const ALPHA_NAME: Record<string, string> = {
  "0.05": "宽",
  "0.01": "标准",
  "0.001": "严",
};

export function claimChangesText(
  prev: VerifyClaimSpec | null | undefined,
  next: VerifyClaimSpec | null | undefined,
  techOptions?: readonly VerifyTechniqueOption[],
): string[] {
  if (!prev || !next) return [];
  const a: VerifyStatementSpec = claimStatements(prev)[0] || {};
  const b: VerifyStatementSpec = claimStatements(next)[0] || {};
  const out: string[] = [];
  if (a.kind !== b.kind) {
    out.push(`问法 ${(a.kind && KIND_NAME[a.kind]) || a.kind || "—"} → ${(b.kind && KIND_NAME[b.kind]) || b.kind || "—"}`);
  }
  const pa = statementPhrases(prev, a, techOptions);
  const pb = statementPhrases(next, b, techOptions);
  if (pa.cond !== pb.cond) out.push(`条件 ${pa.cond || "—"} → ${pb.cond || "—"}`);
  if (pa.result !== pb.result) out.push(`结果 ${pa.result || "—"} → ${pb.result || "—"}`);
  if (JSON.stringify(prev.cases || null) !== JSON.stringify(next.cases || null)) out.push("更换了样本");
  if (`${a.alpha || "0.01"}` !== `${b.alpha || "0.01"}`) {
    out.push(
      `严格程度 ${ALPHA_NAME[`${a.alpha || "0.01"}`] || a.alpha} → ${ALPHA_NAME[`${b.alpha || "0.01"}`] || b.alpha}`,
    );
  }
  if (`${a.p0 || ""}` !== `${b.p0 || ""}` && (a.p0 || b.p0)) {
    out.push(`对照比例 ${a.p0 || "—"} → ${b.p0 || "—"}`);
  }
  if (`${a.alternative || ""}` !== `${b.alternative || ""}`) out.push("更换了方向");
  const prevEx = excludedKeys(prev).length;
  const nextEx = excludedKeys(next).length;
  if (nextEx > prevEx) out.push(`排除了 ${nextEx - prevEx} 例`);
  if (!out.length && JSON.stringify(prev) !== JSON.stringify(next)) out.push("高级 JSON 中调整了其他项");
  return out;
}

export function sampleSummaryText(cases: VerifyCasesSpec | null | undefined): string {
  const sample = cases || {};
  if (sample.mine) {
    const tags = Array.isArray(sample.mine.tags) ? sample.mine.tags : [];
    return `我的命盘${tags.length ? `（标签 ${tags.join("、")}）` : "（全部）"}`;
  }
  if (sample.celebrities) {
    const cel = sample.celebrities === true ? {} : sample.celebrities;
    const rodden = Array.isArray(cel.rodden) && cel.rodden.length ? cel.rodden.join(" / ") : "全部";
    const span = typeof sample.limit === "number" && Number.isInteger(sample.limit)
      ? typeof sample.offset === "number" && Number.isInteger(sample.offset) && sample.offset > 0
        ? `第 ${sample.offset + 1}–${sample.offset + sample.limit} 人`
        : `前 ${sample.limit} 人`
      : "全部符合条件的人";
    return `名人库 ${rodden} 级 · ${span}`;
  }
  if (sample.file) return `外部样本文件：${sample.file}`;
  return "自定义样本（在高级 JSON 中查看）";
}

export function premiseNoteText(
  spec: VerifyPredicateSpec | null | undefined,
  isMine: boolean,
): string {
  const k = predKind(spec);
  if (k === "technique" && spec) {
    const count = Array.isArray(spec.contains) ? spec.contains.length : 1;
    return `起盘后${spec.section ? `只看「${spec.section}」段` : "看整盘文字"}：${
      spec.number !== undefined
        ? "按数值比较"
        : spec.regex !== undefined
          ? "按正则匹配 = 是"
          : count > 1
            ? "这几个词同时出现 = 是"
            : "出现这个词 = 是"
    }`;
  }
  if (k === "event") {
    return isMine ? "人生事件里记有这一类 = 是" : "生平里记有这一类事件 = 是；没记的按 P4 算";
  }
  if (k === "category") return "按职业或人物分类标签判定";
  if (k === "field") return "按样本资料中这一字段判定";
  return "";
}

/** One-line verdict explanation aligned with the EvidenceChain test step. */
export function verdictGloss(
  s: StatementResult,
  against: boolean,
  hint?: StatementHint | null,
): string {
  if (s.verdict === "holds") {
    return s.kind === "implication" ? "没见到反例——不等于已经证明" : "显著：纯属偶然很难差这么多";
  }
  if (s.verdict === "refuted") return `有 ${s.counterexamples ?? 0} 个反例`;
  if (s.verdict === "not_supported") {
    if (against) return "方向与书上相反";
    if (hint?.sequentialStop) return "p 未超过本档门槛，但按 Holm 逐步校正，前面一条未通过，这条到此为止";
    if (s.significant && s.liftOk === false) return "统计上显著，但没到命题要求的倍数";
    return "不显著——说明不了有没有关系，不说成「错」";
  }
  if (s.verdict === "insufficient") return "人数或对照不够，检验没有意义";
  return "";
}

const wrapQuote = (x: string) => (/[「」]/.test(x) ? x : `「${x}」`);

export function insufficientReason(s: StatementResult, ph: StatementPhrasePair): string {
  if (s.kind === "implication") {
    return `满足${wrapQuote(ph.cond)}的只有 ${s.support ?? 0} 人，至少需要 ${s.params?.minSupport || 1} 人才下结论`;
  }
  const t = s.table || { featureAndLabel: 0, featureOnly: 0, labelOnly: 0, neither: 0 };
  const p = s.params || {};
  const { featureAndLabel: a, featureOnly: b, labelOnly: c, neither: d } = t;
  if (s.kind === "association") {
    if (!(a + b) || !(c + d)) {
      return `${wrapQuote(ph.cond)}在可判定人群中${!(a + b) ? "一个都没有" : "人人都有"}：缺少对照组，比不出来。先查看下方「判据有没有写准」`;
    }
    if (!(a + c) || !(b + d)) {
      return `${wrapQuote(ph.result)}在可判定人群中${!(a + c) ? "一个都没有" : "人人都有"}：比不出来。先查看下方「判据有没有写准」`;
    }
    if ((s.n ?? 0) < Number(p.minCases || 0)) {
      return `可判定的只有 ${s.n ?? 0} 人，至少需要 ${p.minCases} 人`;
    }
    if (p.alternative === "greater" && a < Number(p.minSupport || 0)) {
      return `有条件且结果为是的只有 ${a} 人，至少需要 ${p.minSupport} 人`;
    }
    if (p.alternative === "two-sided") {
      return `两个方向上「结果是」的都少于 ${p.minSupport} 人`;
    }
  }
  if (s.kind === "rate" && (s.n ?? 0) < Number(p.minCases || 0)) {
    return `可判定的只有 ${s.n ?? 0} 人，至少需要 ${p.minCases} 人`;
  }
  return "有效人数不足，暂不下结论";
}

export function fpGroups(fp: string | undefined): string {
  return `${fp || ""}`.replace(/(.{8})/g, "$1 ").trim();
}

export function claimFileBase(title: string | undefined, fallback = "命题"): string {
  return `${title || fallback}`.replace(/[\\/:*?"<>|「」]/g, "").slice(0, 40) || fallback;
}

export function formatShortTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return "—";
  return new Date(ts).toLocaleString("zh-CN", {
    hour12: false,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatFullTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return "—";
  return new Date(ts).toLocaleString("zh-CN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function excludedPredicateName(): string {
  return EXCLUDED_NAME;
}
