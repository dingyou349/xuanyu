import "@/styles/modules/astro/astro-styles";
import "./auxiliary-apple-hig.css";
import "./auxiliary-ios27.css";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Suspense, useState, useMemo, useEffect } from "react";
import { auxiliaryWorkspaces } from "./auxiliaryWorkspaces";
import { AuxiliaryMidpointPanel } from "./AuxiliaryMidpointPanel";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { object } from "../../utils/resultValue";
import { calculateChartNative } from "../../platform/tauriBridge";
import { ResultShell } from "../result-shell/ResultShell";
import { notFetched } from "../degradeCopy";
import { UranianGraphicEphemeris } from "../germany/UranianGraphicEphemeris";
import { UranianDialPanel } from "../germany/UranianDialPanel";
import { MobileSheetScopeProvider } from "../../components/shared/MobileSheetScope";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { QuantViewTabs } from "./QuantViewTabs";
import { StudioCommandBarLeftExtraProvider } from "../../components/workbench/StudioCommandBar";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { TechniqueTabList } from "../../components/workbench/TechniqueTabList";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../../components/workbench/TechniqueRail";
import { AuxiliarySixHousePanel } from "./AuxiliarySixHousePanel";
import { QUANTIFIED_VIEWS, type QuantifiedView } from "../../design/techniqueMenu";
import type { Params } from "../../types";
import {
  SIX_HOUSE_FRAMES,
  computeSixHouseFrames,
  type SixHouseFrameKey,
} from "../../platform/auxiliary/sixHouses";
import {
  AUX_SUB_CHARTS,
  AUX_SUB_CHART_STATUS,
  AuxQuantTnpLegend,
  AuxiliarySixHouseLegacyView,
  EMPTY_NOTICE_STYLE,
  asAuxCoord,
  asAuxCoordNum,
  asAuxOptString,
  type RightAuxSubChart,
} from "./AuxiliarySixHouseLegacyView";

const AcgPanel = auxiliaryWorkspaces.acg.Component;
const AuxiliaryHoraryPanel = auxiliaryWorkspaces.horary.Component;
const AuxiliaryDicePanel = auxiliaryWorkspaces.dice.Component;
const MundanePanel = auxiliaryWorkspaces.mundane.Component;
const ElectionPanel = auxiliaryWorkspaces.electional.Component;
const BabylonPanel = auxiliaryWorkspaces.babylonian.Component;
const AuxiliaryDerivedLabs = auxiliaryWorkspaces.harmonics.Component;
const AuxiliaryDerivedChartPanel = auxiliaryWorkspaces.thirteen.Component;
const TransformChartPanel = auxiliaryWorkspaces.transformchart.Component;
const ZodiacSystemsPanel = auxiliaryWorkspaces.zodiacsystems.Component;
const loadingAuxiliaryPanel = <p role="status">正在加载辅盘…</p>;

export interface AuxiliaryChartBoardProps {
  chart: {
    kind: string;
    result?: unknown;
    params?: Partial<Params> | Record<string, unknown>;
    recordType?: unknown;
    settings?: unknown;
    name?: string;
    calculatedAt?: unknown;
  };
  variant?: string;
  initialView?: QuantifiedView;
  onRecalculate?: (updatedParams: Record<string, unknown>) => void;
  onOpenMulti?: () => void;
}

export type TopAuxToolTab = QuantifiedView;
export type { RightAuxSubChart };

const TOP_AUX_TABS = QUANTIFIED_VIEWS;
const TOP_AUX_TAB_KEY = "xuanyu.auxiliary.topTab";

interface AuxHostChart {
  kind?: string;
  result?: unknown;
  params?: Record<string, unknown>;
  name?: string;
  [key: string]: unknown;
}

export function AuxiliaryChartBoard({ chart, variant, initialView, onRecalculate }: AuxiliaryChartBoardProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const rail = useTechniqueRail(AUX_SUB_CHARTS.length);
  const r = object(chart.result);
  const wheelSettings = useRelativeWheelSettings();
  const hostParams: Record<string, unknown> = (chart.params && typeof chart.params === "object"
    ? (chart.params as Record<string, unknown>)
    : {});

  const hostHasNatalChart = !!object(r.chart).objects || !!object(r.chart).planets;
  const [natalState, setNatalState] = useState<{ key: string; chart?: AuxHostChart; error?: string } | null>(null);
  const [natalRevision, setNatalRevision] = useState(0);
  const auxParamsKey = useMemo(() => JSON.stringify(hostParams || {}), [hostParams]);
  const natalParams = useMemo(() => {
    const rest: Record<string, unknown> = { ...(hostParams || {}) };
    delete rest.cityName;
    delete rest.place;
    return rest;
  }, [auxParamsKey]);
  const needNatal = variant !== "dice" && !hostHasNatalChart && !!natalParams.date;
  const currentNatal = natalState?.key === auxParamsKey ? natalState : null;
  const natalLoading = needNatal && !currentNatal;
  const natalError = currentNatal?.error || "";

  useEffect(() => {
    if (!needNatal || currentNatal?.chart) return;
    let cancelled = false;
    calculateChartNative<AuxHostChart>({
      kind: "astrology", name: "辅盘宿主", params: natalParams,
      fullAstrology: true, preserveCoordinates: true,
    })
      .then((res) => { if (!cancelled) setNatalState({ key: auxParamsKey, chart: res }); })
      .catch((error) => { if (!cancelled) setNatalState({ key: auxParamsKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [needNatal, auxParamsKey, natalRevision, currentNatal?.chart]);

  const subChartHost: AuxHostChart = hostHasNatalChart
    ? (chart as AuxHostChart)
    : (currentNatal?.chart || (chart as AuxHostChart));

  const [sixFrame, setSixFrame] = useState<SixHouseFrameKey>("meridian");
  const [sixOverview, setSixOverview] = useState(false);
  const sixHouses = useMemo(
    () =>
      variant ? undefined : computeSixHouseFrames(subChartHost, {
        latitude: asAuxCoord(hostParams.latitude ?? hostParams.lat),
        longitude: asAuxCoord(hostParams.longitude ?? hostParams.lon),
        tnp: r.tnp,
      }),
    [variant, subChartHost, auxParamsKey, chart.result],
  );

  useEffect(() => {
    if (natalLoading || !sixHouses) return;
    if (sixHouses.frames[sixFrame]) return;
    const first = SIX_HOUSE_FRAMES.find((item) => sixHouses.frames[item.key]);
    if (first) setSixFrame(first.key);
  }, [sixHouses, sixFrame, natalLoading]);

  const targetView = variant === "quant" ? initialView : undefined;
  const [topTab, setTopTab] = useState<TopAuxToolTab>(() => {
    if (targetView) return targetView;
    try {
      const saved = sessionStorage.getItem(TOP_AUX_TAB_KEY);
      return TOP_AUX_TABS.find((tab) => tab.id === saved)?.id ?? "midpoints";
    } catch { /* storage is optional */ }
    return "midpoints";
  });
  const selectTopTab = (tab: TopAuxToolTab) => {
    setTopTab(tab);
    try { sessionStorage.setItem(TOP_AUX_TAB_KEY, tab); } catch { /* keep the in-memory selection */ }
  };
  useEffect(() => {
    if (targetView) setTopTab(targetView);
  }, [targetView]);

  const initialVariant = AUX_SUB_CHARTS.some((item) => item.value === variant)
    ? (variant as RightAuxSubChart)
    : "harmonics";
  const [subChart, setSubChart] = useState<RightAuxSubChart>(initialVariant);
  const [visitedSubs, setVisitedSubs] = useState<RightAuxSubChart[]>([initialVariant]);
  const [visitedQuantTabs, setVisitedQuantTabs] = useState<TopAuxToolTab[]>(
    () => (initialVariant === "quant" ? [topTab] : []),
  );
  useEffect(() => {
    setVisitedSubs((prev) => (prev.includes(subChart) ? prev : [...prev, subChart]));
    if (subChart === "quant") {
      setVisitedQuantTabs((prev) => (prev.includes(topTab) ? prev : [...prev, topTab]));
    }
  }, [subChart, topTab]);
  const hasVisitedSub = (id: RightAuxSubChart) => visitedSubs.includes(id);
  const hasVisitedQuantTab = (id: TopAuxToolTab) => visitedQuantTabs.includes(id);

  useEffect(() => {
    if (variant && AUX_SUB_CHARTS.some((item) => item.value === variant)) {
      setSubChart(variant as RightAuxSubChart);
    }
  }, [variant]);

  const showWorkspace = !variant || subChart === "quant";
  const activeSubLabel = AUX_SUB_CHARTS.find((item) => item.value === subChart)?.label ?? "辅盘";
  const chartMetaKey = JSON.stringify([chart.recordType, chart.settings, chart.name, chart.calculatedAt]);
  const hostDate = asAuxOptString(hostParams.date);
  const hostTime = asAuxOptString(hostParams.time);
  const hostZone = asAuxOptString(hostParams.zone);
  const hostLon = asAuxCoord(hostParams.longitude ?? hostParams.lon);
  const hostLat = asAuxCoord(hostParams.latitude ?? hostParams.lat);
  const hostLonNum = asAuxCoordNum(hostParams.longitude ?? hostParams.lon);
  const hostLatNum = asAuxCoordNum(hostParams.latitude ?? hostParams.lat);
  const retryNatal = () => { setNatalState(null); setNatalRevision((value) => value + 1); };

  const ephemerisContent = !hostHasNatalChart && !currentNatal?.chart ? (
    <p role={natalError ? "alert" : "status"}>
      {natalError ? `本命基准盘计算失败：${natalError}` : natalLoading ? "正在计算本命基准盘…" : "缺少真实本命盘，无法绘制参考线。"}
    </p>
  ) : (
    <UranianGraphicEphemeris key={`ephemeris:${auxParamsKey}`} chart={subChartHost.result} hostParams={hostParams}
      desktopFill active={subChart === "quant" && topTab === "ephemeris"} />
  );

  const renderSubChart = () =>
    ["relocation", "harmonics", "draconic"].includes(subChart) && !hostHasNatalChart && !currentNatal?.chart ? (
      <p role={natalLoading || !natalError ? "status" : "alert"}>
        {natalError ? <>本命基准盘计算失败：{natalError} <ShadcnButton size="xs" variant="outline" type="button" onClick={retryNatal}>重试</ShadcnButton></> : "正在计算本命基准盘…"}
      </p>
    ) : subChart === "acg" ? (
      variant ? null : <AcgPanel chart={subChartHost} sourceChart={chart} dateStr={hostDate} timeStr={hostTime}
        zone={hostZone} lon={hostLon} lat={hostLat} />
    ) : subChart === "horary" || subChart === "mundane" || subChart === "electional" || subChart === "babylonian" ? (
      null
    ) : subChart === "relocation" ? (
      <AuxiliaryDerivedLabs key="relocation" method="relocation" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "harmonics" ? (
      <AuxiliaryDerivedLabs key="harmonic" method="harmonic" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "draconic" ? (
      <AuxiliaryDerivedLabs key="draconic" method="draconic" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "twelve" || subChart === "thirteen" ? (
      <AuxiliaryDerivedChartPanel key={subChart} method={subChart === "thirteen" ? "chart13" : "chart12"}
        chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
        natalLoading={natalLoading} natalError={natalError} onRetryNatal={retryNatal} />
    ) : subChart === "transformchart" ? (
      <TransformChartPanel chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
        desktopFill={!!variant} natalLoading={natalLoading} natalError={natalError} onRetryNatal={retryNatal} />
    ) : subChart === "zodiacsystems" ? (
      <ZodiacSystemsPanel chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
        desktopFill={!!variant} natalLoading={natalLoading} natalError={natalError} onRetryNatal={retryNatal} />
    ) : subChart === "quant" ? (
      <AuxQuantTnpLegend />
    ) : (
      <div style={{ ...EMPTY_NOTICE_STYLE, alignSelf: "flex-start", maxWidth: 320 }}>
        {AUX_SUB_CHART_STATUS[subChart] ?? "该子页暂无状态说明。"}
      </div>
    );

  const isStandaloneStage = subChart === "horary" || subChart === "dice" || subChart === "electional" || subChart === "mundane" || subChart === "babylonian" || (variant && subChart === "acg");
  const content = (
    <ResultShell
      kind={chart.kind}
      rootClassName="auxiliary-suite"
      className={variant ? "auxiliary-suite--routed" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: isStandaloneStage ? 0 : 16 }}
      tools={isStandaloneStage || ["relocation", "harmonics", "draconic", "thirteen", "twelve", "transformchart", "zodiacsystems"].includes(subChart) || showWorkspace ? false : { kind: chart.kind }}
      state={{ empty: !chart, emptyText: notFetched("辅助盘计算结果") }}
    >
      {variant && (hasVisitedSub("quant") || subChart === "quant") && (() => {
        const desktopQuantTabs = !phone ? <QuantViewTabs compact={false} value={topTab} onChange={selectTopTab} /> : null;
        return <section className="aux-subchart-stage aux-subchart-stage--quant" hidden={subChart !== "quant"}>
          {phone ? <QuantViewTabs compact value={topTab} onChange={selectTopTab} /> : null}
          <StudioCommandBarLeftExtraProvider value={topTab === "midpoints" ? desktopQuantTabs : null}>
            <div className="aux-quant-view-stage" role="tabpanel" aria-label="行星中点" hidden={topTab !== "midpoints"}>
              {hasVisitedQuantTab("midpoints") || (subChart === "quant" && topTab === "midpoints") ?
                <AuxiliaryMidpointPanel key={`midpoints:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
                  desktopFill natalLoading={natalLoading} natalError={natalError} active={subChart === "quant" && topTab === "midpoints"} /> : null}
            </div>
          </StudioCommandBarLeftExtraProvider>
          <StudioCommandBarLeftExtraProvider value={topTab === "dial90" ? desktopQuantTabs : null}>
            <div className="aux-quant-view-stage" role="tabpanel" aria-label="90°中点盘" hidden={topTab !== "dial90"}>
              {hasVisitedQuantTab("dial90") || (subChart === "quant" && topTab === "dial90") ?
                <UranianDialPanel key={`dial:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
                  desktopFill loading={natalLoading} error={natalError} active={subChart === "quant" && topTab === "dial90"} /> : null}
            </div>
          </StudioCommandBarLeftExtraProvider>
          <StudioCommandBarLeftExtraProvider value={topTab === "ephemeris" ? desktopQuantTabs : null}>
            <div className="aux-quant-view-stage" role="tabpanel" aria-label="图形星历" hidden={topTab !== "ephemeris"}>
              {hasVisitedQuantTab("ephemeris") || (subChart === "quant" && topTab === "ephemeris") ?
                <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="图形星历图表">
                  {ephemerisContent}
                </section> : null}
            </div>
          </StudioCommandBarLeftExtraProvider>
          <StudioCommandBarLeftExtraProvider value={topTab === "sixhouses" ? desktopQuantTabs : null}>
            <div className="aux-quant-view-stage" role="tabpanel" aria-label="六宫框" hidden={topTab !== "sixhouses"}>
              {hasVisitedQuantTab("sixhouses") || (subChart === "quant" && topTab === "sixhouses") ?
                <AuxiliarySixHousePanel desktopFill natal={subChartHost} params={hostParams} active={subChart === "quant" && topTab === "sixhouses"} /> : null}
            </div>
          </StudioCommandBarLeftExtraProvider>
        </section>;
      })()}

      {!variant && showWorkspace ? (
        <div className="aux-main-layout">
          {topTab === "midpoints" ? (
            <AuxiliaryMidpointPanel key={`midpoints:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
              natalLoading={natalLoading} natalError={natalError} />
          ) : topTab === "dial90" ? (
            <UranianDialPanel key={`dial:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
              loading={natalLoading} error={natalError} />
          ) : (
            <div
              className={`aux-center-stage${topTab === "ephemeris" ? " aux-center-stage--ephemeris" : ""}`}
              style={{
                background: "var(--xy-surface-raised)",
                border: "1px solid var(--xy-border-strong, rgba(212, 175, 55, 0.3))",
                borderRadius: 8,
                padding: 16,
                minHeight: 480,
                display: "flex",
                flexDirection: "column",
              }}
            >
              {topTab === "ephemeris" && (
                <div style={{ width: "100%" }}>
                  {!hostHasNatalChart && !currentNatal?.chart ? (
                    <p role={natalError ? "alert" : "status"}>
                      {natalError ? `本命基准盘计算失败：${natalError}` : natalLoading ? "正在计算本命基准盘…" : "缺少真实本命盘，无法绘制参考线。"}
                    </p>
                  ) : (
                    <UranianGraphicEphemeris chart={subChartHost.result} hostParams={hostParams} />
                  )}
                </div>
              )}
              {topTab === "sixhouses" && sixHouses && (
                <AuxiliarySixHouseLegacyView
                  sixHouses={sixHouses}
                  sixFrame={sixFrame}
                  setSixFrame={setSixFrame}
                  sixOverview={sixOverview}
                  setSixOverview={setSixOverview}
                  subChartHost={subChartHost}
                  natalLoading={natalLoading}
                  natalError={natalError}
                  wheelSettings={wheelSettings}
                />
              )}
            </div>
          )}
          {subChart !== "quant" && subChart !== "dice" && subChart !== "electional" && subChart !== "mundane" && subChart !== "babylonian" &&
            <Suspense fallback={loadingAuxiliaryPanel}>{renderSubChart()}</Suspense>}
        </div>
      ) : subChart !== "quant" && subChart !== "dice" && subChart !== "horary" && subChart !== "electional" && subChart !== "mundane" && subChart !== "babylonian" && subChart !== "acg" && !["relocation", "harmonics", "draconic", "thirteen", "twelve"].includes(subChart) ? (
        <section className="aux-subchart-stage" aria-label={activeSubLabel}>
          {!["relocation", "harmonics", "draconic", "thirteen", "twelve", "transformchart", "zodiacsystems"].includes(subChart) && (
            <header className="aux-subchart-head">
              <span className="aux-subchart-title">{activeSubLabel}</span>
              <span className="aux-subchart-note">辅盘 · 排盘结果</span>
            </header>
          )}
          <Suspense fallback={loadingAuxiliaryPanel}>{renderSubChart()}</Suspense>
        </section>
      ) : null}

      {variant && (["thirteen", "twelve"] as const).filter(hasVisitedSub).map((item) => (
        <section key={item} className="aux-subchart-stage aux-subchart-stage--divisional" aria-label={AUX_SUB_CHARTS.find((entry) => entry.value === item)?.label} hidden={subChart !== item}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <AuxiliaryDerivedChartPanel method={item === "thirteen" ? "chart13" : "chart12"}
              desktopFill chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
              natalLoading={natalLoading} natalError={natalError} onRetryNatal={retryNatal} active={subChart === item} />
          </Suspense>
        </section>
      ))}
      {variant && (["relocation", "harmonics", "draconic"] as const).filter(hasVisitedSub).map((item) => (
        <section key={item} className="aux-subchart-stage aux-subchart-stage--lab" aria-label={AUX_SUB_CHARTS.find((entry) => entry.value === item)?.label} hidden={subChart !== item}>
          {hostHasNatalChart || currentNatal?.chart ? (
            <Suspense fallback={loadingAuxiliaryPanel}>
              <AuxiliaryDerivedLabs desktopFill method={item === "harmonics" ? "harmonic" : item} chart={subChartHost} chartParams={hostParams} sourceChart={chart} active={subChart === item} />
            </Suspense>
          ) : (
            <p role={natalError ? "alert" : "status"}>
              {natalError ? <>本命基准盘计算失败：{natalError} <ShadcnButton size="xs" variant="outline" type="button" onClick={retryNatal}>重试</ShadcnButton></> : "正在计算本命基准盘…"}
            </p>
          )}
        </section>
      ))}
      {variant && hasVisitedSub("acg") && (
        <section className="aux-subchart-stage aux-subchart-stage--acg" aria-label="占星地图" hidden={subChart !== "acg"}>
          <Suspense fallback={<p role="status">正在加载地图…</p>}>
            <AcgPanel key={`acg:${auxParamsKey}`} referenceLayout active={subChart === "acg"} chart={subChartHost} sourceChart={chart}
              dateStr={hostDate} timeStr={hostTime} zone={hostZone} lon={hostLon} lat={hostLat} />
          </Suspense>
        </section>
      )}
      {hasVisitedSub("babylonian") && (
        <section className="aux-subchart-stage aux-subchart-stage--babylon" aria-label="巴比伦" hidden={subChart !== "babylonian"}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <BabylonPanel key={`babylon:${auxParamsKey}`} referenceLayout active={subChart === "babylonian"} chart={subChartHost} sourceChart={chart}
              dateStr={hostDate} timeStr={hostTime} zone={hostZone} lon={hostLon} lat={hostLat} />
          </Suspense>
        </section>
      )}
      {hasVisitedSub("dice") && (
        <section className="aux-subchart-stage aux-subchart-stage--dice" aria-label="骰子" hidden={subChart !== "dice"}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <AuxiliaryDicePanel key={`dice:${auxParamsKey}`} desktopFill={!!variant} params={hostParams} active={subChart === "dice"} />
          </Suspense>
        </section>
      )}
      {hasVisitedSub("horary") && (
        <section className="aux-subchart-stage aux-subchart-stage--horary" aria-label="卜卦盘" hidden={subChart !== "horary"}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <AuxiliaryHoraryPanel key={`horary:${auxParamsKey}:${chartMetaKey}`} params={hostParams} chart={chart} active={subChart === "horary"} />
          </Suspense>
        </section>
      )}
      {hasVisitedSub("mundane") && (
        <section className="aux-subchart-stage aux-subchart-stage--mundane" aria-label="世俗盘" hidden={subChart !== "mundane"}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <MundanePanel key={`mundane:${auxParamsKey}:${chartMetaKey}`} referenceLayout active={subChart === "mundane"} chart={subChartHost}
              year={Number(String(hostParams.date || "").slice(0, 4)) || undefined} zone={hostZone} lon={hostLonNum} lat={hostLatNum} />
          </Suspense>
        </section>
      )}
      {hasVisitedSub("electional") && (
        <section className="aux-subchart-stage aux-subchart-stage--election" aria-label="择日盘" hidden={subChart !== "electional"}>
          <Suspense fallback={loadingAuxiliaryPanel}>
            <ElectionPanel key={`election:${auxParamsKey}:${chartMetaKey}`} referenceLayout active={subChart === "electional"} chart={subChartHost}
              dateStr={hostDate} timeStr={hostTime} zone={hostZone} lon={hostLonNum} lat={hostLatNum} />
          </Suspense>
        </section>
      )}
    </ResultShell>
  );

  if (variant) return <MobileSheetScopeProvider minimalWorkbenchSheet nativeMobileSelect>{content}</MobileSheetScopeProvider>;
  return (
    <MobileSheetScopeProvider minimalWorkbenchSheet nativeMobileSelect>
      <Tabs unstyled className="min-w-0" value={subChart} orientation={rail.orientation}
        onValueChange={(value) => { if (typeof value === "string") setSubChart(value as RightAuxSubChart); }}>
        <TechniqueRailLayout placement={rail.placement} navigation={
          <TechniqueRail layout={rail} value={subChart} label="辅盘技法列表" navigationLabel="辅盘技法导航" pickerLabel="选择辅盘子技法"
            items={AUX_SUB_CHARTS} onSelect={setSubChart} />
        }>
          <TabsContent unstyled keepMounted value={subChart} className="min-w-0" role={rail.compact && rail.picker ? "region" : "tabpanel"}
            aria-label={rail.compact && rail.picker ? activeSubLabel : undefined}>
            <Tabs unstyled value={topTab} onValueChange={(value) => { if (typeof value === "string") selectTopTab(value as TopAuxToolTab); }}>
              <TechniqueTabList value={topTab} label="辅盘工具"
                items={TOP_AUX_TABS.map((tab) => ({ value: tab.id, label: tab.label }))} />
              <TabsContent unstyled keepMounted value={topTab}>{content}</TabsContent>
            </Tabs>
          </TabsContent>
        </TechniqueRailLayout>
      </Tabs>
    </MobileSheetScopeProvider>
  );
}
