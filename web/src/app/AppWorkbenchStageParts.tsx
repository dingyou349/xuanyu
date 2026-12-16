import type { FormEvent, MutableRefObject, ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { CaseLaunch } from "../ai/caseConversation";
import type { WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import { Icon } from "../design/icons";
import type { QuantifiedView, TechniqueMenuItem, TechniqueSubtab } from "../design/techniqueMenu";
import type { useDirectionRadix } from "../direction/useDirectionRadix";
import type { ObservationTraceTarget } from "../pages/home/observation/observationTrace";
import type { PcChart } from "../pc/contract";
import type { UserProfile } from "../profile/profileManager";
import { CLASSICAL_PARAM_SPEC } from "../renderers/astroClassical/classicalParamSpec.js";
import type { Route, RouteMode } from "../routes/appRoute";
import type { RelativeReturnTarget, WorkbenchSource, WorkbenchView } from "../routes/workbenchSession";
import type { ThemeId } from "../theme";
import type { Chart, Kind, ModuleDefinition, ResultProvenance, SavedCalculation, Session } from "../types";
import type { AppResultPanelSlotProps } from "./AppResultPanelSlot";

export type SharedResultSlotProps = Omit<
  AppResultPanelSlotProps,
  "chart" | "isWide" | "onToggleWide" | "onEditCoordinates" | "onStatusChange" | "onOpenSingle"
>;

export interface AppWorkbenchStageProps {
  page: string;
  step: "input" | "result";
  mode: RouteMode;
  kind: Kind;
  setKind: (next: Kind) => void;
  setMenuId: (next: string | undefined) => void;
  theme: ThemeId;
  isDarkAppearance: boolean;
  session: Session | null;
  generation: number;
  activeProfile: UserProfile;
  profileIdentity: string;
  modules: ModuleDefinition[];
  selectedModule: ModuleDefinition;
  moduleForKind?: ModuleDefinition;
  activeMenu?: TechniqueMenuItem;
  activeSubtab?: TechniqueSubtab;
  activeTabs: TechniqueSubtab[];
  kindSubtabLabel?: string;
  topBarKindLabel: string;
  resultOwnsSubtabs: boolean;
  chart: Chart | null;
  pcChart: PcChart | null;
  chartForAi: Chart | null;
  aiProvenance?: ResultProvenance;
  aiCaseLaunch: (CaseLaunch & { generation: number }) | null;
  aiSourceSignature?: string;
  aiSourceLaunchId: number;
  quickHandoff: { id: string; chatId?: string | null; draft?: string } | null;
  aiUsesDirectionSource: boolean;
  directionAi: boolean;
  directionContext: boolean;
  directionRecoveryRequired: boolean;
  directionRecovery: ReactNode;
  directionTab: string;
  setDirectionTab: (tab: string) => void;
  directionRadix: ReturnType<typeof useDirectionRadix>;
  setDirectionWorkspaceStatus: (status: WorkspaceChunkStatus) => void;
  setDirectionTechniqueStatus: (status: WorkspaceChunkStatus) => void;
  setResultWorkspaceStatus: (status: WorkspaceChunkStatus) => void;
  recentHomeView: WorkbenchView | null;
  recentEntryId: MutableRefObject<string | undefined>;
  activeObservationTrace: ObservationTraceTarget | null;
  setActiveObservationTrace: (next: ObservationTraceTarget | null) => void;
  workspaceWide: boolean;
  setWorkspaceWide: (updater: boolean | ((prev: boolean) => boolean)) => void;
  calculating: boolean;
  setCalculating: (next: boolean) => void;
  formError: string;
  formDraft: Record<string, string>;
  setFormDraft: (next: Record<string, string>) => void;
  formSource: WorkbenchSource;
  changeFormSource: (next: WorkbenchSource) => void;
  changeFormDraft: (next: Record<string, string>) => void;
  calculate: (event: FormEvent<HTMLFormElement>) => void;
  retryFailedChart: () => void;
  editWorkbenchInput: () => void;
  calculateEpoch: MutableRefObject<number>;
  route: MutableRefObject<Route>;
  currentView: MutableRefObject<WorkbenchView | null>;
  relativeReturnTarget: MutableRefObject<RelativeReturnTarget | null>;
  sharedResultProps: SharedResultSlotProps;
  push: (next: Route, retainedAiDirection?: boolean) => void;
  navigate: (next: string) => void;
  openAuth: () => void;
  openProfileModal: (trigger?: HTMLElement) => void;
  openAiForChart: () => void;
  openCommandPalette: () => void;
  openPickerTarget: (menuId: string, subtabId?: string, view?: string) => void;
  openResult: (
    value: SavedCalculation,
    source: ResultProvenance,
    calculationProfileKey?: string,
    temporaryOwnerKey?: string,
  ) => void;
  autoStartTechnique: (
    nextKind: string,
    nextMenu?: string,
    nextSubtab?: string,
    request?: {
      settings?: Record<string, unknown>;
      fullAstrology?: boolean;
      view?: QuantifiedView;
    },
  ) => void;
  setShowWheelDatePicker: (open: boolean) => void;
  setShowWheelCityPicker: (open: boolean) => void;
  setNotice: (message: string) => void;
}

const SINGLE_ASTRO_SETTING_KEYS = [
  "hsys",
  "zodiacal",
  "siderealAyanamsa",
  "userAyanT0",
  "userAyanDeg",
  "aspectModel",
  "orbs",
  "orbScale",
  "customTermsDay",
  "customTermsNight",
];

export function extractSingleAstroSettings(settings: Record<string, unknown>): Record<string, unknown> {
  const selected = Object.fromEntries(
    SINGLE_ASTRO_SETTING_KEYS.filter((key) => settings[key] !== undefined).map((key) => [key, settings[key]]),
  );
  for (const spec of CLASSICAL_PARAM_SPEC as Array<{ key: string; backendKey?: string; send: string }>) {
    if (spec.send !== "never" && settings[spec.key] !== undefined) {
      selected[spec.backendKey || spec.key] = settings[spec.key];
    }
  }
  return selected;
}

export function ObservationTraceBanner({
  trace,
  onReturnHome,
  onDismiss,
}: {
  trace: ObservationTraceTarget;
  onReturnHome: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="xy-observation-trace-banner" role="region" aria-label="观象报告溯源提示">
      <div className="xy-observation-trace-banner-copy">
        <span className="xy-observation-trace-banner-tag">来自观象 · {trace.dimensionTitle}</span>
        <span className="xy-observation-trace-banner-meta">
          {trace.sourceLabel}
          {trace.anchorNote ? ` · ${trace.anchorNote}` : ""}
        </span>
      </div>
      <div className="xy-observation-trace-banner-actions">
        <ShadcnButton type="button" variant="outline" size="sm" onClick={onReturnHome}>
          返回观象原位
        </ShadcnButton>
        <ShadcnButton type="button" variant="ghost" size="sm" aria-label="关闭溯源提示" onClick={onDismiss}>
          <Icon name="close" size={14} />
        </ShadcnButton>
      </div>
    </div>
  );
}
