import { useEffect, useMemo, useState } from "react";
import { calculateChartNative } from "../../platform/tauriBridge";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { chartPointsFromNative, marksInputs, middleChartNativeParams, timeSpaceInput } from "../../platform/relative/relativeMobile";
import { ReferenceSingleWheel, type ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { AstroInfoDeck } from "../AstroInfoDeck";
import type { ThemeId } from "../../theme";
import { DualTabs, NO_PARTNERS_TEXT, pointLabel, resolveRelativePartners, type RelativePanelProps, type RelativeInspectorProps, type RelativeSideProps } from "./relativePanelCommon";
import { useRelativeWheelSettings } from "./useRelativeWheelSettings";
import { RelativeInspector } from "./RelativeInspector";

type Mode = "timespace" | "marks";
type State = { key: string; charts?: any[]; error?: string };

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

export function RelativeDerivedSinglePanels({ chart, mode, theme, recalculateNonce = 0, wheelSettings, side: controlledSide, onSideChange, showTabs = true, initialTab, onTabChange, initialEgyptState, onEgyptStateChange }: RelativePanelProps & RelativeInspectorProps & RelativeSideProps & { mode: Mode; theme?: ThemeId; recalculateNonce?: number; wheelSettings?: ReferenceWheelSettings }) {
  const pair = useMemo(() => resolveRelativePartners({ chart }), [chart]);
  const inputs = useMemo(() => pair ? (mode === "marks" ? marksInputs(pair) : timeSpaceInput(pair)) : null, [pair, mode]);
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
    Promise.all(args.map((params) => calculateChartNative<any>({
      kind: "astrology", name: String(params.name), params, fullAstrology: true, chartDefaults: "relative",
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
      `起盘时间：${item.result?.params?.birth || `${item.params?.date ?? ""} ${item.params?.time ?? ""}`}`,
      ...chartPointsFromNative(item).map((point) => `${pointLabel(point.id)} ${point.lon.toFixed(6)}°`),
    ]);
    return registerAiSnapshot(`relative.${mode}`, () => ({ id: `relative.${mode}`, title, text: lines.join("\n") }));
  }, [charts, inputs, mode]);

  if (!pair || !inputs) return <p role="status">{NO_PARTNERS_TEXT}</p>;
  const pending = !state || state.key !== key;
  const selected = charts?.[mode === "marks" && side === "B" ? 1 : 0];
  const title = mode === "marks" ? "马克斯盘" : "时空中点盘";
  const placeholder = pending ? <p role="status">正在计算{title}…</p> : state?.error ?
    <p role="alert">{title}计算失败：{state.error}</p> : <p role="alert">派生盘结果缺失。</p>;
  const names: [string, string] = [pair.a.name || "星盘A", pair.b.name || "星盘B"];
  return <section aria-label={title}>
    {mode === "marks" && showTabs && <DualTabs labels={names} active={side} onChange={setSide} />}
    <div className="relative-single-grid">
      <ReferenceSingleWheel chartData={selected} theme={theme} settings={settings} wheelSettings={wheelSettings} placeholder={placeholder} />
      <RelativeInspector>{selected && <AstroInfoDeck key={side} chartData={selected} settings={settings} persistNatalSnapshot={false} referenceTabsOnly showPlanetLots={false} initialTab={initialTab} onTabChange={onTabChange} initialEgyptState={initialEgyptState} onEgyptStateChange={onEgyptStateChange} />}</RelativeInspector>
    </div>
  </section>;
}
