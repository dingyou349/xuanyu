import type { ReactNode, RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AppModal, type AppModalProps } from "@/components/ui/adaptive-dialog";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { Icon } from "../../design/icons";
import { haptic } from "../../mobile/mobileHaptics";
import {
  DETENT_OPTIONS,
  MAP_SHEET_PEEK_SNAP,
  MAP_SHEET_SNAP_POINTS,
  SHEET_SNAP_POINTS,
  isMapSheetSnap,
  isSheetSnap,
  revealFocusedTab,
  type MapSheetSnap,
  type Panel,
  type SheetSnap,
} from "./responsiveWorkbenchTypes";

export function WorkbenchPanelSwitch({
  detailsLabel,
  current,
  onPick,
}: {
  detailsLabel: string;
  current: "details" | "settings";
  onPick: (next: "details" | "settings") => void;
}) {
  return (
    <div className="xy-segmented xy-workbench-sheet-switch" role="group" aria-label="面板切换" data-base-ui-swipe-ignore="">
      <ShadcnButton variant="ghost" size="sm" type="button" className={current === "details" ? "is-active" : undefined}
        aria-pressed={current === "details"} onClick={() => onPick("details")}>{detailsLabel}</ShadcnButton>
      <ShadcnButton variant="ghost" size="sm" type="button" className={current === "settings" ? "is-active" : undefined}
        aria-pressed={current === "settings"} onClick={() => onPick("settings")}>参数</ShadcnButton>
    </div>
  );
}

export function WorkbenchDetentBar({
  currentSnap,
  scalePercent,
  onSelectSnap,
}: {
  currentSnap: SheetSnap;
  scalePercent: number;
  onSelectSnap: (next: SheetSnap) => void;
}) {
  const isLive = currentSnap < 0.88;
  return (
    <div className="xy-sheet-detent-bar" data-base-ui-swipe-ignore="">
      <span className="xy-sheet-detent-status">
        <span className="xy-sheet-detent-pip" data-live={isLive ? "true" : undefined} aria-hidden="true" />
        <span className="xy-telemetry-num">
          {isLive ? `实时看盘 · ${scalePercent}%` : "专注视图 · 切微调/半屏看盘"}
        </span>
      </span>
      <div className="xy-sheet-detent-pills" role="group" aria-label="抽屉高度">
        {DETENT_OPTIONS.map((opt) => {
          const activeOpt = currentSnap === opt.snap;
          return (
            <ShadcnButton
              key={opt.snap}
              variant="ghost"
              size="xs"
              type="button"
              className={activeOpt ? "xy-sheet-detent-btn is-active" : "xy-sheet-detent-btn"}
              aria-pressed={activeOpt}
              title={opt.title}
              onClick={() => onSelectSnap(opt.snap)}
            >
              {opt.label}
            </ShadcnButton>
          );
        })}
      </div>
    </div>
  );
}

export function WorkbenchMobileDock({
  title,
  detailsLabel,
  paneId,
  inline,
  dockTucked,
  showSettings,
  showDetails,
  activePanel,
  settingsButtonRef,
  detailsButtonRef,
  onChangePanel,
}: {
  title: string;
  detailsLabel: string;
  paneId: string;
  inline: boolean;
  dockTucked: boolean;
  showSettings: boolean;
  showDetails: boolean;
  activePanel: Panel;
  settingsButtonRef: RefObject<HTMLButtonElement | null>;
  detailsButtonRef: RefObject<HTMLButtonElement | null>;
  onChangePanel: (next: Panel) => void;
}) {
  return (
    <div
      className={inline ? "xy-mobile-workbench-inline-actions" : "xy-mobile-workbench-dock"}
      data-liquid-glass={inline ? undefined : "pill"}
      role="group"
      aria-label={`${title}操作`}
      data-tucked={!inline && dockTucked ? "true" : "false"}
    >
      {showSettings && (
        <ShadcnButton
          unstyled
          ref={settingsButtonRef}
          type="button"
          className="xy-mobile-dock-btn"
          aria-label={`${title}参数`}
          aria-haspopup="dialog"
          aria-controls={paneId + "-settings"}
          aria-expanded={activePanel === "settings"}
          onClick={() => onChangePanel("settings")}
        >
          <Icon name="settings" size={16} aria-hidden="true" />
          <span>参数</span>
        </ShadcnButton>
      )}
      {!inline && (
        <button
          type="button"
          className="xy-mobile-dock-ask-btn"
          aria-label={`灵枢问此${title}`}
          onClick={() => {
            haptic("light");
            requestQuickAsk({ origin: "workbench" });
          }}
        >
          <Icon name="sparkle" size={14} aria-hidden="true" />
          <span>问此盘</span>
        </button>
      )}
      {showDetails && (
        <ShadcnButton
          unstyled
          ref={detailsButtonRef}
          type="button"
          className="xy-mobile-dock-btn"
          aria-label={`${title}${detailsLabel}`}
          aria-haspopup="dialog"
          aria-controls={paneId + "-details"}
          aria-expanded={activePanel === "details"}
          onClick={() => onChangePanel("details")}
        >
          <Icon name="list" size={16} aria-hidden="true" />
          <span>{detailsLabel}</span>
        </ShadcnButton>
      )}
    </div>
  );
}

export function WorkbenchSheetDrawers({
  paneId,
  title,
  detailsLabel,
  visible,
  showSettings,
  showDetails,
  canSwitchPanels,
  minimalSheet,
  minimalOverlayClass,
  overlayClassName,
  activePanel,
  activePanelRef,
  mayReturnFocusRef,
  sheetSnapPoint,
  scalePercent,
  settings,
  details,
  mobileDetails,
  settingsButtonRef,
  detailsButtonRef,
  settingsContentRef,
  detailsContentRef,
  settingsFinalFocus,
  detailsFinalFocus,
  onChangePanel,
  onSnapPointChange,
}: {
  paneId: string;
  title: string;
  detailsLabel: string;
  visible: boolean;
  showSettings: boolean;
  showDetails: boolean;
  canSwitchPanels: boolean;
  minimalSheet: boolean;
  minimalOverlayClass: string;
  overlayClassName: string;
  activePanel: Panel;
  activePanelRef: RefObject<Panel>;
  mayReturnFocusRef: RefObject<{ settings: boolean; details: boolean }>;
  sheetSnapPoint: SheetSnap;
  scalePercent: number;
  settings: ReactNode;
  details: ReactNode;
  mobileDetails?: ReactNode;
  settingsButtonRef: RefObject<HTMLButtonElement | null>;
  detailsButtonRef: RefObject<HTMLButtonElement | null>;
  settingsContentRef: RefObject<HTMLDivElement | null>;
  detailsContentRef: RefObject<HTMLDivElement | null>;
  settingsFinalFocus?: () => HTMLElement | null;
  detailsFinalFocus?: AppModalProps["finalFocus"];
  onChangePanel: (next: Panel) => void;
  onSnapPointChange: (next: SheetSnap) => void;
}) {
  return (
    <>
      {(["settings", "details"] as const).map((panel) => {
        const isSettings = panel === "settings";
        const show = isSettings ? showSettings : showDetails;
        const finalFocusRef = isSettings ? settingsFinalFocus : detailsFinalFocus;
        const buttonRef = isSettings ? settingsButtonRef : detailsButtonRef;
        const snapChange = (next: SheetSnap) => {
          if (next !== sheetSnapPoint) haptic("light");
          onSnapPointChange(next);
        };
        return (
          <AppModal
            key={panel}
            id={`${paneId}-${panel}`}
            phoneSheet
            keepMounted
            animateExit={visible}
            title={isSettings ? `${title}参数` : `${title}${detailsLabel}`}
            open={show && visible && activePanel === panel}
            snapPoints={[...SHEET_SNAP_POINTS]}
            snapPoint={sheetSnapPoint}
            onSnapPointChange={(next) => {
              if (next === null) { onChangePanel(null); return; }
              if (activePanelRef.current === panel && isSheetSnap(next)) snapChange(next);
            }}
            modal={sheetSnapPoint === 0.88}
            headerAction={canSwitchPanels && (
              <WorkbenchPanelSwitch detailsLabel={detailsLabel} current={panel} onPick={(next) => onChangePanel(next)} />
            )}
            subHeader={minimalSheet ? undefined : (
              <WorkbenchDetentBar currentSnap={sheetSnapPoint} scalePercent={scalePercent} onSelectSnap={snapChange} />
            )}
            finalFocus={() =>
              visible && activePanel !== (isSettings ? "details" : "settings") && mayReturnFocusRef.current[panel]
                ? (finalFocusRef?.() ?? buttonRef.current)
                : false
            }
            onClose={() => onChangePanel(null)}
            className={`xy-mobile-workbench-overlay xy-workbench-${isSettings ? "settings" : "inspector"}-overlay${minimalOverlayClass} ${overlayClassName}`}
          >
            <div
              ref={isSettings ? settingsContentRef : detailsContentRef}
              {...(isSettings
                ? { "data-workbench-settings": "sheet", "data-base-ui-swipe-ignore": "" }
                : { "data-workbench-inspector": "sheet" })}
              onFocusCapture={revealFocusedTab}
            >
              {isSettings ? settings : (mobileDetails ?? details)}
            </div>
          </AppModal>
        );
      })}
    </>
  );
}

export function WorkbenchMapSheetDrawer({
  paneId,
  title,
  detailsLabel,
  peekSummary,
  visible,
  showSettings,
  showDetails,
  canSwitchPanels,
  minimalSheet,
  minimalOverlayClass,
  overlayClassName,
  mapPanel,
  mapSnapPoint,
  scalePercent,
  settings,
  details,
  mobileDetails,
  settingsContentRef,
  detailsContentRef,
  onSelectMapPanel,
  onApplyMapSnap,
  onCollapseToPeek,
}: {
  paneId: string;
  title: string;
  detailsLabel: string;
  peekSummary?: ReactNode;
  visible: boolean;
  showSettings: boolean;
  showDetails: boolean;
  canSwitchPanels: boolean;
  minimalSheet: boolean;
  minimalOverlayClass: string;
  overlayClassName: string;
  mapPanel: "details" | "settings";
  mapSnapPoint: MapSheetSnap;
  scalePercent: number;
  settings: ReactNode;
  details: ReactNode;
  mobileDetails?: ReactNode;
  settingsContentRef: RefObject<HTMLDivElement | null>;
  detailsContentRef: RefObject<HTMLDivElement | null>;
  onSelectMapPanel: (next: "details" | "settings") => void;
  onApplyMapSnap: (next: MapSheetSnap) => void;
  onCollapseToPeek: () => void;
}) {
  return (
    <AppModal
      id={paneId + "-map-sheet"}
      phoneSheet
      keepMounted
      animateExit={visible}
      title={title}
      subtitle={peekSummary ? (
        mapSnapPoint === MAP_SHEET_PEEK_SNAP ? (
          <ShadcnButton variant="ghost" size="xs" type="button" className="xy-map-sheet-peek-trigger h-auto min-h-0 justify-start px-0 py-0 font-normal text-xy-text-secondary"
            onClick={() => onSelectMapPanel(mapPanel)}><span className="block w-full min-w-0 truncate">{peekSummary}</span></ShadcnButton>
        ) : peekSummary
      ) : undefined}
      open={visible}
      closable={false}
      snapPoints={[...MAP_SHEET_SNAP_POINTS]}
      snapPoint={mapSnapPoint}
      modal={mapSnapPoint === 0.88}
      onSnapPointChange={(next, detailsEvt) => {
        if (next === null) {
          detailsEvt?.cancel?.();
          onCollapseToPeek();
          return;
        }
        if (isMapSheetSnap(next)) {
          onApplyMapSnap(next);
        }
      }}
      onClose={onCollapseToPeek}
      subHeader={minimalSheet || mapSnapPoint === MAP_SHEET_PEEK_SNAP ? undefined : (
        <WorkbenchDetentBar currentSnap={mapSnapPoint} scalePercent={scalePercent} onSelectSnap={onApplyMapSnap} />
      )}
      headerAction={
        <div className="xy-map-sheet-header-actions" data-base-ui-swipe-ignore="">
          <button
            type="button"
            className="xy-map-sheet-ask-btn max-md:h-[30px] max-md:min-h-[30px] max-md:min-w-0 max-md:px-2.5"
            aria-label={`灵枢问此${title}`}
            onClick={() => {
              haptic("light");
              requestQuickAsk({ origin: "workbench" });
            }}
          >
            <Icon name="sparkle" size={13} aria-hidden="true" />
            <span>问</span>
          </button>
          {canSwitchPanels && (
            <WorkbenchPanelSwitch detailsLabel={detailsLabel} current={mapPanel} onPick={onSelectMapPanel} />
          )}
          {(mapSnapPoint === 0.34 || mapSnapPoint === 0.5) && (
            <ShadcnButton variant="ghost" size="icon-sm" type="button"
              className="xy-sheet-close-btn"
              aria-label="展开全屏"
              onClick={() => onApplyMapSnap(0.88)}>
              <Icon name="up" size={16} />
            </ShadcnButton>
          )}
          <ShadcnButton variant="ghost" size="icon-sm" type="button"
            className="xy-sheet-close-btn"
            aria-label={mapSnapPoint === MAP_SHEET_PEEK_SNAP ? "展开半屏" : "收起到底部摘要"}
            onClick={() => mapSnapPoint === MAP_SHEET_PEEK_SNAP ? onSelectMapPanel(mapPanel) : onCollapseToPeek()}>
            <Icon name={mapSnapPoint === MAP_SHEET_PEEK_SNAP ? "up" : "down"} size={16} />
          </ShadcnButton>
        </div>
      }
      popupClassName={`xy-workbench-map-sheet${mapSnapPoint === MAP_SHEET_PEEK_SNAP ? " is-peek" : ""}`}
      className={`xy-mobile-workbench-overlay xy-mobile-map-sheet-overlay${minimalOverlayClass} ${overlayClassName}`}
    >
      <div className="xy-map-sheet-panes" data-peek={mapSnapPoint === MAP_SHEET_PEEK_SNAP ? "true" : "false"} inert={mapSnapPoint === MAP_SHEET_PEEK_SNAP ? true : undefined} aria-hidden={mapSnapPoint === MAP_SHEET_PEEK_SNAP ? true : undefined}>
        {showDetails && <div ref={detailsContentRef} data-workbench-inspector="sheet" hidden={mapPanel !== "details"} onFocusCapture={revealFocusedTab}>{mobileDetails ?? details}</div>}
        {showSettings && <div ref={settingsContentRef} data-workbench-settings="sheet" data-base-ui-swipe-ignore="" hidden={mapPanel !== "settings"} onFocusCapture={revealFocusedTab}>{settings}</div>}
      </div>
    </AppModal>
  );
}
