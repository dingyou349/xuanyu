import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { AspectPatternIcon } from "@/components/shared/EasternSymbolIcon";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { fetchFailed, notFetched } from "../degradeCopy";
import { buildPatternOverview } from "../../ai/original/astro/astroPatternOverview";
import { useVoidClassical } from "../astroSettings/astroInfoDisplayStore";
import { asRecord } from "../astro/astroTypes";
import {
  analysisParamsOf,
  analysisResultOf,
  fixedStarSnapshot,
  Glyph,
  onlyRulExaltEnabled,
  patternTitle,
  pointLabel,
  ReferenceGlyphContext,
  SignGlyph,
  subscribeClassical,
  type AnalysisResponseData,
  type PatternRow,
} from "./DeckPatternsShared";
import {
  AspectDynamicsSection,
  ClassicalPatternsSection,
  PatternOverviewCards,
  type PatternOverviewData,
} from "./DeckPatternsOverviewSections";
import {
  AccidentalDignitySection,
  AlmutemSection,
  BabylonianSection,
  DistributionSection,
  EgyptianSection,
  FixedStarsSection,
  LotsSection,
  PlanetaryHoursSection,
  TemperamentSection,
  TopicAlmutenSection,
} from "./DeckPatternsAnalysisSections";

export interface DeckPatternsTabProps {
  elements: { 火: number; 土: number; 风: number; 水: number };
  modalities: { 基本: number; 固定: number; 变动: number };
  chartData?: unknown;
  referenceLayout?: boolean;
}

const ELEMENT_COLOR = {
  火: ZODIAC_SIGNS[0].color,
  土: ZODIAC_SIGNS[1].color,
  风: ZODIAC_SIGNS[2].color,
  水: ZODIAC_SIGNS[3].color,
};

function Distribution({ counts, total, colors }: { counts: Record<string, number>; total: number; colors?: Record<string, string> }) {
  return <>
    <div className="astro-deck-distribution">
      {Object.entries(counts).map(([label, count]) => (
        <div className="astro-deck-distribution-cell" key={label}>
          <span>{label} <strong>{count}</strong></span>
          <span className="astro-deck-distribution-track" aria-hidden="true">
            <span style={{
              inlineSize: `${(count / total) * 100}%`,
              backgroundColor: colors?.[label],
            }} />
          </span>
        </div>
      ))}
    </div>
    <p className="astro-deck-distribution-total">共 {total} 颗已计入星体</p>
  </>;
}

export function DeckPatternsTab({ elements, modalities, chartData, referenceLayout = false }: DeckPatternsTabProps) {
  const voidClassical = useVoidClassical();
  const fixedStarSettings = useSyncExternalStore(subscribeClassical, fixedStarSnapshot, () => "1|flat");
  const planetTotal = elements.火 + elements.土 + elements.风 + elements.水;
  const [patterns, setPatterns] = useState<PatternRow[] | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResponseData | null>(null);
  const [error, setError] = useState("");
  const [degrade, setDegrade] = useState<"missing" | "failed">("failed");
  const [loading, setLoading] = useState(false);
  const [retryRevision, setRetryRevision] = useState(0);

  useEffect(() => {
    const params = analysisParamsOf(chartData, voidClassical);
    if (!params) {
      setPatterns(null);
      setAnalysis(null);
      setError("缺当前盘真实起盘参数（日期/时间/时区/经纬度），不发起格局检测。");
      setDegrade("missing");
      setLoading(false);
      return undefined;
    }
    let gone = false;
    setPatterns(null);
    setAnalysis(null);
    setError("");
    setLoading(true);
    invokeUniversalBackendRpc<unknown>("astroextra/analysis", params)
      .then((response) => {
        const result = analysisResultOf(response);
        const rows = result?.patterns;
        if (!Array.isArray(rows)) {
          throw new Error("返回结果不含 patterns 段");
        }
        if (!gone) { setPatterns(rows); setAnalysis(result); }
      })
      .catch((err) => {
        if (!gone) { setDegrade("failed"); setError(err instanceof Error ? err.message : String(err)); }
      })
      .finally(() => {
        if (!gone) setLoading(false);
      });
    return () => {
      gone = true;
    };
  }, [chartData, voidClassical, fixedStarSettings, retryRevision]);

  let overview: PatternOverviewData | null = null;
  const resultObj = asRecord(asRecord(chartData).result);
  if (resultObj.chart) {
    try {
      const ov = buildPatternOverview(resultObj.chart, resultObj, { onlyRulExalt: onlyRulExaltEnabled() }) as PatternOverviewData | null;
      overview = ov && !ov.empty ? ov : null;
    } catch {
      overview = null;
    }
  }

  return (
    <ReferenceGlyphContext.Provider value={referenceLayout}>
      <div className="deck-tab-content deck-patterns-pane">
        {!referenceLayout && (
          <div className="deck-section-header">
            <span className="eyebrow">CHART GEOMETRY & PATTERNS</span>
            <h4>格局分析</h4>
          </div>
        )}
        <div className="pattern-cards">
          {!referenceLayout && <>
            <div className="pattern-eval-card">
              <h5>元素分布</h5>
              {planetTotal > 0 ? (
                <Distribution counts={elements} total={planetTotal} colors={ELEMENT_COLOR} />
              ) : (
                <p>无已计入星体，无法统计元素分布</p>
              )}
            </div>
            <div className="pattern-eval-card">
              <h5>三形态分布</h5>
              {planetTotal > 0 ? (
                <Distribution counts={modalities} total={planetTotal} />
              ) : (
                <p>无已计入星体，无法统计三形态分布</p>
              )}
            </div>
          </>}

          <div className="pattern-eval-card" data-pattern-source="astroextra/analysis">
            <h5>{referenceLayout ? "相位格局" : "✦ 相位格局"}</h5>
            {loading ? <p role="status">{referenceLayout ? "正在加载格局…" : "正在请求真实格局检测…"}</p> : null}
            {!loading && error ? (
              <p role="alert">
                {degrade === "missing" ? notFetched(error) : fetchFailed(error)}
                {referenceLayout && degrade === "failed" && (
                  <> <ShadcnButton unstyled type="button" onClick={() => setRetryRevision((value) => value + 1)}>重试</ShadcnButton></>
                )}
              </p>
            ) : null}
            {!loading && !error && patterns !== null && patterns.length === 0 ? (
              <p role="status">{referenceLayout ? "未检出主要格局。" : "未检出几何格局：引擎在真实盘面上返回 0 条（大三角 / T 三角 / 大十字等）。"}</p>
            ) : null}
            {!loading && !error && patterns !== null && patterns.length > 0 && referenceLayout ? (
              <ul className="pattern-reference-list" aria-label="相位格局">
                {patterns.map((pattern, index) => (
                  <li key={`${pattern.type || "pattern"}-${index}`} data-pattern-type={pattern.type || ""}>
                    <strong className="inline-flex items-center gap-1.5">
                      <AspectPatternIcon pattern={pattern.type || pattern.label} size={18} />
                      <span>{pattern.label || pattern.type || "未标注格局"}</span>
                    </strong>
                    {Array.isArray(pattern.points) && pattern.points.length > 0 && (
                      <div>
                        {pattern.points.map((point, pointIndex) => (
                          <React.Fragment key={pointIndex}>
                            {pointIndex > 0 && " / "}<Glyph id={point} />
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                    {pattern.apex && <div>顶点：<Glyph id={pattern.apex} /></div>}
                    {pattern.sign && <div>星座：<SignGlyph sign={pattern.sign} /></div>}
                    {pattern.span !== undefined && Number.isFinite(Number(pattern.span)) && <div>跨度：{Number(pattern.span).toFixed(2)}°</div>}
                  </li>
                ))}
              </ul>
            ) : null}
            {!loading && !error && patterns !== null && patterns.length > 0 && !referenceLayout ? (
              <div>
                <p style={{ fontSize: 12 }}>
                  引擎返回 {patterns.length} 条真实格局（原样展示，未增删、未改写）：
                </p>
                <ul aria-label="几何格局检测结果" style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.9 }}>
                  {patterns.map((pattern, index) => (
                    <li key={`${pattern.type || "pattern"}-${index}`} data-pattern-type={pattern.type || ""}>
                      <strong className="inline-flex items-center gap-1.5">
                        <AspectPatternIcon pattern={pattern.type || pattern.label} size={19} />
                        <span>{patternTitle(pattern)}</span>
                      </strong>
                      {Array.isArray(pattern.points) && pattern.points.length > 0 ? (
                        <>{"："}{pattern.points.map(pointLabel).join("、")}</>
                      ) : null}
                      {pattern.sign ? <> · 星座 {pattern.sign}</> : null}
                      {pattern.span !== undefined && Number.isFinite(Number(pattern.span))
                        ? <> · 跨度 {Number(pattern.span).toFixed(2)}°</>
                        : null}
                      {pattern.apex ? <> · 顶点 {pointLabel(pattern.apex)}</> : null}
                      {pattern.tail ? <> · 尾星 {pointLabel(pattern.tail)}</> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {analysis ? <ClassicalPatternsSection cp={analysis.classicalPatterns} /> : null}
          {overview ? <PatternOverviewCards data={overview} /> : null}
          {analysis ? <AspectDynamicsSection ad={analysis.aspectDynamics} /> : null}
          {analysis ? <AccidentalDignitySection rows={analysis.accidentalDignity} /> : null}
          {analysis ? <DistributionSection dist={analysis.distribution} /> : null}
          {analysis ? <AlmutemSection almutem={analysis.almutem} /> : null}
          {analysis ? <TopicAlmutenSection rows={analysis.topicAlmuten} /> : null}
          {analysis ? <PlanetaryHoursSection ph={analysis.planetaryHours} /> : null}
          {analysis ? <EgyptianSection eg={analysis.egyptianCalendar} /> : null}
          {analysis ? <TemperamentSection temp={analysis.temperament} /> : null}
          {analysis ? <LotsSection lots={analysis.extraLots} /> : null}
          {analysis ? <FixedStarsSection hits={analysis.fixedStarHits} /> : null}
          {analysis ? <BabylonianSection rows={analysis.babylonianStars} /> : null}
        </div>
      </div>
    </ReferenceGlyphContext.Provider>
  );
}
