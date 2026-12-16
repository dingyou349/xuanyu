import React from "react";
import type { VerifyRunRecord } from "./certMatch";
import { verdictLabel, type VerifySentenceNames } from "./claimDraft";
import { verdictGloss } from "./claimText";
import type { Alternative, StatementResult } from "./verifyKernel";
import { riskRatio, zeroCountUpper95 } from "./verifyStats";
import {
  AssociationBars,
  NumsStrip,
  RateProportionBar,
  fracNum,
  pFmt,
  pctFmt,
  timesFmt,
  type NumsItem,
} from "./VerifyResultCharts";
import styles from "./verify-proof-desk.module.css";

export { ArchiveLockSection, CounterexamplesList, ReproHowToBox } from "./VerifyAuditPanels";
export {
  AssociationBars,
  NumsStrip,
  RateProportionBar,
  fracNum,
  pFmt,
  pctFmt,
  timesFmt,
  type NumsItem,
};

const CORRECTION_TEXT: Record<string, string> = {
  none: "不校正",
  bonferroni: "Bonferroni 校正",
  holm: "Holm 逐步校正",
};

interface ChainStep {
  key: string;
  refs: string;
  tone: "ok" | "warn" | "muted";
  content: React.ReactNode;
}

/** 6-step EvidenceChain: 起盘(P1 P5) → 判据(P2 P3) → 计数(P4) → 比较 → 检验(P6) → 裁决 */
export function EvidenceChain({
  st,
  run,
  techName,
  against,
  showRefs,
  predNames,
}: {
  st: StatementResult;
  run: VerifyRunRecord;
  techName: (key: string) => string;
  against: boolean;
  showRefs: boolean;
  predNames?: Partial<VerifySentenceNames>;
}) {
  const R = (tag: string) => (showRefs ? tag : "");
  const steps: ChainStep[] = [];
  const cs = run.cellStats || {};
  const techs = Object.keys(cs);
  const alt = (st.params.alternative as Alternative) || (st.kind === "association" ? "greater" : "two-sided");
  const sided = alt === "two-sided" ? "双侧" : "单侧";

  if (techs.length) {
    const failed = techs.reduce((sum, k) => sum + (Number(cs[k].failed) || 0), 0);
    steps.push({
      key: "起盘",
      refs: R("P1 P5"),
      tone: failed ? "warn" : "ok",
      content: (
        <>
          {techs.map((k, idx) => (
            <React.Fragment key={k}>
              {idx > 0 ? "；" : ""}
              {techName(k)} 成功 <b>{cs[k].ok}</b>、失败 <b>{cs[k].failed}</b>
            </React.Fragment>
          ))}
          {failed ? "（未起出的记作未知，不进计数）" : ""}
        </>
      ),
    });
  } else {
    steps.push({
      key: "起盘",
      refs: R("P1 P5"),
      tone: "ok",
      content: (
        <>
          共判定 <b>{run.cases}</b> 人{run.mode === "certificate" ? "（校验证明）" : ""}
        </>
      ),
    });
  }

  const defs = run.definitions || [];
  const byName = new Map(defs.map((d) => [d.name, d]));
  const picked = (
    [
      ["条件", predNames?.cond],
      ["结果", predNames?.result],
    ] as const
  )
    .filter((pair): pair is readonly ["条件" | "结果", string] => typeof pair[1] === "string" && byName.has(pair[1]))
    .map(([lb, n]) => ({ lb, d: byName.get(n)! }));
  const shownDefs = picked.length ? picked : defs.map((d) => ({ lb: d.name, d }));

  if (shownDefs.length) {
    const bad = shownDefs.find((x) => !x.d.yes || !x.d.no);
    steps.push({
      key: "判据",
      refs: R(picked.length ? picked.map((x) => (x.lb === "条件" ? "P2" : "P3")).join(" ") : "P2 P3"),
      tone: bad ? "warn" : "ok",
      content: (
        <>
          {shownDefs.map((x, idx) => (
            <React.Fragment key={x.lb}>
              {idx > 0 ? "；" : ""}
              {x.lb} 是 <b>{x.d.yes}</b> / 否 <b>{x.d.no}</b>
            </React.Fragment>
          ))}
          {bad
            ? ` —— 「${bad.lb}」${!bad.d.yes ? "没有一个是" : "没有一个否"}：多半判据没写准`
            : " —— 都有是有否（未见明显写偏，准不准请核对下方样例）"}
        </>
      ),
    });
  }

  const unkTotal = (st.unknown || 0) + (st.whereUnknown || 0);
  const unkSuffix = unkTotal > 0 ? ` · 判不出 ${unkTotal} 人不进计数` : "";
  if (st.kind === "association" && st.table) {
    const t = st.table;
    steps.push({
      key: "计数",
      refs: R("P4"),
      tone: "ok",
      content: (
        <>
          四格表 有条件 <b>{t.featureAndLabel}</b> 是 / <b>{t.featureOnly}</b> 否 · 没条件{" "}
          <b>{t.labelOnly}</b> 是 / <b>{t.neither}</b> 否{unkSuffix}
        </>
      ),
    });
  } else if (st.kind === "rate") {
    steps.push({
      key: "计数",
      refs: R("P4"),
      tone: "ok",
      content: (
        <>
          {st.params?.hasCond ? "有条件的" : "样本"} <b>{st.n ?? 0}</b> 人里结果为是的 <b>{st.hits ?? 0}</b> 人
          {unkSuffix}
        </>
      ),
    });
  } else if (st.kind === "implication") {
    steps.push({
      key: "计数",
      refs: R("P4"),
      tone: "ok",
      content: (
        <>
          满足条件 <b>{st.support ?? 0}</b> 人，其中不满足结果的 <b>{st.counterexamples ?? 0}</b> 人{unkSuffix}
        </>
      ),
    });
  }

  if (st.verdict !== "insufficient") {
    if (st.kind === "association" && st.table) {
      const rr = riskRatio(st.table.featureAndLabel, st.table.featureOnly, st.table.labelOnly, st.table.neither);
      steps.push({
        key: "比较",
        refs: "",
        tone: "ok",
        content: (
          <>
            <b>{pctFmt(fracNum(st.rateWithFeature))}</b> 对 <b>{pctFmt(fracNum(st.rateWithoutFeature))}</b>
            {rr.estimable ? (
              <>
                {" "}· 倍数 <b>{timesFmt(rr.rr)}</b>（{timesFmt(rr.lo)}–{timesFmt(rr.hi)}）
                {rr.corrected ? "（修正估计）" : ""}
              </>
            ) : null}
          </>
        ),
      });
    } else if (st.kind === "rate") {
      steps.push({
        key: "比较",
        refs: "",
        tone: "ok",
        content: (
          <>
            <b>{pctFmt(fracNum(st.rate))}</b> 对 对照比例 <b>{pctFmt(fracNum(st.p0))}</b>
          </>
        ),
      });
    } else if (st.kind === "implication" && (st.support ?? 0) > 0) {
      steps.push({
        key: "比较",
        refs: "",
        tone: "ok",
        content: st.counterexamples ? (
          <>反例率 <b>{pctFmt(st.counterexamples / st.support!)}</b></>
        ) : (
          <>没有反例；反例率 95% 上界 ≤ <b>{pctFmt(zeroCountUpper95(st.support!))}</b></>
        ),
      });
    }

    if (st.kind === "implication") {
      steps.push({ key: "检验", refs: R("P6"), tone: "ok", content: "不做统计检验：出现 1 个反例即判「有反例」" });
    } else if (st.threshold) {
      const hint = run.hints?.[st.id];
      const below = Boolean(st.significant || hint?.sequentialStop);
      const nTested = run.statements.filter((item) => item.kind !== "implication").length;
      steps.push({
        key: "检验",
        refs: R("P6"),
        tone: below ? "ok" : "muted",
        content: (
          <>
            {st.kind === "association" ? "费希尔" : "二项"}精确检验（{sided}）p = <b>{pFmt(st.p)}</b>{" "}
            {below ? "≤" : ">"} 门槛 <b>{pFmt(st.threshold)}</b>
            {run.correction && run.correction !== "none" && nTested > 1
              ? `（${nTested} 条一起判，${CORRECTION_TEXT[run.correction] || run.correction}）`
              : ""}
            {st.kind === "association" && st.significant && st.liftOk === false ? " · 未达预设倍数" : ""}
          </>
        ),
      });
    }
  }

  const gloss = verdictGloss(st, against, run.hints?.[st.id]);

  return (
    <div data-testid="verify-evidence-chain">
      <div className={styles.sectionHead}>
        <h4 className={styles.sectionTitle}>证据链</h4>
        <span className={styles.sectionSub}>每一步都可按数字复算</span>
      </div>
      <ol className={styles.chainList}>
        {steps.map((step, i) => (
          <li
            key={step.key}
            className={`${styles.chainRow} ${
              step.tone === "ok" ? styles.chainOk : step.tone === "warn" ? styles.chainWarn : ""
            }`}
          >
            <span className={styles.chainDot} aria-hidden="true">{i + 1}</span>
            <span className={styles.chainKey}>{step.key}</span>
            <span className={styles.chainVal}>{step.content}</span>
            <span className={styles.chainRef}>
              {step.refs ? (
                <>
                  <span className={styles.srOnly}>用到前提 </span>
                  {step.refs}
                </>
              ) : null}
            </span>
          </li>
        ))}
        <li className={`${styles.chainRow} ${styles.chainEnd}`}>
          <span className={styles.chainDot} aria-hidden="true">{steps.length + 1}</span>
          <span className={styles.chainKey}>裁决</span>
          <span className={styles.chainVal}>
            <b>{verdictLabel(st.kind, st.verdict)}</b>
            {gloss ? ` —— ${gloss}` : ""}
          </span>
          <span className={styles.chainRef} />
        </li>
      </ol>
    </div>
  );
}
