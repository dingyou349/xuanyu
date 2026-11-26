import {TechniqueContentDialog} from '../ai/TechniqueContentOptions';
import {TECHNIQUE_CONTENT_SECTIONS,techniqueContentModule} from '../ai/techniqueContentSettings';
import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useId, useState } from "react";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { XQModal, XQSelect, XQToastNotice } from "../components/xq-ui";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../components/ui/dropdown-menu";
import { ResponsiveDialog } from "../components/ui/responsive-dialog";
import { Icon } from "../design/icons";
import { AccountAvatar } from "../auth/AccountAvatar";
import type { IconName } from "../design/icons";
import type { AiExportFormat } from "../platform/aiExport";
import { copyAllSnapshots, downloadAllSnapshots, type AiExportScope } from "./aiExportAll";
import { PAPER_TONES } from "./appearance";
import type { PaperTone } from "./appearance";
import { GlobalSettingsDialog } from "./GlobalSettingsDialog";
import type { ResultProvenance } from "../types";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import "./mobile-topbar.css";

/**
 * 顶栏动作区（AppShell 的 header 插槽内容）。
 *
 * 原版（桌面端）把「新命盘 / AI 导出 / 设置 / 外观 / 账户」放在页头常驻，网页版此前
 * 只把其中几样零散塞在技法页里，首页、数据库、玄学史等页面根本没有入口。这里补齐为
 * 一个真实可用的动作条：每个控件都直接落到已有能力上，没有占位符。
 */

export interface TopBarActionsProps {
  /** 当前技法中文名，用于下拉项的口径说明。 */
  kindLabel: string;
  exportKind?: string;
  /** Current page title on phones; desktop continues to show the active technique. */
  mobilePageLabel?: string;
  onMobileBack?: () => void;
  mobileBackLabel?: string;
  showMobileNewChart?: boolean;
  /**
   * 打开技法选择器（原版页头「当前模块」按钮的等价物；⌘K / Ctrl+K 是同一入口）。
   * 缺省时不渲染该按钮——宁可少一个控件，也不放点了没反应的按钮。
   */
  onOpenPicker?: () => void;
  isDesktop: boolean;
  isDark: boolean;
  paperTone: PaperTone;
  onToggleTheme: () => void;
  onPaperToneChange: (tone: PaperTone) => void;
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
  /** 品牌二维码编码的地址（当前路由的绝对 URL）。 */
  shareUrl: string;
  signedIn: boolean;
  accountUserId?: string;
  displayName?: string;
  onOpenProfile: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  /**
   * 一级根页（观象/万象/历典等）已由 AppShell 的品牌栏承担唯一的顶部条，
   * 此组件在该档位只输出浮层，避免 768–1023px 出现两条顶栏。
   */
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
    onSave: () => void;
  };
}

type MenuId = "new" | "export" | "appearance" | "settings" | "account";

const rowStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "var(--xy-space-2, 8px)",
  flexWrap: "wrap",
  padding: "calc(var(--xy-space-2, 8px) * .75) var(--xy-gutter, 20px)",
  borderBottom: "1px solid var(--xy-border, rgba(0,0,0,.08))",
  color: "var(--xy-text, inherit)",
};

const groupStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--xy-space-1, 4px)",
  flexWrap: "wrap",
  minWidth: 0,
};

const hintStyle: CSSProperties = {
  fontSize: "var(--xy-text-xs, 12px)",
  color: "var(--xy-text-muted)",
};

const labelStyle: CSSProperties = { fontSize: "var(--xy-text-sm, 13px)" };

interface MenuItemProps {
  icon?: IconName;
  label: string;
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
}

function MenuItem({ icon, label, hint, disabled, onClick }: MenuItemProps) {
  return (
    <DropdownMenuItem disabled={disabled} label={label} onClick={onClick}>
      {icon ? <Icon name={icon} size={16} /> : null}
      <span style={{ display: "grid", gap: 1, minWidth: 0 }}>
        <span style={labelStyle}>{label}</span>
        {hint ? <span style={hintStyle}>{hint}</span> : null}
      </span>
    </DropdownMenuItem>
  );
}

/** A shared, controlled menu; export has two equivalent triggers. */
function Dropdown({ id, open, onOpenChange, trigger, alternateTrigger, children }: {
  id: MenuId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  alternateTrigger?: ReactElement;
  children: ReactNode;
}) {
  const uniqueId = useId();
  const primaryId = `${uniqueId}-${id}-trigger`;
  const alternateId = `${uniqueId}-${id}-alternate-trigger`;
  const [activeTrigger, setActiveTrigger] = useState(primaryId);
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} triggerId={activeTrigger} modal={false}>
      <div style={{ position: "relative", display: "inline-flex" }} data-dropdown={id}>
        {alternateTrigger ? (
          <DropdownMenuTrigger id={alternateId} render={alternateTrigger}
            onClick={() => setActiveTrigger(alternateId)} onKeyDown={() => setActiveTrigger(alternateId)} />
        ) : null}
        <DropdownMenuTrigger id={primaryId} render={trigger}
          onClick={() => setActiveTrigger(primaryId)} onKeyDown={() => setActiveTrigger(primaryId)} />
      </div>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

type QrModule = {
  toDataURL?: (text: string, options?: Record<string, unknown>) => Promise<string>;
  default?: QrModule;
};

/** 品牌二维码：把当前路由地址编成 PNG，供手机扫码继续看同一页。 */
function BrandQrDialog({ open, url, onClose }: { open: boolean; url: string; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFailed(false);
    import("qrcode")
      .then(async (mod) => {
        const loaded = mod as unknown as QrModule;
        const factory = loaded.default ?? loaded;
        if (!factory.toDataURL) throw new Error("qrcode.toDataURL unavailable");
        const png = await factory.toDataURL(url || "https://horosa.local/", {
          type: "image/png",
          width: 320,
          margin: 1,
          color: { dark: "#171B18", light: "#FAFBF7" },
        });
        if (alive) setDataUrl(png);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [open, url]);

  return (
    <XQModal open={open} title="扫码在手机上打开" onClose={onClose}>
      <div style={{ display: "grid", gap: 12, justifyItems: "center", textAlign: "center" }}>
        {failed ? (
          <p style={{ margin: 0, fontSize: "var(--xy-text-sm, 13px)" }}>
            当前环境无法生成二维码图形，可直接复制下面的地址在手机浏览器打开。
          </p>
        ) : dataUrl ? (
          <img src={dataUrl} alt="当前页面的二维码" width={220} height={220} style={{ borderRadius: 8 }} />
        ) : (
          <p style={{ margin: 0, ...hintStyle }}>正在生成二维码…</p>
        )}
        <code data-testid="topbar-share-url" style={{ ...hintStyle, wordBreak: "break-all" }}>
          {url || "https://horosa.local/"}
        </code>
      </div>
    </XQModal>
  );
}

export function TopBarActions(props: TopBarActionsProps) {
  const {
    kindLabel,
    exportKind,
    mobilePageLabel,
    onMobileBack,
    mobileBackLabel = "返回",
    showMobileNewChart = true,
    onOpenPicker,
    isDesktop,
    isDark,
    paperTone,
    onToggleTheme,
    onPaperToneChange,
    onNewChart,
    onRecalculate,
    onSaveChart,
    onOpenChartList,
    onOpenHelp,
    onOpenTools,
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
    signedIn,
    accountUserId,
    displayName,
    onOpenProfile,
    onSignIn,
    onSignOut,
    isRootStack = false,
    workbench,
  } = props;

  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const [contentOpen,setContentOpen]=useState(false);
  const contentKind=exportKind&&TECHNIQUE_CONTENT_SECTIONS[techniqueContentModule(exportKind)]?techniqueContentModule(exportKind):null;
  const contentDialog=contentOpen&&contentKind?<TechniqueContentDialog module={contentKind} onClose={()=>setContentOpen(false)}/>:null;
  const [qrOpen, setQrOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportAllStatus, setExportAllStatus] = useState("");
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  // 触控档统一以 shellCompact（≤1023px）为界：768–1023px 原本既非桌面也不进手机分支，
  // 于是品牌栏与桌面动作条同时渲染。两个信号都要求命中才切换，避免在拿不到
  // matchMedia 的环境（SSR / jsdom / 首帧）把桌面档误判成手机档。
  // 探针在组件顶层无条件调用，避免条件式 Hook。
  const shellCompact = useCompactViewport(RESPONSIVE_QUERIES.shellCompact);
  const compact = !isDesktop && shellCompact;

  const changeMenu = useCallback((id: MenuId, next: boolean) => {
    setOpenMenu((current) => next ? id : current === id ? null : current);
  }, []);
  const run = useCallback(
    (action: () => void) => () => {
      setOpenMenu(null);
      action();
    },
    [],
  );

  const toneLabel = PAPER_TONES.find((tone) => tone.id === paperTone)?.label ?? PAPER_TONES[0].label;
  const provenanceLabel = workbench?.provenance
    ? (workbench.provenance.origin === "anonymous" ? "匿名排盘"
      : workbench.provenance.origin === "local" ? "本地档案"
        : `云端同步 · ${workbench.provenance.userId}`)
    : "";

  /** 「全部判读」两个出口：没有快照时只提示，不往剪贴板 / 文件里写占位内容。 */
  const copyEverySnapshot = useCallback(async () => {
    const result = await copyAllSnapshots(exportScope);
    if (result.count === 0) {
      setExportAllStatus("暂无技法判读快照：先排一次盘");
      return;
    }
    setExportAllStatus(result.ok ? "已复制 " + result.count + " 段判读" : "复制失败：请改用「导出全部 TXT」");
  }, [exportScope]);

  const downloadEverySnapshot = useCallback(() => {
    const result = downloadAllSnapshots(new Date(), exportScope);
    if (result.count === 0) {
      setExportAllStatus("暂无技法判读快照：先排一次盘");
      return;
    }
    setExportAllStatus(result.ok ? "已导出 " + result.count + " 段判读" : "导出被浏览器拦截：请允许下载");
  }, [exportScope]);

  if (compact) {
    const mobileRun = (action: () => void) => () => { setMobileActionsOpen(false); action(); };
    const overlays = <>
      <BrandQrDialog open={qrOpen} url={shareUrl} onClose={() => setQrOpen(false)} />
      <GlobalSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>;
    // 一级根页的顶部条由 AppShell 的品牌栏独占，这里只保留浮层与通知。
    if (isRootStack) {
      return <>
        <XQToastNotice message={exportAllStatus} onConsumed={() => setExportAllStatus("")} />
        {contentDialog}
        {overlays}
      </>;
    }
    return <>
      <XQToastNotice message={exportAllStatus} onConsumed={() => setExportAllStatus("")} />
      <div className="xy-mobile-topbar" data-testid="topbar-actions" aria-label="顶栏动作">
        {workbench ? <h1 className="xy-sr-only">{workbench.label}</h1> : null}
        {onMobileBack && <ShadcnButton unstyled type="button" className="xy-mobile-topbar-back" aria-label={mobileBackLabel} onClick={onMobileBack}><Icon name="arrowLeft" size={20} /></ShadcnButton>}
        {onOpenPicker ? <ShadcnButton unstyled type="button" className="xy-mobile-topbar-title"
          aria-label="导航：切换技法与页面" aria-haspopup="dialog" onClick={onOpenPicker}>
          <Icon name="grid" size={18} /><span>{mobilePageLabel || kindLabel}</span><Icon name="down" size={12} />
        </ShadcnButton> : <span className="xy-mobile-topbar-title">{mobilePageLabel || kindLabel}</span>}
        {workbench && <ShadcnButton unstyled type="button" className="xy-mobile-topbar-profile"
          aria-label="切换档案" aria-haspopup="dialog" title={workbench.chartName || workbench.profileName}
          onClick={({ currentTarget }) => (workbench.onQuickSwitchProfile ?? workbench.onSwitchProfile)(currentTarget)}>
          <Icon name="user" size={17} /><span>{workbench.chartName || workbench.profileName}</span><Icon name="down" size={12} />
        </ShadcnButton>}
        {showMobileNewChart && <ShadcnButton variant="default" size="sm" onClick={onNewChart} type="button">新命盘</ShadcnButton>}
        <ShadcnButton unstyled type="button" className="xy-mobile-topbar-more" aria-label="页面操作" aria-haspopup="dialog"
          aria-expanded={mobileActionsOpen} onClick={() => setMobileActionsOpen(true)}><Icon name="more" size={20} /></ShadcnButton>
      </div>
      <ResponsiveDialog label="页面操作" className="xy-mobile-actions-popup" open={mobileActionsOpen} onClose={() => setMobileActionsOpen(false)}>
        <header className="xy-mobile-actions-header">
          <h2 aria-hidden="true">页面操作</h2>
          <ShadcnButton variant="ghost" size="icon" aria-label="关闭页面操作" type="button"
            onClick={() => setMobileActionsOpen(false)}><Icon name="close" size={18} /></ShadcnButton>
        </header>
        <div className="xy-mobile-actions">
          {workbench ? <section>
            <h3>当前工作台</h3>
            <p className="xy-mobile-actions-context">{workbench.chartName || workbench.profileName}{provenanceLabel ? ` · ${provenanceLabel}` : ""}</p>
            <div className="xy-mobile-actions-grid">
              <ShadcnButton disabled={!workbench.canAskAi} onClick={mobileRun(workbench.onAskAi)} variant="outline" type="button">问 AI</ShadcnButton>
              <ShadcnButton disabled={!workbench.canSave} onClick={mobileRun(workbench.onSave)} variant="outline" type="button">保存</ShadcnButton>
              <ShadcnButton onClick={mobileRun(onOpenHelp)} variant="outline" type="button">打开帮助</ShadcnButton>
            </div>
          </section> : null}
          <section>
            <h3>命盘与工具</h3>
            <div className="xy-mobile-actions-grid">
              <ShadcnButton disabled={!canRecalculate} onClick={mobileRun(onRecalculate)} variant="outline" type="button">重算当前</ShadcnButton>
              {!workbench && <ShadcnButton disabled={!canSave} onClick={mobileRun(onSaveChart)} variant="outline" type="button">存为命盘</ShadcnButton>}
              <ShadcnButton onClick={mobileRun(onOpenChartList)} variant="outline" type="button">命盘列表</ShadcnButton>
              {onOpenTools ? <ShadcnButton onClick={mobileRun(onOpenTools)} variant="outline" type="button">小工具</ShadcnButton> : null}
              {!workbench ? <ShadcnButton onClick={mobileRun(onOpenHelp)} variant="outline" type="button">打开帮助</ShadcnButton> : null}
              <ShadcnButton onClick={mobileRun(() => setQrOpen(true))} variant="outline" type="button">页面二维码</ShadcnButton>
            </div>
          </section>
          <section>
            <h3>AI 导出</h3>
            <div className="xy-mobile-actions-grid">
              {contentKind&&<ShadcnButton onClick={mobileRun(()=>setContentOpen(true))} variant="outline" type="button">AI 导出内容设置</ShadcnButton>}
              <ShadcnButton disabled={!canExport} onClick={mobileRun(onExportCopy)} variant="outline" type="button">复制判读文本</ShadcnButton>
              <ShadcnButton disabled={!canExport} onClick={mobileRun(() => onExportFormat("txt"))} variant="outline" type="button">导出 TXT</ShadcnButton>
              <ShadcnButton disabled={!canExport} onClick={mobileRun(() => onExportFormat("word"))} variant="outline" type="button">导出 Word</ShadcnButton>
              <ShadcnButton disabled={!canExport} onClick={mobileRun(() => onExportFormat("pdf"))} variant="outline" type="button">导出 PDF</ShadcnButton>
              <ShadcnButton disabled={!canExport} onClick={() => void copyEverySnapshot()} variant="outline" type="button">复制全部判读</ShadcnButton>
              <ShadcnButton disabled={!canExport} onClick={downloadEverySnapshot} variant="outline" type="button">导出全部 TXT</ShadcnButton>
            </div>
          </section>
          <section>
            <h3>外观与设置</h3>
            <div className="xy-mobile-actions-grid">
              <ShadcnButton aria-pressed={isDark} onClick={onToggleTheme} variant="outline" type="button">{isDark ? "切换亮色" : "切换暗色"}</ShadcnButton>
              <XQSelect ariaLabel="外观配色" value={paperTone} disabled={isDark}
                options={PAPER_TONES.map(tone => ({ value: tone.id, label: tone.label }))}
                onChange={value => onPaperToneChange(value as PaperTone)} />
              <ShadcnButton onClick={mobileRun(onOpenSettings)} variant="outline" type="button">我的设置</ShadcnButton>
              <ShadcnButton onClick={mobileRun(() => setSettingsOpen(true))} variant="outline" type="button">全局设置</ShadcnButton>
              <ShadcnButton onClick={mobileRun(onOpenMembership)} variant="outline" type="button">会员与订单</ShadcnButton>
              <ShadcnButton onClick={mobileRun(onOpenAbout)} variant="outline" type="button">关于玄语</ShadcnButton>
              <ShadcnButton onClick={mobileRun(signedIn ? onOpenProfile : onSignIn)} variant="outline" type="button">{signedIn ? "我的档案" : "登录 / 注册"}</ShadcnButton>
              {signedIn ? <ShadcnButton onClick={mobileRun(onSignOut)} variant="outline" type="button">退出登录</ShadcnButton> : null}
            </div>
          </section>
        </div>
      </ResponsiveDialog>
      {contentDialog}
      {overlays}
    </>;
  }

  return (
    <div className="xy-topbar-actions" data-testid="topbar-actions" style={{ ...rowStyle, position: "relative", zIndex: 40 }} aria-label="顶栏动作">
      <XQToastNotice message={exportAllStatus} onConsumed={() => setExportAllStatus("")} />
      <div className="xy-topbar-primary" style={groupStyle}>
        <ShadcnButton unstyled
          type="button"
          className="xy-icon-btn"
          aria-label="品牌二维码"
          title="扫码在手机上打开当前页"
          onClick={() => setQrOpen(true)}
        >
          <span aria-hidden="true" style={{ fontSize: "var(--xy-text-sm, 13px)", letterSpacing: ".08em" }}>
            玄
          </span>
        </ShadcnButton>

        {onOpenPicker ? (
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            aria-label="导航：切换技法与页面"
            aria-haspopup="dialog"
            title="打开导航（⌘K / Ctrl+K）"
            onClick={onOpenPicker}
          >
            <Icon name="grid" size={16} />
            <span
              style={{
                marginLeft: 6,
                maxWidth: isDesktop ? 132 : 96,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {kindLabel}
            </span>
            <Icon name="down" size={12} />
          </ShadcnButton>
        ) : null}


        {onOpenTools ? <ShadcnButton variant="ghost" size="sm" onClick={onOpenTools} aria-haspopup="dialog" type="button">小工具</ShadcnButton> : null}

        <div style={{ ...groupStyle, gap: 0 }}>
          <ShadcnButton variant="outline" size="sm" type="button" onClick={onNewChart}>
            新命盘
          </ShadcnButton>
          <Dropdown id="new" open={openMenu === "new"} onOpenChange={(next) => changeMenu("new", next)} trigger={(
            <ShadcnButton unstyled
              type="button"
              className="xy-icon-btn"
              aria-label="新命盘更多操作"
            >
              <Icon name="down" size={14} />
            </ShadcnButton>
          )}>
            <MenuItem
              icon="refresh"
              label="重算当前"
              hint={"按已录生辰重排 " + kindLabel}
              disabled={!canRecalculate}
              onClick={run(onRecalculate)}
            />
            <MenuItem icon="save" label="存为命盘" hint="保存到「我的命盘」" disabled={!canSave} onClick={run(onSaveChart)} />
            <MenuItem icon="list" label="命盘列表" hint="查看已保存的命盘与档案" onClick={run(onOpenChartList)} />
          </Dropdown>
        </div>

        <div style={{ ...groupStyle, gap: 0 }}>
          <Dropdown id="export" open={openMenu === "export"} onOpenChange={(next) => changeMenu("export", next)}
            alternateTrigger={<ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" disabled={!canExport}>AI 导出</ShadcnButton>} trigger={(
            <ShadcnButton unstyled
              type="button"
              className="xy-icon-btn"
              aria-label="AI 导出更多格式"
              disabled={!canExport}
            >
              <Icon name="down" size={14} />
            </ShadcnButton>
          )}>
            {contentKind&&<MenuItem icon="settings" label="AI 导出内容设置" hint="与 AI 挂载共用分段选择" onClick={run(()=>setContentOpen(true))}/>}
            <MenuItem icon="copy" label="复制判读文本" hint="复制到剪贴板" disabled={!canExport} onClick={run(onExportCopy)} />
            <MenuItem icon="download" label="导出 TXT" hint="纯文本" disabled={!canExport} onClick={run(() => onExportFormat("txt"))} />
            <MenuItem icon="download" label="导出 Word" hint=".docx，Word / WPS 可开" disabled={!canExport} onClick={run(() => onExportFormat("word"))} />
            <MenuItem
              icon="download"
              label="导出 PDF"
              hint="下载 PDF 文件"
              disabled={!canExport}
              onClick={run(() => onExportFormat("pdf"))}
            />
            <DropdownMenuSeparator className="mx-1.5 my-1 h-px bg-xy-border" />
            <MenuItem
              icon="copy"
              label="复制全部判读"
              hint="合并本机已存的全部技法快照"
              disabled={!canExport}
              onClick={run(() => void copyEverySnapshot())}
            />
            <MenuItem
              icon="download"
              label="导出全部 TXT"
              hint="一份文件带走所有技法判读"
              disabled={!canExport}
              onClick={run(() => downloadEverySnapshot())}
            />
          </Dropdown>
        </div>
      </div>

      {workbench ? (
        <div className="xy-workbench-actions" aria-label="工作台动作">
          <h1 className="xy-sr-only">{workbench.label}</h1>
          <span className="xy-workbench-context" title={[workbench.chartName || workbench.profileName, provenanceLabel].filter(Boolean).join(" · ")}>
            <span className="xy-workbench-chart-name">{workbench.chartName || workbench.profileName}</span>
            {workbench.provenance ? (
              <span className={`deck-provenance-tag ${workbench.provenance.origin}`}>
                {provenanceLabel}
              </span>
            ) : null}
          </span>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-label="切换档案"
            title={`当前档案：${workbench.profileName}，点击切换`} onClick={({ currentTarget }) => workbench.onSwitchProfile(currentTarget)}>
            <Icon name="user" size={16} /><span className="xy-workbench-action-label">切换档案</span>
          </ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-label="问 AI"
            title="问 AI" disabled={!workbench.canAskAi} onClick={workbench.onAskAi}>
            <Icon name="ai" size={16} /><span className="xy-workbench-action-label">问 AI</span>
          </ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary xy-btn-sm" aria-label="保存"
            title="保存" disabled={!workbench.canSave} onClick={workbench.onSave}>
            <Icon name="save" size={16} /><span className="xy-workbench-action-label">保存</span>
          </ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-label="开源致谢"
            title="开源致谢" onClick={onOpenAbout}>
            <Icon name="star" size={16} /><span className="xy-workbench-action-label">开源致谢</span>
          </ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-icon-btn" aria-label="打开帮助" title="打开帮助" onClick={onOpenHelp}>
            <Icon name="info" size={20} />
          </ShadcnButton>
        </div>
      ) : null}

      <div className="xy-topbar-secondary" style={groupStyle}>
        <ShadcnButton unstyled
          type="button"
          className="xy-icon-btn"
          aria-label="切换昼夜外观"
          title={isDark ? `切换到亮色（${toneLabel}）` : "切换到暗色（墨夜）"}
          aria-pressed={isDark}
          onClick={onToggleTheme}
        >
          <Icon name={isDark ? "sun" : "moon"} size={18} />
        </ShadcnButton>

        <Dropdown id="appearance" open={openMenu === "appearance"} onOpenChange={(next) => changeMenu("appearance", next)} trigger={(
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            aria-label="外观配色"
          >
            {isDark ? "墨夜" : toneLabel}
          </ShadcnButton>
        )}>
          <DropdownMenuRadioGroup value={paperTone} onValueChange={(tone: PaperTone) => onPaperToneChange(tone)}>
            {PAPER_TONES.map((tone) => (
              <DropdownMenuRadioItem
                key={tone.id}
                value={tone.id}
                closeOnClick
                aria-label={"外观配色：" + tone.label}
                disabled={isDark}
              >
                <Icon name={paperTone === tone.id ? "check" : "image"} size={16} />
                <span style={{ display: "grid", gap: 1 }}>
                  <span style={labelStyle}>{tone.label}</span>
                  <span style={hintStyle}>{tone.hint}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {isDark ? (
            <p style={{ margin: 0, padding: "4px 10px", ...hintStyle }}>切到亮色后可选配色。</p>
          ) : null}
        </Dropdown>

        <Dropdown id="settings" open={openMenu === "settings"} onOpenChange={(next) => changeMenu("settings", next)} trigger={(
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            aria-label="设置"
          >
            <Icon name="settings" size={16} />
            <span style={{ marginLeft: 6 }}>设置</span>
          </ShadcnButton>
        )}>
          <MenuItem icon="info" label="操作手册" hint={"查看 " + kindLabel + " 的用法"} onClick={run(onOpenHelp)} />
          <MenuItem icon="user" label="我的设置" hint="档案、外观与隐私" onClick={run(onOpenSettings)} />
          <MenuItem
            icon="settings"
            label="全局设置"
            hint="日界点 · 晚子时 · 择日快照上限"
            onClick={run(() => setSettingsOpen(true))}
          />
          <MenuItem icon="wallet" label="会员与订单" onClick={run(onOpenMembership)} />
          <MenuItem icon="star" label="关于玄语" onClick={run(onOpenAbout)} />
        </Dropdown>

        {isDesktop ? (
          <Dropdown id="account" open={openMenu === "account"} onOpenChange={(next) => changeMenu("account", next)} trigger={(
            <ShadcnButton unstyled
              type="button"
              className="xy-btn xy-btn-ghost xy-btn-sm"
              aria-label="账户菜单"
            >
              {signedIn ? <AccountAvatar userId={accountUserId} name={displayName} className="size-5 shrink-0" />
                : <Icon name="user" size={16} />}
              <span
                style={{
                  marginLeft: 6,
                  maxWidth: 120,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {signedIn ? displayName || "我的账户" : "登录 / 注册"}
              </span>
            </ShadcnButton>
          )}>
            {signedIn ? (
              <>
                <MenuItem icon="user" label="我的档案" onClick={run(onOpenProfile)} />
                <MenuItem icon="wallet" label="会员与订单" onClick={run(onOpenMembership)} />
                <MenuItem icon="close" label="退出登录" onClick={run(onSignOut)} />
              </>
            ) : (
              <>
                <MenuItem icon="user" label="登录 / 注册" hint="账号与云模型" onClick={run(onSignIn)} />
                <MenuItem icon="wallet" label="会员与订单" onClick={run(onOpenMembership)} />
              </>
            )}
          </Dropdown>
        ) : null}
      </div>

      {contentDialog}
      <BrandQrDialog open={qrOpen} url={shareUrl} onClose={() => setQrOpen(false)} />
      <GlobalSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export default TopBarActions;
