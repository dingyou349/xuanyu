import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ResultFeedback } from "@/components/ui/feedback";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import type { AstroWheelSettings } from "../astro/astroTypes";
import type { SpaceWorkbenchSlots } from "../../SpaceChart";
import { SuZhanPanel, type SuZhanWorkbenchModel } from "../suzhan/SuZhanPanel";
import type { SuZhanBirth, SuZhanChartOptions } from "../../platform/suzhan/fieldsAdapter";
import { ReferenceSingleWheel } from "../relative/ReferenceSingleWheel";
import { JieQiOriginalFourColumnsPanel } from "./JieQiOriginalFourColumnsPanel";
import type { FenZhiChartOptions, FenZhiPlace } from "./FenZhiSettings";
import { FenZhiCardinalHero, FenZhiTermCards } from "./FenZhiTermCards";
import { FenZhiSolarRing } from "./FenZhiSolarRing";
import { FenZhiTermInspectorCard } from "./FenZhiTermInspectorCard";
import {
  FenZhiMobileQuickbar,
  FenZhiMobileSpaceSummary,
  FenZhiMobileSuzhanSummary,
} from "./FenZhiMobileStageBits";
import {
  FENZHI_SEASON_FILTERS,
  buildFenzhiTermAiPrompt,
  type FenzhiSeasonFilter,
} from "./fenzhiPlainCopy";
import type { SolarTermItem } from "./fenZhiEngine";
import {
  OVERVIEW,
  VIEWS,
  type FenZhiChartView,
  type FenZhiSeasonalChart,
  type FenZhiView,
} from "./fenzhiTypes";

export interface FenZhiStageViewProps {
  phone: boolean;
  tabsId: string;
  view: FenZhiView;
  viewMode: StudioViewMode;
  onViewModeChange: (mode: StudioViewMode) => void;
  onViewChange: (view: FenZhiView) => void;
  selectedTerm: string;
  selectedRow?: SolarTermItem;
  activeTab: string;
  yearLabel: string;
  isCurrentYear: boolean;
  currentRealTermName: string | null;
  place: FenZhiPlace;
  placeDisplay: string;
  stamp?: string;
  seasonFilter: FenzhiSeasonFilter;
  onSeasonFilterChange: (filter: FenzhiSeasonFilter) => void;
  termsList: SolarTermItem[];
  yearLoading: boolean;
  yearError?: string;
  onRetryYear: () => void;
  seasonalChart?: FenZhiSeasonalChart;
  seasonLoading: boolean;
  seasonError?: string;
  ayanError: string;
  onRetrySeason: () => void;
  wheelSettings: AstroWheelSettings;
  classical: Record<string, unknown>;
  suzhanActive: boolean;
  suzhanBirth: SuZhanBirth | null;
  mansionOptions: Partial<SuZhanChartOptions>;
  doubingSu28: number;
  chartOptions: FenZhiChartOptions;
  customAyan: Record<string, unknown> | null;
  dayRules: { after23NewDay: boolean; lateZiHourUseNextDay: boolean };
  onMansionOptionsChange: (next: Record<string, unknown>) => void;
  onMansionSnapshotChange: (text: string | null) => void;
  onSuzhanModelChange: (model: SuZhanWorkbenchModel | null) => void;
  sceneParams: Record<string, unknown> | null;
  sceneError?: string;
  mismatchedScene: boolean;
  onRetryScene: () => void;
  space?: SpaceWorkbenchSlots;
  yearTableButton: ReactNode;
  result?: unknown;
  onShiftYear: (delta: -1 | 1) => void;
  onFocusTermOnly: (term: string) => void;
  onOpenTermInView: (term: string, targetView?: FenZhiChartView) => void;
  onStepSelectedTerm: (delta: -1 | 1) => void;
  onAskAi: (customPrompt?: string) => void;
  onOpenViewSheet: () => void;
}

export function FenZhiStageView({
  phone,
  tabsId,
  view,
  viewMode,
  onViewModeChange,
  onViewChange,
  selectedTerm,
  selectedRow,
  activeTab,
  yearLabel,
  isCurrentYear,
  currentRealTermName,
  place,
  placeDisplay,
  stamp,
  seasonFilter,
  onSeasonFilterChange,
  termsList,
  yearLoading,
  yearError,
  onRetryYear,
  seasonalChart,
  seasonLoading,
  seasonError,
  ayanError,
  onRetrySeason,
  wheelSettings,
  classical,
  suzhanActive,
  suzhanBirth,
  mansionOptions,
  doubingSu28,
  chartOptions,
  customAyan,
  dayRules,
  onMansionOptionsChange,
  onMansionSnapshotChange,
  onSuzhanModelChange,
  sceneParams,
  sceneError,
  mismatchedScene,
  onRetryScene,
  space,
  yearTableButton,
  result,
  onShiftYear,
  onFocusTermOnly,
  onOpenTermInView,
  onStepSelectedTerm,
  onAskAi,
  onOpenViewSheet,
}: FenZhiStageViewProps) {
  return (
    <section
      className={`fenzhi-stage-layout${space ? " fenzhi-space-stage" : ""}${suzhanActive ? " fenzhi-suzhan-stage" : ""}`}
      role={phone ? undefined : "tabpanel"}
      id={phone ? undefined : `${tabsId}-panel`}
      aria-labelledby={phone ? undefined : `${tabsId}-${VIEWS.indexOf(view)}`}
    >
      {phone && !space?.immersive && (
        <FenZhiMobileQuickbar
          view={view}
          viewMode={viewMode}
          yearLabel={yearLabel}
          selectedTerm={selectedTerm}
          place={place}
          onViewModeChange={onViewModeChange}
          onViewChange={onViewChange}
          onShiftYear={onShiftYear}
          onFocusTermOnly={onFocusTermOnly}
          onOpenTermInView={onOpenTermInView}
        />
      )}

      {space ? (
        <>
          {space.stage}
          {phone && !space.immersive && (
            <FenZhiMobileSpaceSummary
              selectedTerm={selectedTerm}
              space={space}
              onOpenViewSheet={onOpenViewSheet}
            />
          )}
        </>
      ) : (
        <>
          <header className="fenzhi-stage-header">
            <div className="min-w-0">
              <div className="fenzhi-stage-title-row">
                <h3 className="fenzhi-stage-heading">
                  {view === OVERVIEW ? `${yearLabel} · ${OVERVIEW}` : activeTab}
                </h3>
                {view !== OVERVIEW && selectedRow && (
                  <span className="fenzhi-telemetry-pill xy-telemetry-num">
                    ☉ {selectedRow.solarLongitude}°
                  </span>
                )}
              </div>
              <p className="fenzhi-stage-subtitle xy-telemetry-num">
                {view === OVERVIEW ? "真实星历交节时刻 · 四柱与纳音" : stamp || "等待实算交节时刻"}
                {" · "}
                {placeDisplay}
                {" · "}UTC{place.zone}
              </p>
            </div>

            <div className="fenzhi-stage-header-actions">
              {view !== OVERVIEW && yearTableButton}
              {!phone && (
                <div className="fenzhi-mobile-heading hidden items-center gap-1 max-md:flex">
                  <Button type="button" size="icon-sm" variant="outline" aria-label="上一年" onClick={() => onShiftYear(-1)}>
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <Button type="button" size="icon-sm" variant="outline" aria-label="下一年" onClick={() => onShiftYear(1)}>
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </header>

          {view === OVERVIEW ? (
            <div className="fenzhi-overview-stage">
              <ResultFeedback
                loading={yearLoading}
                loadingText="正在计算二十四节气、四柱及纳音…"
                error={yearError}
                action={
                  yearError && (
                    <Button type="button" size="sm" variant="outline" onClick={onRetryYear}>
                      重试年表
                    </Button>
                  )
                }
              />

              {termsList.length > 0 && (
                <>
                  <FenZhiCardinalHero
                    rows={termsList}
                    selectedTerm={selectedTerm}
                    onSelectTerm={onFocusTermOnly}
                    onOpenView={onOpenTermInView}
                  />

                  <FenZhiSolarRing
                    rows={termsList}
                    selectedTerm={selectedTerm}
                    currentRealTerm={isCurrentYear ? currentRealTermName : null}
                    yearLabel={yearLabel}
                    placeLabel={place.name || "当前观测地"}
                    hideBrief={phone}
                    onSelectTerm={onFocusTermOnly}
                    onOpenView={onOpenTermInView}
                    onAskAi={(term) => {
                      const row = termsList.find((r) => r.jieqi === term);
                      onAskAi(buildFenzhiTermAiPrompt(row, term, yearLabel, place.name || "当前坐标"));
                    }}
                  />

                  {phone && (
                    <FenZhiTermInspectorCard
                      termName={selectedTerm}
                      termRow={selectedRow}
                      yearLabel={yearLabel}
                      zoneLabel={`UTC${place.zone}`}
                      activeView={OVERVIEW}
                      compact
                      onStepTerm={onStepSelectedTerm}
                      onOpenView={onOpenTermInView}
                      onAskAi={() => onAskAi()}
                    />
                  )}

                  <div className="fenzhi-codex-bar">
                    <div className="fenzhi-season-filter-row" role="group" aria-label="按四季筛选二十四节气">
                      {FENZHI_SEASON_FILTERS.map((item) => {
                        const active = seasonFilter === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={active}
                            className={`fenzhi-season-filter-pill${active ? " is-active" : ""}`}
                            onClick={() => onSeasonFilterChange(item.id)}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                    <span className="fenzhi-codex-hint">点击卡片选定节气 · 点右上角直开交节星盘</span>
                  </div>
                </>
              )}

              <FenZhiTermCards
                rows={termsList}
                selectedTerm={selectedTerm}
                currentRealTerm={isCurrentYear ? currentRealTermName : null}
                seasonFilter={seasonFilter}
                onSelectTerm={onFocusTermOnly}
                onOpen={(term) => onOpenTermInView(term, "星盘")}
              />

              <JieQiOriginalFourColumnsPanel sourceItem={result} />
            </div>
          ) : (
            <div className="fenzhi-chart-stage">
              <ResultFeedback
                loading={seasonLoading}
                loadingText="正在计算交节星盘…"
                error={seasonError}
                action={
                  seasonError &&
                  !ayanError && (
                    <Button type="button" size="sm" variant="outline" onClick={onRetrySeason}>
                      重试排盘
                    </Button>
                  )
                }
              />

              {view === "星盘" && seasonalChart && (
                <Card variant="default" className="fenzhi-wheel-card p-0">
                  <ReferenceSingleWheel
                    chartData={seasonalChart}
                    settings={wheelSettings}
                    interactive
                    wheelSettings={{ values: classical }}
                  />
                </Card>
              )}

              {suzhanActive && (
                <SuZhanPanel
                  birth={suzhanBirth}
                  initialOptions={{
                    ...mansionOptions,
                    doubingSu28,
                    hsys: chartOptions.hsys,
                    zodiacal: chartOptions.zodiacal,
                    siderealAyanamsa: chartOptions.siderealAyanamsa,
                    ...customAyan,
                    after23NewDay: dayRules.after23NewDay,
                    lateZiHourUseNextDay: dayRules.lateZiHourUseNextDay,
                  }}
                  onWorkspaceOptionsChange={onMansionOptionsChange}
                  onEmbeddedSnapshotChange={onMansionSnapshotChange}
                  embeddedLayout="workbench"
                  onWorkbenchModelChange={onSuzhanModelChange}
                  renderStageFooter={
                    phone
                      ? (suzhan) => (
                          <FenZhiMobileSuzhanSummary
                            selectedTerm={selectedTerm}
                            suzhan={suzhan}
                            onOpenViewSheet={onOpenViewSheet}
                          />
                        )
                      : undefined
                  }
                />
              )}

              {view === "3D盘" && seasonalChart && (
                <ResultFeedback
                  loading={Boolean(sceneParams && !sceneError && !mismatchedScene)}
                  loadingText="正在计算三维天体和轨道…"
                  error={
                    sceneError
                      ? `三维天象加载暂未完成（${sceneError}）`
                      : mismatchedScene
                        ? "三维天球与交节命盘的计算时刻不一致。"
                        : !sceneParams
                          ? "交节命盘缺少三维计算所需的时间或时区。"
                          : undefined
                  }
                  action={
                    sceneParams && (
                      <Button type="button" size="sm" variant="outline" onClick={onRetryScene}>
                        重试三维盘
                      </Button>
                    )
                  }
                />
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
