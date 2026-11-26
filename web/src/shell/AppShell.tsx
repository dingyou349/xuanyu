import { Button as ShadcnButton } from "@/components/ui/button";
import { BrandMark } from "@/components/shared/BrandMark";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../design/icons";
import { useSolarTerm } from "../design/useSolarTerm";
import { usePageMotion } from "../hooks/usePageMotion";
import { usesBrowserCalculation } from "../platform/apiTransport";
import { bottomTabForPage } from "../routes/appRoute";
import { BottomTabBar } from "./BottomTabBar";
import { BrowserCalculationDownloadNotice } from "./BrowserCalculationDownloadNotice";
import { MoreSheet } from "./MoreSheet";
import { Sidebar } from "./Sidebar";
import { SiteFooter } from "./SiteFooter";
import { useDesktopLayout } from "./useDesktopLayout";
import { WebReleaseNotice } from "./WebReleaseNotice";

const mobileRootTitles: Record<string, string> = {
  techniques: "万象",
  lidian: "历典",
  astrodata: "名人星盘数据库",
  xuanshi: "中国玄学史",
  member: "会员与订单",
};

export interface AppShellProps {
  page: string;
  transitionKey?: string;
  onNavigate: (page: string) => void;
  onMore: () => void;
  children: ReactNode;
  moreOpen: boolean;
  onCloseMore: () => void;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  header?: ReactNode;
  notice?: ReactNode;
  showFooter?: boolean;
  footer?: ReactNode;
  activeTab?: string;
  account?: ReactNode;
  showMobileBar?: boolean;
  /** Secondary push-stack pages render no root bottom bar (App.tsx passes isPushStackRoute). */
  hideBottomBar?: boolean;
  /** Root-stack mobile bar exposes the technique/page picker next to 更多. */
  onOpenPicker?: () => void;
  /** Apply the desktop direction layout while retaining the main sidebar. */
  directionWorkspace?: boolean;
}

/**
 * New application shell: desktop sidebar, mobile top bar + five-tab bottom
 * navigation, shared "更多" sheet and compact footer.
 *
 * Navigation is rendered for the current layout only (not merely hidden with
 * CSS) so assistive technology never sees two copies of the same controls.
 */
export function AppShell({
  page,
  transitionKey = page,
  onNavigate,
  onMore,
  children,
  moreOpen,
  onCloseMore,
  sidebarCollapsed = false,
  onToggleSidebar,
  header,
  notice,
  showFooter = true,
  footer,
  activeTab,
  account,
  showMobileBar = true,
  hideBottomBar = false,
  onOpenPicker,
  directionWorkspace = false,
}: AppShellProps) {
  const isDesktop = useDesktopLayout();
  const solarTerm = useSolarTerm();
  const tab = activeTab ?? bottomTabForPage(page);
  const desktopDirection = isDesktop && directionWorkspace;
  const overlayNavigation = desktopDirection && page === "planetarium";
  const mainRef = useRef<HTMLElement>(null);
  usePageMotion(mainRef, transitionKey);
  const mobileRootTitle = mobileRootTitles[page];
  const [navigationOpen, setNavigationOpen] = useState(false);
  useEffect(() => {
    if (!overlayNavigation) setNavigationOpen(false);
  }, [overlayNavigation]);
  useEffect(() => {
    if (!overlayNavigation || !navigationOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavigationOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [overlayNavigation, navigationOpen]);
  const sidebar = (
    <Sidebar
      page={page}
      onNavigate={(target) => { setNavigationOpen(false); onNavigate(target); }}
      collapsed={overlayNavigation ? false : sidebarCollapsed}
      onToggle={overlayNavigation ? () => setNavigationOpen(false) : onToggleSidebar}
      account={account}
    />
  );

  return (
    <div className={`xy-app xy-shell ${sidebarCollapsed && !overlayNavigation ? "is-sidebar-collapsed" : ""} ${desktopDirection ? "xy-shell-direction" : ""} ${hideBottomBar ? "is-push-stack" : ""}`.trim()}>
      <a className="xy-skip-link" href="#xy-main" onClick={(event) => {
        event.preventDefault();
        mainRef.current?.focus();
        mainRef.current?.scrollIntoView?.({ block: "start" });
      }}>
        跳到主要内容
      </a>

      {isDesktop && (overlayNavigation ? navigationOpen && <>
        <ShadcnButton unstyled type="button" className="xy-direction-nav-backdrop" aria-label="关闭主导航" onClick={() => setNavigationOpen(false)} />
        <div className="xy-direction-nav-panel" id="xy-direction-navigation">{sidebar}</div>
      </> : sidebar)}

      <div className="xy-shell-main">
        {!isDesktop && showMobileBar && (
          <div className="xy-mobile-bar" role="banner">
            {mobileRootTitle ? (
              <div className="xy-mobile-root-title">{mobileRootTitle}</div>
            ) : <ShadcnButton
              variant="ghost"
              type="button"
              className="xy-mobile-brand"
              aria-label="观象首页"
              onClick={() => onNavigate("home")}
            >
              <BrandMark />
              <span className="xy-mobile-brand-name">玄语</span>
              <span className="xy-mobile-term-pill">{solarTerm.current.name}</span>
            </ShadcnButton>}
            <div className="xy-mobile-bar-actions">
              {onOpenPicker ? (
                <ShadcnButton variant="ghost" size="icon-sm" type="button" className="xy-mobile-picker" aria-label="导航：切换技法与页面" onClick={onOpenPicker}>
                  <Icon name="search" size={18} />
                </ShadcnButton>
              ) : null}
              {account}
              <ShadcnButton variant="ghost" size="icon-sm" type="button" className="xy-mobile-more" aria-label="打开更多" onClick={onMore}>
                <Icon name="more" size={20} />
              </ShadcnButton>
            </div>
          </div>
        )}

        {!isDesktop && !showMobileBar && account ? (
          <div className="xy-sr-only">{account}</div>
        ) : null}

        {desktopDirection ? <div className="xy-direction-shell-header">
          {overlayNavigation && <ShadcnButton unstyled type="button" className="xy-icon-btn xy-direction-nav-trigger" aria-label="打开主导航"
            aria-controls="xy-direction-navigation" aria-expanded={navigationOpen} onClick={() => setNavigationOpen(open => !open)}>
            <Icon name="menu" size={18} />
          </ShadcnButton>}
          <div className="xy-direction-tools-slot" />
          {header}
        </div> : header}

        {notice}
        <main ref={mainRef} className="xy-main" id="xy-main" data-shell-page={page} tabIndex={-1}>
          {children}
        </main>

        {footer ?? (showFooter ? <SiteFooter onNavigate={onNavigate} /> : null)}
      </div>

      {/* Compatibility aliases: old navigation labels now live under the new tabs. */}
      <ShadcnButton unstyled
        type="button"
        className="xy-sr-only"
        aria-label="命盘"
        title="命盘存档"
        onClick={() => onNavigate("history")}
      >
        命盘
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className="xy-sr-only"
        aria-label="排盘"
        title="排盘工作台"
        onClick={() => onNavigate("chart")}
      >
        排盘
      </ShadcnButton>
      <ShadcnButton unstyled
        type="button"
        className="xy-sr-only"
        aria-label="AI 解读"
        title="AI 智算解读"
        onClick={() => onNavigate("ai")}
      >
        AI 解读
      </ShadcnButton>

      {!isDesktop && !hideBottomBar && <BottomTabBar active={tab} onNavigate={onNavigate} onMore={onMore} />}

      {usesBrowserCalculation() && <BrowserCalculationDownloadNotice />}
      <WebReleaseNotice />
      <MoreSheet open={moreOpen} onClose={onCloseMore} onNavigate={onNavigate} />
    </div>
  );
}
