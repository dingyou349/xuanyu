import {
  cloneElement,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { haptic } from "../../mobile/mobileHaptics";
import { useScrollDockTuck } from "../../mobile/useScrollDockTuck";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { WorkbenchVisibility } from "../shared/WorkbenchVisibility";
import { useMobileSheetScope } from "../shared/MobileSheetScope";
import { WorkbenchLayout } from "./WorkbenchLayout";
import { TechniqueSkeleton } from "./TechniqueSkeleton";
import { revealWorkbenchTab } from "./revealWorkbenchTab";
import {
  DEFAULT_SPLIT_SNAP,
  MAP_SHEET_PEEK_SNAP,
  PHONE_QUERY,
  snapToDetent,
  type MapSheetSnap,
  type Panel,
  type ResponsiveWorkbenchProps,
  type SheetDetent,
  type SheetSnap,
} from "./responsiveWorkbenchTypes";
import { useWorkbenchStageFit } from "./useWorkbenchStageFit";
import {
  WorkbenchMapSheetDrawer,
  WorkbenchMobileDock,
  WorkbenchSheetDrawers,
} from "./ResponsiveWorkbenchSheets";
import "./workbench-settings.css";

export type { ResponsiveWorkbenchProps };

/** Preserve each page's desktop layout while presenting its chart first on phones. */
export function ResponsiveWorkbench({
  title,
  className,
  overlayClassName = "",
  settings,
  beforeSettings,
  stage,
  details,
  detailsLabel = "判读",
  mobileDetails,
  mobilePresentation = "sheet",
  mobileSheetStyle,
  peekSummary,
  renderMobileStage,
  preserveStage = false,
  showSettings = true,
  showDetails = true,
  showMobileActions = true,
  settingsOpen,
  onSettingsOpenChange,
  settingsFinalFocus,
  detailsOpen,
  onDetailsOpenChange,
  detailsFinalFocus,
  desktopStageFirst = false,
  desktopColumns,
  desktopFill,
  desktopContent,
  workspaceTestId,
  workspaceLayout,
  workspaceLabel,
  visible: visibleProp = true,
  active = true,
  initialLoading = false,
  loadingLabel,
  loadingSkeleton,
}: ResponsiveWorkbenchProps) {
  const phone = useCompactViewport(PHONE_QUERY);
  const mobileScope = useMobileSheetScope();
  const minimalSheet = phone && (mobileSheetStyle === "minimal" || (mobileSheetStyle === undefined && mobileScope.minimalWorkbenchSheet));
  const minimalOverlayClass = minimalSheet ? " direction-mobile-minimal-sheet" : "";
  const visible = useContext(WorkbenchVisibility) && visibleProp && active;
  const paneId = useId();
  const isMapSheet = phone && mobilePresentation === "map-sheet" && (showSettings || showDetails);
  const [panel, setPanel] = useState<Panel>(null);
  const [sheetSnapPoint, setSheetSnapPoint] = useState<SheetSnap>(DEFAULT_SPLIT_SNAP);
  const [mapPanel, setMapPanel] = useState<"details" | "settings">(showDetails ? "details" : "settings");
  const [mapSnapPoint, setMapSnapPoint] = useState<MapSheetSnap>(MAP_SHEET_PEEK_SNAP);
  const controlledSettings = settingsOpen !== undefined && onSettingsOpenChange !== undefined;
  const controlledDetails = detailsOpen !== undefined && onDetailsOpenChange !== undefined;
  const activeSettings = controlledSettings ? settingsOpen : panel === "settings";
  const activeDetails = controlledDetails ? detailsOpen : panel === "details";
  const activePanel: Panel = activeSettings ? "settings" : activeDetails ? "details" : null;
  const lastOpenedPanel = useRef<Panel>(activePanel);
  const activePanelRef = useRef<Panel>(activePanel);
  const mayReturnFocus = useRef({ settings: true, details: true });
  const prevControlled = useRef({ settings: Boolean(settingsOpen), details: Boolean(detailsOpen) });
  const internalPaneSwitch = useRef(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const settingsContent = useRef<HTMLDivElement>(null);
  const detailsContent = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    activePanelRef.current = activePanel;
    if (!activePanel || activePanel === lastOpenedPanel.current) return;
    // A later panel owns focus even if it closes before the earlier exit finishes.
    if (lastOpenedPanel.current) mayReturnFocus.current[lastOpenedPanel.current] = false;
    mayReturnFocus.current[activePanel] = true;
    lastOpenedPanel.current = activePanel;
  }, [activePanel]);

  const changePanel = useCallback((next: Panel) => {
    haptic("selection");
    if (next !== null && activePanelRef.current === null) setSheetSnapPoint(DEFAULT_SPLIT_SNAP);
    activePanelRef.current = next;
    setPanel(next);
    if (controlledSettings) onSettingsOpenChange(next === "settings");
    if (controlledDetails) onDetailsOpenChange(next === "details");
  }, [controlledSettings, controlledDetails, onSettingsOpenChange, onDetailsOpenChange]);

  useEffect(() => {
    if (isMapSheet) return;
    if (!phone || !visible) {
      setPanel(null);
      setSheetSnapPoint(DEFAULT_SPLIT_SNAP);
      if (settingsOpen) onSettingsOpenChange?.(false);
      if (detailsOpen) onDetailsOpenChange?.(false);
    } else if (settingsOpen) {
      setPanel("settings");
    } else if (detailsOpen) {
      setPanel("details");
    }
  }, [isMapSheet, phone, visible, settingsOpen, onSettingsOpenChange, detailsOpen, onDetailsOpenChange]);

  useEffect(() => {
    if (!isMapSheet) return;
    if (!visible) {
      setMapSnapPoint(MAP_SHEET_PEEK_SNAP);
      if (settingsOpen) onSettingsOpenChange?.(false);
      if (detailsOpen) onDetailsOpenChange?.(false);
      prevControlled.current = { settings: false, details: false };
      return;
    }
    const prev = prevControlled.current;
    const switchedPane = internalPaneSwitch.current;
    internalPaneSwitch.current = false;
    if (settingsOpen && showSettings) {
      setMapPanel("settings");
      setMapSnapPoint((curr) => (curr === MAP_SHEET_PEEK_SNAP ? DEFAULT_SPLIT_SNAP : curr));
    } else if (detailsOpen && showDetails) {
      setMapPanel("details");
      setMapSnapPoint((curr) => (curr === MAP_SHEET_PEEK_SNAP ? DEFAULT_SPLIT_SNAP : curr));
    } else if (!switchedPane && ((prev.settings && !settingsOpen) || (prev.details && !detailsOpen))) {
      setMapSnapPoint(MAP_SHEET_PEEK_SNAP);
    }
    prevControlled.current = { settings: Boolean(settingsOpen), details: Boolean(detailsOpen) };
  }, [isMapSheet, visible, settingsOpen, detailsOpen, showSettings, showDetails, onSettingsOpenChange, onDetailsOpenChange]);

  const autoSwitchedToSettings = useRef(!showDetails);
  useEffect(() => {
    if (isMapSheet) {
      if (!showDetails && mapPanel === "details" && showSettings) {
        autoSwitchedToSettings.current = true;
        setMapPanel("settings");
      } else if (showDetails && mapPanel === "settings" && autoSwitchedToSettings.current && mapSnapPoint === MAP_SHEET_PEEK_SNAP) {
        autoSwitchedToSettings.current = false;
        setMapPanel("details");
      } else if (!showSettings && mapPanel === "settings" && showDetails) {
        autoSwitchedToSettings.current = false;
        setMapPanel("details");
      }
      return;
    }
    if ((!showSettings && activeSettings) || (!showDetails && activeDetails)) changePanel(null);
  }, [isMapSheet, mapPanel, mapSnapPoint, showSettings, activeSettings, showDetails, activeDetails, changePanel]);

  useEffect(() => {
    const activePane = isMapSheet ? (mapSnapPoint === MAP_SHEET_PEEK_SNAP ? null : mapPanel) : activePanel;
    if (!phone || !visible || !activePane) return;
    const frame = requestAnimationFrame(() => {
      const content = activePane === "settings" ? settingsContent.current : detailsContent.current;
      content?.querySelectorAll<HTMLElement>('[role="tablist"]').forEach((tabs) => {
        const selected = tabs.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        if (selected) revealWorkbenchTab(selected, content);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [phone, visible, isMapSheet, mapSnapPoint, mapPanel, activePanel]);

  const selectMapPanel = (next: "details" | "settings") => {
    internalPaneSwitch.current = next !== mapPanel && (
      next === "settings"
        ? (controlledDetails && Boolean(detailsOpen) && !controlledSettings)
        : (controlledSettings && Boolean(settingsOpen) && !controlledDetails)
    );
    haptic("selection");
    setMapPanel(next);
    if (mapSnapPoint === MAP_SHEET_PEEK_SNAP) setMapSnapPoint(DEFAULT_SPLIT_SNAP);
    if (next === "settings") {
      onSettingsOpenChange?.(true);
      onDetailsOpenChange?.(false);
    } else {
      onDetailsOpenChange?.(true);
      onSettingsOpenChange?.(false);
    }
  };

  const applyMapSnap = (next: MapSheetSnap) => {
    if (next !== mapSnapPoint) haptic("light");
    setMapSnapPoint(next);
    if (next === MAP_SHEET_PEEK_SNAP) {
      onSettingsOpenChange?.(false);
      onDetailsOpenChange?.(false);
    } else if (mapPanel === "settings") {
      onSettingsOpenChange?.(true);
      onDetailsOpenChange?.(false);
    } else {
      onDetailsOpenChange?.(true);
      onSettingsOpenChange?.(false);
    }
  };

  const collapseMapSheetToPeek = () => {
    haptic("light");
    internalPaneSwitch.current = false;
    setMapSnapPoint(MAP_SHEET_PEEK_SNAP);
    onSettingsOpenChange?.(false);
    onDetailsOpenChange?.(false);
  };

  const activePopupId = !phone || !visible
    ? null
    : isMapSheet
      ? `${paneId}-map-sheet`
      : activePanel === "settings"
        ? `${paneId}-settings`
        : activePanel === "details"
          ? `${paneId}-details`
          : null;
  const activeTrackedSnap: MapSheetSnap | SheetSnap | null = !phone || !visible
    ? null
    : isMapSheet
      ? mapSnapPoint
      : activePanel !== null
        ? sheetSnapPoint
        : null;

  const {
    stageWrapRef,
    stageInnerRef,
    liveDragState,
    isSplitLive,
    stageFit,
    handleStagePointerDownCapture,
    handleStagePointerMoveCapture,
    handleStagePointerUpOrCancelCapture,
    handleStageClick,
  } = useWorkbenchStageFit({
    phone,
    visible,
    isMapSheet,
    activePopupId,
    activeTrackedSnap,
    activePanel,
    sheetSnapPoint,
    mapSnapPoint,
    onCollapseMapSheet: collapseMapSheetToPeek,
    onCloseSheet: () => changePanel(null),
  });

  const hasMobileActions = phone && visible && showMobileActions && !isMapSheet && (showSettings || showDetails);
  const dockTucked = useScrollDockTuck(
    hasMobileActions && !renderMobileStage && activePanel === null,
    `${title}:${visible ? "1" : "0"}`,
  );
  const canSwitchPanels = showSettings && showDetails;
  const mobileActions = hasMobileActions ? (
    <WorkbenchMobileDock
      title={title}
      detailsLabel={detailsLabel}
      paneId={paneId}
      inline={Boolean(renderMobileStage)}
      dockTucked={dockTucked}
      showSettings={showSettings}
      showDetails={showDetails}
      activePanel={activePanel}
      settingsButtonRef={settingsButton}
      detailsButtonRef={detailsButton}
      onChangePanel={changePanel}
    />
  ) : null;

  const displayedStage = initialLoading
    ? <>{phone && renderMobileStage ? mobileActions : null}<TechniqueSkeleton className="xy-chart-side-stage" label={loadingLabel ?? title} action="计算" {...loadingSkeleton} scope="stage" /></>
    : phone && renderMobileStage ? renderMobileStage(mobileActions) : stage;

  // Tag the existing grid item. Composite and custom desktop layouts mark their actual inspector.
  const desktopDetails = !phone && isValidElement<{ "data-workbench-inspector"?: "pane" }>(details) && typeof details.type === "string"
    ? cloneElement(details, { "data-workbench-inspector": "pane" })
    : details;

  if (!phone && !preserveStage) {
    return (
      <WorkbenchLayout className={className} aria-label={workspaceLabel} data-testid={workspaceTestId} data-layout={workspaceLayout} columns={desktopColumns} desktopFill={desktopFill}>
        {desktopContent ?? <>{beforeSettings}{desktopStageFirst ? <>{displayedStage}{desktopDetails}{settings}</> : <>{settings}{displayedStage}{desktopDetails}</>}</>}
      </WorkbenchLayout>
    );
  }

  const activeDetent: SheetDetent | undefined = !phone || !visible
    ? undefined
    : isMapSheet
      ? snapToDetent(mapSnapPoint)
      : activePanel !== null
        ? snapToDetent(sheetSnapPoint)
        : undefined;
  const occupiedValue = !phone || !visible || activeTrackedSnap === null
    ? undefined
    : liveDragState.swiping && liveDragState.occupiedPx !== null
      ? `${liveDragState.occupiedPx}px`
      : activeTrackedSnap === MAP_SHEET_PEEK_SNAP
        ? MAP_SHEET_PEEK_SNAP
        : `${Math.round(activeTrackedSnap * 100)}dvh`;
  const layoutOccupiedStyle = occupiedValue ? ({ "--xy-sheet-occupied-h": occupiedValue } as CSSProperties) : undefined;
  const isStageFitted = Boolean(phone && isSplitLive && stageFit);
  const stageFitStyle: CSSProperties | undefined = isStageFitted && stageFit
    ? ({
        "--xy-stage-scale": String(stageFit.scale),
        ...(stageFit.fitHeightPx !== null ? { "--xy-stage-fit-h": `${stageFit.fitHeightPx}px` } : {}),
      } as CSSProperties)
    : undefined;
  const scalePercent = Math.round((stageFit?.scale ?? 1) * 100);

  const renderedStage = phone || preserveStage ? (
    <div
      ref={stageWrapRef}
      className={phone ? (isMapSheet ? "xy-map-sheet-stage xy-adaptive-stage-viewport" : "xy-adaptive-stage-viewport") : "contents"}
      data-stage-fitted={isStageFitted ? "true" : undefined}
      data-stage-scrollable={isStageFitted && stageFit?.scrollable ? "true" : undefined}
      style={phone ? stageFitStyle : undefined}
      onPointerDownCapture={phone ? handleStagePointerDownCapture : undefined}
      onPointerMoveCapture={phone ? handleStagePointerMoveCapture : undefined}
      onPointerUpCapture={phone ? handleStagePointerUpOrCancelCapture : undefined}
      onPointerCancelCapture={phone ? handleStagePointerUpOrCancelCapture : undefined}
      onClick={phone ? handleStageClick : undefined}
    >
      <div ref={stageInnerRef} className={phone ? "xy-adaptive-stage-inner" : "contents"}>
        {displayedStage}
      </div>
    </div>
  ) : displayedStage;

  return (
    <WorkbenchLayout
      className={`${className}${phone ? " xy-mobile-workbench" : ""}${phone && renderMobileStage ? " xy-mobile-workbench-inline" : ""}`}
      aria-label={workspaceLabel}
      data-testid={workspaceTestId}
      data-layout={workspaceLayout}
      columns={desktopColumns}
      desktopFill={!phone && desktopFill}
      data-mobile-actions={hasMobileActions && !renderMobileStage ? "dock" : undefined}
      data-mobile-presentation={phone ? mobilePresentation : undefined}
      data-sheet-detent={activeDetent}
      data-sheet-swiping={phone && liveDragState.swiping ? "true" : undefined}
      style={layoutOccupiedStyle}
    >
      {beforeSettings}
      {!phone && !desktopStageFirst ? settings : null}
      {renderedStage}
      {!phone ? desktopDetails : null}
      {!phone && desktopStageFirst ? settings : null}
      {phone && !isMapSheet && !renderMobileStage && mobileActions && createPortal(mobileActions, document.body)}
      {phone && !isMapSheet && (
        <WorkbenchSheetDrawers
          paneId={paneId}
          title={title}
          detailsLabel={detailsLabel}
          visible={visible}
          showSettings={showSettings}
          showDetails={showDetails}
          canSwitchPanels={canSwitchPanels}
          minimalSheet={minimalSheet}
          minimalOverlayClass={minimalOverlayClass}
          overlayClassName={overlayClassName}
          activePanel={activePanel}
          activePanelRef={activePanelRef}
          mayReturnFocusRef={mayReturnFocus}
          sheetSnapPoint={sheetSnapPoint}
          scalePercent={scalePercent}
          settings={settings}
          details={details}
          mobileDetails={mobileDetails}
          settingsButtonRef={settingsButton}
          detailsButtonRef={detailsButton}
          settingsContentRef={settingsContent}
          detailsContentRef={detailsContent}
          settingsFinalFocus={settingsFinalFocus}
          detailsFinalFocus={detailsFinalFocus}
          onChangePanel={changePanel}
          onSnapPointChange={setSheetSnapPoint}
        />
      )}
      {isMapSheet && (
        <WorkbenchMapSheetDrawer
          paneId={paneId}
          title={title}
          detailsLabel={detailsLabel}
          peekSummary={peekSummary}
          visible={visible}
          showSettings={showSettings}
          showDetails={showDetails}
          canSwitchPanels={canSwitchPanels}
          minimalSheet={minimalSheet}
          minimalOverlayClass={minimalOverlayClass}
          overlayClassName={overlayClassName}
          mapPanel={mapPanel}
          mapSnapPoint={mapSnapPoint}
          scalePercent={scalePercent}
          settings={settings}
          details={details}
          mobileDetails={mobileDetails}
          settingsContentRef={settingsContent}
          detailsContentRef={detailsContent}
          onSelectMapPanel={selectMapPanel}
          onApplyMapSnap={applyMapSnap}
          onCollapseToPeek={collapseMapSheetToPeek}
        />
      )}
    </WorkbenchLayout>
  );
}
