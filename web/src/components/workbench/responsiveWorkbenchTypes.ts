import type { FocusEvent, ReactNode } from "react";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import type { AppModalProps } from "@/components/ui/adaptive-dialog";
import type { WorkbenchColumns } from "./WorkbenchLayout";
import type { SkeletonSpec } from "./TechniqueSkeleton";
import { revealWorkbenchTab } from "./revealWorkbenchTab";

export const PHONE_QUERY = RESPONSIVE_QUERIES.workbenchPhone;
export const MAP_SHEET_PEEK_SNAP = "74px" as const;
export const MAP_SHEET_PEEK_PX = 74;
export const SHEET_SNAP_POINTS = [0.34, 0.5, 0.88] as const;
export const MAP_SHEET_SNAP_POINTS = [MAP_SHEET_PEEK_SNAP, 0.34, 0.5, 0.88] as const;
export const DEFAULT_SPLIT_SNAP = 0.5 as const;

export type SheetSnap = (typeof SHEET_SNAP_POINTS)[number];
export type MapSheetSnap = (typeof MAP_SHEET_SNAP_POINTS)[number];
export type SheetDetent = "peek" | "compact" | "half" | "full";
export type Panel = "settings" | "details" | null;

export const DETENT_OPTIONS: ReadonlyArray<{ snap: SheetSnap; label: string; title: string }> = [
  { snap: 0.34, label: "微调", title: "微调档 (34%) · 保留大盘面" },
  { snap: 0.5, label: "半屏", title: "半屏档 (50%) · 边调边看盘" },
  { snap: 0.88, label: "全屏", title: "全屏档 (88%) · 专注浏览" },
];

export function snapToDetent(snap: MapSheetSnap | SheetSnap): SheetDetent {
  if (snap === MAP_SHEET_PEEK_SNAP) return "peek";
  if (snap <= 0.4) return "compact";
  if (snap < 0.75) return "half";
  return "full";
}

export function isSheetSnap(value: unknown): value is SheetSnap {
  return value === 0.34 || value === 0.5 || value === 0.88;
}

export function isMapSheetSnap(value: unknown): value is MapSheetSnap {
  return value === MAP_SHEET_PEEK_SNAP || value === 0.34 || value === 0.5 || value === 0.88;
}

const STAGE_INTERACTIVE_SELECTOR =
  'button, a[href], input, select, textarea, summary, label, [role="button"], [role="tab"], [role="link"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [data-canvas-float-controls], [contenteditable="true"]';

export function isInteractiveStageTarget(target: EventTarget | null, boundary: HTMLElement): boolean {
  if (!(target instanceof Element)) return false;
  const interactive = target.closest(STAGE_INTERACTIVE_SELECTOR);
  if (interactive && boundary.contains(interactive)) return true;
  const focusable = target.closest('[tabindex]:not([tabindex="-1"])');
  if (
    focusable &&
    boundary.contains(focusable) &&
    !focusable.classList.contains("xy-pan-zoom-stage") &&
    focusable.getAttribute("role") !== "group"
  ) {
    return true;
  }
  return false;
}

export function revealFocusedTab(event: FocusEvent<HTMLDivElement>) {
  const target = event.target;
  if (target instanceof HTMLElement && target.getAttribute("role") === "tab") {
    revealWorkbenchTab(target, event.currentTarget);
  }
}

export interface ResponsiveWorkbenchProps {
  title: string;
  className: string;
  overlayClassName?: string;
  settings: ReactNode;
  /** Content spanning the workspace above settings and the stage. */
  beforeSettings?: ReactNode;
  stage: ReactNode;
  details: ReactNode;
  /** Some workspaces use the second sheet for navigation instead of interpretation. */
  detailsLabel?: string;
  mobileDetails?: ReactNode;
  /** Mobile drawer mode: "sheet" (dock + modal drawer) or "map-sheet" (persistent Peek/Half/Full drawer). */
  mobilePresentation?: "sheet" | "map-sheet";
  /** Optional override for phone sheet chrome density (defaults to nearest MobileSheetScopeProvider). */
  mobileSheetStyle?: "default" | "minimal";
  /** Concise summary shown in the Peek header bar when `mobilePresentation="map-sheet"`. */
  peekSummary?: ReactNode;
  /** Place the phone actions within a custom stage instead of the fixed dock. */
  renderMobileStage?: (actions: ReactNode) => ReactNode;
  /** Keep the stage mounted when the viewport crosses the phone breakpoint. */
  preserveStage?: boolean;
  /** Read-only pages may have no settings to show. */
  showSettings?: boolean;
  /** A page without a separate inspector should not offer an empty sheet. */
  showDetails?: boolean;
  /** Temporarily hide the phone dock while a stage takes over the workspace. */
  showMobileActions?: boolean;
  /** Optional integration with a parent that already owns settings visibility. */
  settingsOpen?: boolean;
  onSettingsOpenChange?: (open: boolean) => void;
  /** Override return focus for a chart action that opens settings. */
  settingsFinalFocus?: () => HTMLElement | null;
  /** Optional integration for chart actions that open a particular details view. */
  detailsOpen?: boolean;
  onDetailsOpenChange?: (open: boolean) => void;
  /** Override return focus when a details action navigates to the chart. */
  detailsFinalFocus?: AppModalProps["finalFocus"];
  desktopStageFirst?: boolean;
  /** Desktop workspaces with the standard settings, stage and inspector columns. */
  desktopColumns?: WorkbenchColumns;
  /** Fit the available desktop height, with a separate scroll area for each pane. */
  desktopFill?: boolean;
  /** Preserve a page's existing nested desktop layout when slots are arranged differently on phones. */
  desktopContent?: ReactNode;
  workspaceTestId?: string;
  workspaceLayout?: string;
  workspaceLabel?: string;
  /** Optional explicit visibility override combined with shared visibility context. */
  visible?: boolean;
  /** A mounted tab can be hidden even while its enclosing technique is visible. */
  active?: boolean;
  /** Only for the first result; existing results remain visible during updates. */
  initialLoading?: boolean;
  loadingLabel?: string;
  loadingSkeleton?: SkeletonSpec;
}
