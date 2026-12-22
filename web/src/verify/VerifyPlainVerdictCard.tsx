import { CheckCircle2, HelpCircle, Info, XCircle } from "lucide-react";
import type { VerifyRunRecord } from "./certMatch";
import { runConclusive } from "./claimDraft";
import type { StatementResult } from "./verifyKernel";
import { fracNum, pctFmt } from "./VerifyEvidenceChain";

export interface PlainVerdictTranslation {
  tone: "positive" | "negative" | "neutral" | "warn";
  headline: string;
  bullets: string[];
}

export function buildPlainVerdictTranslation(run: VerifyRunRecord): PlainVerdictTranslation {
  const conclusive = runConclusive(run);
  const first: StatementResult | undefined = run.statements[0];
  const sampleCount = first?.n ?? run.cases;

  if (!first) {
    return {
      tone: "neutral",
      headline: "本次运行未包含可判定命题",
      bullets: [`共扫描 ${run.cases} 位样本，请在左侧添加至少一条检验命题后重试。`],
    };
  }

  if (!conclusive) {
    return {
      tone: "warn",
      headline: "试跑或未完结结果，暂不作正式定论",
      bullets: [
        `当前已快速试跑 ${sampleCount} 位样本，主要用于确认条件与结果的写法是否准确。`,
        "确认命中示例符合预期后，点击「运行」锁定命题并跑完整样本，即可生成正式统计裁决。",
      ],
    };
  }

  const bullets: string[] = [];

  if (first.verdict === "insufficient") {
    bullets.push(`在本次 ${run.cases} 位样本中，同时满足判断条件的有效人数偏少（n = ${sampleCount}），统计检验力不足。`);
    bullets.push("建议放宽条件筛选或扩大样本库规模后重新验证。");
    return {
      tone: "warn",
      headline: "有效样本偏少，暂不足以定论",
      bullets,
    };
  }

  if (first.kind === "implication") {
    const sup = first.support ?? 0;
    const cx = first.counterexamples ?? 0;
    if (cx > 0) {
      bullets.push(`在满足前提的 ${sup} 位样本中，发现 ${cx} 例明确反例（反例占比 ${pctFmt(sup ? cx / sup : 0)}）。`);
      bullets.push("说明「凡 A 必 B」的绝对说法并不成立；古籍断语通常偏倾向性，建议改为「关联检验」看概率高低。");
      return {
        tone: "negative",
        headline: "发现明确反例，绝对断语不成立",
        bullets,
      };
    }
    bullets.push(`满足前提的 ${sup} 位样本均符合预期结果，目前未见反例。`);
    bullets.push("若需更强把握，可继续扩大样本量以进一步收窄误差上界。");
    return {
      tone: "positive",
      headline: "当前样本下未见反例，初步符合该说法",
      bullets,
    };
  }

  if (first.kind === "association" && first.table) {
    const rWith = pctFmt(fracNum(first.rateWithFeature));
    const rWithout = pctFmt(fracNum(first.rateWithoutFeature));
    bullets.push(
      `在 ${sampleCount} 位有效样本中，具备该特征人群的结果占比为 ${rWith}，不具备该特征人群为 ${rWithout}。`,
    );
    if (first.verdict === "holds") {
      bullets.push(
        `两组差异已通过多重检验防巧合校正（提升倍数约 ${first.lift ?? "—"}×），纯属随机巧合的概率极低。`,
      );
      bullets.push("你可以展开下方四格表与年代分层森林图，进一步核对这一现象在不同时期是否稳定。");
      return {
        tone: "positive",
        headline: "实证数据支持该说法，存在显著正向关联",
        bullets,
      };
    }
    bullets.push("这一差异幅度在随机波动中较常见，未达到防巧合校正后的显著门槛。");
    bullets.push("这意味着仅凭当前样本，尚不能说明该特征与结果之间存在稳定规律。");
    return {
      tone: "neutral",
      headline: "当前样本下，未见显著高于随机巧合的差异",
      bullets,
    };
  }

  // Rate statement
  const actualRate = pctFmt(fracNum(first.rate));
  const expectedRate = pctFmt(fracNum(first.p0));
  bullets.push(`在 ${sampleCount} 位有效样本中，实际命中比例为 ${actualRate}，理论随机对照比例为 ${expectedRate}。`);
  if (first.verdict === "holds") {
    bullets.push("实际比例显著偏离理论随机值，并通过了防假阳性校正。");
    return {
      tone: "positive",
      headline: "实际占比显著偏离随机基准",
      bullets,
    };
  }
  bullets.push("实际占比与理论随机基准接近，差异仍在正常偶然波动范围内。");
  return {
    tone: "neutral",
    headline: "实际占比与随机基准基本一致，未见显著偏离",
    bullets,
  };
}

export interface VerifyPlainVerdictCardProps {
  run: VerifyRunRecord;
}

/**
 * Plain-language executive takeaway card rendered at the top of VerifyResults.
 */
export function VerifyPlainVerdictCard({ run }: VerifyPlainVerdictCardProps) {
  const summary = buildPlainVerdictTranslation(run);
  const Icon =
    summary.tone === "positive"
      ? CheckCircle2
      : summary.tone === "negative"
        ? XCircle
        : summary.tone === "warn"
          ? HelpCircle
          : Info;

  return (
    <section
      className="xy-verify-plain-verdict"
      data-tone={summary.tone}
      aria-label="通俗结论解读"
      data-testid="verify-plain-verdict"
    >
      <div className="flex items-center gap-2">
        <Icon className="xy-verify-plain-icon size-4 shrink-0" aria-hidden="true" />
        <h3 className="m-0 text-sm font-semibold text-xy-text">{summary.headline}</h3>
      </div>
      <ul className="m-0 mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-xy-text-secondary">
        {summary.bullets.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
