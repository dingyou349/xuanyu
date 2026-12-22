import React from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldCheck, XCircle } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Table } from "../components/ui/table";
import type { VerifyRunRecord } from "./certMatch";
import {
  castFailures,
  claimStatements,
  partialReason,
  rateCondition,
  runConclusive,
  sentenceNames,
  techniqueLabelOf,
  verdictLabel,
  type VerifyClaimSpec,
  type VerifySentenceNames,
  type VerifyStatementSpec,
} from "./claimDraft";
import { formatShortTime, insufficientReason, type StatementPhrasePair } from "./claimText";
import {
  AssociationBars,
  CounterexamplesList,
  EvidenceChain,
  NumsStrip,
  RateProportionBar,
  fracNum,
  pFmt,
  pctFmt,
  timesFmt,
  type NumsItem,
} from "./VerifyEvidenceChain";
import { VerifyForestPlot } from "./VerifyForestPlot";
import { VerifyPlainVerdictCard } from "./VerifyPlainVerdictCard";
import type { Alternative, StatementResult } from "./verifyKernel";
import { riskRatio, twoProportionSampleSize, zeroCountUpper95 } from "./verifyStats";

export interface EnrichedStatementResult extends StatementResult {
  names?: Partial<VerifySentenceNames>;
}

/** Attaches sentence predicate names and `hasCond` for rate statements to a run snapshot. */
export function withRateCond(
  run: VerifyRunRecord | null | undefined,
  claim: VerifyClaimSpec | null | undefined,
): VerifyRunRecord | null {
  if (!run) return null;
  if (!claim) return run;
  const byId = new Map<string, VerifyStatementSpec>();
  claimStatements(claim).forEach((st, i) => byId.set(st.id || `s${i + 1}`, st));
  return {
    ...run,
    statements: run.statements.map((s) => {
      const st = byId.get(s.id);
      const enriched: EnrichedStatementResult = { ...s, names: sentenceNames(st) };
      if (s.kind === "rate") enriched.params = { ...s.params, hasCond: Boolean(rateCondition(st)) };
      return enriched;
    }),
  };
}

export interface VerifyResultsProps {
  run: VerifyRunRecord;
  stale?: boolean;
  staleText?: string;
  phrases?: Record<string, StatementPhrasePair>;
  techName?: (key: string) => string;
  excluded?: readonly string[];
  onExclude?: (keys: string[], names: Record<string, string>) => void;
  onOpenCase?: (key: string, name: string) => void;
  refsFor?: string;
  readonly?: boolean;
}

function VerdictBadge({ kind, verdict, conclusive }: { kind: string; verdict: string; conclusive: boolean }) {
  if (!conclusive) {
    return (
      <Badge variant="secondary" className="gap-1">
        <HelpCircle className="size-3" /> 未跑完 · 不作结论
      </Badge>
    );
  }
  const label = verdictLabel(kind, verdict);
  if (verdict === "holds") {
    return (
      <Badge variant={kind === "implication" ? "outline" : "success"} className="gap-1">
        <CheckCircle2 className="size-3" /> {label}
      </Badge>
    );
  }
  if (verdict === "refuted") return <Badge variant="danger" className="gap-1"><XCircle className="size-3" /> {label}</Badge>;
  if (verdict === "insufficient") return <Badge variant="warning" className="gap-1"><AlertTriangle className="size-3" /> {label}</Badge>;
  return <Badge variant="outline" className="gap-1"><HelpCircle className="size-3" /> {label}</Badge>;
}

function buildStatementSummary(st: EnrichedStatementResult, run: VerifyRunRecord, phrase: StatementPhrasePair) {
  const hint = run.hints?.[st.id];
  const alt = (st.params.alternative as Alternative) || (st.kind === "association" ? "greater" : "two-sided");
  const hasCond = st.kind !== "rate" || Boolean(st.params?.hasCond);
  const rr =
    st.kind === "association" && st.table
      ? riskRatio(st.table.featureAndLabel, st.table.featureOnly, st.table.labelOnly, st.table.neither)
      : null;
  const r1x = st.kind === "rate" ? fracNum(st.rate) : fracNum(st.rateWithFeature);
  const r0x = st.kind === "rate" ? fracNum(st.p0) : fracNum(st.rateWithoutFeature);
  const against =
    (st.kind === "association" || st.kind === "rate") &&
    st.verdict === "not_supported" &&
    ((alt === "greater" && r1x < r0x) || (alt === "less" && r1x > r0x));

  let reason = "";
  const nums: Array<NumsItem | null> = [];
  let numsNote = "";

  if (st.verdict === "insufficient") {
    reason = insufficientReason(st, phrase);
  } else if (st.kind === "implication") {
    const sup = st.support ?? 0;
    const cx = st.counterexamples ?? 0;
    reason = cx
      ? `满足条件的 ${sup} 人中，有 ${cx} 人不满足结果（${pctFmt(sup ? cx / sup : 0)}）。古籍断语多为倾向性表述，可改用「占几成」观察比例。`
      : `满足条件的 ${sup} 人均满足结果，未见反例（零反例 95% 上界 ≤ ${pctFmt(zeroCountUpper95(sup))}）。`;
    if (sup > 0) {
      nums.push(
        { value: `${sup}`, label: "满足条件" },
        { value: `${cx}`, label: "反例" },
        cx > 0
          ? { value: pctFmt(cx / sup), label: "反例率" }
          : { value: pctFmt(zeroCountUpper95(sup)), label: "反例率 95% 上界" },
      );
    }
  } else if (st.kind === "association" && st.table) {
    const prefix = `有条件组结果占 ${pctFmt(fracNum(st.rateWithFeature))}，没条件组占 ${pctFmt(fracNum(st.rateWithoutFeature))}`;
    if (st.verdict === "holds") reason = `${prefix}，差异超过预设门槛，纯属偶然很难差这么多。`;
    else if (hint?.sequentialStop) reason = `${prefix}。按 Holm 逐步校正，前面一条未过，本条不再判为显著。`;
    else if (st.significant && st.liftOk === false) reason = `${prefix}。统计上显著，但未达到命题要求的倍数。`;
    else if (against) reason = `${prefix}，方向与命题所说相反，这批样本不支持该断语。`;
    else reason = `${prefix}，这点差异纯属偶然也常出现，暂看不出稳定关系。`;
    if (rr?.estimable && !rr.corrected) {
      nums.push(
        { value: `${timesFmt(rr.rr)}×`, label: "倍数 (RR)" },
        { value: `${timesFmt(rr.lo)}–${timesFmt(rr.hi)}`, label: "95% 区间" },
        st.threshold ? { value: pFmt(st.p), label: `p · 门槛 ${pFmt(st.threshold)}` } : null,
      );
      numsNote = `倍数 = 有条件组比例 ÷ 没条件组比例（1 = 相同）· 有效样本 ${st.n ?? 0} 人`;
    }
  } else if (st.kind === "rate") {
    const r = fracNum(st.rate);
    const p0 = fracNum(st.p0);
    const prefix = `${hasCond ? "有条件组" : "样本"} ${st.n ?? 0} 人里结果占 ${pctFmt(r)}，对照比例 ${pctFmt(p0)}`;
    if (st.verdict === "holds") reason = `${prefix}，偏离超过预设门槛，纯属偶然很难差这么多。`;
    else if (hint?.sequentialStop) reason = `${prefix}。按 Holm 逐步校正，前面一条未过，本条停止。`;
    else if (against) reason = `${prefix}，方向与命题所说相反。`;
    else reason = `${prefix}，差异在偶然波动范围内。`;
    nums.push(
      { value: pctFmt(r), label: hasCond ? "有条件组占" : "全样本占" },
      { value: pctFmt(p0), label: "对照比例" },
      st.threshold ? { value: pFmt(st.p), label: `p · 门槛 ${pFmt(st.threshold)}` } : null,
    );
  }

  return { alt, against, hasCond, hint, nums, numsNote, reason };
}

function StatementResultCard({
  st,
  run,
  conclusive,
  phrase,
  techName,
  excluded,
  onExclude,
  onOpenCase,
  showRefs,
}: {
  st: EnrichedStatementResult;
  run: VerifyRunRecord;
  conclusive: boolean;
  phrase: StatementPhrasePair;
  techName: (key: string) => string;
  excluded: readonly string[];
  onExclude?: (keys: string[], names: Record<string, string>) => void;
  onOpenCase?: (key: string, name: string) => void;
  showRefs: boolean;
}) {
  const { alt, against, hasCond, hint, nums, numsNote, reason } = buildStatementSummary(st, run, phrase);
  const minLiftNum = st.params.minLift ? Number(st.params.minLift) : null;
  const reqSample =
    st.kind === "association" && st.table && minLiftNum
      ? (() => {
          const total = st.table.featureAndLabel + st.table.featureOnly + st.table.labelOnly + st.table.neither;
          const baseRate = total > 0 ? (st.table.featureAndLabel + st.table.labelOnly) / total : 0;
          return baseRate > 0
            ? twoProportionSampleSize(Math.min(0.99, baseRate * minLiftNum), baseRate, String(st.params.alpha || "0.01"), alt)
            : null;
        })()
      : null;

  return (
    <section className="xy-verify-card flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-xy-border pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="xy-telemetry-num rounded border border-xy-border px-1.5 py-0.5 text-[11px] text-xy-text-muted">{st.id}</span>
            <h4 className="m-0 font-serif text-base font-semibold text-xy-text">{st.title || `命题 ${st.id}`}</h4>
          </div>
          <div className="xy-telemetry-num mt-1 text-[11px] text-xy-text-muted">
            纳入 {st.population} 人 · 无法判定 {st.unknown} 人
            {st.whereUnknown > 0 ? ` · 人群条件未知 ${st.whereUnknown} 人` : ""}
          </div>
        </div>
        <VerdictBadge kind={st.kind} verdict={st.verdict} conclusive={conclusive} />
      </div>

      {reason && <p className="m-0 text-xs leading-relaxed text-xy-text">{reason}</p>}
      <NumsStrip items={nums} note={numsNote} />
      {st.kind === "association" && <AssociationBars st={st} condLabel={phrase.cond} resultLabel={phrase.result} />}
      {st.kind === "rate" && st.verdict !== "insufficient" && <RateProportionBar st={st} hasCond={hasCond} />}
      {st.kind === "implication" && (st.counterexampleKeys || []).length > 0 && (
        <CounterexamplesList st={st} run={run} excluded={excluded} onExclude={onExclude} onOpenCase={onOpenCase} />
      )}

      <EvidenceChain st={st} run={run} techName={techName} against={against} showRefs={showRefs} predNames={st.names} />

      {st.kind === "association" && run.strata && run.strata.length >= 2 && (
        <details className="rounded-md border border-xy-border bg-xy-surface p-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-xy-text-secondary">
            各年代是否一致（Mantel–Haenszel 分层风险比）
          </summary>
          <div className="mt-2.5"><VerifyForestPlot strata={run.strata} /></div>
        </details>
      )}

      {st.kind === "association" && st.table && (
        <details className="rounded-md border border-xy-border bg-xy-surface p-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-xy-text-secondary">
            统计细节（四格表 · 精确 p · 提升倍数）
          </summary>
          <div className="mt-2.5 flex flex-col gap-2">
            <div className="flex flex-wrap gap-x-4 gap-y-1 xy-telemetry-num text-xy-text-secondary">
              <span>Fisher 精确 p = <b>{hint?.pMore ?? st.p}</b></span>
              {st.threshold && <span>校正门槛 = <b>{hint?.thresholdMore ?? st.threshold}</b></span>}
              <span>提升 Lift = <b>{st.lift}×</b></span>
              <span>比值比 OR = <b>{st.oddsRatio}</b></span>
            </div>
            <Table density="compact" containerProps={{ className: "xy-verify-table-wrap" }} className="xy-verify-table">
                <thead>
                  <tr><th>四格表（n = {st.n}）</th><th>结果：是</th><th>结果：否</th><th>合计</th><th>比例</th></tr>
                </thead>
                <tbody className="xy-telemetry-num">
                  <tr>
                    <td>有条件</td><td>{st.table.featureAndLabel}</td><td>{st.table.featureOnly}</td>
                    <td>{st.table.featureAndLabel + st.table.featureOnly}</td><td>{pctFmt(fracNum(st.rateWithFeature))}</td>
                  </tr>
                  <tr>
                    <td>没条件</td><td>{st.table.labelOnly}</td><td>{st.table.neither}</td>
                    <td>{st.table.labelOnly + st.table.neither}</td><td>{pctFmt(fracNum(st.rateWithoutFeature))}</td>
                  </tr>
                </tbody>
            </Table>
            {reqSample && (
              <p className="m-0 text-[11px] text-xy-text-muted">
                前瞻样本量估算（80% 把握检出 {minLiftNum}× 提升）：约需每组 <b>{reqSample}</b> 人。
              </p>
            )}
          </div>
        </details>
      )}
    </section>
  );
}

export function VerifyResults({
  run,
  stale = false,
  staleText,
  phrases,
  techName = techniqueLabelOf,
  excluded = [],
  onExclude,
  onOpenCase,
  refsFor = "",
  readonly = false,
}: VerifyResultsProps) {
  const conclusive = runConclusive(run);
  const partialMsg = partialReason(run);
  const blocked = castFailures(run).filter((f) => f.ok === 0);

  return (
    <div data-testid="verify-results" className={`flex flex-col gap-3${stale ? " opacity-75" : ""}`}>
      {stale && (
        <div role="status" className="rounded-md border border-xy-warning/50 bg-xy-surface-sunken px-3 py-2 text-xs text-xy-warning">
          {staleText || "命题已修改，下方仍是修改前的结果——请重新运行查看最新裁决。"}
        </div>
      )}
      <div className="xy-telemetry-num text-[11px] text-xy-text-muted">
        {run.mode === "certificate" ? "校验证明 · 指纹一致" : run.trial ? "试跑" : "本机运行"} ·{" "}
        {formatShortTime(run.at)} · 判定 {run.cases} 人
      </div>

      {blocked.length > 0 ? (
        <div className="rounded-md border border-xy-danger/50 bg-xy-surface p-3 text-xs text-xy-danger">
          <strong>这次没有结论：盘未起出</strong>
          <ul className="mt-1.5 mb-0 pl-4">
            {blocked.map((f) => (
              <li key={f.technique}>{techName(f.technique)}：{f.failed} 人均未起出盘（{f.reason}）</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <VerifyPlainVerdictCard run={run} />
          {!conclusive && partialMsg && (
            <div className="rounded-md border border-xy-warning/50 bg-xy-surface-sunken p-3 text-xs text-xy-warning">
              <strong>提醒：</strong>{partialMsg}
            </div>
          )}
          {run.certificate && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-xy-accent bg-xy-accent-soft p-2.5 text-xs text-xy-text">
              <ShieldCheck className="size-4 text-xy-accent" />
              <span>{run.note || "已通过校验证明签名与精确重算核验"}</span>
              <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                指纹 {String(run.certificate.fingerprints?.claim || "").slice(0, 12)}
              </span>
            </div>
          )}
          {run.statements.map((st) => (
            <StatementResultCard
              key={st.id}
              st={st as EnrichedStatementResult}
              run={run}
              conclusive={conclusive}
              phrase={phrases?.[st.id] || { cond: "条件", result: "结果" }}
              techName={techName}
              excluded={excluded}
              onExclude={readonly ? undefined : onExclude}
              onOpenCase={onOpenCase}
              showRefs={Boolean(refsFor && !stale && !readonly && st.id === refsFor)}
            />
          ))}
        </>
      )}

      {run.definitions.length > 0 && (
        <details open={!conclusive || run.definitions.some((d) => !d.yes || !d.no)} className="xy-verify-card text-xs">
          <summary className="cursor-pointer font-semibold text-xy-text-muted">
            判据有没有写准（{run.definitions.map((d) => `${d.name} ${d.yes} 是`).join(" · ")}）
          </summary>
          <Table density="compact" containerProps={{ className: "xy-verify-table-wrap mt-2.5" }} className="xy-verify-table">
              <thead>
                <tr><th>判据名</th><th>是</th><th>否</th><th>未知</th><th>样本示例</th></tr>
              </thead>
              <tbody className="xy-telemetry-num">
                {run.definitions.map((d) => {
                  const ex = run.examples?.find((e) => e.name === d.name);
                  return (
                    <tr key={d.name}>
                      <td className="font-semibold text-xy-text">{d.name}</td>
                      <td>{d.yes}</td><td>{d.no}</td><td>{d.unknown}</td>
                      <td className="font-sans text-xy-text-secondary">
                        {ex && ex.yes.length > 0
                          ? ex.yes.slice(0, 3).map((x) => `${x.name || x.key}${x.hit ? `「${x.hit.slice(0, 24)}」` : ""}`).join("、")
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
          </Table>
        </details>
      )}
    </div>
  );
}
