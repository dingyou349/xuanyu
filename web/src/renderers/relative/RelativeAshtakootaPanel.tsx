import { Table as SharedTable } from "@/components/ui/table";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import type { RelativePair } from "../../platform/relative/relativeMobile";
import { ashtakootaCancelLabel, ashtakootaSideForPair, defaultAshtakootaSide, KOOTA_LABELS, rememberAshtakootaSide,
  requestAshtakootaScore, subscribeAshtakootaSide, type AshtakootaSide, type ScoredAshtakootaPair } from "../../platform/relative/ashtakoota";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { INDIA_AYANAMSA_OPTIONS } from "../vedic/vedicConstants";
import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { AstroSidebarSelect } from "../astroSettings/AstroSidebarSelect";
import { NO_PARTNERS_TEXT, resolveRelativePartners, sanitizeText, type RelativePanelProps } from "./relativePanelCommon";
import "./relative-ashtakoota.css";

function ashtakootaText(result: ScoredAshtakootaPair, pair: RelativePair): string {
  const header = `合计 ${result.total} / 36（另一套传统表 ${result.classicTotal}），岁差 ${result.ayanamsa}`;
  const names = `男方：${result.maleSide === "inner" ? "星盘 A" : "星盘 B"}；月亮 ${ZODIAC_SIGNS[result.groomSign].zh} 第 ${result.groomNakshatra} 宿；女方：月亮 ${ZODIAC_SIGNS[result.brideSign].zh} 第 ${result.brideNakshatra} 宿`;
  const doshas = result.doshas.filter(d => d.present).map(d => `有 ${d.koota} Dosha（该项 0 分）；${d.cancel.length ? `满足化解条件：${d.cancel.map(ashtakootaCancelLabel).join("、")}` : "没有满足本页列出的化解条件"}`);
  return ["[关系起盘信息]", `星盘A：${sanitizeText(pair.a.name)} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude} ${pair.a.latitude}`,
    `星盘B：${sanitizeText(pair.b.name)} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude} ${pair.b.latitude}`,
    "", "[八重合]", header, names, "| 项 | 满分 | 通行表 | 传统表 |", "| --- | --- | --- | --- |",
    ...result.rows.map(row => `| ${KOOTA_LABELS[row.name]}（${row.name}） | ${row.max} | ${row.score} | ${row.classic} |`),
    ...(doshas.length ? [...doshas, "化解条件只作标注，分数照原样；各家认不认、认哪几条说法不一。"] : ["脉、星座距两项都不是 0 分，没有 Nadi / Bhakoot Dosha"])].join("\n");
}

export function RelativeAshtakootaPanel({ chart, partners, mobileSettings }: RelativePanelProps & { mobileSettings?: ReactNode }) {
  const pair = useMemo(() => resolveRelativePartners({ chart, partners }), [chart, partners]);
  const source = chart?.params || {};
  const nested = source.options && typeof source.options === "object" && !Array.isArray(source.options) ? source.options as Record<string, unknown> : {};
  const values = { ...nested, ...source };
  const requestedMode = String(values.siderealAyanamsa || "").trim().toLowerCase();
  const mode = INDIA_AYANAMSA_OPTIONS.some(option => option.value === requestedMode) ? requestedMode : "lahiri";
  const fallback = defaultAshtakootaSide(values.gender, values.secondGender);
  const side = useSyncExternalStore(subscribeAshtakootaSide,
    () => ashtakootaSideForPair(pair, values.gender, values.secondGender), () => fallback);
  const [revision, setRevision] = useState(0);
  const key = JSON.stringify({ pair, mode, side, revision });
  const [fetched, setFetched] = useState<{ key:string; result?:ScoredAshtakootaPair; error?:string } | null>(null);
  const current = fetched?.key === key ? fetched : null;
  const loading = !!pair && !current;
  const result = current?.result;

  useEffect(() => {
    const requested = JSON.parse(key) as { pair:RelativePair | null; mode:string; side:AshtakootaSide };
    if (!requested.pair) return;
    let cancelled = false;
    invalidateTechniqueSnapshot("relative");
    requestAshtakootaScore(requested.pair, requested.mode, requested.side).then(result => {
      if (!cancelled) setFetched({ key, result });
    }).catch(error => { if (!cancelled) setFetched({ key, error:error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key]);

  useEffect(() => {
    if (!pair || !result) return;
    const text = ashtakootaText(result, pair);
    saveMiscSnapshot("relative", text, { tab:"Ashtakoota", relation:"八重合" });
    return registerAiSnapshot("relative.ashtakoota", () => ({ id:"relative.ashtakoota", title:"八重合", text }));
  }, [pair, result]);

  const summary = <div className="relative-score-card relative-ashtakoota-summary">
    <div className="relative-score-card-title">八重合</div>
    <div className="relative-score-number">{result ? `${result.total} / 36` : "-"}</div>
    <p>月亮宿和月亮座均使用恒星黄道{result ? `，岁差 ${result.ayanamsa}；另一套传统表合计 ${result.classicTotal}` : ""}。</p>
    <AstroSidebarSelect label="男方" value={side} onChange={(next: AshtakootaSide) => {
      if (pair) rememberAshtakootaSide(pair, next, fallback);
    }} options={[{ value:"inner", label:"星盘 A" }, { value:"outer", label:"星盘 B" }]} disabled={!pair} />
    {!pair && <p role="status">{NO_PARTNERS_TEXT}</p>}
    {loading && <p role="status">正在计算双方恒星黄道月亮…</p>}
    {current?.error && <p role="alert">八重合计算失败：{current.error}</p>}
    {current?.error && <Button unstyled type="button" onClick={() => setRevision(value => value + 1)}>重新计算</Button>}
  </div>;
  const details = result && <div className="relative-ashtakoota-details">
    <div className="relative-score-card"><div className="relative-score-card-title">八项得分</div>
      {result.rows.map(row => <div className="relative-ashtakoota-progress" key={row.name}>
        <div><span>{KOOTA_LABELS[row.name]}</span><span>{row.score} / {row.max}</span></div>
        <progress aria-label={`${KOOTA_LABELS[row.name]}得分`} value={row.score} max={row.max} />
      </div>)}
    </div>
    <div className="relative-score-card"><SharedTable density="compact" className="relative-score-table" aria-label="八重合评分表">
      <thead><tr><th>项</th><th>满分</th><th>通行表</th><th>传统表</th></tr></thead>
      <tbody>{result.rows.map(row => <tr key={row.name}><th scope="row">{KOOTA_LABELS[row.name]}（{row.name}）</th><td>{row.max}</td><td>{row.score}</td><td>{row.classic}</td></tr>)}</tbody>
    </SharedTable></div>
    <div className="relative-score-card relative-ashtakoota-doshas"><div className="relative-score-card-title">Dosha</div>
      {result.doshas.some(d => d.present) ? result.doshas.filter(d => d.present).map(d => <p key={d.koota}>
        <strong>有 {d.koota === "Nadi" ? "Nadi Dosha（脉）" : "Bhakoot Dosha（星座距）"}</strong>（该项 0 分）<br />
        {d.cancel.length ? `满足化解条件：${d.cancel.map(ashtakootaCancelLabel).join("、")}` : "没有满足本页列出的化解条件"}
      </p>) : <p>脉、星座距两项都不是 0 分，没有 Nadi / Bhakoot Dosha。</p>}
      {result.doshas.some(d => d.present) && <p>化解条件只作标注，分数照原样；各家认不认、认哪几条说法不一。</p>}
    </div>
  </div>;
  return <section className="relative-score" aria-label="八重合">
    <ResponsiveWorkbench title="八重合" className="relative-score-workbench" showSettings={Boolean(mobileSettings)} settings={mobileSettings}
      stage={summary} showDetails={Boolean(result)} details={details} desktopContent={<>{summary}{details}</>} />
  </section>;
}
