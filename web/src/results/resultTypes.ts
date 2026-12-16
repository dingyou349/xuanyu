import type { QuantifiedView } from "../design/techniqueMenu";
import type { RelativeOrbSettings } from "../platform/relative/relativeOrbSession";
import type { LingQiWorkspace } from "../renderers/lingqi/LingQiJingBoard";
import type { Chart } from "../types";

export interface ChartRecalculateOptions {
  /** Reuse current view slot without pushing history, jumping scroll, or flashing whole-page skeletons. */
  inPlace?: boolean;
  /** Reuse LRU calculation cache when available (e.g. timeline scrubbing / playback). */
  allowCache?: boolean;
  /** Skip synchronous sessionStorage serialization on high-frequency live frames; final frame persists. */
  deferSessionPersist?: boolean;
}

export type ChartRecalculateHandler = (
  updatedParams?: Record<string, unknown>,
  updatedName?: string,
  options?: ChartRecalculateOptions,
) => void;

export interface ModuleResultsProps {
  chart: Chart;
  resultViewIdentity?: number;
  theme?: string;
  onRecalculate?: ChartRecalculateHandler;
  calculating?: boolean;
  onSave?: () => void;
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
  onLingqiWorkspaceChange?: (
    sourceChart: Chart,
    workspace: LingQiWorkspace | null,
  ) => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  /** Active sub-technique chosen by the workbench tab bar. */
  variant?: string;
  onSelectCalendarView?: (view: string) => void;
  workspaceView?: QuantifiedView;
  referenceDate?: string;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onOpenMulti?: (settings?: RelativeOrbSettings) => void;
}
