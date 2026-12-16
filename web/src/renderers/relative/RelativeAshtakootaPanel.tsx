import { Table as SharedTable } from "@/components/ui/table";
import { Sparkles, RotateCw } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { StudioReadingCard, StudioReadingDeck } from "../../components/workbench";
import type { RelativePair } from "../../platform/relative/relativeMobile";
import { ashtakootaCancelLabel, ashtakootaSideForPair, defaultAshtakootaSide, KOOTA_LABELS, rememberAshtakootaSide,
  requestAshtakootaScore, subscribeAshtakootaSide, type AshtakootaSide, type ScoredAshtakootaPair } from "../../platform/relative/ashtakoota";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { INDIA_AYANAMSA_OPTIONS } from "../../platform/india/ayanamsaOptions";
import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { AstroSidebarSelect } from "../astroSettings/AstroSidebarSelect";
import { RelativeObservatoryGauge } from "./RelativeObservatoryGauge";
import {
  KOOTA_PLAIN_GUIDE,
  RELATIVE_MODE_GUIDE,
  ashtakootaBandLabel,
  nakshatraZhName,
} from "./relativePlainCopy";
import { NO_PARTNERS_TEXT, resolveRelativePartners, sanitizeText, type RelativePanelProps, type RelativeStudioProps } from "./relativePanelCommon";

function formatAyanamsaName(id: string): string {
  const key = String(id || "").trim().toLowerCase();
  const matched = INDIA_AYANAMSA_OPTIONS.find(option => String(option.value).toLowerCase() === key);
  return matched ? matched.label : id || "拉希里岁差";
}

function doshaZhLabel(koota: string): string {
  if (koota === "Nadi") return "脉象冲克（Nadi）";
  if (koota === "Bhakoot") return "宫位冲克（Bhakoot）";
  return `${koota} 冲克`;
}

function ashtakootaText(result: ScoredAshtakootaPair, pair: RelativePair): string {
  const ayanLabel = formatAyanamsaName(result.ayanamsa);
  const header = `合计 ${result.total} / 36（另一套传统表 ${result.classicTotal}），岁差 ${ayanLabel}`;
  const names = `男方：${result.maleSide === "inner" ? "星盘 A" : "星盘 B"}；月亮 ${ZODIAC_SIGNS[result.groomSign].zh} 第 ${result.groomNakshatra} 宿；女方：月亮 ${ZODIAC_SIGNS[result.brideSign].zh} 第 ${result.brideNakshatra} 宿`;
  const doshas = result.doshas.filter(d => d.present).map(d => `提示${doshaZhLabel(d.koota)}（该项 0 分）；${d.cancel.length ? `满足化解条件：${d.cancel.map(ashtakootaCancelLabel).join("、")}` : "没有满足本页列出的化解条件"}`);
  return ["[关系起盘信息]", `星盘A：${sanitizeText(pair.a.name)} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude} ${pair.a.latitude}`,
    `星盘B：${sanitizeText(pair.b.name)} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude} ${pair.b.latitude}`,
    "", "[八重合]", header, names, "| 项 | 满分 | 通行表 | 传统表 |", "| --- | --- | --- | --- |",
    ...result.rows.map(row => `| ${KOOTA_LABELS[row.name]}（${row.name}） | ${row.max} | ${row.score} | ${row.classic} |`),
    ...(doshas.length ? [...doshas, "化解条件只作标注，分数照原样；各家认不认、认哪几条说法不一。"] : ["脉、星座距两项均不为 0 分，无脉象或宫位冲克"])].join("\n");
}

export function RelativeAshtakootaPanel({ chart, partners, mobileSettings, renderStudio, viewMode = "plain", onSwitchPro, onAskPrompt, onOpenMobileDetails }: RelativePanelProps & RelativeStudioProps & { mobileSettings?: ReactNode }) {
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

  const proDetails = result && <div className="relative-ashtakoota-details">
    <div className="relative-score-card"><div className="relative-score-card-title">八项得分</div>
      {result.rows.map(row => <div className="relative-ashtakoota-progress" key={row.name}>
        <div><span>{KOOTA_LABELS[row.name]}</span><span className="xy-telemetry-num">{row.score} / {row.max}</span></div>
        <progress aria-label={`${KOOTA_LABELS[row.name]}得分`} value={row.score} max={row.max} />
      </div>)}
    </div>
    <div className="relative-score-card"><SharedTable density="compact" className="relative-score-table" aria-label="八重合评分表">
      <thead><tr><th>项</th><th>满分</th><th>通行表</th><th>传统表</th></tr></thead>
      <tbody>{result.rows.map(row => <tr key={row.name}><th scope="row">{KOOTA_LABELS[row.name]}（{row.name}）</th><td className="xy-telemetry-num">{row.max}</td><td className="xy-telemetry-num">{row.score}</td><td className="xy-telemetry-num">{row.classic}</td></tr>)}</tbody>
    </SharedTable></div>
    <div className="relative-score-card relative-ashtakoota-doshas"><div className="relative-score-card-title">古印冲克检核</div>
      {result.doshas.some(d => d.present) ? result.doshas.filter(d => d.present).map(d => <p key={d.koota}>
        <strong>提示{doshaZhLabel(d.koota)}</strong>（该项 0 分）<br />
        {d.cancel.length ? `满足化解条件：${d.cancel.map(ashtakootaCancelLabel).join("、")}` : "没有满足本页列出的化解条件"}
      </p>) : <p>脉、星座距两项均不为 0 分，无脉象或宫位冲克。</p>}
      {result.doshas.some(d => d.present) && <p>化解条件只作标注，分数照原样；各家认不认、认哪几条说法不一。</p>}
    </div>
  </div>;

  if (renderStudio) {
    const band = result ? ashtakootaBandLabel(result.total) : null;
    const presentDoshas = result ? result.doshas.filter((d) => d.present) : [];
    const nameA = sanitizeText(pair?.a.name || chart?.params?.name || "星盘A");
    const nameB = sanitizeText(pair?.b.name || chart?.params?.secondName || "星盘B");
    const groomLabel = side === "inner" ? `男方 · ${nameA}` : `男方 · ${nameB}`;
    const brideLabel = side === "inner" ? `女方 · ${nameB}` : `女方 · ${nameA}`;

    const studioStage = (
      <div className="relative-quant-stage">
        <div className="relative-score-card relative-ashtakoota-summary relative-quant-hero-card">
          <div className="relative-quant-hero-head">
            <div>
              <span className="relative-quant-eyebrow">{RELATIVE_MODE_GUIDE.ashtakoota.eyebrow}</span>
              <div className="relative-score-card-title">八重合</div>
            </div>
            <div className="relative-ashtakoota-side-ctrl">
              <AstroSidebarSelect
                label="男方"
                value={side}
                onChange={(next: AshtakootaSide) => {
                  if (pair) rememberAshtakootaSide(pair, next, fallback);
                }}
                options={[{ value: "inner", label: "星盘 A" }, { value: "outer", label: "星盘 B" }]}
                disabled={!pair}
              />
            </div>
          </div>

          <RelativeObservatoryGauge
            value={result ? result.total : null}
            max={36}
            benchmark={18}
            benchmarkLabel="基准 18"
            displayText={result ? `${result.total} / 36` : "-"}
            bandLabel={band?.label}
            tone={band?.tone ?? "neutral"}
            ariaLabel={result ? `八重合总分 ${result.total} / 36` : "八重合 36 分仪表盘"}
            subtitle={result ? (
              <>
                <span>岁差 {formatAyanamsaName(result.ayanamsa)}</span>
                <span> · </span>
                <span className="whitespace-nowrap">传统表 {result.classicTotal} / 36</span>
              </>
            ) : "月亮宿与月亮座均使用恒星黄道"}
          />

          {result && (
            <div className="relative-nakshatra-pair">
              <div className="relative-nakshatra-box is-a">
                <span className="relative-nakshatra-role">{groomLabel}</span>
                <strong>
                  <ZodiacIcon sign={result.groomSign} variant="medallion" tone="element" size={24} />
                  <span>{ZODIAC_SIGNS[result.groomSign].zh}座</span>
                </strong>
                <small>{nakshatraZhName(result.groomNakshatra)} · 第 {result.groomNakshatra} 宿</small>
              </div>
              <div className="relative-nakshatra-box is-b">
                <span className="relative-nakshatra-role">{brideLabel}</span>
                <strong>
                  <ZodiacIcon sign={result.brideSign} variant="medallion" tone="element" size={24} />
                  <span>{ZODIAC_SIGNS[result.brideSign].zh}座</span>
                </strong>
                <small>{nakshatraZhName(result.brideNakshatra)} · 第 {result.brideNakshatra} 宿</small>
              </div>
            </div>
          )}

          {!pair && <p role="status" className="relative-studio-status">{NO_PARTNERS_TEXT}</p>}
          {loading && <p role="status" className="relative-studio-status">正在计算双方恒星黄道月亮…</p>}
          {current?.error && <p role="alert" className="relative-studio-alert">八重合计算失败：{current.error}</p>}
          {current?.error && (
            <Button type="button" size="sm" variant="outline" onClick={() => setRevision(value => value + 1)}>
              <RotateCw size={13} aria-hidden="true" />
              <span>重新计算</span>
            </Button>
          )}
        </div>
      </div>
    );

    const ashtakootaAiPrompt = result
      ? `请结合古印度占星八重合实算结果（合计 ${result.total}/36，传统表 ${result.classicTotal}/36，岁差 ${formatAyanamsaName(result.ayanamsa)}；${presentDoshas.length ? `提示${presentDoshas.map(d => doshaZhLabel(d.koota)).join("、")}` : "无脉象或宫位冲克"}）用平和务实的语言解读「${nameA}」与「${nameB}」的日常节律默契与相处建议。`
      : `请解读「${nameA}」与「${nameB}」的印度占星八重合配对要点。`;

    const studioDeck = !result ? null : viewMode === "pro" ? (
      <div className="relative-ashtakoota-pro-deck">{proDetails}</div>
    ) : (
      <StudioReadingDeck
        testId="relative-ashtakoota-plain-deck"
        ariaLabel="八重合简明解读舱"
        proSwitchPrompt={{
          text: "查看「通行表 vs 传统表」完整八重合评分对照表？",
          buttonLabel: "切换专业合盘",
          onSwitch: () => onSwitchPro?.(),
        }}
      >
        <StudioReadingCard
          eyebrow="古印冲克检核"
          title={presentDoshas.length > 0 ? `检测到 ${presentDoshas.length} 项传统冲克提示` : "无脉象或宫位冲克"}
        >
          {presentDoshas.length > 0 ? (
            <div className="relative-dosha-list">
              {presentDoshas.map((d) => (
                <div key={d.koota} className={`relative-dosha-box${d.cancel.length ? " is-cancelled" : " is-active"}`}>
                  <div className="relative-dosha-head">
                    <strong>{doshaZhLabel(d.koota)} · 0 分</strong>
                    <span className={`relative-dosha-pill${d.cancel.length ? " is-good" : " is-warn"}`}>
                      {d.cancel.length ? "命中传统化解条件" : "未命中本页化解条件"}
                    </span>
                  </div>
                  <p className="relative-plain-lead">
                    {d.cancel.length
                      ? `满足化解条件：${d.cancel.map(ashtakootaCancelLabel).join("、")}`
                      : "没有满足本页列出的化解条件。"}
                  </p>
                </div>
              ))}
              <p className="relative-plain-callout">
                化解条件只作标注，分数照原样；各家认不认、认哪几条说法不一。
              </p>
            </div>
          ) : (
            <p className="relative-plain-lead">
              脉（Nadi）与星座距（Bhakoot）两项均不为 0 分，未触发传统冲克提示。
            </p>
          )}
        </StudioReadingCard>

        <StudioReadingCard eyebrow="八维拆解 · 满分 36" title="从日常节律到长久共鸣">
          <div className="relative-koota-plain-list">
            {result.rows.map((row) => {
              const guide = KOOTA_PLAIN_GUIDE[row.name];
              const pct = row.max > 0 ? Math.round((row.score / row.max) * 100) : 0;
              return (
                <div key={row.name} className="relative-koota-plain-item">
                  <div className="relative-koota-plain-head">
                    <span className="relative-koota-plain-name">
                      <strong>{KOOTA_LABELS[row.name]}</strong>
                      {guide && <small>· {guide.short}</small>}
                    </span>
                    <span className="relative-koota-plain-score xy-telemetry-num">
                      {row.score} / {row.max}
                    </span>
                  </div>
                  <div className="relative-koota-meter-track" aria-hidden="true">
                    <span className={`relative-koota-meter-fill${pct >= 65 ? " is-good" : pct === 0 ? " is-tension" : ""}`} style={{ width: `${pct}%` }} />
                  </div>
                  {guide && <p className="relative-koota-plain-desc">{guide.meaning}</p>}
                </div>
              );
            })}
          </div>
        </StudioReadingCard>

        <StudioReadingCard eyebrow="灵枢 AI · 八重合解读" title="结合恒星月亮与八维得分发问">
          <div className="relative-plain-ai-list">
            <Button type="button" size="sm" variant="outline" className="relative-plain-ai-btn" onClick={() => onAskPrompt?.(ashtakootaAiPrompt)}>
              <Sparkles size={13} aria-hidden="true" />
              <span>详析八重合 {result.total}/36 得分与亮点</span>
            </Button>
          </div>
        </StudioReadingCard>
      </StudioReadingDeck>
    );

    const mobileSummary = result ? (
      <div className="relative-mobile-summary-card" aria-label="八重合速览">
        <div className="relative-mobile-summary-head">
          <span className="relative-mobile-summary-title">{band?.label ?? "八重合"}</span>
          <span className="relative-mobile-summary-stats xy-telemetry-num">
            {presentDoshas.length > 0 ? `${presentDoshas.length} 项冲克提示` : "无冲克"}
          </span>
        </div>
        <div className="relative-mobile-summary-line">
          <span>男方 {ZODIAC_SIGNS[result.groomSign].zh}座 · 女方 {ZODIAC_SIGNS[result.brideSign].zh}座</span>
          <span className="xy-telemetry-num">传统表 {result.classicTotal}</span>
        </div>
        {onOpenMobileDetails && (
          <button type="button" className="relative-mobile-summary-link" onClick={onOpenMobileDetails}>
            展开八维解读与评分对照表 →
          </button>
        )}
      </div>
    ) : null;

    return (
      <section className="relative-score relative-ashtakoota-studio-region" aria-label="八重合">
        {renderStudio({
          stage: studioStage,
          deck: studioDeck,
          mobileSummary,
          hasResult: Boolean(result),
          aiPrompt: ashtakootaAiPrompt,
        })}
      </section>
    );
  }

  const summary = <div className="relative-score-card relative-ashtakoota-summary">
    <div className="relative-score-card-title">八重合</div>
    <div className="relative-score-number">{result ? `${result.total} / 36` : "-"}</div>
    <p>月亮宿和月亮座均使用恒星黄道{result ? `，岁差 ${formatAyanamsaName(result.ayanamsa)}；另一套传统表合计 ${result.classicTotal}` : ""}。</p>
    <AstroSidebarSelect label="男方" value={side} onChange={(next: AshtakootaSide) => {
      if (pair) rememberAshtakootaSide(pair, next, fallback);
    }} options={[{ value:"inner", label:"星盘 A" }, { value:"outer", label:"星盘 B" }]} disabled={!pair} />
    {!pair && <p role="status">{NO_PARTNERS_TEXT}</p>}
    {loading && <p role="status">正在计算双方恒星黄道月亮…</p>}
    {current?.error && <p role="alert">八重合计算失败：{current.error}</p>}
    {current?.error && <Button variant="outline" size="sm" type="button" onClick={() => setRevision(value => value + 1)}>重新计算</Button>}
  </div>;
  return <section className="relative-score" aria-label="八重合">
    <ResponsiveWorkbench title="八重合" className="relative-score-workbench" showSettings={Boolean(mobileSettings)} settings={mobileSettings}
      stage={summary} showDetails={Boolean(result)} details={proDetails} desktopContent={<>{summary}{proDetails}</>} />
  </section>;
}
