import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences, type StudioPreferenceKey, type StudioViewMode } from "../../hooks/useStudioPreferences";
import { StudioActionButton, StudioCommandBar, StudioModeSwitch } from "./StudioCommandBar";
import { StudioProActions } from "./StudioProActions";
import { TechniqueQuickFunctionsBar, type TechniqueQuickAction } from "./TechniqueQuickFunctions";
import "./dual-persona-studio-frame.css";

export interface DualPersonaQuickFunctionsSpec {
  label: string;
  actions: TechniqueQuickAction[];
  className?: string;
}

export interface DualPersonaFrameContextValue {
  mode: StudioViewMode;
  registerQuickFunctions: (id: string, spec: DualPersonaQuickFunctionsSpec | null) => void;
}

const DualPersonaFrameContext = createContext<DualPersonaFrameContextValue | null>(null);

export function useDualPersonaFrameContext(): DualPersonaFrameContextValue | null {
  return useContext(DualPersonaFrameContext);
}

const COLLAPSIBLE_SETTINGS_SELECTOR = [
  "[data-workbench-settings]:not(.xuanyu-pd-toolbar):not(.fengshui-canvas-settings):not(.rizi-setup)",
  ".shusuan-options-shell",
  ".lingqi-settings",
].join(", ");

export interface DualPersonaStudioFrameProps {
  /** Preference namespace for persisted viewMode (inherits site default if not overridden). */
  studio: StudioPreferenceKey;
  /** Accessible title of the technique / sub-technique. */
  title: string;
  /** Concise 1-line purpose guide (retained for prop compatibility; surfaced inside reading deck when needed). */
  guideSummary?: ReactNode;
  guideTone?: "neutral" | "prompt" | "caution";
  guideAction?: ReactNode;
  /** Center telemetry or status badge rendered inside StudioCommandBar. */
  commandCenter?: ReactNode;
  /** Optional extra control placed inside StudioCommandBar's left slot (e.g. Quant 4-view tabs). */
  commandLeftExtra?: ReactNode;
  /** Optional compact navigation bar mounted directly beneath StudioCommandBar (e.g. ShuSuan 9-school strip). */
  subHeader?: ReactNode;
  /** Optional extra command bar actions before StudioProActions. */
  extraActions?: ReactNode;
  /** Also offer the top 参数 toggle button in Pro mode (e.g. ShuSuan collapsible settings rail). */
  allowProSettingsToggle?: boolean;
  /** Override default desktop settings rail state (false starts collapsed even on >=1440px). */
  defaultDesktopSettingsOpen?: boolean;
  /** Structured text exporter for 1-click professional clipboard copy. */
  getSummaryText?: () => string | null | undefined;
  /** Contextual quick-ask prompt handed directly to LingShu AI. */
  aiPrompt?: string;
  /** Right-hand reading cabin shown when viewMode === "plain". */
  plainDeck: ReactNode | ((ctx: { viewMode: StudioViewMode; setViewMode: (next: StudioViewMode) => void }) => ReactNode);
  /** Main live workbench (always mounted so charts/maps/snapshots stay alive and reactive). */
  children: ReactNode | ((ctx: { viewMode: StudioViewMode; setViewMode: (next: StudioViewMode) => void }) => ReactNode);
  className?: string;
  testId?: string;
}

/**
 * Non-invasive dual-persona wrapper for complex reference-parity workbenches:
 * - Single-row 42px StudioCommandBar (Mode switch + telemetry + inlined quick actions + 参数 toggle + Pro actions)
 * - Desktop (>=1024px) plain mode: true 2-column studio (Left full chart stage + Right natural-scroll reading cabin)
 * - Desktop pro mode: full multi-column reference workbench with all settings & inspector tabs
 */
export function DualPersonaStudioFrame({
  studio,
  title,
  guideSummary,
  guideAction,
  commandCenter,
  commandLeftExtra,
  subHeader,
  extraActions,
  allowProSettingsToggle = false,
  defaultDesktopSettingsOpen,
  getSummaryText,
  aiPrompt,
  plainDeck,
  children,
  className,
  testId,
}: DualPersonaStudioFrameProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } = useStudioPreferences(studio);
  const [quickMap, setQuickMap] = useState<Record<string, DualPersonaQuickFunctionsSpec>>({});
  const [compactSettingsOpen, setCompactSettingsOpen] = useState(false);
  const [controlledDesktopSettingsOpen, setControlledDesktopSettingsOpen] = useState(
    defaultDesktopSettingsOpen ?? false,
  );
  const [hasSettings, setHasSettings] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canToggleSettings = !phone && hasSettings && (viewMode === "plain" || allowProSettingsToggle);
  const usesExplicitDesktopDefault = defaultDesktopSettingsOpen !== undefined;
  const settingsOpen = canToggleSettings
    ? usesExplicitDesktopDefault
      ? controlledDesktopSettingsOpen
      : viewMode === "plain"
        ? (isWideDesktop ? pinnedSidebar : compactSettingsOpen)
        : true
    : false;

  const registerQuickFunctions = useCallback((id: string, spec: DualPersonaQuickFunctionsSpec | null) => {
    setQuickMap((prev) => {
      if (!spec) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: spec };
    });
  }, []);

  useEffect(() => {
    if (viewMode === "pro") setCompactSettingsOpen(false);
  }, [viewMode]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const found = Boolean(stage.querySelector(COLLAPSIBLE_SETTINGS_SELECTOR));
    setHasSettings((prev) => (prev === found ? prev : found));
  }, [children, viewMode]);

  const frameContext = useMemo(() => ({ mode: viewMode, registerQuickFunctions }), [viewMode, registerQuickFunctions]);
  const activeQuick = useMemo(() => {
    const values = Object.values(quickMap);
    return values.length > 0 ? values[values.length - 1] : null;
  }, [quickMap]);
  const ctx = useMemo(() => ({ viewMode, setViewMode }), [viewMode, setViewMode]);
  const resolvedPlainDeck = typeof plainDeck === "function" ? plainDeck(ctx) : plainDeck;
  const resolvedChildren = typeof children === "function" ? children(ctx) : children;
  const showPlainDeck = viewMode === "plain" && Boolean(resolvedPlainDeck);

  return (
    <DualPersonaFrameContext.Provider value={frameContext}>
      <div
        className={cn("xy-dual-frame", className)}
        data-studio-mode={viewMode}
        data-settings-open={settingsOpen ? "true" : "false"}
        data-settings-toggle={allowProSettingsToggle ? "all" : "plain"}
        data-testid={testId}
      >
        <StudioCommandBar
          ariaLabel={`${title}工作台控制栏`}
          hasStudioAiAction={Boolean(aiPrompt !== undefined)}
          left={
            <>
              <StudioModeSwitch
                value={viewMode}
                onChange={setViewMode}
                compact={phone}
                ariaLabel={`${title}视图模式`}
              />
              {commandLeftExtra}
            </>
          }
          center={commandCenter}
          quickFunctions={
            activeQuick ? (
              <TechniqueQuickFunctionsBar
                label={activeQuick.label}
                actions={activeQuick.actions}
                variant="inline"
                className={activeQuick.className}
              />
            ) : undefined
          }
          actions={
            <>
              {extraActions}
              {canToggleSettings ? (
                <StudioActionButton
                  variant={settingsOpen ? "active" : "anchor"}
                  pressed={settingsOpen}
                  title={settingsOpen ? "收起左侧参数栏" : "展开左侧参数栏"}
                  ariaLabel={settingsOpen ? "收起参数" : "展开参数"}
                  onClick={() => {
                    if (usesExplicitDesktopDefault) setControlledDesktopSettingsOpen((prev) => !prev);
                    else if (isWideDesktop) togglePinnedSidebar();
                    else setCompactSettingsOpen((prev) => !prev);
                  }}
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>{settingsOpen ? "收起参数" : "参数"}</span>
                </StudioActionButton>
              ) : null}
              <StudioProActions
                compact={phone}
                getSummaryText={getSummaryText}
                aiPrompt={aiPrompt}
              />
            </>
          }
        />

        {subHeader ? <div className="xy-dual-frame-subheader">{subHeader}</div> : null}

        <div className={cn("xy-dual-frame-body", showPlainDeck && "has-plain-deck")}>
          <div ref={stageRef} className="xy-dual-frame-stage">
            {resolvedChildren}
          </div>
          {showPlainDeck ? (
            <aside className="xy-dual-frame-deck" aria-label={`${title}简明解读`}>
              {guideAction && guideSummary ? (
                <div className="xy-dual-frame-guide-note">
                  <span>{guideSummary}</span>
                  {guideAction}
                </div>
              ) : null}
              {resolvedPlainDeck}
            </aside>
          ) : null}
        </div>
      </div>
    </DualPersonaFrameContext.Provider>
  );
}
