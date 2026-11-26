import { useEffect, useMemo, useState } from "react";
import { pcOperation } from "../../platform/tauriBridge";
import { partnerToOriginalParams } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../AstroInfoDeck";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import type { ThemeId } from "../../theme";
import { NO_PARTNERS_TEXT, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps } from "./relativePanelCommon";
import { RelativeInspector } from "./RelativeInspector";

export function RelativeCompositePanel({ chart, theme, recalculateNonce = 0, wheelSettings, initialTab, onTabChange, initialEgyptState, onEgyptStateChange }: RelativePanelProps & RelativeInspectorProps & { theme?: ThemeId; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings }) {
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const params = chart?.params || {};
  const options = params.options && typeof params.options === "object" ? params.options as Record<string, unknown> : {};
  const request = pair ? {
    ...options, ...params, relative: 1,
    inner: partnerToOriginalParams(pair.a, params.gender ?? options.gender),
    outer: partnerToOriginalParams(pair.b, params.secondGender ?? options.secondGender),
  } : null;
  const key = JSON.stringify(request);
  const [state, setState] = useState<{ key: string; result?: any; error?: string } | null>(null);
  const settings = useRelativeWheelSettings();

  useEffect(() => {
    let cancelled = false;
    setState(null);
    if (!key || key === "null") return () => { cancelled = true; };
    const requestParams = JSON.parse(key);
    pcOperation<any>({ version: 1, operation: "astro.relative", params: requestParams })
      .then(envelope => {
        const result = envelope?.response?.Result;
        if (Number(envelope?.response?.ResultCode) !== 0 || !Array.isArray(result?.chart?.objects) ||
          !result.chart.objects.length || !Array.isArray(result?.chart?.houses) || !result.chart.houses.length) {
          throw new Error("组合盘结果缺少星体或宫位");
        }
        if (!cancelled) setState({ key, result });
      })
      .catch(error => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key, recalculateNonce]);

  if (!pair) return <p role="alert">{NO_PARTNERS_TEXT}</p>;
  const pending = !state || state.key !== key;
  const result = pending ? undefined : state?.result;
  const chartData = result ? { ...chart, result } : undefined;
  const placeholder = pending ? <p role="status">正在计算组合盘…</p> :
    <p role="alert">组合盘计算失败：{state?.error || "结果缺失"}</p>;
  return <section aria-label="组合盘">
    {result?.compositeHouseNote && <p role="status">{result.compositeHouseNote}</p>}
    <div className="relative-single-grid">
      <ReferenceSingleWheel chartData={chartData} theme={theme} settings={settings} wheelSettings={wheelSettings} placeholder={placeholder} />
      <RelativeInspector>{chartData && <AstroInfoDeck chartData={chartData} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} />}</RelativeInspector>
    </div>
  </section>;
}
