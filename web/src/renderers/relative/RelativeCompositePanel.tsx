import { useEffect, useMemo, useState } from "react";
import { pcOperation } from "../../platform/tauriBridge";
import { partnerToOriginalParams } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import type { ThemeId } from "../../theme";
import { NO_PARTNERS_TEXT, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps, type RelativeStudioProps } from "./relativePanelCommon";
import { RelativeInspector } from "./RelativeInspector";
import { RelativeSinglePlainDeck } from "./RelativeSinglePlainDeck";
import { extractDerivedSinglePlainSummary } from "./relativePlainCopy";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";

interface CompositeChartResult {
  chart?: { objects?: unknown[]; houses?: unknown[] };
  compositeHouseNote?: string;
  [key: string]: unknown;
}

interface RelativePcEnvelope {
  response?: {
    ResultCode?: unknown;
    Result?: CompositeChartResult;
  };
}

export function RelativeCompositePanel({
  chart, theme, recalculateNonce = 0, wheelSettings, initialTab, onTabChange,
  initialEgyptState, onEgyptStateChange, renderStudio, viewMode = "plain",
  onSwitchPro, onAskPrompt, onOpenMobileDetails,
}: RelativePanelProps & RelativeInspectorProps & RelativeStudioProps & {
  theme?: ThemeId; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings;
}) {
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const params = chart?.params || {};
  const options = params.options && typeof params.options === "object" ? params.options as Record<string, unknown> : {};
  const request = pair ? {
    ...options, ...params, relative: 1,
    inner: partnerToOriginalParams(pair.a, params.gender ?? options.gender),
    outer: partnerToOriginalParams(pair.b, params.secondGender ?? options.secondGender),
  } : null;
  const key = JSON.stringify(request);
  const [state, setState] = useState<{ key: string; result?: CompositeChartResult; error?: string } | null>(null);
  const settings = useRelativeWheelSettings();

  useEffect(() => {
    let cancelled = false;
    setState(null);
    if (!key || key === "null") return () => { cancelled = true; };
    const requestParams = JSON.parse(key) as Record<string, unknown>;
    pcOperation<RelativePcEnvelope>({ version: 1, operation: "astro.relative", params: requestParams })
      .then((envelope) => {
        const result = envelope?.response?.Result;
        if (Number(envelope?.response?.ResultCode) !== 0 || !Array.isArray(result?.chart?.objects) ||
          !result.chart.objects.length || !Array.isArray(result?.chart?.houses) || !result.chart.houses.length) {
          throw new Error("组合盘结果缺少星体或宫位");
        }
        if (!cancelled) setState({ key, result });
      })
      .catch((error) => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key, recalculateNonce]);

  if (!pair) {
    const missing = <p role="alert">{NO_PARTNERS_TEXT}</p>;
    return renderStudio ? <>{renderStudio({ stage: missing, deck: null, hasResult: false })}</> : missing;
  }
  const pending = !state || state.key !== key;
  const result = pending ? undefined : state?.result;
  const chartData = result ? { ...chart, result } : undefined;
  const placeholder = pending ? <p role="status" className="relative-studio-status">正在计算组合盘…</p> :
    <p role="alert" className="relative-studio-alert">组合盘计算失败：{state?.error || "结果缺失"}</p>;
  const names: [string, string] = [pair.a.name || chart?.name || "星盘A", pair.b.name || "星盘B"];
  const wheelNode = <ReferenceSingleWheel chartData={chartData} theme={theme} settings={settings} wheelSettings={wheelSettings} placeholder={placeholder} />;
  const proDeck = chartData ? <AstroInfoDeck chartData={chartData} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} /> : null;

  if (renderStudio) {
    const plainSummary = extractDerivedSinglePlainSummary(chartData);
    const mobileSummary = plainSummary ? (
      <div className="relative-mobile-summary-card" aria-label="组合盘核心速览">
        <div className="relative-mobile-summary-head">
          <span className="relative-mobile-summary-title">组合盘核心落位</span>
          <span className="relative-mobile-summary-stats">{names[0]} × {names[1]}</span>
        </div>
        <div className="relative-mobile-anchor-chips">
          {plainSummary.anchors.slice(0, 3).map(({ key: k, item }) => item ? (
            <span key={k} className="relative-mobile-anchor-chip">
              {item.label} <strong><ZodiacIcon sign={item.signId} tone="element" size={14} />{item.signZh}</strong>
            </span>
          ) : null)}
        </div>
        {onOpenMobileDetails && (
          <button type="button" className="relative-mobile-summary-link" onClick={onOpenMobileDetails}>
            展开完整解读与星盘明细 →
          </button>
        )}
      </div>
    ) : null;
    return <>{renderStudio({
      stage: (
        <section aria-label="组合盘" className="relative-studio-wheel-section">
          {result?.compositeHouseNote && <p role="status" className="relative-studio-note-pill">{result.compositeHouseNote}</p>}
          <div className="relative-studio-wheel-frame">{wheelNode}</div>
        </section>
      ),
      deck: !chartData
        ? null
        : viewMode === "pro"
          ? <div className="relative-pro-single-deck">{proDeck}</div>
          : <RelativeSinglePlainDeck mode="composite" chartData={chartData} personNames={names} onSwitchPro={() => onSwitchPro?.()} onAskPrompt={(prompt) => onAskPrompt?.(prompt)} />,
      mobileSummary,
      hasResult: Boolean(chartData),
      aiPrompt: `请结合实算组合盘解读「${names[0]}」与「${names[1]}」这段关系的整体气质、核心共同目标与长期相处建议。`,
    })}</>;
  }

  return <section aria-label="组合盘">
    {result?.compositeHouseNote && <p role="status">{result.compositeHouseNote}</p>}
    <div className="relative-single-grid">
      {wheelNode}
      <RelativeInspector>{proDeck}</RelativeInspector>
    </div>
  </section>;
}
