import { useEffect, useState } from "react";
import { PC_RENDERER_UNAVAILABLE } from "./archive/types";
import { CosmicEssenceBar } from "./components/result/CosmicEssenceBar";
import { useDelayedSkeleton } from "./components/workbench/AutoSkeletonBoundary";
import { TechniqueQuickFunctionsProvider } from "./components/workbench/TechniqueQuickFunctions";
import type { QuantifiedView } from "./design/techniqueMenu";
import { useCompactViewport } from "./hooks/useCompactViewport";
import type { IndiaChartRequestCache } from "./platform/india/indiaChartRequests";
import type { RelativeOrbSettings } from "./platform/relative/relativeOrbSession";
import type { UserProfile } from "./profile/profileManager";
import {
  type BaZiOpt,
  loadSavedBaZiOpt,
} from "./renderers/bazi/settings/baziSettingsConstants";
import { restoreBaZiChartOptions } from "./renderers/bazi/settings/baziChartRestore";
import { notFetched } from "./renderers/degradeCopy";
import type { LingQiWorkspace } from "./renderers/lingqi/LingQiJingBoard";
import { ResultShell } from "./renderers/result-shell/ResultShell";
import {
  extractAstroShownPoints,
  extractBaziResultParts,
  getPresetPromptForChart,
  hasTarotNativeSnapshot,
  loadSavedBaziChartStyle,
  PLANET_NAMES,
  PLANET_SYMBOLS,
  useAstroPanelSettings,
  useAstroWorkspaceDims,
} from "./results/resultPanelHelpers";
import type { ChartRecalculateHandler } from "./results/resultTypes";
import {
  astroResultWorkspace,
  baZiResultWorkspace,
  moduleResultsWorkspace,
  qiZhengResultWorkspace,
  tarotResultWorkspace,
  vedicResultWorkspace,
  ziWeiResultWorkspace,
} from "./resultWorkspaceLoaders";
import type { ThemeId } from "./theme";
import type { Chart, ModuleDefinition, ResultProvenance } from "./types";

export { getPresetPromptForChart };

const ModuleResults = moduleResultsWorkspace.Component;
const ZiWeiStudio = ziWeiResultWorkspace.Component;
const AstroStudio = astroResultWorkspace.Component;
const BaZiStudio = baZiResultWorkspace.Component;
const QiZhengStudio = qiZhengResultWorkspace.Component;
const VedicStudio = vedicResultWorkspace.Component;
const TarotSpreadBoard = tarotResultWorkspace.Component;

export interface ResultPanelProps {
  chart: Chart;
  onSave: () => void;
  onLoad?: () => void;
  provenance?: ResultProvenance;
  isWide?: boolean;
  onToggleWide?: () => void;
  onEditCoordinates?: () => void;
  module?: ModuleDefinition;
  onRecalculate?: ChartRecalculateHandler;
  calculating?: boolean;
  inPlaceCalculating?: boolean;
  indiaChartRequests?: IndiaChartRequestCache;
  onRecalculateCancel?: () => void;
  onSanshiOptionsChange?: (
    sourceChart: Chart,
    options: Record<string, string | number | boolean>,
  ) => void;
  onSanshiWorkspaceChange?: (
    sourceChart: Chart,
    params: Record<string, string | number>,
  ) => void;
  onSanshiSnapshotChange?: (sourceChart: Chart, snapshot: string) => void;
  onTaiyiWorkspaceChange?: (sourceChart: Chart, current: Chart) => void;
  onLiuyaoWorkspaceChange?: (sourceChart: Chart, params: Chart["params"]) => void;
  onLiuyaoSaveParams?: (sourceChart: Chart, params: Chart["params"] | null) => void;
  onTarotWorkspaceChange?: (
    sourceChart: Chart,
    result: Record<string, unknown> | null,
  ) => void;
  onLingqiWorkspaceChange?: (
    sourceChart: Chart,
    workspace: LingQiWorkspace | null,
  ) => void;
  resultViewIdentity?: number;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onOpenMulti?: (
    settings?: RelativeOrbSettings,
    secondaryProfile?: UserProfile | null,
  ) => void;
  onOpenDirection?: (technique?: string) => void;
  theme?: ThemeId;
  activeProfile?: Pick<UserProfile, "name"> | { name?: string } | null;
  onOpenAi?: (presetPrompt?: string) => void;
  /** Active sub-technique chosen by the workbench tab bar. */
  variant?: string;
  onSelectCalendarView?: (view: string) => void;
  workspaceView?: QuantifiedView;
  referenceDate?: string;
}

export function ResultPanel(props: ResultPanelProps) {
  return (
    <TechniqueQuickFunctionsProvider
      kind={props.chart.kind}
      onSave={props.onSave}
      onLoad={props.onLoad}
      onOpenAi={props.onOpenAi}
      calculating={props.calculating}
    >
      <ResultPanelContent {...props} />
    </TechniqueQuickFunctionsProvider>
  );
}

function ResultPanelContent({
  chart,
  onSave,
  onRecalculate,
  calculating,
  inPlaceCalculating,
  indiaChartRequests,
  onRecalculateCancel,
  onSanshiOptionsChange,
  onSanshiWorkspaceChange,
  onSanshiSnapshotChange,
  onTaiyiWorkspaceChange,
  onLiuyaoWorkspaceChange,
  onLiuyaoSaveParams,
  onTarotWorkspaceChange,
  onLingqiWorkspaceChange,
  resultViewIdentity,
  onOpenSingle,
  onOpenMulti,
  onOpenDirection,
  onOpenAi,
  theme = "ink",
  activeProfile,
  variant,
  onSelectCalendarView,
  workspaceView,
  referenceDate,
}: ResultPanelProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  useEffect(() => {
    setSettingsDrawerOpen(false);
  }, [chart.kind]);

  const [astroSettings, setAstroSettings] = useAstroPanelSettings(chart);
  const inPlaceSkeleton = useDelayedSkeleton(Boolean(calculating && !inPlaceCalculating));
  const [baziChartStyle, setBaziChartStyle] = useState<"fine" | "simple" | "ancient">(
    loadSavedBaziChartStyle,
  );
  const [baziOpt, setBaziOpt] = useState<BaZiOpt>(() =>
    restoreBaZiChartOptions(chart.kind === "bazi" ? chart.params : undefined, loadSavedBaZiOpt()),
  );
  const baziSavedParamsSignature =
    chart.kind === "bazi" ? JSON.stringify(chart.params || {}) : "";
  useEffect(() => {
    if (chart.kind === "bazi" && baziSavedParamsSignature) {
      setBaziOpt(
        restoreBaZiChartOptions(
          JSON.parse(baziSavedParamsSignature) as Chart["params"],
          loadSavedBaZiOpt(),
        ),
      );
    }
  }, [baziSavedParamsSignature, chart.kind]);

  const astroWorkspaceDims = useAstroWorkspaceDims();

  // Defensive runtime boundary: no tagged bundle reaches normalized extraction or raw display.
  if (Object.prototype.hasOwnProperty.call(chart, "calculationFormat")) {
    return <p role="alert">{PC_RENDERER_UNAVAILABLE}</p>;
  }

  const shown = extractAstroShownPoints(chart.result);
  const { baziData, columns } = extractBaziResultParts(chart.result);

  if (chart.kind === "qizhengkin" || chart.kind === "qizheng") {
    return (
      <ResultShell
        kind="qizhengkin"
        variant="fullscreen"
        className="qizheng-fullscreen-card"
        theme={theme}
        badge="七政四余 · 果老星宗"
        title={chart.name || activeProfile?.name || "命主"}
        rootAttrs={inPlaceSkeleton ? { "data-xy-skeleton": "true" } : undefined}
        state={{ empty: !chart.result, emptyText: notFetched("七政四余果老星宗盘面结果") }}
      >
        <QiZhengStudio
          chart={chart}
          result={chart.result}
          onRecalculate={onRecalculate}
          onRecalculateCancel={onRecalculateCancel}
          showMobileDrawer={settingsDrawerOpen}
          setShowMobileDrawer={setSettingsDrawerOpen}
        />
      </ResultShell>
    );
  }

  if (chart.kind === "india" || chart.kind === "vedic" || chart.kind === "jyotish") {
    return (
      <ResultShell
        kind="india"
        variant="fullscreen"
        className="vedic-fullscreen-card"
        theme={theme}
        badge="印度吠陀 · Jyotish"
        title={chart.name || activeProfile?.name || "命主"}
        rootAttrs={inPlaceSkeleton ? { "data-xy-skeleton": "true" } : undefined}
        state={{ empty: !chart.result, emptyText: notFetched("印度吠陀 Jyotish 盘面结果") }}
      >
        <VedicStudio
          chart={chart}
          result={chart.result}
          onRecalculate={onRecalculate}
          loading={calculating}
          indiaChartRequests={indiaChartRequests}
          showMobileDrawer={settingsDrawerOpen}
          setShowMobileDrawer={setSettingsDrawerOpen}
        />
      </ResultShell>
    );
  }

  if (chart.kind === "tarot") {
    return (
      <section
        className="card result tarot-fullscreen-card"
        data-theme={theme}
        data-xy-skeleton={inPlaceSkeleton ? "true" : undefined}
        aria-busy={Boolean(calculating && !inPlaceCalculating) || undefined}
      >
        <TarotSpreadBoard
          key={resultViewIdentity}
          chart={chart}
          defaultRitualOnFreshEntry={!hasTarotNativeSnapshot(chart.result)}
          onUpdate={(value) => onTarotWorkspaceChange?.(chart, value)}
          onSaveCase={onSave}
        />
      </section>
    );
  }

  return (
    <section
      className={`card result ${chart.kind === "bazi" ? "is-studio-card bazi-studio-card" : ""} ${chart.kind === "qimen" ? "is-studio-card dunjia-studio-card" : ""} ${chart.kind === "ziwei" ? "is-studio-card ziwei-studio-card" : ""} ${["germany", "synastry"].includes(chart.kind) ? "is-aux-relative-workbench" : ""}`}
      data-theme={theme}
    >
      <div
        role="region"
        aria-label="结构化结果"
        className="result-structured-stage"
        data-xy-skeleton={inPlaceSkeleton ? "true" : undefined}
        aria-busy={Boolean(calculating && !inPlaceCalculating) || undefined}
      >
        {chart.kind === "astrology" ? (
          shown.length > 0 ? (
            <AstroStudio
              chart={chart}
              theme={theme}
              astroSettings={astroSettings}
              setAstroSettings={setAstroSettings}
              showMobileSettingsDrawer={settingsDrawerOpen}
              setShowMobileSettingsDrawer={setSettingsDrawerOpen}
              onRecalculate={onRecalculate}
              calculating={calculating}
              onOpenMulti={onOpenMulti}
              onOpenDirection={onOpenDirection}
              onOpenAi={onOpenAi}
              astroWorkspaceDims={astroWorkspaceDims}
              shown={shown}
              planetSymbols={PLANET_SYMBOLS}
              names={PLANET_NAMES}
              detailsHeader={phone ? <CosmicEssenceBar chart={chart} /> : undefined}
            />
          ) : (
            <div
              className="flex flex-col items-center justify-center gap-3 rounded-xl border border-xy-border bg-xy-surface p-6 text-center text-sm text-xy-text-secondary"
              role="status"
            >
              <p className="m-0">暂未获取到星体落点数据，请重新排盘。</p>
              {onRecalculate ? (
                <button
                  type="button"
                  className="xy-btn xy-btn-outline xy-btn-sm"
                  onClick={() => onRecalculate({})}
                >
                  重新排盘
                </button>
              ) : null}
            </div>
          )
        ) : null}

        {chart.kind === "bazi" ? (
          columns ? (
            <BaZiStudio
              baziResult={baziData}
              techniqueResult={chart.techniqueResult}
              columns={columns}
              chartName={chart.name}
              chartParams={chart.params}
              baziChartStyle={baziChartStyle}
              setBaziChartStyle={setBaziChartStyle}
              baziOpt={baziOpt}
              setBaziOpt={setBaziOpt}
              showMobileSettingsDrawer={settingsDrawerOpen}
              setShowMobileSettingsDrawer={setSettingsDrawerOpen}
              onRecalculate={onRecalculate}
            />
          ) : (
            <div
              className="flex flex-col items-center justify-center gap-3 rounded-xl border border-xy-border bg-xy-surface p-6 text-center text-sm text-xy-text-secondary"
              role="status"
            >
              <p className="m-0">四柱干支数据不完整，请重新排盘。</p>
              {onRecalculate ? (
                <button
                  type="button"
                  className="xy-btn xy-btn-outline xy-btn-sm"
                  onClick={() => onRecalculate({})}
                >
                  重新排盘
                </button>
              ) : null}
            </div>
          )
        ) : null}

        {chart.kind === "ziwei" && (
          <ZiWeiStudio
            chart={chart}
            result={chart.result}
            onRecalculate={
              onRecalculate
                ? (params, name) => onRecalculate(params ? { ...params } : undefined, name)
                : undefined
            }
            showMobileDrawer={settingsDrawerOpen}
            setShowMobileDrawer={setSettingsDrawerOpen}
          />
        )}

        {chart.kind !== "astrology" &&
          chart.kind !== "bazi" &&
          chart.kind !== "ziwei" &&
          chart.kind !== "qizhengkin" &&
          chart.kind !== "qizheng" &&
          chart.kind !== "india" &&
          chart.kind !== "tarot" && (
            <ModuleResults
              key={chart.kind === "zeri" ? resultViewIdentity : undefined}
              chart={chart}
              resultViewIdentity={resultViewIdentity}
              onSanshiOptionsChange={onSanshiOptionsChange}
              onSanshiWorkspaceChange={onSanshiWorkspaceChange}
              onSanshiSnapshotChange={onSanshiSnapshotChange}
              onTaiyiWorkspaceChange={onTaiyiWorkspaceChange}
              onLiuyaoWorkspaceChange={onLiuyaoWorkspaceChange}
              onLiuyaoSaveParams={onLiuyaoSaveParams}
              onLingqiWorkspaceChange={onLingqiWorkspaceChange}
              theme={theme}
              onRecalculate={onRecalculate}
              calculating={calculating}
              onOpenSingle={onOpenSingle}
              onOpenMulti={onOpenMulti}
              onSave={onSave}
              showMobileDrawer={settingsDrawerOpen}
              setShowMobileDrawer={setSettingsDrawerOpen}
              variant={variant}
              onSelectCalendarView={onSelectCalendarView}
              workspaceView={workspaceView}
              referenceDate={referenceDate}
            />
          )}
      </div>
    </section>
  );
}
