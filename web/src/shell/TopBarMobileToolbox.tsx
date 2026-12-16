import { useState } from "react";
import { type ShareExportTab } from "../components/shareExportEvent";
import { ResponsiveDialog } from "../components/ui/responsive-dialog";
import { Icon, type IconName } from "../design/icons";
import { cloudAccountEnabled, commercialFeaturesEnabled } from "../cloudCapabilities";
import { type TechniqueUiCapabilities, techniqueTimeLabels } from "../design/techniqueCapabilities";
import { EXPORT_ACTION_LABEL } from "../design/uiCopy";
import { haptic } from "../mobile/mobileHaptics";
import type { AiExportFormat } from "../platform/aiExport";
import { PRIMARY_SECTION_NAV } from "../routes/workbenchNavigationHistory";
import type { AppearanceMode } from "./PrecisionTopRail";
import type { TopBarActionsProps } from "./TopBarActions";

const APPEARANCE_ITEMS: readonly { id: AppearanceMode; label: string; desc: string }[] = [
  { id: "ink", label: "松墨", desc: "深邃暗房" },
  { id: "xuan", label: "宣纸", desc: "温润暖纸" },
  { id: "snow", label: "素白", desc: "纯净明亮" },
];

export interface TopBarMobileToolboxProps {
  open: boolean;
  onClose: () => void;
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
  activeAppearance: AppearanceMode;
  onPickAppearance: (mode: AppearanceMode) => void;
  onOpenContent: () => void;
  onOpenSettings: () => void;
  onOpenShareStudio: (tab: ShareExportTab) => void;
  onCopyEverySnapshot: () => Promise<void>;
  onDownloadEverySnapshot: () => Promise<void>;
}

export function TopBarMobileToolbox({
  open,
  onClose,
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
  activeAppearance,
  onPickAppearance,
  onOpenContent,
  onOpenSettings,
  onOpenShareStudio,
  onCopyEverySnapshot,
  onDownloadEverySnapshot,
}: TopBarMobileToolboxProps) {
  const {
    onNewChart,
    onRecalculate,
    onSaveChart,
    onOpenChartList,
    onOpenHelp,
    onOpenTools,
    onOpenSettings: onOpenAccountSettings,
    onOpenMembership,
    onOpenAbout,
    onExportCopy,
    onExportFormat,
    signedIn,
    onOpenProfile,
    onSignIn,
    onSignOut,
    onMobileBack,
    mobileOriginPage,
    mobileInSubstep,
    onNavigateSection,
    workbench,
  } = props;

  const [moreSystemOpen, setMoreSystemOpen] = useState(false);

  const mobileRun = (action: () => void) => () => {
    haptic("selection");
    onClose();
    action();
  };

  return (
    <ResponsiveDialog
      label="页面操作"
      className="xy-mobile-actions-popup"
      open={open}
      onClose={onClose}
    >
      <header className="xy-mobile-actions-header">
        <div className="xy-toolbox-title-block">
          <h2 aria-hidden="true">{workbench ? `${workbench.label} · 工具箱` : "页面操作"}</h2>
          {workbench ? (
            <p className="xy-mobile-actions-context">
              <span className="xy-toolbox-context-dot" aria-hidden="true" />
              <span>
                {showProfileSwitch ? workbench.chartName || workbench.profileName : workbench.chartName || workbench.label}
              </span>
              {provenanceLabel ? <span className="xy-toolbox-context-sep">·</span> : null}
              {provenanceLabel ? <span>{provenanceLabel}</span> : null}
            </p>
          ) : null}
        </div>
        <div className="xy-toolbox-header-right">
          {workbench && showProfileSwitch ? (
            <button
              type="button"
              className="xy-toolbox-switch-profile-btn"
              onClick={({ currentTarget }) => {
                haptic("selection");
                onClose();
                (workbench.onQuickSwitchProfile ?? workbench.onSwitchProfile)(currentTarget);
              }}
            >
              <Icon name="user" size={13} aria-hidden="true" />
              <span>切换档案</span>
            </button>
          ) : null}
          <button
            type="button"
            className="xy-toolbox-close-btn"
            aria-label="关闭页面操作"
            onClick={() => {
              haptic("light");
              onClose();
            }}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </header>

      <div className="xy-mobile-actions">
        {onNavigateSection ? (
          <section className="xy-toolbox-section" aria-label="主板块直达">
            <div className="xy-toolbox-section-head">
              <h3>主板块直达</h3>
            </div>
            <div className="xy-toolbox-nav-dock" role="group" aria-label="返回主板块">
              {PRIMARY_SECTION_NAV.map((item) => {
                const isOrigin = item.page === mobileOriginPage;
                return (
                  <button
                    key={item.page}
                    type="button"
                    className={`xy-toolbox-nav-pill${isOrigin ? " is-origin" : ""}`}
                    onClick={mobileRun(() => {
                      if (isOrigin && !mobileInSubstep && onMobileBack) onMobileBack();
                      else onNavigateSection(item.page);
                    })}
                  >
                    <Icon name={item.icon} size={15} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        <div className="xy-toolbox-hero-grid" role="group" aria-label="快捷操作">
          {workbench ? (
            <>
              <button
                type="button"
                className="xy-toolbox-hero-tile is-accent"
                disabled={!workbench.canAskAi}
                aria-label="问 AI"
                onClick={mobileRun(workbench.onAskAi)}
              >
                <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="ai" size={18} /></span>
                <span className="xy-toolbox-hero-label">灵枢问策</span>
              </button>
              {caps.supportsSave ? (
                <button type="button" className="xy-toolbox-hero-tile" disabled={!workbenchCanSave} aria-label="保存" onClick={mobileRun(workbench.onSave)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="save" size={18} /></span>
                  <span className="xy-toolbox-hero-label">{caps.saveLabel}</span>
                </button>
              ) : null}
              {effectiveEditInput ? (
                <button
                  type="button"
                  className="xy-toolbox-hero-tile"
                  aria-label={caps.timeKind === "natal" ? "改生辰 / 重排" : timeLabels.editAction}
                  onClick={mobileRun(effectiveEditInput)}
                >
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="edit" size={17} /></span>
                  <span className="xy-toolbox-hero-label">{timeLabels.editAction}</span>
                </button>
              ) : showInputActions ? (
                <button type="button" className="xy-toolbox-hero-tile" aria-label={timeLabels.newAction} onClick={mobileRun(onNewChart)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="plus" size={18} /></span>
                  <span className="xy-toolbox-hero-label">{timeLabels.newAction}</span>
                </button>
              ) : null}
              {workbench.onQuickAskAi ? (
                <button type="button" className="xy-toolbox-hero-tile" aria-label="随身问策" onClick={mobileRun(workbench.onQuickAskAi)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="sparkle" size={18} /></span>
                  <span className="xy-toolbox-hero-label">随身问策</span>
                </button>
              ) : caps.supportsRecalculate ? (
                <button type="button" className="xy-toolbox-hero-tile" disabled={!effectiveCanRecalculate} aria-label="重算当前" onClick={mobileRun(onRecalculate)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="refresh" size={18} /></span>
                  <span className="xy-toolbox-hero-label">重算当前</span>
                </button>
              ) : null}
            </>
          ) : (
            <>
              {caps.supportsSave ? (
                <button type="button" className="xy-toolbox-hero-tile is-accent" disabled={!effectiveCanSave} aria-label="保存" onClick={mobileRun(onSaveChart)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="save" size={18} /></span>
                  <span className="xy-toolbox-hero-label">保存</span>
                </button>
              ) : null}
              {caps.supportsRecalculate ? (
                <button type="button" className="xy-toolbox-hero-tile" disabled={!effectiveCanRecalculate} onClick={mobileRun(onRecalculate)}>
                  <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="refresh" size={18} /></span>
                  <span className="xy-toolbox-hero-label">重算当前</span>
                </button>
              ) : null}
              <button type="button" className="xy-toolbox-hero-tile" onClick={mobileRun(onOpenHelp)}>
                <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="info" size={18} /></span>
                <span className="xy-toolbox-hero-label">打开帮助</span>
              </button>
              <button type="button" className="xy-toolbox-hero-tile" onClick={mobileRun(signedIn ? onOpenProfile : onSignIn)}>
                <span className="xy-toolbox-hero-icon" aria-hidden="true"><Icon name="user" size={18} /></span>
                <span className="xy-toolbox-hero-label">{signedIn ? "我的档案" : "登录 / 注册"}</span>
              </button>
            </>
          )}
        </div>

        <section className="xy-toolbox-section">
          <div className="xy-toolbox-section-head">
            <h3>判读导出与分享</h3>
            {contentKind ? (
              <button type="button" className="xy-toolbox-inline-link" aria-label="AI 导出内容设置" onClick={mobileRun(onOpenContent)}>
                <Icon name="settings" size={12} aria-hidden="true" />
                <span>分段设置</span>
              </button>
            ) : null}
          </div>
          <div className="xy-toolbox-export-card">
            <div className="xy-toolbox-export-subrow">
              <button
                type="button"
                className="xy-toolbox-sub-btn"
                aria-label={EXPORT_ACTION_LABEL}
                onClick={mobileRun(() => onOpenShareStudio(effectiveCanExport ? "poster" : "share"))}
              >
                <Icon name="share" size={14} aria-hidden="true" />
                <span>{EXPORT_ACTION_LABEL}（长图 · 文档 · 扫码）</span>
              </button>
            </div>
            {caps.supportsExport ? (
              <div className="xy-toolbox-export-formats" role="group" aria-label="导出格式">
                {(
                  [
                    { label: "复制", aria: "复制判读文本", icon: "copy", click: onExportCopy },
                    { label: "TXT", aria: "导出 TXT", icon: "download", click: () => onExportFormat("txt" as AiExportFormat) },
                    { label: "Word", aria: "导出 Word", icon: "download", click: () => onExportFormat("word" as AiExportFormat) },
                    { label: "PDF", aria: "导出 PDF", icon: "download", click: () => onExportFormat("pdf" as AiExportFormat) },
                  ] as const
                ).map((item) => (
                  <button key={item.label} type="button" className="xy-toolbox-format-btn" disabled={!effectiveCanExport} aria-label={item.aria} onClick={mobileRun(item.click)}>
                    <Icon name={item.icon} size={15} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="xy-toolbox-export-subrow">
              {(
                [
                  { label: "页面二维码", icon: "share", disabled: false, aria: undefined, show: true, click: mobileRun(() => onOpenShareStudio("share")) },
                  { label: "复制全部", icon: "copy", disabled: !effectiveCanExport, aria: "复制全部判读", show: caps.supportsExport, click: () => { haptic("selection"); void onCopyEverySnapshot(); } },
                  { label: "全部 TXT", icon: "download", disabled: !effectiveCanExport, aria: "导出全部 TXT", show: caps.supportsExport, click: () => { haptic("selection"); void onDownloadEverySnapshot(); } },
                ] as const
              )
                .filter((item) => item.show)
                .map((item) => (
                  <button key={item.label} type="button" className="xy-toolbox-sub-btn" disabled={item.disabled} aria-label={item.aria} onClick={item.click}>
                    <Icon name={item.icon} size={14} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </section>

        <section className="xy-toolbox-section">
          <div className="xy-toolbox-section-head"><h3>观象质感</h3></div>
          <div className="xy-toolbox-appearance" role="radiogroup" aria-label="外观质感切换">
            {APPEARANCE_ITEMS.map((item) => {
              const active = activeAppearance === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`xy-toolbox-appearance-btn${active ? " is-active" : ""}`}
                  onClick={() => onPickAppearance(item.id)}
                >
                  <span className="xy-rail-theme-swatch xy-toolbox-swatch" data-tone={item.id} aria-hidden="true" />
                  <span className="xy-toolbox-appearance-copy">
                    <span className="xy-toolbox-appearance-label">{item.label}</span>
                    <span className="xy-toolbox-appearance-desc">{item.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="xy-toolbox-section">
          <div className="xy-toolbox-section-head"><h3>工作台辅助</h3></div>
          <div className="xy-toolbox-util-grid">
            {[
              { label: "命盘列表", icon: "list" as IconName, click: onOpenChartList, disabled: false, show: true },
              { label: "重算当前", icon: "refresh" as IconName, click: onRecalculate, disabled: !effectiveCanRecalculate, show: Boolean(workbench?.onQuickAskAi) && caps.supportsRecalculate },
              { label: "小工具", icon: "compass" as IconName, click: onOpenTools ?? (() => {}), disabled: false, show: Boolean(onOpenTools) },
              { label: "全局设置", icon: "settings" as IconName, click: onOpenSettings, disabled: false, show: true },
              { label: "打开帮助", icon: "info" as IconName, click: onOpenHelp, disabled: false, show: Boolean(workbench) },
              { label: timeLabels.newAction, icon: "plus" as IconName, click: onNewChart, disabled: false, show: Boolean(effectiveEditInput) },
            ]
              .filter((item) => item.show)
              .map((item) => (
                <button key={item.label} type="button" className="xy-toolbox-util-btn" disabled={item.disabled} onClick={mobileRun(item.click)}>
                  <Icon name={item.icon} size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              ))}
          </div>
        </section>

        <div className="xy-toolbox-disclosure">
          <button
            type="button"
            className="xy-toolbox-disclosure-trigger"
            aria-expanded={moreSystemOpen}
            onClick={() => {
              haptic("light");
              setMoreSystemOpen((prev) => !prev);
            }}
          >
            <span>更多系统与账户</span>
            <Icon name={moreSystemOpen ? "up" : "down"} size={14} aria-hidden="true" />
          </button>
          {moreSystemOpen ? (
            <div className="xy-toolbox-disclosure-body">
              {[
                { label: "我的设置", icon: "settings" as IconName, click: onOpenAccountSettings, danger: false, show: true },
                { label: "会员与订单", icon: "wallet" as IconName, click: onOpenMembership, danger: false, show: commercialFeaturesEnabled() },
                { label: signedIn ? "我的档案" : "登录 / 注册", icon: "user" as IconName, click: signedIn ? onOpenProfile : onSignIn, danger: false, show: Boolean(workbench) && (signedIn || cloudAccountEnabled()) },
                { label: "关于玄语", icon: "star" as IconName, click: onOpenAbout, danger: false, show: true },
                { label: "退出登录", icon: "arrowRight" as IconName, click: onSignOut, danger: true, show: signedIn && cloudAccountEnabled() },
              ]
                .filter((item) => item.show)
                .map((item) => (
                  <button key={item.label} type="button" className={`xy-toolbox-row-btn${item.danger ? " is-danger" : ""}`} onClick={mobileRun(item.click)}>
                    <Icon name={item.icon} size={15} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
            </div>
          ) : null}
        </div>
      </div>
    </ResponsiveDialog>
  );
}
