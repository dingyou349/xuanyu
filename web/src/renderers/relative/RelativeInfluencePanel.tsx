import { useEffect, useMemo, useState } from "react";
import { pcOperation } from "../../platform/tauriBridge";
import { partnerToOriginalParams } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import type { ThemeId } from "../../theme";
import { DualTabs, NO_PARTNERS_TEXT, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps, type RelativeSideProps, type RelativeStudioProps } from "./relativePanelCommon";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import { RelativeInspector } from "./RelativeInspector";
import { RelativeSinglePlainDeck } from "./RelativeSinglePlainDeck";
import { extractDerivedSinglePlainSummary } from "./relativePlainCopy";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";
import { asNullableRecord } from "../astro/astroTypes";

interface InfluenceBody {
  params?: Record<string, unknown>;
  chart?: { objects?: unknown[]; houses?: unknown[] };
  [key: string]: unknown;
}

interface InfluenceResult {
  inner?: InfluenceBody;
  outer?: InfluenceBody;
}

interface InfluencePcEnvelope {
  response?: {
    ResultCode?: unknown;
    Result?: InfluenceResult;
  };
}

function isValidInfluenceBody(body: unknown): body is InfluenceBody {
  const b = asNullableRecord(body);
  const c = asNullableRecord(b?.chart);
  return Array.isArray(c?.objects) && c.objects.length > 0 && Array.isArray(c?.houses) && c.houses.length > 0;
}

export function RelativeInfluencePanel({
  chart, theme, fetchOnChange = false, recalculateNonce = 0, wheelSettings,
  side: controlledSide, onSideChange, showTabs = true, initialTab, onTabChange,
  initialEgyptState, onEgyptStateChange, renderStudio, viewMode = "plain",
  onSwitchPro, onAskPrompt, onOpenMobileDetails,
}: RelativePanelProps & RelativeInspectorProps & RelativeSideProps & RelativeStudioProps & {
  theme?: ThemeId; fetchOnChange?: boolean; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings;
}) {
  const [localSide, setLocalSide] = useState<"A" | "B">("A");
  const side = controlledSide ?? localSide;
  const setSide = onSideChange ?? setLocalSide;
  const settings = useRelativeWheelSettings();
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const params = chart?.params || {};
  const options = params.options && typeof params.options === "object" ? params.options as Record<string, unknown> : {};
  const request = pair ? {
    ...options, ...params, relative: 2,
    inner: partnerToOriginalParams(pair.a, params.gender ?? options.gender),
    outer: partnerToOriginalParams(pair.b, params.secondGender ?? options.secondGender),
  } : null;
  const key = JSON.stringify(request);
  const [state, setState] = useState<{ key: string; result?: InfluenceResult; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!fetchOnChange || key === "null") return () => { cancelled = true; };
    setState(null);
    pcOperation<InfluencePcEnvelope>({ version: 1, operation: "astro.relative", params: JSON.parse(key) as Record<string, unknown> }).then((envelope) => {
      const result = envelope?.response?.Result;
      if (Number(envelope?.response?.ResultCode) !== 0 || !isValidInfluenceBody(result?.inner) || !isValidInfluenceBody(result?.outer)) {
        throw new Error("影响盘结果缺少星体或宫位");
      }
      if (!cancelled) setState({ key, result });
    }).catch((error) => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key, fetchOnChange, recalculateNonce]);

  const result = fetchOnChange ? (state?.key === key ? state.result : undefined) : (asNullableRecord(chart?.result) as InfluenceResult | null);
  const body = side === "A" ? result?.inner : result?.outer;
  const names: [string, string] = [pair?.a.name || "星盘A", pair?.b.name || "星盘B"];
  const valid = isValidInfluenceBody(body);
  const chartData = valid ? { ...chart, params: { ...(body.params || {}), name: names[side === "A" ? 0 : 1] }, result: body } : null;
  const placeholder = fetchOnChange && !pair ? <p role="alert" className="relative-studio-alert">{NO_PARTNERS_TEXT}</p> :
    fetchOnChange && pair && (!state || state.key !== key) ? <p role="status" className="relative-studio-status">正在计算影响盘…</p> :
    fetchOnChange && state?.error ? <p role="alert" className="relative-studio-alert">影响盘计算失败：{state.error}</p> :
    <p role="alert" className="relative-studio-alert">影响盘缺少真实星体或宫位，请重新排盘。</p>;
  const wheelNode = <ReferenceSingleWheel chartData={chartData} theme={theme} settings={settings} wheelSettings={wheelSettings} placeholder={placeholder} />;
  const proDeck = chartData ? <AstroInfoDeck key={side} chartData={chartData} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} /> : null;

  if (renderStudio) {
    const plainSummary = extractDerivedSinglePlainSummary(chartData);
    const activeName = side === "A" ? names[0] : names[1];
    const mobileSummary = plainSummary ? (
      <div className="relative-mobile-summary-card" aria-label="影响盘核心速览">
        <div className="relative-mobile-summary-head">
          <span className="relative-mobile-summary-title">{activeName} · 影响盘核心</span>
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
      directionBar: (
        <div className="relative-direction-bar">
          <span className="relative-direction-label">影响盘视角</span>
          <DualTabs labels={names} active={side} onChange={setSide} reference />
        </div>
      ),
      stage: (
        <section aria-label="影响盘" className="relative-studio-wheel-section">
          <div className="relative-studio-wheel-frame">{wheelNode}</div>
        </section>
      ),
      deck: !chartData
        ? null
        : viewMode === "pro"
          ? <div className="relative-pro-single-deck">{proDeck}</div>
          : <RelativeSinglePlainDeck mode="davison" chartData={chartData} personNames={names} side={side} onSideChange={setSide} onSwitchPro={() => onSwitchPro?.()} onAskPrompt={(prompt) => onAskPrompt?.(prompt)} />,
      mobileSummary,
      hasResult: Boolean(chartData),
      aiPrompt: `请结合影响盘（当前视角：${activeName}）解读「${names[0]}」与「${names[1]}」在关系中的能量投射、主导感与互动建议。`,
    })}</>;
  }

  return <section aria-label="影响盘">
    {showTabs && <DualTabs labels={names} active={side} onChange={setSide} />}
    <div className="relative-single-grid">
      {wheelNode}
      <RelativeInspector>{proDeck}</RelativeInspector>
    </div>
  </section>;
}
