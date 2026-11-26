import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { buildVerifiedAstroRadix } from "../astroOriginalRadixParams";
import { AstroInfoDeck } from "../AstroInfoDeck";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import { AuxiliaryDerivedSidebar, divisionalClassicalOverrides } from "./AuxiliaryDerivedSidebar";
import { ReferenceSingleWheel } from "../relative/ReferenceSingleWheel";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { saveDerivedAstroSnapshot } from "../../ai/original/astro/derivedAstroSnapshot";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";

type Method = "chart13" | "chart12";
type Response = { chart?: any; parityLimit?: string };

export function AuxiliaryDerivedChartPanel({ method, chart, chartParams, sourceChart, onRecalculate, onOpenMulti, natalLoading, natalError, onRetryNatal, active = true, desktopFill = false }: {
  method: Method; chart: any; chartParams: Record<string, any>; sourceChart: any;
  onRecalculate?: (updatedParams: Record<string, any>) => void;
  onOpenMulti?: () => void;
  natalLoading?: boolean; natalError?: string; onRetryNatal?: () => void;
  active?: boolean; desktopFill?: boolean;
}) {
  const parentVisible = useContext(TechniqueVisibility);
  const radix = useMemo(() => buildVerifiedAstroRadix(chart, chartParams), [chart, chartParams]);
  // Standalone embedding can cast the derived chart directly. The full workbench
  // instead updates its source chart so the same birth inputs follow every tab.
  const [localOverrides, setLocalOverrides] = useState<Record<string, any>>({});
  const [revision, setRevision] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<AstroInfoDeckTab>("info");
  const request = useMemo(() => {
    const p = radix.params;
    const options = p.options && typeof p.options === "object" ? p.options : {};
    const params = { ...options, ...Object.fromEntries(Object.entries(p).filter(([, value]) => value !== undefined)), ...localOverrides };
    // The reference UI always sends this field, whose UI default is weak
    // reception. Omitting it makes the derived endpoint use its strong default.
    params.strongRecption ??= 0;
    return params;
  }, [radix.params, localOverrides]);
  const key = method === "chart13" ? "hellenastro" : "dwadasamsa";
  const requestKey = `${method}:${JSON.stringify(request)}:${sourceSignature(sourceChart)}:${revision}`;
  const [state, setState] = useState<{ key: string; result?: Response; error?: string } | null>(null);
  const settings = useRelativeWheelSettings();
  const apply = (changes: Record<string, any>) => {
    if (onRecalculate) {
      const options = chartParams.options && typeof chartParams.options === "object" ? chartParams.options : {};
      onRecalculate({ ...chartParams, ...changes, options: { ...options, ...changes } });
    } else { setLocalOverrides(previous => ({ ...previous, ...changes })); setRevision(value => value + 1); }
  };

  useEffect(() => {
    let cancelled = false;
    if (!active) return () => { cancelled = true; };
    if (!radix.hasBirth) { invalidateTechniqueSnapshot(key); return () => { cancelled = true; }; }
    if (state?.key === requestKey && state.result) {
      // Re-selecting a cached chart makes it the current source for AI again.
      saveDerivedAstroSnapshot(key, state.result.chart, request, null, sourceSignature(sourceChart));
      return () => { cancelled = true; };
    }
    invalidateTechniqueSnapshot(key);
    invokeAstroPredictiveNative<Response>("astro_predictive_native", { method, params: request })
      .then(result => {
        if (cancelled) return;
        const body = result?.chart?.chart;
        if (!Array.isArray(body?.objects) || !body.objects.length || !Array.isArray(body?.houses) || !body.houses.length)
          throw new Error("派生盘结果缺少星体或宫位");
        setState({ key: requestKey, result });
        saveDerivedAstroSnapshot(key, result.chart, request, null, sourceSignature(sourceChart));
      })
      .catch(error => { if (!cancelled) setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
    // requestKey covers the calculation inputs, source identity and retry revision.
  }, [key, method, radix.hasBirth, requestKey, active]);

  const current = state?.key === requestKey ? state : null;
  const result = current?.result;
  const derivedChart = result ? { ...chart, name: sourceChart?.name || "本命盘", params: request, result: result.chart } : null;
  const readyChart = !natalLoading && !natalError && radix.hasBirth && !current?.error ? derivedChart : null;
  const placeholder = natalLoading ? <ResultFeedback  status={<>正在计算本命基准盘…</>} /> : natalError ?
    <ResultFeedback  error={<>本命基准盘计算失败：{natalError} {onRetryNatal && <ShadcnButton unstyled type="button" onClick={onRetryNatal}>重试</ShadcnButton>}</>} /> :
  !radix.hasBirth ? <ResultFeedback  error={<>{radix.reason || "缺少完整本命资料"}</>} /> :
    current?.error ? <ResultFeedback  error={<>派生盘计算失败：{current.error} <ShadcnButton unstyled type="button" onClick={() => setRevision(value => value + 1)}>重试</ShadcnButton></>} /> :
    <ResultFeedback  status={<>正在计算派生盘…</>} />;
  const title = method === "chart13" ? "十三分盘" : "十二分盘";
  const sidebar = <AuxiliaryDerivedSidebar params={{ ...chartParams, ...localOverrides }} onApply={apply} onOpenMulti={onOpenMulti} active={active} />;
  const wheel = <WorkbenchCanvas fit="square" aria-label={`${title}盘面`}>
      <ReferenceSingleWheel chartData={readyChart} settings={settings} placeholder={placeholder}
        wheelSettings={{ values: divisionalClassicalOverrides({ ...chartParams, ...localOverrides }),
          onTermsSaved: table => apply({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night }) }} />
    </WorkbenchCanvas>;
  const inspector = <div className="xy-workbench-fit-deck">{readyChart && <AstroInfoDeck chartData={readyChart} settings={settings} persistNatalSnapshot={false} referenceTabsOnly initialTab={inspectorTab} onTabChange={setInspectorTab} />}</div>;
  return <TechniqueVisibility.Provider value={parentVisible && active}>
    <section className="xy-workbench-frame min-w-0" aria-label={method === "chart13" ? "十三分形星盘" : "十二分星盘"}>
      <ResponsiveWorkbench desktopColumns="standard" desktopFill={desktopFill} preserveStage title={title} className="aux-divisional-workbench" overlayClassName="aux-divisional-mobile-overlay"
        active={active}
        settings={sidebar} stage={wheel} details={inspector} />
    </section>
  </TechniqueVisibility.Provider>;
}
