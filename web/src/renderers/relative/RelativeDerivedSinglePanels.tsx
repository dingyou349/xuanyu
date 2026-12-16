import { useEffect, useMemo, useState } from "react";
import { calculateChartNative } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { chartPointsFromNative, marksInputs, middleChartNativeParams, timeSpaceInput } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import type { ThemeId } from "../../theme";
import { DualTabs, NO_PARTNERS_TEXT, pointLabel, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps, type RelativeSideProps, type RelativeStudioProps } from "./relativePanelCommon";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import { RelativeInspector } from "./RelativeInspector";
import { RelativeSinglePlainDeck } from "./RelativeSinglePlainDeck";
import { extractDerivedSinglePlainSummary } from "./relativePlainCopy";
import { ZodiacIcon } from "../../components/shared/ZodiacIcon";

type Mode = "timespace" | "marks";

interface DerivedNativeChart {
  params?: Record<string, unknown>;
  result?: {
    params?: { birth?: string; [key: string]: unknown };
    chart?: { objects?: unknown[]; houses?: unknown[] };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

type State = { key: string; charts?: DerivedNativeChart[]; error?: string };

/** The derived chart inherits chart options but uses its own time and place. */
function inheritedOptions(params: Record<string, unknown>, side: "A" | "B") {
  const options = params.options && typeof params.options === "object" ? params.options as Record<string, unknown> : {};
  const merged = { ...options, ...params };
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(merged)) {
    if (key === "options" || key.startsWith("second") || ["cityName", "place", "pos"].includes(key)) continue;
    result[key] = value;
  }
  if (side === "B" && merged.secondGender !== undefined) result.gender = merged.secondGender;
  result.tradition = false;
  result.predictive = false;
  return result;
}

export function RelativeDerivedSinglePanels({
  chart, mode, theme, recalculateNonce = 0, wheelSettings, side: controlledSide,
  onSideChange, showTabs = true, initialTab, onTabChange, initialEgyptState,
  onEgyptStateChange, renderStudio, viewMode = "plain", onSwitchPro, onAskPrompt, onOpenMobileDetails,
}: RelativePanelProps & RelativeInspectorProps & RelativeSideProps & RelativeStudioProps & {
  mode: Mode; theme?: ThemeId; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings;
}) {
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const inputs = useMemo(() => (pair ? (mode === "marks" ? marksInputs(pair) : timeSpaceInput(pair)) : null), [pair, mode]);
  const params = chart?.params || {};
  const requests = !inputs ? null : mode === "marks"
    ? [
        middleChartNativeParams((inputs as ReturnType<typeof marksInputs>).a, inheritedOptions(params, "A"), "马克斯盘A"),
        middleChartNativeParams((inputs as ReturnType<typeof marksInputs>).b, inheritedOptions(params, "B"), "马克斯盘B"),
      ]
    : [middleChartNativeParams(inputs as ReturnType<typeof timeSpaceInput>, inheritedOptions(params, "A"))];
  const requestKey = JSON.stringify(requests);
  const key = JSON.stringify([requestKey, recalculateNonce]);
  const [state, setState] = useState<State | null>(null);
  const [localSide, setLocalSide] = useState<"A" | "B">("A");
  const side = controlledSide ?? localSide;
  const setSide = onSideChange ?? setLocalSide;
  const settings = useRelativeWheelSettings();

  useEffect(() => {
    let cancelled = false;
    if (requestKey === "null") return () => { cancelled = true; };
    const args: Record<string, unknown>[] = JSON.parse(requestKey);
    Promise.all(args.map((p) => calculateChartNative<DerivedNativeChart>({
      kind: "astrology", name: String(p.name), params: p, fullAstrology: true, chartDefaults: "relative",
    }))).then((charts) => {
      if (charts.some((item) => !Array.isArray(item?.result?.chart?.objects) || !item.result.chart.objects.length ||
        !Array.isArray(item.result.chart.houses) || !item.result.chart.houses.length)) {
        throw new Error("结果缺少星体或宫位");
      }
      if (!cancelled) setState({ key, charts });
    }).catch((error) => {
      if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { cancelled = true; };
  }, [key, requestKey]);

  const charts = state?.key === key ? state.charts : undefined;
  useEffect(() => {
    if (!charts || !inputs) return undefined;
    const title = mode === "marks" ? "马克斯盘" : "时空中点盘";
    const lines = charts.flatMap((item, index) => [
      `[${mode === "marks" ? `星盘${index === 0 ? "A" : "B"}` : title}]`,
      `起盘时间：${item.result?.params?.birth || `${String(item.params?.date ?? "")} ${String(item.params?.time ?? "")}`}`,
      ...chartPointsFromNative(item).map((point) => `${pointLabel(point.id)} ${point.lon.toFixed(6)}°`),
    ]);
    return registerAiSnapshot(`relative.${mode}`, () => ({ id: `relative.${mode}`, title, text: lines.join("\n") }));
  }, [charts, inputs, mode]);

  if (!pair || !inputs) {
    const missing = <p role="status">{NO_PARTNERS_TEXT}</p>;
    return renderStudio ? <>{renderStudio({ stage: missing, deck: null, hasResult: false })}</> : missing;
  }
  const pending = !state || state.key !== key;
  const selected = charts?.[mode === "marks" && side === "B" ? 1 : 0];
  const title = mode === "marks" ? "马克斯盘" : "时空中点盘";
  const placeholder = pending ? <p role="status" className="relative-studio-status">正在计算{title}…</p> : state?.error ?
    <p role="alert" className="relative-studio-alert">{title}计算失败：{state.error}</p> : <p role="alert" className="relative-studio-alert">派生盘结果缺失。</p>;
  const names: [string, string] = [pair.a.name || "星盘A", pair.b.name || "星盘B"];
  const wheelNode = <ReferenceSingleWheel chartData={selected} theme={theme} settings={settings} wheelSettings={wheelSettings} placeholder={placeholder} />;
  const proDeck = selected ? <AstroInfoDeck key={side} chartData={selected} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} /> : null;

  if (renderStudio) {
    const plainSummary = extractDerivedSinglePlainSummary(selected);
    const activeName = side === "A" ? names[0] : names[1];
    const mobileSummary = plainSummary ? (
      <div className="relative-mobile-summary-card" aria-label={`${title}核心速览`}>
        <div className="relative-mobile-summary-head">
          <span className="relative-mobile-summary-title">
            {mode === "marks" ? `${activeName} · 马克斯盘核心` : `${title}核心落位`}
          </span>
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
      directionBar: mode === "marks" ? (
        <div className="relative-direction-bar">
          <span className="relative-direction-label">心理视角</span>
          <DualTabs labels={names} active={side} onChange={setSide} reference />
        </div>
      ) : null,
      stage: (
        <section aria-label={title} className="relative-studio-wheel-section">
          <div className="relative-studio-wheel-frame">{wheelNode}</div>
        </section>
      ),
      deck: !selected
        ? null
        : viewMode === "pro"
          ? <div className="relative-pro-single-deck">{proDeck}</div>
          : <RelativeSinglePlainDeck mode={mode === "marks" ? "marks" : "midpoint"} chartData={selected} personNames={names} side={side} onSideChange={mode === "marks" ? setSide : undefined} onSwitchPro={() => onSwitchPro?.()} onAskPrompt={(prompt) => onAskPrompt?.(prompt)} />,
      mobileSummary,
      hasResult: Boolean(selected),
      aiPrompt: mode === "marks"
        ? `请结合「${activeName}」的实算马克斯盘，清晰解读 TA 内心对「${names[0]} × ${names[1]}」这段关系的真实感受、安全感需求与期待。`
        : `请结合「${names[0]}」与「${names[1]}」的实算时空中点盘，解读这段关系在现实生活中的缘分契机、相处氛围与外部环境。`,
    })}</>;
  }

  return <section aria-label={title}>
    {mode === "marks" && showTabs && <DualTabs labels={names} active={side} onChange={setSide} />}
    <div className="relative-single-grid">
      {wheelNode}
      <RelativeInspector>{proDeck}</RelativeInspector>
    </div>
  </section>;
}
