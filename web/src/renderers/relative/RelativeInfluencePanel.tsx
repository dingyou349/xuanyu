import { useEffect, useMemo, useState } from "react";
import { pcOperation } from "../../platform/tauriBridge";
import { partnerToOriginalParams } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../AstroInfoDeck";
import type { ThemeId } from "../../theme";
import { DualTabs, NO_PARTNERS_TEXT, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps, type RelativeSideProps } from "./relativePanelCommon";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import { RelativeInspector } from "./RelativeInspector";

export function RelativeInfluencePanel({ chart, theme, fetchOnChange = false, recalculateNonce = 0, wheelSettings, side: controlledSide, onSideChange, showTabs = true, initialTab, onTabChange, initialEgyptState, onEgyptStateChange }: RelativePanelProps & RelativeInspectorProps & RelativeSideProps & { theme?: ThemeId; fetchOnChange?: boolean; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings }) {
  const [localSide, setLocalSide] = useState<"A" | "B">("A");
  const side = controlledSide ?? localSide;
  const setSide = onSideChange ?? setLocalSide;
  const settings = useRelativeWheelSettings();
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const params = chart?.params || {};
  const options = params.options && typeof params.options === "object" ? params.options as Record<string, unknown> : {};
  const request = pair ? { ...options, ...params, relative: 2,
    inner: partnerToOriginalParams(pair.a, params.gender ?? options.gender),
    outer: partnerToOriginalParams(pair.b, params.secondGender ?? options.secondGender) } : null;
  const key = JSON.stringify(request);
  const [state, setState] = useState<{ key: string; result?: any; error?: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!fetchOnChange || key === "null") return () => { cancelled = true; };
    setState(null);
    pcOperation<any>({ version: 1, operation: "astro.relative", params: JSON.parse(key) }).then(envelope => {
      const result = envelope?.response?.Result;
      const valid = (body: any) => Array.isArray(body?.chart?.objects) && body.chart.objects.length > 0 &&
        Array.isArray(body?.chart?.houses) && body.chart.houses.length > 0;
      if (Number(envelope?.response?.ResultCode) !== 0 || !valid(result?.inner) || !valid(result?.outer)) throw new Error("影响盘结果缺少星体或宫位");
      if (!cancelled) setState({ key, result });
    }).catch(error => { if (!cancelled) setState({ key, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [key, fetchOnChange, recalculateNonce]);
  const result = fetchOnChange ? (state?.key === key ? state.result : undefined) : chart?.result as any;
  const body = side === "A" ? result?.inner : result?.outer;
  const names: [string, string] = [pair?.a.name || "星盘A", pair?.b.name || "星盘B"];
  const valid = Array.isArray(body?.chart?.objects) && body.chart.objects.length > 0 &&
    Array.isArray(body?.chart?.houses) && body.chart.houses.length > 0;
  const chartData = valid ? { ...chart, params: { ...body.params, name: names[side === "A" ? 0 : 1] }, result: body } : null;
  return <section aria-label="影响盘">
    {showTabs && <DualTabs labels={names} active={side} onChange={setSide} />}
    <div className="relative-single-grid">
      <ReferenceSingleWheel chartData={chartData} theme={theme} settings={settings} wheelSettings={wheelSettings}
        placeholder={fetchOnChange && !pair ? <p role="alert">{NO_PARTNERS_TEXT}</p> :
          fetchOnChange && pair && (!state || state.key !== key) ? <p role="status">正在计算影响盘…</p> :
          fetchOnChange && state?.error ? <p role="alert">影响盘计算失败：{state.error}</p> :
          <p role="alert">影响盘缺少真实星体或宫位，请重新排盘。</p>} />
      <RelativeInspector>{chartData && <AstroInfoDeck key={side} chartData={chartData} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} />}</RelativeInspector>
    </div>
  </section>;
}
