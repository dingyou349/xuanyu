import { useEffect, useState, type ReactNode } from "react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { SlideDrawer } from "../ui/adaptive-dialog";
import { useIsEmbeddedPreview } from "./WorkbenchChromeContext";
import "./studio-workspace-shell.css";
import "./studio-narrow-container.css";

export interface StudioWorkspaceShellProps {
  /** Top 42px StudioCommandBar or custom header. */
  commandBar?: ReactNode;
  /** Optional full-width masthead / summary strip above the columns. */
  masthead?: ReactNode;
  /** Primary chart / board stage column. */
  stage: ReactNode;
  /** Right-hand reading / analysis deck (omit for single-stage views). */
  deck?: ReactNode;
  /** Parameter sidebar content (mounted once: pinned left column OR slide drawer). */
  settings?: ReactNode;
  /** Whether the desktop pinned left sidebar is currently shown. */
  pinnedSidebar?: boolean;
  /** Slide drawer visibility when sidebar is not pinned. */
  settingsDrawerOpen?: boolean;
  onSettingsDrawerClose?: () => void;
  settingsDrawerTitle?: string;
  settingsDrawerAriaLabel?: string;
  settingsDrawerPlacement?: "left" | "right" | "bottom";
  settingsDrawerWidth?: number | string;
  settingsDrawerClassName?: string;
  settingsFinalFocus?: () => HTMLElement | false | null;
  /** Optional pinned sidebar aria-label. */
  pinnedAriaLabel?: string;
  stageAriaLabel?: string;
  deckAriaLabel?: string;
  /** Optional extra overlays/modals (e.g., notes drawer, mobile inspector sheet). */
  overlays?: ReactNode;
  className?: string;
  bodyClassName?: string;
  stageClassName?: string;
  deckClassName?: string;
  dataMode?: string;
  dataTestId?: string;
}

/**
 * Unified flagship studio workspace shell managing 2-col/3-col desktop layout
 * and single-instance pinned-sidebar vs SlideDrawer parameter hosting.
 */
export function StudioWorkspaceShell({
  commandBar,
  masthead,
  stage,
  deck,
  settings,
  pinnedSidebar = false,
  settingsDrawerOpen = false,
  onSettingsDrawerClose,
  settingsDrawerTitle = "参数设置",
  settingsDrawerAriaLabel,
  settingsDrawerPlacement = "left",
  settingsDrawerWidth = 340,
  settingsDrawerClassName,
  settingsFinalFocus,
  pinnedAriaLabel = "固定参数栏",
  stageAriaLabel = "盘面主舞台",
  deckAriaLabel = "判读分析区",
  overlays,
  className,
  bodyClassName,
  stageClassName,
  deckClassName,
  dataMode,
  dataTestId,
}: StudioWorkspaceShellProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const compactForPinned = useCompactViewport(RESPONSIVE_QUERIES.shellCompact);
  const isEmbeddedPreview = useIsEmbeddedPreview();
  const effectivePlacement = phone ? "bottom" : settingsDrawerPlacement;
  const showPinned = Boolean(settings && pinnedSidebar && !compactForPinned && !isEmbeddedPreview);
  const showDeck = deck !== undefined && deck !== null && deck !== false;
  const [drawerEverOpened, setDrawerEverOpened] = useState(settingsDrawerOpen);
  useEffect(() => {
    if (settingsDrawerOpen && !drawerEverOpened) setDrawerEverOpened(true);
  }, [settingsDrawerOpen, drawerEverOpened]);
  const mountSettingsDrawer = Boolean(settings && !showPinned && (settingsDrawerOpen || drawerEverOpened));

  return (
    <div
      className={cn("xy-studio-shell", showPinned && "has-pinned-sidebar", className)}
      data-studio-mode={dataMode}
      data-testid={dataTestId}
    >
      {commandBar}
      {masthead}
      <div
        className={cn(
          "xy-studio-body",
          showPinned ? "is-three-col" : "is-two-col",
          !showDeck && "is-stage-only",
          bodyClassName,
        )}
      >
        {showPinned ? (
          <aside className="xy-studio-pinned-col" data-workbench-settings="pinned" aria-label={pinnedAriaLabel}>
            {settings}
          </aside>
        ) : null}

        <section className={cn("xy-studio-stage-col", stageClassName)} aria-label={stageAriaLabel}>
          {stage}
        </section>

        {showDeck ? (
          <aside className={cn("xy-studio-deck-col", deckClassName)} data-workbench-inspector="pane" aria-label={deckAriaLabel}>
            {deck}
          </aside>
        ) : null}
      </div>

      {mountSettingsDrawer ? (
        <SlideDrawer
          open={settingsDrawerOpen}
          onClose={onSettingsDrawerClose}
          title={settingsDrawerTitle}
          aria-label={settingsDrawerAriaLabel ?? settingsDrawerTitle}
          placement={effectivePlacement}
          width={settingsDrawerWidth}
          finalFocus={settingsFinalFocus}
          className={cn("xy-studio-settings-drawer", settingsDrawerClassName)}
        >
          <div data-workbench-settings="drawer">{settings}</div>
        </SlideDrawer>
      ) : null}

      {overlays}
    </div>
  );
}
