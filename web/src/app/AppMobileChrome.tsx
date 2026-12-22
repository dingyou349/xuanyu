import { Button as ShadcnButton } from "@/components/ui/button";
import { cloudAccountEnabled } from "../cloudCapabilities";
import type { MutableRefObject } from "react";
import { Icon } from "../design/icons";
import type { TechniqueUiCapabilities } from "../design/techniqueCapabilities";
import type { AiExportFormat } from "../platform/aiExport";
import type { UserProfile } from "../profile/profileManager";
import type { Route, RouteMode } from "../routes/appRoute";
import {
  buildTechniqueTrailKey,
  isLidianChildRoute,
  readCurrentOriginPage,
  type PushStackFallbackPage,
  type RecentTechniqueEntry,
} from "../routes/workbenchNavigationHistory";
import type { QuantifiedView } from "../design/techniqueMenu";
import type { PaperTone } from "../shell/appearance";
import type { AppearanceMode } from "../shell/PrecisionTopRail";
import { TopBarAccountMenu } from "../shell/TopBarAccountMenu";
import { TopBarActions } from "../shell/TopBarActions";
import type { Chart, Kind, ResultProvenance, Session } from "../types";
import type { WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import type { AiReturnTraceState } from "./useAppOracleBridge";

export function AppAccountButton({
  session,
  onNavigateProfile,
  onNavigateMember,
  onOpenAuth,
  onSignOut,
}: {
  session: Session | null;
  onNavigateProfile: () => void;
  onNavigateMember?: () => void;
  onOpenAuth: () => void;
  onSignOut?: () => void;
}) {
  if (!cloudAccountEnabled()) return null;
  return (
    <TopBarAccountMenu
      session={session}
      onNavigateProfile={onNavigateProfile}
      onNavigateMember={onNavigateMember}
      onOpenAuth={onOpenAuth}
      onSignOut={onSignOut}
    />
  );
}

export function DirectionRecoveryAlert({ onOpenProfileModal }: { onOpenProfileModal: () => void }) {
  return (
    <div className="xy-card xy-tone-default xy-empty" role="alert" aria-label="临时星运来源不可用">
      <h2>临时命盘无法恢复</h2>
      <p>原来的临时出生资料已失效或不可用，请选择档案后重新计算星运。</p>
      <ShadcnButton
        unstyled
        type="button"
        className="xy-btn xy-btn-primary xy-btn-md xy-empty-action"
        onClick={onOpenProfileModal}
      >
        重新选择档案
      </ShadcnButton>
    </div>
  );
}

export function AiReturnTraceBanner({
  aiReturnTrace,
  aiUsesDirectionSourceRef,
  calculateEpoch,
  setCalculating,
  setAiReturnTrace,
  push,
  navigate,
}: {
  aiReturnTrace: AiReturnTraceState;
  aiUsesDirectionSourceRef: MutableRefObject<boolean>;
  calculateEpoch: MutableRefObject<number>;
  setCalculating: (v: boolean) => void;
  setAiReturnTrace: (v: AiReturnTraceState | null) => void;
  push: (next: Route, retainedAiDirection?: boolean) => void;
  navigate: (next: string) => void;
}) {
  return (
    <div className="xy-observation-trace-banner" role="region" aria-label="AI 溯源定位返回条">
      <div className="xy-observation-trace-banner-copy">
        <span className="xy-observation-trace-banner-tag">AI 溯源定位 · {aiReturnTrace.label}</span>
        {aiReturnTrace.anchorLabel ? (
          <span className="xy-observation-trace-banner-meta">{aiReturnTrace.anchorLabel}</span>
        ) : null}
      </div>
      <div className="xy-observation-trace-banner-actions">
        <ShadcnButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            calculateEpoch.current++;
            setCalculating(false);
            const returnRoute = aiReturnTrace.returnRoute;
            setAiReturnTrace(null);
            if (returnRoute.page === "ai") push(returnRoute, aiUsesDirectionSourceRef.current);
            else navigate("ai");
          }}
        >
          ← 返回原回答
        </ShadcnButton>
        <ShadcnButton
          type="button"
          variant="ghost"
          size="sm"
          aria-label="关闭返回原回答提示"
          onClick={() => setAiReturnTrace(null)}
        >
          <Icon name="close" size={14} />
        </ShadcnButton>
      </div>
    </div>
  );
}

export function AppMobileTopBar({
  page,
  lidianSubtab,
  step,
  mode,
  kind,
  chart,
  aiExportChart,
  activeCapabilities,
  pageCapabilities,
  topBarKindLabel,
  mobilePageLabel,
  pushStack,
  isDesktopLayout,
  isDarkAppearance,
  paperTone,
  canExportCurrent,
  canSaveCurrent,
  directionContext,
  directionCurrentChart,
  directionWorkspaceStatus,
  directionProfile,
  sourceForDirectionProfileName,
  activeProfile,
  isChartResultActive,
  quickProfileName,
  provenance,
  resultActionsReady,
  shareUrl,
  session,
  onNavigatePushStackBack,
  activeMenuId,
  activeSubtabId,
  activeView,
  onJumpRecentTechnique,
  onOpenPicker,
  onToggleAppearance,
  onPaperToneChange,
  onSelectAppearance,
  onNewChart,
  onRecalculate,
  onSave,
  onNavigate,
  onOpenHelp,
  onOpenTools,
  onOpenAbout,
  onCopyAiExport,
  onExportAi,
  onOpenAuth,
  onSignOut,
  onSwitchProfile,
  onQuickSwitchProfile,
  onOpenAiForChart,
  onOpenQuickAsk,
  onEditWorkbenchInput,
}: {
  page: string;
  lidianSubtab?: string;
  step: string;
  mode: RouteMode;
  kind: Kind;
  chart: Chart | null;
  aiExportChart: Chart | null;
  activeCapabilities: TechniqueUiCapabilities;
  pageCapabilities: TechniqueUiCapabilities;
  topBarKindLabel: string;
  mobilePageLabel: string;
  pushStack: boolean;
  isDesktopLayout: boolean;
  isDarkAppearance: boolean;
  paperTone: PaperTone;
  canExportCurrent: boolean;
  canSaveCurrent: boolean;
  directionContext: boolean;
  directionCurrentChart: Chart | null;
  directionWorkspaceStatus: WorkspaceChunkStatus;
  directionProfile: UserProfile;
  sourceForDirectionProfileName?: string;
  activeProfile: UserProfile;
  isChartResultActive: boolean;
  quickProfileName?: string;
  provenance: ResultProvenance;
  resultActionsReady: boolean;
  shareUrl: string;
  session: Session | null;
  onNavigatePushStackBack: (fallback: PushStackFallbackPage) => void;
  activeMenuId?: string;
  activeSubtabId?: string;
  activeView?: QuantifiedView;
  onJumpRecentTechnique?: (entry: RecentTechniqueEntry) => void;
  onOpenPicker: () => void;
  onToggleAppearance: () => void;
  onPaperToneChange: (tone: PaperTone) => void;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onNewChart: () => void;
  onRecalculate: () => void;
  onSave: () => void;
  onNavigate: (next: string) => void;
  onOpenHelp: () => void;
  onOpenTools: () => void;
  onOpenAbout: () => void;
  onCopyAiExport: () => void;
  onExportAi: (format: AiExportFormat) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onSwitchProfile: (trigger?: HTMLElement) => void;
  onQuickSwitchProfile: (trigger?: HTMLElement) => void;
  onOpenAiForChart: () => void;
  onOpenQuickAsk: () => void;
  onEditWorkbenchInput: () => void;
}) {
  const isLidianChild = isLidianChildRoute({ page: page as Route["page"], subtab: lidianSubtab });
  const originPage = readCurrentOriginPage(
    page,
    typeof history !== "undefined" ? history.state : undefined,
  );
  const currentTechniqueKey =
    page === "chart"
      ? buildTechniqueTrailKey({
          kind,
          menu: mode === "direction" ? "direction" : activeMenuId,
          subtab: mode === "direction" ? undefined : activeSubtabId,
          view: activeView,
        })
      : undefined;
  const inChartSubstep =
    page === "chart" &&
    step === "input" &&
    typeof history !== "undefined" &&
    Number(history.state?.xuanyuChartDepth ?? 0) > 0;

  return (
    <TopBarActions
      exportKind={
        page === "chart" ? (activeCapabilities.exportContentModule ?? kind) : page === "ai" ? (aiExportChart?.kind ?? "") : ""
      }
      capabilities={pageCapabilities}
      kindLabel={topBarKindLabel}
      mobilePageLabel={mobilePageLabel}
      showMobileNewChart={false}
      mobileBackLabel={
        isLidianChild
          ? "返回历典"
          : page === "member" || page === "payment-return"
            ? "返回档案"
            : step === "result" && mode !== "direction"
              ? "返回"
              : "返回技法"
      }
      mobileOriginPage={originPage}
      mobileInSubstep={inChartSubstep}
      currentTechniqueKey={currentTechniqueKey}
      onNavigateSection={onNavigate}
      onJumpRecentTechnique={onJumpRecentTechnique}
      onMobileBack={
        isLidianChild
          ? () => onNavigatePushStackBack("lidian")
          : page === "member" || page === "payment-return"
            ? () => onNavigatePushStackBack("profile")
            : page === "chart"
              ? () => onNavigatePushStackBack("techniques")
              : undefined
      }
      onOpenPicker={onOpenPicker}
      isRootStack={!pushStack}
      isDesktop={isDesktopLayout}
      isDark={isDarkAppearance}
      paperTone={paperTone}
      onToggleTheme={onToggleAppearance}
      onPaperToneChange={onPaperToneChange}
      onSelectAppearance={onSelectAppearance}
      onNewChart={onNewChart}
      onRecalculate={onRecalculate}
      onSaveChart={onSave}
      onOpenChartList={() => onNavigate("/profile?tab=charts")}
      onOpenHelp={onOpenHelp}
      onOpenTools={onOpenTools}
      onOpenSettings={() => onNavigate("profile")}
      onOpenMembership={() => onNavigate("member")}
      onOpenAbout={onOpenAbout}
      onExportCopy={onCopyAiExport}
      onExportFormat={onExportAi}
      canExport={canExportCurrent}
      exportScope={directionContext ? { chart: directionCurrentChart, requireMatchingChart: true } : undefined}
      canSave={canSaveCurrent}
      canRecalculate={Boolean(chart) && !directionContext && activeCapabilities.supportsRecalculate}
      shareUrl={shareUrl}
      signedIn={Boolean(session)}
      accountUserId={session?.user.id}
      displayName={session?.user.displayName}
      onOpenProfile={() => onNavigate("profile")}
      onSignIn={onOpenAuth}
      onSignOut={onSignOut}
      workbench={
        page === "chart"
          ? {
              label: mode === "direction" ? "星运推运" : topBarKindLabel,
              profileName: mode === "direction" ? directionProfile.name : activeProfile.name,
              chartName:
                mode === "direction"
                  ? (directionCurrentChart?.name ?? sourceForDirectionProfileName)
                  : isChartResultActive
                    ? chart?.name
                    : quickProfileName,
              provenance:
                mode === "direction"
                  ? directionCurrentChart
                    ? { origin: "anonymous" }
                    : undefined
                  : step === "result" && chart
                    ? provenance
                    : undefined,
              canAskAi:
                mode === "direction"
                  ? Boolean(directionCurrentChart) && directionWorkspaceStatus === "ready"
                  : step === "result" && resultActionsReady,
              canSave: (mode === "direction" || step === "result") && canSaveCurrent,
              onSwitchProfile,
              onQuickSwitchProfile,
              onAskAi: onOpenAiForChart,
              onQuickAskAi: onOpenQuickAsk,
              onEditInput:
                step === "result" && mode !== "direction" && activeCapabilities.supportsInputForm
                  ? onEditWorkbenchInput
                  : undefined,
              onSave,
            }
          : undefined
      }
    />
  );
}
