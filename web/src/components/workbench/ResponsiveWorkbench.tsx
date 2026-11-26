import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { cloneElement, isValidElement, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../design/icons";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { XQModal, type XQModalProps } from "../xq-ui";
import { WorkbenchLayout, type WorkbenchColumns } from "./WorkbenchLayout";
import { TechniqueSkeleton, type SkeletonSpec } from "./TechniqueSkeleton";
import { revealWorkbenchTab } from "./revealWorkbenchTab";

const PHONE_QUERY = RESPONSIVE_QUERIES.workbenchPhone;
type Panel = "settings" | "details" | null;

function revealFocusedTab(event: FocusEvent<HTMLDivElement>) {
  const target = event.target;
  if (target instanceof HTMLElement && target.getAttribute("role") === "tab") revealWorkbenchTab(target, event.currentTarget);
}

interface ResponsiveWorkbenchProps {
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
  detailsFinalFocus?: XQModalProps["finalFocus"];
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
  /** A mounted tab can be hidden even while its enclosing technique is visible. */
  active?: boolean;
  /** Only for the first result; existing results remain visible during updates. */
  initialLoading?: boolean;
  loadingLabel?: string;
  loadingSkeleton?: SkeletonSpec;
}

/** Preserve each page's desktop layout while presenting its chart first on phones. */
export function ResponsiveWorkbench({ title, className, overlayClassName = "", settings, beforeSettings, stage, details, detailsLabel = "判读", mobileDetails, renderMobileStage, preserveStage = false, showSettings = true, showDetails = true, showMobileActions = true, settingsOpen, onSettingsOpenChange, settingsFinalFocus, detailsOpen, onDetailsOpenChange, detailsFinalFocus, desktopStageFirst = false, desktopColumns, desktopFill, desktopContent, workspaceTestId, workspaceLayout, workspaceLabel, active = true, initialLoading = false, loadingLabel, loadingSkeleton }: ResponsiveWorkbenchProps) {
  const phone = useCompactViewport(PHONE_QUERY);
  const visible = useContext(TechniqueVisibility) && active;
  const paneId = useId();
  const [panel, setPanel] = useState<Panel>(null);
  const controlledSettings = settingsOpen !== undefined && onSettingsOpenChange !== undefined;
  const controlledDetails = detailsOpen !== undefined && onDetailsOpenChange !== undefined;
  const activeSettings = controlledSettings ? settingsOpen : panel === "settings";
  const activeDetails = controlledDetails ? detailsOpen : panel === "details";
  const activePanel = activeSettings ? "settings" : activeDetails ? "details" : null;
  const lastOpenedPanel = useRef<Panel>(activePanel);
  const mayReturnFocus = useRef({ settings: true, details: true });
  useLayoutEffect(() => {
    if (!activePanel || activePanel === lastOpenedPanel.current) return;
    // A later panel owns focus even if it closes before the earlier exit finishes.
    if (lastOpenedPanel.current) mayReturnFocus.current[lastOpenedPanel.current] = false;
    mayReturnFocus.current[activePanel] = true;
    lastOpenedPanel.current = activePanel;
  }, [activePanel]);
  const changePanel = (next: Panel) => {
    setPanel(next);
    if (controlledSettings) onSettingsOpenChange(next === "settings");
    if (controlledDetails) onDetailsOpenChange(next === "details");
  };
  const settingsButton = useRef<HTMLButtonElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const settingsContent = useRef<HTMLDivElement>(null);
  const detailsContent = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!phone || !visible) {
      setPanel(null);
      if (settingsOpen) onSettingsOpenChange?.(false);
      if (detailsOpen) onDetailsOpenChange?.(false);
    } else if (settingsOpen) {
      setPanel("settings");
    } else if (detailsOpen) {
      setPanel("details");
    }
  }, [phone, visible, settingsOpen, onSettingsOpenChange, detailsOpen, onDetailsOpenChange]);

  useEffect(() => {
    if ((!showSettings && activeSettings) || (!showDetails && activeDetails)) changePanel(null);
  }, [showSettings, activeSettings, showDetails, activeDetails]);

  useEffect(() => {
    if (!phone || !visible || !activePanel) return;
    const frame = requestAnimationFrame(() => {
      const content = activePanel === "settings" ? settingsContent.current : detailsContent.current;
      content?.querySelectorAll<HTMLElement>('[role="tablist"]').forEach((tabs) => {
        const selected = tabs.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        if (selected) revealWorkbenchTab(selected, content);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [phone, visible, activePanel]);

  const hasMobileActions = phone && visible && showMobileActions && (showSettings || showDetails);
  const canSwitchPanels = showSettings && showDetails;
  const mobileActions = hasMobileActions ? <div className={renderMobileStage ? "xy-mobile-workbench-inline-actions" : "xy-mobile-workbench-dock"} role="group" aria-label={`${title}操作`}>
    {showSettings && <ShadcnButton unstyled ref={settingsButton} type="button" aria-label={`${title}参数`} aria-haspopup="dialog"
      aria-controls={paneId + "-settings"} aria-expanded={activePanel === "settings"} onClick={() => changePanel("settings")}>
      <Icon name="settings" size={18} /><span>参数</span>
    </ShadcnButton>}
    {showDetails && <ShadcnButton unstyled ref={detailsButton} type="button" aria-label={`${title}${detailsLabel}`} aria-haspopup="dialog"
      aria-controls={paneId + "-details"} aria-expanded={activePanel === "details"} onClick={() => changePanel("details")}>
      <Icon name="list" size={18} /><span>{detailsLabel}</span>
    </ShadcnButton>}
  </div> : null;
  const displayedStage = initialLoading
    ? <>{phone && renderMobileStage ? mobileActions : null}<TechniqueSkeleton className="xy-chart-side-stage" label={loadingLabel ?? title} action="计算" {...loadingSkeleton} scope="stage" /></>
    : phone && renderMobileStage ? renderMobileStage(mobileActions) : stage;
  // Tag the existing grid item. Composite and custom desktop layouts mark their actual inspector.
  const desktopDetails = !phone && isValidElement<{ "data-workbench-inspector"?: "pane" }>(details) && typeof details.type === "string"
    ? cloneElement(details, { "data-workbench-inspector": "pane" })
    : details;

  if (!phone && !preserveStage) return <WorkbenchLayout className={className} aria-label={workspaceLabel} data-testid={workspaceTestId} data-layout={workspaceLayout} columns={desktopColumns} desktopFill={desktopFill}>{desktopContent ?? <>{beforeSettings}{desktopStageFirst ? <>{displayedStage}{desktopDetails}{settings}</> : <>{settings}{displayedStage}{desktopDetails}</>}</>}</WorkbenchLayout>;

  return <WorkbenchLayout className={`${className}${phone ? " xy-mobile-workbench" : ""}${phone && renderMobileStage ? " xy-mobile-workbench-inline" : ""}`} aria-label={workspaceLabel} data-testid={workspaceTestId} data-layout={workspaceLayout} columns={desktopColumns}
    desktopFill={!phone && desktopFill} data-mobile-actions={hasMobileActions && !renderMobileStage ? "dock" : undefined}>
    {beforeSettings}
    {!phone && !desktopStageFirst ? settings : null}
    {displayedStage}
    {!phone ? desktopDetails : null}
    {!phone && desktopStageFirst ? settings : null}
    {phone && !renderMobileStage && mobileActions && createPortal(mobileActions, document.body)}
    {phone && <XQModal id={paneId + "-settings"} keepMounted animateExit={visible} title={`${title}参数`} open={showSettings && visible && activePanel === "settings"}
      headerAction={canSwitchPanels && <ShadcnButton variant="outline" size="sm" type="button"
        aria-haspopup="dialog" aria-controls={paneId + "-details"}
        className="whitespace-normal" onClick={() => changePanel("details")}><Icon name="list" size={15} />查看{detailsLabel}</ShadcnButton>}
      finalFocus={() => visible && activePanel !== "details" && mayReturnFocus.current.settings ? (settingsFinalFocus?.() ?? settingsButton.current) : false} onClose={() => changePanel(null)}
      className={`xy-mobile-workbench-overlay xy-workbench-settings-overlay ${overlayClassName}`}><div ref={settingsContent} data-workbench-settings="sheet" onFocusCapture={revealFocusedTab}>{settings}</div></XQModal>}
    {phone && <XQModal id={paneId + "-details"} keepMounted animateExit={visible} title={`${title}${detailsLabel}`} open={showDetails && visible && activePanel === "details"}
      headerAction={canSwitchPanels && <ShadcnButton variant="outline" size="sm" type="button"
        aria-haspopup="dialog" aria-controls={paneId + "-settings"}
        onClick={() => changePanel("settings")}><Icon name="settings" size={15} />调整参数</ShadcnButton>}
      finalFocus={() => visible && activePanel !== "settings" && mayReturnFocus.current.details ? (detailsFinalFocus?.() ?? detailsButton.current) : false} onClose={() => changePanel(null)}
      className={`xy-mobile-workbench-overlay xy-workbench-inspector-overlay ${overlayClassName}`}><div ref={detailsContent} data-workbench-inspector="sheet"
        onFocusCapture={revealFocusedTab}>{mobileDetails ?? details}</div></XQModal>}
  </WorkbenchLayout>;
}
