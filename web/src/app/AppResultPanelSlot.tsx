import { WorkspaceChunk, type WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import { resultPanelWorkspace } from "../resultWorkspaceLoaders";
import { SHUSUAN_KINDS } from "../renderers/shusuan/shusuanPageSettings";
import { resolveThemeId } from "../design/theme";
import type { Chart, Kind, ModuleDefinition, ResultProvenance } from "../types";
import type { UserProfile } from "../profile/profileManager";
import type { ThemeId } from "../theme";
import type { RelativeOrbSettings } from "../platform/relative/relativeOrbSession";
import type { QuantifiedView } from "../design/techniqueMenu";
import type { IndiaChartRequestCache } from "../platform/india/indiaChartRequests";

const ResultPanel = resultPanelWorkspace.Component;

export interface AppResultPanelSlotProps {
  chart: Chart;
  provenance: ResultProvenance;
  kind: Kind;
  selectedModule: ModuleDefinition;
  variant?: string;
  activeSubtabId?: string;
  workspaceView?: QuantifiedView;
  referenceDate?: string;
  isWide: boolean;
  onToggleWide: () => void;
  onSave: () => void;
  onLoad: () => void;
  onEditCoordinates: () => void;
  onSelectCalendarView: (view: string) => void;
  onSanshiOptionsChange: (source: Chart, options: Record<string, string | number | boolean>) => void;
  onSanshiWorkspaceChange: (source: Chart, patch: Record<string, string | number>) => void;
  onSanshiSnapshotChange: (source: Chart, snapshot: string) => void;
  onTaiyiWorkspaceChange: (source: Chart, current: Chart) => void;
  onLiuyaoWorkspaceChange: (source: Chart, params: Chart["params"]) => void;
  onLiuyaoSaveParams: (source: Chart, params: Chart["params"] | null) => void;
  onTarotWorkspaceChange: (source: Chart, result: Record<string, unknown> | null) => void;
  onLingqiWorkspaceChange: (
    source: Chart,
    workspace: import("../renderers/lingqi/LingQiJingBoard").LingQiWorkspace | null,
  ) => void;
  resultViewIdentity: number;
  indiaChartRequests: IndiaChartRequestCache;
  profileIdentity: string;
  calculating: boolean;
  inPlaceCalculating?: boolean;
  onTriggerRecalculate: (
    nextKind: string,
    updatedParams?: Partial<Chart["params"]> | Record<string, unknown>,
    updatedName?: string,
    options?: {
      force?: boolean;
      fullAstrology?: boolean;
      inPlace?: boolean;
      deferSessionPersist?: boolean;
      updateShuSuan?: boolean;
      temporaryOwnerKey?: string;
    },
  ) => void;
  onRecalculateCancel: () => void;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onOpenMulti: (settings?: RelativeOrbSettings, secondaryProfile?: UserProfile | null) => void;
  onOpenDirection: (technique?: string) => void;
  theme: ThemeId;
  activeProfile: UserProfile;
  onOpenAi: () => void;
  onStatusChange?: (status: WorkspaceChunkStatus) => void;
}

/**
 * Single shared ResultPanel slot mounted by both the Dual-Core Observatory live stage
 * and the full-screen TechniquePage workbench (eliminating duplicate 68-line JSX wiring).
 */
export function AppResultPanelSlot({
  chart,
  provenance,
  kind,
  selectedModule,
  variant,
  activeSubtabId,
  workspaceView,
  referenceDate,
  isWide,
  onToggleWide,
  onSave,
  onLoad,
  onEditCoordinates,
  onSelectCalendarView,
  onSanshiOptionsChange,
  onSanshiWorkspaceChange,
  onSanshiSnapshotChange,
  onTaiyiWorkspaceChange,
  onLiuyaoWorkspaceChange,
  onLiuyaoSaveParams,
  onTarotWorkspaceChange,
  onLingqiWorkspaceChange,
  resultViewIdentity,
  indiaChartRequests,
  profileIdentity,
  calculating,
  inPlaceCalculating,
  onTriggerRecalculate,
  onRecalculateCancel,
  onOpenSingle,
  onOpenMulti,
  onOpenDirection,
  theme,
  activeProfile,
  onOpenAi,
  onStatusChange,
}: AppResultPanelSlotProps) {
  return (
    <WorkspaceChunk
      label="盘面"
      skeleton={{ kind: chart.kind, variant }}
      loadingVariant="technique"
      resetOn={[chart, activeSubtabId, kind]}
      onStatusChange={onStatusChange}
    >
      <ResultPanel
        chart={chart}
        provenance={provenance}
        onSave={onSave}
        onLoad={onLoad}
        isWide={isWide}
        onToggleWide={onToggleWide}
        onEditCoordinates={onEditCoordinates}
        module={selectedModule}
        variant={variant}
        onSelectCalendarView={onSelectCalendarView}
        workspaceView={workspaceView}
        referenceDate={referenceDate}
        onSanshiOptionsChange={onSanshiOptionsChange}
        onSanshiWorkspaceChange={onSanshiWorkspaceChange}
        onSanshiSnapshotChange={onSanshiSnapshotChange}
        onTaiyiWorkspaceChange={onTaiyiWorkspaceChange}
        onLiuyaoWorkspaceChange={onLiuyaoWorkspaceChange}
        onLiuyaoSaveParams={onLiuyaoSaveParams}
        onTarotWorkspaceChange={onTarotWorkspaceChange}
        onLingqiWorkspaceChange={onLingqiWorkspaceChange}
        resultViewIdentity={resultViewIdentity}
        indiaChartRequests={indiaChartRequests}
        onRecalculate={(updatedParams, updatedName, recalcOptions) => {
          const rawTechnique = (updatedParams as Record<string, unknown> | undefined)?.technique;
          const nextKind = typeof rawTechnique === "string" && rawTechnique ? rawTechnique : kind;
          let nextParams = updatedParams;
          if (
            (nextKind === "synastry" || nextKind === "composite") &&
            updatedParams?.options &&
            typeof updatedParams.options === "object"
          ) {
            const {
              secondName: optSecondName,
              secondCityName: optSecondCityName,
              ...cleanOptions
            } = updatedParams.options as Record<string, unknown>;
            nextParams = {
              ...updatedParams,
              ...(optSecondName && !updatedParams.secondName ? { secondName: optSecondName } : {}),
              ...(optSecondCityName && !updatedParams.secondCityName ? { secondCityName: optSecondCityName } : {}),
              options: cleanOptions,
            };
          }
          const sameKindInPlace =
            chart?.kind === nextKind && nextKind !== "zeri" && nextKind !== "tarot";
          const inPlace = recalcOptions?.inPlace ?? sameKindInPlace;
          onTriggerRecalculate(nextKind, nextParams, updatedName, {
            force: recalcOptions?.allowCache ? false : true,
            ...(nextKind === "astrology" ? { fullAstrology: true } : {}),
            inPlace,
            deferSessionPersist: recalcOptions?.deferSessionPersist,
            updateShuSuan:
              SHUSUAN_KINDS.has(nextKind) &&
              Boolean(nextParams?.options) &&
              (chart?.kind === nextKind || (chart?.kind === "shusuan" && nextKind === "shaozi")),
            ...(nextKind === "astrology" ? { temporaryOwnerKey: profileIdentity } : {}),
          });
        }}
        calculating={calculating}
        inPlaceCalculating={inPlaceCalculating}
        onRecalculateCancel={onRecalculateCancel}
        onOpenSingle={onOpenSingle}
        onOpenMulti={onOpenMulti}
        onOpenDirection={onOpenDirection}
        theme={resolveThemeId(theme)}
        activeProfile={activeProfile}
        onOpenAi={(presetPrompt) => {
          if (presetPrompt) {
            try {
              localStorage.setItem("xuanyu-pending-ai-prompt", presetPrompt);
            } catch {
              /* ignore */
            }
          }
          onOpenAi();
        }}
      />
    </WorkspaceChunk>
  );
}
