import { TECHNIQUE_CONTENT_SECTIONS, techniqueContentModule } from "../ai/techniqueContentSettings";
import { Button as ShadcnButton } from "@/components/ui/button";
import { lazy, Suspense, useCallback, useState } from "react";
import type { ReactNode } from "react";
import { BrandQrDialog } from "../components/BrandQrDialog";
import { requestOpenShareExportStudio, type ShareExportTab } from "../components/shareExportEvent";
import { ToastNotice } from "../components/shared/ToastHost";
import { DropdownMenuSeparator } from "../components/ui/dropdown-menu";
import { Icon } from "../design/icons";
import { commercialFeaturesEnabled } from "../cloudCapabilities";
import { TopBarDropdown, TopBarMenuItem, type TopBarMenuId } from "./TopBarDropdown";
import { EXPORT_ACTION_LABEL } from "../design/uiCopy";
import {
  resolveTechniqueCapabilities,
  techniqueTimeLabels,
  type TechniqueUiCapabilities,
} from "../design/techniqueCapabilities";
import type { AiExportFormat } from "../platform/aiExport";
import type { AiExportScope } from "./aiExportAll";
import type { PaperTone } from "./appearance";
import type { AppearanceMode } from "./PrecisionTopRail";
import type { ResultProvenance } from "../types";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { prefetchTechniquePicker } from "../routes/routePrefetch";
import type { OriginRootPage, RecentTechniqueEntry } from "../routes/workbenchNavigationHistory";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { TopBarMobileView } from "./TopBarMobileView";
import "./mobile-topbar.css";

const TechniqueContentDialog = lazy(() =>
  import("../ai/TechniqueContentOptions").then((m) => ({ default: m.TechniqueContentDialog })),
);
const GlobalSettingsDialog = lazy(() =>
  import("./GlobalSettingsDialog").then((m) => ({ default: m.GlobalSettingsDialog })),
);

/** 顶栏动作区（AppShell 的 header 插槽内容），按当前技法能力矩阵按需显隐控件。 */
export interface TopBarActionsProps {
  kindLabel: string;
  exportKind?: string;
  capabilities?: TechniqueUiCapabilities;
  /** Current page title on phones; desktop continues to show the active technique. */
  mobilePageLabel?: string;
  onMobileBack?: () => void;
  mobileBackLabel?: string;
  mobileOriginPage?: OriginRootPage;
  mobileInSubstep?: boolean;
  currentTechniqueKey?: string;
  onNavigateSection?: (page: string) => void;
  onJumpRecentTechnique?: (entry: RecentTechniqueEntry) => void;
  showMobileNewChart?: boolean;
  onOpenPicker?: () => void;
  onOpenCommandPalette?: () => void;
  isDesktop: boolean;
  isDark: boolean;
  paperTone: PaperTone;
  onToggleTheme: () => void;
  onPaperToneChange: (tone: PaperTone) => void;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  onNewChart: () => void;
  onRecalculate: () => void;
  onSaveChart: () => void;
  onOpenChartList: () => void;
  onOpenHelp: () => void;
  onOpenTools?: () => void;
  onOpenSettings: () => void;
  onOpenMembership: () => void;
  onOpenAbout: () => void;
  onExportCopy: () => void;
  onExportFormat: (format: AiExportFormat) => void;
  canExport?: boolean;
  exportScope?: AiExportScope;
  canSave: boolean;
  canRecalculate: boolean;
  shareUrl: string;
  signedIn: boolean;
  accountUserId?: string;
  displayName?: string;
  onOpenProfile: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  isRootStack?: boolean;
  workbench?: {
    label: string;
    profileName: string;
    chartName?: string;
    provenance?: ResultProvenance;
    canAskAi: boolean;
    canSave: boolean;
    onSwitchProfile: (trigger?: HTMLElement) => void;
    onQuickSwitchProfile?: (trigger: HTMLElement) => void;
    onAskAi: () => void;
    onQuickAskAi?: () => void;
    onEditInput?: () => void;
    onSave: () => void;
  };
}

export function TopBarActions(props: TopBarActionsProps) {
  const {
    kindLabel,
    exportKind,
    onOpenPicker,
    onOpenCommandPalette,
    isDesktop,
    onNewChart,
    onRecalculate,
    onSaveChart,
    onOpenChartList,
    onOpenHelp,
    onOpenSettings,
    onOpenMembership,
    onOpenAbout,
    onExportCopy,
    onExportFormat,
    canExport = true,
    exportScope,
    canSave,
    canRecalculate,
    shareUrl,
    workbench,
  } = props;

  const caps = props.capabilities ?? resolveTechniqueCapabilities({ kind: exportKind || "astrology" });
  const timeLabels = techniqueTimeLabels(caps.timeKind);
  const showProfileSwitch = caps.supportsProfileSwitch;
  const showInputActions = caps.supportsInputForm;
  const effectiveCanRecalculate = canRecalculate && caps.supportsRecalculate;
  const effectiveCanSave = canSave && caps.supportsSave;
  const effectiveCanExport = canExport && caps.supportsExport;
  const effectiveEditInput = showInputActions ? workbench?.onEditInput : undefined;
  const workbenchCanSave = Boolean(workbench?.canSave) && caps.supportsSave;

  const [openMenu, setOpenMenu] = useState<TopBarMenuId | null>(null);
  const [contentOpen, setContentOpen] = useState(false);
  const contentKind =
    exportKind && TECHNIQUE_CONTENT_SECTIONS[techniqueContentModule(exportKind)]
      ? techniqueContentModule(exportKind)
      : null;
  const contentDialog =
    contentOpen && contentKind ? (
      <Suspense fallback={null}>
        <TechniqueContentDialog module={contentKind} onClose={() => setContentOpen(false)} />
      </Suspense>
    ) : null;
  const [qrOpen, setQrOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsDialog = settingsOpen ? (
    <Suspense fallback={null}>
      <GlobalSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        activeDomains={caps.settingsDomains}
        activeTechniqueLabel={kindLabel}
      />
    </Suspense>
  ) : null;
  const [exportAllStatus, setExportAllStatus] = useState("");
  const shellCompact = useCompactViewport(RESPONSIVE_QUERIES.shellCompact);
  const compact = !isDesktop && shellCompact;

  const changeMenu = useCallback((id: TopBarMenuId, next: boolean) => {
    setOpenMenu((current) => (next ? id : current === id ? null : current));
  }, []);
  const run = useCallback(
    (action: () => void) => () => {
      setOpenMenu(null);
      action();
    },
    [],
  );
  const openShareStudio = useCallback((tab: ShareExportTab) => {
    const handled = requestOpenShareExportStudio({ tab });
    if (!handled && tab === "share") setQrOpen(true);
  }, []);

  const provenanceLabel = workbench?.provenance
    ? workbench.provenance.origin === "anonymous"
      ? "匿名排盘"
      : workbench.provenance.origin === "local"
        ? "本地档案"
        : "云端同步"
    : "";

  const copyEverySnapshot = useCallback(async () => {
    const { copyAllSnapshots } = await import("./aiExportAll");
    const result = await copyAllSnapshots(exportScope);
    setExportAllStatus(
      result.count === 0
        ? "暂无可导出的盘面摘要：请先完成一次排盘"
        : result.ok
          ? "已复制 " + result.count + " 段判读"
          : "复制失败：请改用「导出全部 TXT」",
    );
  }, [exportScope]);

  const downloadEverySnapshot = useCallback(async () => {
    const { downloadAllSnapshots } = await import("./aiExportAll");
    const result = downloadAllSnapshots(new Date(), exportScope);
    setExportAllStatus(
      result.count === 0
        ? "暂无可导出的盘面摘要：请先完成一次排盘"
        : result.ok
          ? "已导出 " + result.count + " 段判读"
          : "导出被浏览器拦截：请允许下载",
    );
  }, [exportScope]);

  if (compact) {
    return (
      <TopBarMobileView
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
        exportAllStatus={exportAllStatus}
        onConsumeExportStatus={() => setExportAllStatus("")}
        qrOpen={qrOpen}
        onCloseQr={() => setQrOpen(false)}
        onOpenContent={() => setContentOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShareStudio={openShareStudio}
        onCopyEverySnapshot={copyEverySnapshot}
        onDownloadEverySnapshot={downloadEverySnapshot}
        contentDialog={contentDialog}
        settingsDialog={settingsDialog}
      />
    );
  }

  const quickTechniqueHandler = onOpenPicker ?? onOpenCommandPalette;
  const isApplePlatform =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const commandShortcutLabel = isApplePlatform ? "⌥T" : "Alt+T";

  return (
    <div
      className="xy-topbar-actions xy-instrument-strip relative z-(--xy-z-sticky) flex flex-wrap items-center justify-between gap-2 border-b border-xy-hairline bg-xy-surface px-4 py-1 text-xy-text"
      data-testid="topbar-actions"
      aria-label="工作台次级工具条"
    >
      <ToastNotice message={exportAllStatus} onConsumed={() => setExportAllStatus("")} />
      <div className="xy-topbar-primary flex min-w-0 flex-wrap items-center gap-1">
        {quickTechniqueHandler ? (
          <ShadcnButton
            unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm xy-strip-technique-btn"
            aria-label="导航：切换技法与页面"
            aria-haspopup="dialog"
            title={onOpenPicker ? `切换技法（${commandShortcutLabel}）` : "切换技法目录"}
            onPointerEnter={prefetchTechniquePicker}
            onFocus={prefetchTechniquePicker}
            onClick={quickTechniqueHandler}
          >
            <Icon name="grid" size={15} />
            <span className={isDesktop ? "ml-1.5 max-w-[136px] truncate" : "ml-1.5 max-w-[96px] truncate"}>
              {kindLabel}
            </span>
            <Icon name="down" size={11} />
          </ShadcnButton>
        ) : null}

        <div className="flex min-w-0 flex-wrap items-center gap-0">
          {showInputActions ? (
            <ShadcnButton variant="outline" size="sm" type="button" onClick={onNewChart}>
              {timeLabels.newAction}
            </ShadcnButton>
          ) : null}
          <TopBarDropdown
            id="new"
            open={openMenu === "new"}
            onOpenChange={(next) => changeMenu("new", next)}
            trigger={
              showInputActions ? (
                <ShadcnButton
                  unstyled
                  type="button"
                  className="xy-icon-btn"
                  aria-label={caps.timeKind === "natal" ? "新命盘更多操作" : `${timeLabels.newAction}更多操作`}
                >
                  <Icon name="down" size={14} />
                </ShadcnButton>
              ) : (
                <ShadcnButton variant="ghost" size="sm" type="button" aria-label="档案与记录">
                  <Icon name="list" size={14} /><span className="ml-1.5">档案</span><Icon name="down" size={11} />
                </ShadcnButton>
              )
            }
          >
            {caps.supportsRecalculate ? (
              <TopBarMenuItem icon="refresh" label="重算当前" hint={timeLabels.recalcHintPrefix + kindLabel} disabled={!effectiveCanRecalculate} onClick={run(onRecalculate)} />
            ) : null}
            {caps.supportsSave ? (
              <TopBarMenuItem icon="save" label={caps.timeKind === "natal" ? "存为命盘" : caps.saveLabel} hint="保存到「我的命盘」" disabled={!effectiveCanSave} onClick={run(onSaveChart)} />
            ) : null}
            <TopBarMenuItem icon="list" label="命盘列表" hint="查看已保存的命盘与档案" onClick={run(onOpenChartList)} />
          </TopBarDropdown>
        </div>

        {caps.supportsExport ? (
          <div className="flex min-w-0 flex-wrap items-center gap-0">
            <TopBarDropdown
              id="export"
              open={openMenu === "export"}
              onOpenChange={(next) => changeMenu("export", next)}
              alternateTrigger={
                <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" disabled={!effectiveCanExport}>
                  AI 导出
                </ShadcnButton>
              }
              trigger={
                <ShadcnButton unstyled type="button" className="xy-icon-btn" aria-label="AI 导出更多格式" disabled={!effectiveCanExport}>
                  <Icon name="down" size={14} />
                </ShadcnButton>
              }
            >
              {contentKind && <TopBarMenuItem icon="settings" label="AI 导出内容设置" hint="与 AI 问策共用内容选择" onClick={run(() => setContentOpen(true))} />}
              <TopBarMenuItem icon="copy" label="复制判读文本" hint="复制到剪贴板" disabled={!effectiveCanExport} onClick={run(onExportCopy)} />
              <TopBarMenuItem icon="download" label="导出 TXT" hint="纯文本" disabled={!effectiveCanExport} onClick={run(() => onExportFormat("txt"))} />
              <TopBarMenuItem icon="download" label="导出 Word" hint=".docx，Word / WPS 可开" disabled={!effectiveCanExport} onClick={run(() => onExportFormat("word"))} />
              <TopBarMenuItem icon="download" label="导出 PDF" hint="下载 PDF 文件" disabled={!effectiveCanExport} onClick={run(() => onExportFormat("pdf"))} />
              <TopBarMenuItem icon="share" label={EXPORT_ACTION_LABEL} hint="长图海报 · 文档 · 跨端扫码" onClick={run(() => openShareStudio("poster"))} />
              <DropdownMenuSeparator className="mx-1.5 my-1 h-px bg-xy-border" />
              <TopBarMenuItem icon="copy" label="复制全部判读" hint="合并本机已存的全部盘面摘要" disabled={!effectiveCanExport} onClick={run(() => void copyEverySnapshot())} />
              <TopBarMenuItem icon="download" label="导出全部 TXT" hint="一份文件带走所有技法判读" disabled={!effectiveCanExport} onClick={run(() => void downloadEverySnapshot())} />
            </TopBarDropdown>
          </div>
        ) : null}
        <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => openShareStudio(effectiveCanExport ? "poster" : "share")}>
          <Icon name="share" size={14} /><span>{EXPORT_ACTION_LABEL}</span>
        </ShadcnButton>
      </div>

      {workbench ? (
        <div className="xy-workbench-actions" aria-label="工作台动作">
          <h1 className="xy-sr-only">{workbench.label}</h1>
          {showProfileSwitch || (caps.supportsSave && workbench.chartName) ? (
            <span
              className="xy-workbench-context"
              title={[showProfileSwitch ? workbench.chartName || workbench.profileName : workbench.chartName, provenanceLabel].filter(Boolean).join(" · ")}
            >
              <span className="xy-workbench-chart-name">
                {showProfileSwitch ? workbench.chartName || workbench.profileName : workbench.chartName}
              </span>
              {workbench.provenance ? <span className={`deck-provenance-tag ${workbench.provenance.origin}`}>{provenanceLabel}</span> : null}
            </span>
          ) : null}
          {showProfileSwitch ? (
            <ShadcnButton
              unstyled
              type="button"
              className="xy-btn xy-btn-ghost xy-btn-sm"
              aria-label="切换档案"
              aria-haspopup="dialog"
              title={`当前档案：${workbench.profileName}，点击快速切换`}
              onClick={({ currentTarget }) => (workbench.onQuickSwitchProfile ?? workbench.onSwitchProfile)(currentTarget)}
            >
              <Icon name="user" size={15} /><span className="xy-workbench-action-label">切换档案</span>
            </ShadcnButton>
          ) : null}
          {effectiveEditInput ? (
            <ShadcnButton
              unstyled
              type="button"
              className="xy-btn xy-btn-ghost xy-btn-sm"
              aria-label={timeLabels.editAction}
              title={`修改${timeLabels.dateTimeLabel}或起盘参数`}
              onClick={effectiveEditInput}
            >
              <Icon name="edit" size={15} /><span className="xy-workbench-action-label">{timeLabels.editAction}</span>
            </ShadcnButton>
          ) : null}
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-label="问 AI" title="问策推演" disabled={!workbench.canAskAi} onClick={workbench.onAskAi}>
            <Icon name="ai" size={15} /><span className="xy-workbench-action-label">问策</span>
          </ShadcnButton>
          {caps.supportsSave ? (
            <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary xy-btn-sm" aria-label="保存" title={caps.saveLabel} disabled={!workbenchCanSave} onClick={workbench.onSave}>
              <Icon name="save" size={15} /><span className="xy-workbench-action-label">保存</span>
            </ShadcnButton>
          ) : null}
        </div>
      ) : null}

      <div className="xy-topbar-secondary flex min-w-0 flex-wrap items-center gap-1">
        <TopBarDropdown
          id="settings"
          open={openMenu === "settings"}
          onOpenChange={(next) => changeMenu("settings", next)}
          trigger={
            <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-label="设置">
              <Icon name="settings" size={15} /><span className="ml-1.5">设置</span>
            </ShadcnButton>
          }
        >
          <TopBarMenuItem icon="info" label="操作手册" hint={"查看 " + kindLabel + " 的用法"} onClick={run(onOpenHelp)} />
          <TopBarMenuItem icon="user" label="我的设置" hint="档案、外观与隐私" onClick={run(onOpenSettings)} />
          <TopBarMenuItem icon="settings" label="全局设置" hint="星盘样式 · 日界点 · 择日摘要" onClick={run(() => setSettingsOpen(true))} />
          <TopBarMenuItem icon="share" label="页面二维码" hint="扫码在手机上打开当前页" onClick={run(() => openShareStudio("share"))} />
          {commercialFeaturesEnabled() ? <TopBarMenuItem icon="wallet" label="会员与订单" onClick={run(onOpenMembership)} /> : null}
          <TopBarMenuItem icon="star" label="关于玄语" onClick={run(onOpenAbout)} />
        </TopBarDropdown>
      </div>

      {contentDialog}
      <BrandQrDialog open={qrOpen} url={shareUrl} onClose={() => setQrOpen(false)} />
      {settingsDialog}
    </div>
  );
}
