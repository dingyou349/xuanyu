import { Button as ShadcnButton } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import { BrandQrDialog } from "../components/BrandQrDialog";
import { type ShareExportTab } from "../components/shareExportEvent";
import { ToastNotice } from "../components/shared/ToastHost";
import { Icon } from "../design/icons";
import { type TechniqueUiCapabilities, techniqueTimeLabels } from "../design/techniqueCapabilities";
import { haptic } from "../mobile/mobileHaptics";
import { prefetchTechniquePicker } from "../routes/routePrefetch";
import {
  readAppearanceMode,
  resolveThemeForAppearance,
  saveAppearanceMode,
  type PaperTone,
} from "./appearance";
import type { AppearanceMode } from "./PrecisionTopRail";
import type { TopBarActionsProps } from "./TopBarActions";
import { MobileBackButton } from "./MobileBackButton";
import { TopBarMobileToolbox } from "./TopBarMobileToolbox";
import { useMobileScrollProgress } from "./useMobileScrollProgress";

interface TopBarMobileViewProps {
  props: TopBarActionsProps;
  caps: TechniqueUiCapabilities;
  timeLabels: ReturnType<typeof techniqueTimeLabels>;
  showProfileSwitch: boolean;
  showInputActions: boolean;
  effectiveCanRecalculate: boolean;
  effectiveCanSave: boolean;
  effectiveCanExport: boolean;
  effectiveEditInput?: () => void;
  workbenchCanSave: boolean;
  provenanceLabel: string;
  contentKind: string | null;
  exportAllStatus: string;
  onConsumeExportStatus: () => void;
  qrOpen: boolean;
  onCloseQr: () => void;
  onOpenContent: () => void;
  onOpenSettings: () => void;
  onOpenShareStudio: (tab: ShareExportTab) => void;
  onCopyEverySnapshot: () => Promise<void>;
  onDownloadEverySnapshot: () => Promise<void>;
  contentDialog: ReactNode;
  settingsDialog: ReactNode;
}

export function TopBarMobileView({
  props,
  caps,
  timeLabels,
  showProfileSwitch,
  showInputActions,
  effectiveCanRecalculate,
  effectiveCanSave,
  effectiveCanExport,
  effectiveEditInput,
  workbenchCanSave,
  provenanceLabel,
  contentKind,
  exportAllStatus,
  onConsumeExportStatus,
  qrOpen,
  onCloseQr,
  onOpenContent,
  onOpenSettings,
  onOpenShareStudio,
  onCopyEverySnapshot,
  onDownloadEverySnapshot,
  contentDialog,
  settingsDialog,
}: TopBarMobileViewProps) {
  const {
    kindLabel,
    mobilePageLabel,
    onMobileBack,
    mobileBackLabel = "返回",
    mobileOriginPage,
    mobileInSubstep,
    currentTechniqueKey,
    onNavigateSection,
    onJumpRecentTechnique,
    showMobileNewChart = true,
    onOpenPicker,
    isDark,
    paperTone,
    onToggleTheme,
    onPaperToneChange,
    onSelectAppearance,
    onNewChart,
    shareUrl,
    isRootStack = false,
    workbench,
  } = props;

  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  useMobileScrollProgress(currentTechniqueKey || kindLabel, !isRootStack);

  const activeAppearance: AppearanceMode = readAppearanceMode();
  const pickAppearance = (mode: AppearanceMode) => {
    haptic("selection");
    if (onSelectAppearance) {
      onSelectAppearance(mode);
      return;
    }
    saveAppearanceMode(mode);
    const nextTheme = resolveThemeForAppearance(mode);
    if ((nextTheme === "ink") !== isDark) onToggleTheme();
    void paperTone;
    void onPaperToneChange;
  };

  const overlays = (
    <>
      <BrandQrDialog open={qrOpen} url={shareUrl} onClose={onCloseQr} />
      {settingsDialog}
    </>
  );

  // 一级根页的顶部条由 AppShell 的品牌栏独占，这里只保留浮层与通知。
  if (isRootStack) {
    return (
      <>
        <ToastNotice message={exportAllStatus} onConsumed={onConsumeExportStatus} />
        {contentDialog}
        {overlays}
      </>
    );
  }

  return (
    <>
      <ToastNotice message={exportAllStatus} onConsumed={onConsumeExportStatus} />
      <div className="xy-mobile-topbar" data-testid="topbar-actions" aria-label="顶栏动作">
        {workbench ? <h1 className="xy-sr-only">{workbench.label}</h1> : null}
        {onMobileBack && (
          <MobileBackButton
            label={mobileBackLabel}
            originPage={mobileOriginPage}
            inSubstep={mobileInSubstep}
            currentTechniqueKey={currentTechniqueKey}
            onBack={onMobileBack}
            onNavigateSection={onNavigateSection}
            onJumpRecentTechnique={onJumpRecentTechnique}
          />
        )}
        {onOpenPicker ? (
          <ShadcnButton
            unstyled
            type="button"
            className="xy-mobile-topbar-title xy-ios-glass-pill"
            aria-label="导航：切换技法与页面"
            aria-haspopup="dialog"
            onPointerEnter={prefetchTechniquePicker}
            onFocus={prefetchTechniquePicker}
            onClick={() => {
              haptic("selection");
              onOpenPicker();
            }}
          >
            <Icon name="grid" size={16} />
            <span>{mobilePageLabel || kindLabel}</span>
            <Icon name="down" size={11} />
          </ShadcnButton>
        ) : (
          <span className="xy-mobile-topbar-title xy-ios-glass-pill">{mobilePageLabel || kindLabel}</span>
        )}
        {workbench && showProfileSwitch && (
          <ShadcnButton
            unstyled
            type="button"
            className="xy-mobile-topbar-profile xy-ios-glass-pill"
            aria-label="切换档案"
            aria-haspopup="dialog"
            title={workbench.chartName || workbench.profileName}
            onClick={({ currentTarget }) => {
              haptic("selection");
              (workbench.onQuickSwitchProfile ?? workbench.onSwitchProfile)(currentTarget);
            }}
          >
            <Icon name="user" size={15} />
            <span>{workbench.chartName || workbench.profileName}</span>
            <Icon name="down" size={11} />
          </ShadcnButton>
        )}
        {showMobileNewChart && showInputActions && (
          <ShadcnButton variant="default" size="sm" onClick={onNewChart} type="button">
            {timeLabels.newAction}
          </ShadcnButton>
        )}
        <ShadcnButton
          unstyled
          type="button"
          className="xy-mobile-topbar-more xy-ios-glass-orb"
          aria-label="页面操作"
          aria-haspopup="dialog"
          aria-expanded={mobileActionsOpen}
          onClick={() => {
            haptic("selection");
            setMobileActionsOpen(true);
          }}
        >
          <Icon name="more" size={18} />
        </ShadcnButton>
      </div>

      <TopBarMobileToolbox
        open={mobileActionsOpen}
        onClose={() => setMobileActionsOpen(false)}
        props={props}
        caps={caps}
        timeLabels={timeLabels}
        showProfileSwitch={showProfileSwitch}
        showInputActions={showInputActions}
        effectiveCanRecalculate={effectiveCanRecalculate}
        effectiveCanSave={effectiveCanSave}
        effectiveCanExport={effectiveCanExport}
        effectiveEditInput={effectiveEditInput}
        workbenchCanSave={workbenchCanSave}
        provenanceLabel={provenanceLabel}
        contentKind={contentKind}
        activeAppearance={activeAppearance}
        onPickAppearance={pickAppearance}
        onOpenContent={onOpenContent}
        onOpenSettings={onOpenSettings}
        onOpenShareStudio={onOpenShareStudio}
        onCopyEverySnapshot={onCopyEverySnapshot}
        onDownloadEverySnapshot={onDownloadEverySnapshot}
      />
      {contentDialog}
      {overlays}
    </>
  );
}
