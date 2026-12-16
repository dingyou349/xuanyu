import React from "react";
import { Button } from "../components/ui/button";
import {
  CLAIM_KINDS,
  claimStatements,
  excludedKeys,
  rateCondition,
  rateNeedsReview,
  sentenceNames,
  type VerifyCasesSpec,
  type VerifyClaimSpec,
  type VerifyPredicateExpr,
  type VerifyPredicateSpec,
  type VerifyStatementSpec,
  type VerifyTechniqueOption,
} from "./claimDraft";
import { predPhrase, premiseNoteText, sampleSummaryText } from "./claimText";
import {
  ChoiceList,
  PredicatePopoverForm,
  PremiseToken,
  ProportionPopoverForm,
  SamplePopoverForm,
} from "./VerifyTokenControls";
import styles from "./verify-proof-desk.module.css";

const ALTS = [
  { value: "greater", label: "更常见" },
  { value: "less", label: "更少见" },
  { value: "two-sided", label: "不同" },
] as const;

const RATE_ALTS = [
  { value: "greater", label: "更高" },
  { value: "less", label: "更低" },
  { value: "two-sided", label: "不同" },
] as const;

const ALPHA_OPTIONS = [
  { value: "0.05", label: "宽", hint: "100 条毫无作用的断语里，约 5 条会碰巧显示支持（α = 0.05）" },
  { value: "0.01", label: "标准", hint: "100 条里约 1 条（α = 0.01）" },
  { value: "0.001", label: "严", hint: "1000 条里约 1 条（α = 0.001）" },
] as const;

export interface VerifyPremiseRowsProps {
  claim: VerifyClaimSpec;
  st0: VerifyStatementSpec | null;
  misfits: readonly string[];
  techOptions: readonly VerifyTechniqueOption[];
  onEditCases: (nextCases: VerifyCasesSpec) => void;
  onSetDef: (name: string, spec: VerifyPredicateSpec) => void;
  onSetSt: (patch: Partial<VerifyStatementSpec>) => void;
  onSetKind: (kind: "association" | "implication" | "rate") => void;
  onFixLegacyRate: () => void;
  onOpenJson: () => void;
}

/** Numbered premises P1–P6 +「要判的命题」sentence builder referencing P2/P3 chips. */
export function VerifyPremiseRows({
  claim,
  st0,
  misfits,
  techOptions,
  onEditCases,
  onSetDef,
  onSetSt,
  onSetKind,
  onFixLegacyRate,
  onOpenJson,
}: VerifyPremiseRowsProps) {
  const defs: Record<string, VerifyPredicateSpec> = claim.define || {};
  const names = sentenceNames(st0);
  const sample: VerifyCasesSpec = claim.cases || {};
  const isMine = Boolean(sample.mine);

  const renderPredToken = (name: VerifyPredicateExpr | null | undefined, label: string, placeholder: string) => {
    if (typeof name !== "string") {
      return (
        <button type="button" className={styles.tokenBtn} onClick={onOpenJson}>
          {name ? "内联判据（在高级 JSON 中修改）" : "未设置（在高级 JSON 中补充）"}
        </button>
      );
    }
    const spec = defs[name];
    const ph = predPhrase(spec, techOptions);
    if (ph.complex) {
      return (
        <button type="button" className={styles.tokenBtn} onClick={onOpenJson}>
          {ph.text}
        </button>
      );
    }
    const isMisfit = misfits.includes(name);
    return (
      <PremiseToken
        label={label}
        text={ph.text}
        empty={ph.empty || isMisfit}
        placeholder={isMisfit ? `＋ 重选（「${ph.text}」不适用于当前样本）` : placeholder}
        wide
        render={(close) => (
          <PredicatePopoverForm
            spec={spec || { technique: "bazi", contains: "" }}
            techOptions={techOptions}
            onChange={(next) => onSetDef(name, next)}
            done={close}
          />
        )}
      />
    );
  };

  const refChip = (num: "P2" | "P3", name: VerifyPredicateExpr | null | undefined) => {
    const label =
      typeof name !== "string"
        ? name ? "内联判据" : ""
        : (() => {
            const ph = predPhrase(defs[name], techOptions);
            return ph.empty ? "" : ph.text;
          })();
    return (
      <span className={`${styles.refChip}${label ? "" : ` ${styles.refChipEmpty}`}`}>
        <span className={styles.refCode}>{num}</span>
        <span>{label || "待填写"}</span>
      </span>
    );
  };

  const sampleText = sampleSummaryText(sample);
  const excludedCount = excludedKeys(claim).length;
  const alpha = st0?.alpha ? `${st0.alpha}` : "0.01";
  const alphaLabel = ALPHA_OPTIONS.find((opt) => opt.value === alpha)?.label || `α = ${alpha}`;
  const alt0 = st0 ? `${st0.alternative || (st0.kind === "association" ? "greater" : "two-sided")}` : "greater";
  const sided = alt0 === "two-sided" ? "双侧" : "单侧";
  const nTested = claimStatements(claim).filter((s) => s.kind !== "implication").length;
  const cmpWord = alt0 === "less" ? "低于" : alt0 === "two-sided" ? "不同于" : "高于";
  const extraBar = st0?.kind === "association" && st0.minLift !== undefined ? `，且倍数不低于 ${st0.minLift}` : "";
  const gateText = `p 不超过 P6 门槛${nTested > 1 ? "（校正后）" : ""}${extraBar}才算支持`;
  const methodText = !st0
    ? ""
    : st0.kind === "association"
      ? `在 P1 里比较：有条件组结果为是的比例是否明显${cmpWord}没条件组——费希尔精确检验（${sided}），${gateText}。`
      : st0.kind === "rate"
        ? `在 P1 里${rateCondition(st0) ? "满足 P2 的人群中" : ""}计算 P3 的比例，看是否明显${cmpWord}对照比例——二项精确检验（${sided}），${gateText}。`
        : "在 P1 里逐人核对：满足 P2 的人是不是都满足 P3——出现 1 个反例即判「有反例」；零反例只记「未见反例」。";

  return (
    <>
      <div>
        <div className={styles.sectionHead}>
          <h3 className={styles.sectionTitle}>前提</h3>
          <span className={styles.sectionSub}>判定时全部当真的条件，点击彩色词块修改</span>
        </div>
        {st0 && (
          <ol className={styles.premiseList}>
            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P1</span>
              <span className={styles.premiseLabel}>样本</span>
              <div className={styles.premiseVal}>
                <PremiseToken
                  label="样本"
                  text={sampleText}
                  wide
                  render={(close) => <SamplePopoverForm sample={sample} onChange={onEditCases} done={close} />}
                />
                <span className={styles.premiseNote}>
                  {isMine ? "本地保存的命盘档案" : sample.celebrities ? "内置名人库，按编号顺序抽取" : "使用你导入的外部样本"}
                  {excludedCount > 0 ? ` · 已排除 ${excludedCount} 例` : ""}
                </span>
              </div>
            </li>

            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P2</span>
              <span className={styles.premiseLabel}>条件</span>
              <div className={styles.premiseVal}>
                {st0.kind === "rate" && !rateCondition(st0) ? (
                  <span className="text-xs text-xy-text-muted">不设条件：观察整个样本</span>
                ) : (
                  renderPredToken(names.cond, "书上说的条件", "＋ 选一个条件")
                )}
                {typeof names.cond === "string" && premiseNoteText(defs[names.cond], isMine) && (
                  <span className={styles.premiseNote}>{premiseNoteText(defs[names.cond], isMine)}</span>
                )}
              </div>
            </li>

            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P3</span>
              <span className={styles.premiseLabel}>结果</span>
              <div className={styles.premiseVal}>
                {renderPredToken(names.result, "书上说的结果", "＋ 选一个结果")}
                {typeof names.result === "string" && premiseNoteText(defs[names.result], isMine) && (
                  <span className={styles.premiseNote}>{premiseNoteText(defs[names.result], isMine)}</span>
                )}
              </div>
            </li>

            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P4</span>
              <span className={styles.premiseLabel}>没记的事</span>
              <div className={styles.premiseVal}>
                <span>
                  {isMine
                    ? "命盘未登记的事项记为未知，不进入计数"
                    : sample.celebrities
                      ? "生平与简介里没写的，按「否」计算"
                      : "按你导入的样本文件字段值判定"}
                </span>
                <span className={styles.premiseNote}>
                  {isMine ? "结论仅反映你保存的这批命盘" : "没记结婚不等于没结婚，解读结论时需一并考虑"}
                </span>
              </div>
            </li>

            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P5</span>
              <span className={styles.premiseLabel}>排盘设置</span>
              <div className={styles.premiseVal}>
                <span>使用你当前的排盘设置</span>
                <span className={styles.premiseNote}>
                  需要跨端完全一致的校验证明时，可导出命题文件按固定时刻复算
                </span>
              </div>
            </li>

            <li className={styles.premiseRow}>
              <span className={styles.premiseNum}>P6</span>
              <span className={styles.premiseLabel}>{st0.kind === "implication" ? "判法" : "严格程度"}</span>
              <div className={styles.premiseVal}>
                {st0.kind === "implication" ? (
                  <>
                    <span>出现 1 个反例即判「有反例」</span>
                    <span className={styles.premiseNote}>不做统计检验；未见反例只表示当前样本未遇反例</span>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <PremiseToken
                        label="严格程度"
                        text={alphaLabel}
                        render={(close) => (
                          <ChoiceList
                            label="严格程度"
                            options={ALPHA_OPTIONS}
                            value={alpha}
                            onPick={(val) => {
                              onSetSt({ alpha: val });
                              close();
                            }}
                          />
                        )}
                      />
                      <span className="xy-telemetry-num text-xs text-xy-text-secondary">
                        α = {alpha} · {sided}
                      </span>
                    </div>
                    <span className={styles.premiseNote}>
                      {ALPHA_OPTIONS.find((opt) => opt.value === alpha)?.hint || "自定义显著性门槛"}
                    </span>
                  </>
                )}
              </div>
            </li>
          </ol>
        )}
      </div>

      <div>
        <div className={`${styles.sectionHead} mb-2`}>
          <h3 className={styles.sectionTitle}>要判的命题</h3>
          {st0 && (
            <span className="inline-flex items-center gap-1.5 text-xs text-xy-text-muted">
              问法
              <PremiseToken
                label="问法"
                text={CLAIM_KINDS.find((k) => k.value === st0.kind)?.label || "比较两组"}
                render={(close) => (
                  <ChoiceList
                    label="问法"
                    options={CLAIM_KINDS}
                    value={st0.kind || "association"}
                    onPick={(val) => {
                      onSetKind(val as "association" | "implication" | "rate");
                      close();
                    }}
                  />
                )}
              />
            </span>
          )}
        </div>

        <div className={styles.goalCard}>
          {!st0 ? (
            <p className="m-0 text-xs text-xy-text-muted">
              当前命题文件中没有待检陈述，请展开下方「高级 JSON」添加。
            </p>
          ) : st0.kind === "association" ? (
            <p className={styles.sentMain}>
              如果 {refChip("P2", names.cond)}，那么 {refChip("P3", names.result)} 会{" "}
              <PremiseToken
                label="方向"
                text={(ALTS.find((a) => a.value === alt0) || ALTS[0]).label}
                render={(close) => (
                  <ChoiceList
                    label="方向"
                    options={ALTS}
                    value={alt0}
                    onPick={(val) => {
                      onSetSt({ alternative: val });
                      close();
                    }}
                  />
                )}
              />{" "}
              吗？
            </p>
          ) : st0.kind === "implication" ? (
            <p className={styles.sentMain}>
              凡是 {refChip("P2", names.cond)} 的人，都 {refChip("P3", names.result)} 吗？
            </p>
          ) : (
            <p className={styles.sentMain}>
              {rateCondition(st0) ? (
                <>
                  有 {refChip("P2", names.cond)} 的人里，{refChip("P3", names.result)} 的占几成——
                </>
              ) : (
                <>样本里 {refChip("P3", names.result)} 的人占几成——</>
              )}
              比{" "}
              <PremiseToken
                label="对照比例"
                text={`${st0.p0 || "1/2"}`}
                render={(close) => (
                  <ProportionPopoverForm
                    value={st0.p0}
                    onChange={(val) => onSetSt({ p0: val })}
                    done={close}
                  />
                )}
              />{" "}
              <PremiseToken
                label="方向"
                text={(RATE_ALTS.find((a) => a.value === alt0) || RATE_ALTS[2]).label}
                render={(close) => (
                  <ChoiceList
                    label="方向"
                    options={RATE_ALTS}
                    value={alt0}
                    onPick={(val) => {
                      onSetSt({ alternative: val });
                      close();
                    }}
                  />
                )}
              />{" "}
              吗？
            </p>
          )}
          {methodText && <p className={styles.methodLine}>{methodText}</p>}
        </div>

        {rateNeedsReview(st0) && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-xy-warning/40 bg-xy-surface-sunken px-3 py-2 text-xs text-xy-warning">
            <span>这条旧版「占几成」统计的是全样本条件占比，而非「有条件者中结果占比」。</span>
            <Button size="xs" variant="outline" onClick={onFixLegacyRate}>改为有条件者中结果占比</Button>
          </div>
        )}
      </div>
    </>
  );
}
