import { Button as ShadcnButton } from "@/components/ui/button";
import { cloneElement, isValidElement, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "../design/icons";
import { resolveThemeId } from "../design/theme";
import { useEdgeBackSwipe } from "../hooks/useEdgeBackSwipe";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { usePageMotion, type PageMotionMode } from "../hooks/usePageMotion";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { haptic } from "../mobile/mobileHaptics";
import { setMobileDrawerOpen, useMobileHomeState } from "../mobile/mobileHomeBridge";
import { useEdgeDrawerSwipe } from "../mobile/useEdgeDrawerSwipe";
import { useVisualViewportOffset } from "../mobile/useVisualViewportOffset";
import { usesBrowserCalculation } from "../platform/apiTransport";
import { getActiveProfile, isSampleProfile } from "../profile/profileManager";
import type { ThemeId } from "../theme";
import type { PaperTone } from "./appearance";
import { LiquidGlassDefs } from "@/components/ui/liquid-glass/LiquidGlassEngine";
import { BrowserCalculationDownloadNotice } from "./BrowserCalculationDownloadNotice";
import { FloatingIosTabBar } from "./FloatingIosTabBar";
import { MobileHeaderBar } from "./MobileHeaderBar";
import { MobileStudyDrawer } from "./MobileStudyDrawer";
import type { MoreSheetProps } from "./MoreSheet";
const MoreSheet = lazy(() => import("./MoreSheet").then((m) => ({ default: m.MoreSheet })));
import {
  resolveAppearanceMode,
  type AppearanceMode,
} from "./PrecisionTopRail";
import { NEW_ORACLE_CHAT_EVENT, QuietStudySidebar } from "./QuietStudySidebar";
import { RouteTransitionVeil } from "./RouteTransitionVeil";
import { SiteFooter } from "./SiteFooter";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { useFoldContinuity, useFoldViewport } from "../hooks/useFoldViewport";
import { QUICK_ASK_EVENT } from "../ai/quickAskBridge";
import { WebReleaseNotice } from "./WebReleaseNotice";

const IOS_DOCK_ROOT_PAGES = new Set(["techniques", "lidian", "dianji", "xuanshi", "community", "profile"]);

const mobileRootTitles: Record<string, string> = {
  techniques: "排盘",
  lidian: "历典",
  dianji: "典籍",
  xuanshi: "中国玄学史",
  community: "星社",
  profile: "档案",
  astrodata: "名人星盘数据库",
  verify: "验证",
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
  /** Retained for backward compatibility; spatial shell uses PrecisionTopRail instead of a sidebar. */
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
  /** Root-stack mobile bar exposes the technique/command palette next to 更多. */
  onOpenPicker?: () => void;
  /** Opens the global ⌘K 灵枢指令盘 (defaults to onOpenPicker if omitted). */
  onOpenCommandPalette?: () => void;
  /** Current theme id for the desktop 3-state appearance switcher. */
  theme?: ThemeId;
  /** Current light paper tone ("xuan" | "snow") for the desktop 3-state appearance switcher. */
  paperTone?: PaperTone;
  /** One-click 3-state theme selection ("ink" | "xuan" | "snow"). */
  onSelectAppearance?: (mode: AppearanceMode) => void;
  /** Long-pressing the center orb opens the quick-ask half-sheet without leaving the current page. */
  onQuickAskAi?: () => void;
  /** Transition style for compact viewports (`push`, `pop`, `tab`, or `panel`). */
  motionMode?: PageMotionMode;
  /** Shared left-edge back gesture handler for compact secondary push-stack pages. */
  onEdgeBack?: () => void;
  /** Secondary utility actions shown in MoreSheet and PrecisionTopRail. */
  moreActions?: Omit<MoreSheetProps, "open" | "onClose" | "onNavigate">;
  /**
   * 问策在手机上（≤767px，与工作台手机档同一断点）是独立全屏对话页：
   * 不渲染根底栏，正文也不再为底栏留白。
   */
  immersiveAsk?: boolean;
  /** Apply the desktop direction layout with its shared tools slot. */
  directionWorkspace?: boolean;
}

/**
 * Spatial Observatory Application Shell:
 * - Desktop (≥1024px): 48px PrecisionTopRail with live solar term telemetry,
 *   4-mode spatial segmented switcher, ⌘K command trigger, and 3-state theme switcher.
 * - Mobile (<1024px): Compact top bar + FloatingInstrumentDock with center 灵枢 orb.
 * - Navigation is rendered for the active layout only so assistive technology never
 *   sees duplicate copies of primary controls.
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
  account,
  showMobileBar = true,
  hideBottomBar = false,
  immersiveAsk = false,
  onOpenPicker,
  onOpenCommandPalette,
  theme = "ink",
  paperTone = "xuan",
  onSelectAppearance,
  onQuickAskAi,
  motionMode = "panel",
  onEdgeBack,
  moreActions,
  directionWorkspace = false,
}: AppShellProps) {
  const isDesktop = useDesktopLayout();
  const fold = useFoldViewport();
  const hasFoldRail = useMediaQuery(RESPONSIVE_QUERIES.foldRail, false);
  const trifoldDown = useMediaQuery(RESPONSIVE_QUERIES.foldTrifoldDown, false);
  const isMidFoldRail = !isDesktop && hasFoldRail;
  const isTrifoldBand = isDesktop && trifoldDown;
  const showSideRail = isDesktop || isMidFoldRail;
  const phoneLayout = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const immersiveAskActive = immersiveAsk && phoneLayout && !isDesktop && !isMidFoldRail;
  const desktopDirection = isDesktop && directionWorkspace;
  const shellMainRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [localCollapsed, setLocalCollapsed] = useState(sidebarCollapsed);
  const [midOverlayOpen, setMidOverlayOpen] = useState(false);
  const [trifoldExpanded, setTrifoldExpanded] = useState(false);
  const resolvedCollapsed = onToggleSidebar ? sidebarCollapsed : localCollapsed;
  const handleToggleSidebar = onToggleSidebar ?? (() => setLocalCollapsed((prev) => !prev));
  const useOverlayRail = isMidFoldRail || isTrifoldBand;
  const railInIconMode = isMidFoldRail
    ? !midOverlayOpen
    : isTrifoldBand && !trifoldExpanded;
  const railCollapsed = isDesktop && !isTrifoldBand ? resolvedCollapsed : false;
  const handleRailToggle = useCallback(() => {
    if (isMidFoldRail) {
      setMidOverlayOpen((prev) => !prev);
      return;
    }
    if (isTrifoldBand) {
      setTrifoldExpanded((prev) => !prev);
      return;
    }
    handleToggleSidebar();
  }, [handleToggleSidebar, isMidFoldRail, isTrifoldBand]);
  const closeRailOverlay = useCallback(() => {
    setMidOverlayOpen(false);
    setTrifoldExpanded(false);
  }, []);

  useFoldContinuity(shellMainRef, `${fold.widthBp}:${fold.formFactor}:${fold.posture}`);

  useEffect(() => {
    if (!isMidFoldRail) setMidOverlayOpen(false);
  }, [isMidFoldRail]);

  useEffect(() => {
    if (!isTrifoldBand) setTrifoldExpanded(false);
  }, [isTrifoldBand]);

  useEffect(() => {
    setMidOverlayOpen(false);
    setTrifoldExpanded(false);
  }, [page]);

  const [moreVisited, setMoreVisited] = useState(moreOpen);
  const [profileTick, setProfileTick] = useState(0);
  useEffect(() => {
    if (moreOpen) setMoreVisited(true);
  }, [moreOpen]);
  useEffect(() => {
    const bump = () => setProfileTick((n) => n + 1);
    window.addEventListener("xuanyu-profile-updated", bump);
    window.addEventListener("storage", bump);
    return () => {
      window.removeEventListener("xuanyu-profile-updated", bump);
      window.removeEventListener("storage", bump);
    };
  }, []);
  const edgeSwipeEnabled = !isDesktop && !isMidFoldRail && hideBottomBar && Boolean(onEdgeBack);
  const openPalette = onOpenCommandPalette ?? onOpenPicker;
  const mobileHome = useMobileHomeState();
  useVisualViewportOffset(true);
  const activeAppearance = resolveAppearanceMode(resolveThemeId(theme), paperTone);
  const activeProfile = useMemo(() => {
    void profileTick;
    return getActiveProfile();
  }, [profileTick]);
  const sampleProfile = isSampleProfile(activeProfile);

  const openMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(true);
  }, []);
  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (showSideRail) setMobileDrawerOpen(false);
  }, [showSideRail]);

  useEdgeDrawerSwipe(shellMainRef, {
    enabled: !showSideRail && showMobileBar && !edgeSwipeEnabled && !mobileHome.drawerOpen && !mobileHome.artifactSheetOpen,
    onOpen: openMobileDrawer,
  });

  const handleMobileNewChat = useCallback(() => {
    haptic("selection");
    onNavigate("home");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NEW_ORACLE_CHAT_EVENT));
    }
  }, [onNavigate]);

  const handleMobileOpenArchive = useCallback(() => {
    onNavigate("profile");
  }, [onNavigate]);

  const viewTransitionActive =
    typeof document !== "undefined" && document.documentElement.dataset.vtActive === "true";
  const skipDuplicateFade = viewTransitionActive;
  const pageMotionRef = useMemo(
    () => ({
      get current() {
        return skipDuplicateFade ? null : mainRef.current;
      },
      set current(_value: HTMLElement | null) {},
    }),
    [skipDuplicateFade],
  );

  usePageMotion(pageMotionRef, transitionKey, motionMode);
  const { swiping: edgeSwiping, progress: edgeProgress } = useEdgeBackSwipe(shellMainRef, {
    enabled: edgeSwipeEnabled,
    onBack: () => onEdgeBack?.(),
  });

  useEffect(() => {
    if (!onQuickAskAi) return;
    const handleQuickAsk = () => onQuickAskAi();
    window.addEventListener(QUICK_ASK_EVENT, handleQuickAsk);
    return () => window.removeEventListener(QUICK_ASK_EVENT, handleQuickAsk);
  }, [onQuickAskAi]);

  const mobileRootTitle = mobileRootTitles[page];
  const showMobileHeader = !showSideRail && showMobileBar;
  const showIosBottomBar =
    !showSideRail &&
    showMobileBar &&
    !hideBottomBar &&
    !immersiveAskActive &&
    IOS_DOCK_ROOT_PAGES.has(page);

  return (
    <div
      className={`xy-app xy-shell xy-shell-spatial xy-shell-study ${railCollapsed ? "is-rail-collapsed" : ""} ${isMidFoldRail ? "is-fold-rail" : ""} ${useOverlayRail ? "has-icon-rail" : ""} ${desktopDirection ? "xy-shell-direction" : ""} ${hideBottomBar ? "is-push-stack" : ""} ${immersiveAskActive ? "is-ask-fullscreen" : ""} ${showIosBottomBar ? "has-ios-tabbar" : ""}`.trim()}
      data-fold-form={fold.formFactor}
      data-fold-posture={fold.posture}
    >
      <LiquidGlassDefs />
      <a
        className="xy-skip-link"
        href="#xy-main"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
          mainRef.current?.scrollIntoView?.({ block: "start" });
        }}
      >
        跳到主要内容
      </a>

      {showSideRail && (
        <QuietStudySidebar
          page={page}
          collapsed={railCollapsed}
          iconRail={railInIconMode}
          overlayExpand={useOverlayRail}
          onCloseOverlay={closeRailOverlay}
          onToggleCollapse={handleRailToggle}
          onNavigate={onNavigate}
          onOpenCommandPalette={openPalette}
          theme={theme}
          paperTone={paperTone}
          onSelectAppearance={onSelectAppearance}
          onOpenTools={moreActions?.onOpenTools}
          onOpenHelp={moreActions?.onOpenHelp}
          account={account}
        />
      )}

      <div ref={shellMainRef} className="xy-shell-main">
        {!showSideRail && <div className="xy-ios-edge-top" aria-hidden="true" />}
        {showMobileHeader && (
          <MobileHeaderBar
              page={page}
              mobileRootTitle={mobileRootTitle}
              drawerOpen={mobileHome.drawerOpen}
              hasLiveChart={mobileHome.hasLiveChart}
              activeModelLabel={mobileHome.activeModelLabel}
              profileName={activeProfile?.name}
              sampleProfile={sampleProfile}
              hideSearchAction={showIosBottomBar}
              onOpenDrawer={openMobileDrawer}
              onOpenPalette={openPalette}
              onOpenArchive={handleMobileOpenArchive}
              onNewChat={handleMobileNewChat}
            />
        )}

        {!showSideRail && !showMobileBar && account ? (
          <div className="xy-sr-only">
            {isValidElement<{ tabIndex?: number }>(account)
              ? cloneElement(account, { tabIndex: -1 })
              : account}
          </div>
        ) : null}

        {desktopDirection ? (
          <div className="xy-direction-shell-header">
            <div className="xy-direction-tools-slot" />
            {header}
          </div>
        ) : (
          header
        )}

        {notice}
        <main ref={mainRef} className="xy-main" id="xy-main" data-shell-page={page} tabIndex={-1}>
          {children}
        </main>

        {footer ?? (showFooter ? <SiteFooter onNavigate={onNavigate} /> : null)}
      </div>

      {showIosBottomBar && (
        <FloatingIosTabBar
          page={page}
          onNavigate={onNavigate}
          onOpenSearch={openPalette}
        />
      )}

      <RouteTransitionVeil page={page} isDesktop={isDesktop} />

      {/* Non-tabbable compatibility aliases for legacy archived route selectors (excluded from keyboard Tab order). */}
      <ShadcnButton
        unstyled
        type="button"
        tabIndex={-1}
        className="xy-sr-only"
        aria-label="命盘"
        title="命盘存档"
        onClick={() => onNavigate("/profile?tab=charts")}
      >
        命盘
      </ShadcnButton>
      <ShadcnButton
        unstyled
        type="button"
        tabIndex={-1}
        className="xy-sr-only"
        aria-label="AI 解读"
        title="AI 智算解读"
        onClick={() => onNavigate("ai")}
      >
        AI 解读
      </ShadcnButton>

      {!showSideRail && (
        <MobileStudyDrawer
          open={mobileHome.drawerOpen}
          page={page}
          onClose={closeMobileDrawer}
          onNavigate={onNavigate}
          onOpenCommandPalette={openPalette}
          theme={theme}
          paperTone={paperTone}
          onSelectAppearance={onSelectAppearance}
          onOpenTools={moreActions?.onOpenTools}
          onOpenHelp={moreActions?.onOpenHelp}
          account={account}
        />
      )}

      {edgeSwipeEnabled && (
        <div
          className="xy-edge-back-indicator fixed pointer-events-none"
          data-active={edgeSwiping ? "true" : "false"}
          data-ready={edgeProgress >= 1 ? "true" : "false"}
          aria-hidden="true"
          style={{
            transform: `translate3d(${Math.round(edgeProgress * 18)}px, -50%, 0) scale(${(0.86 + edgeProgress * 0.14).toFixed(3)})`,
          }}
        >
          <Icon name="back" size={18} />
        </div>
      )}

      {usesBrowserCalculation() && <BrowserCalculationDownloadNotice />}
      <WebReleaseNotice />
      {moreVisited ? (
        <Suspense fallback={null}>
          <MoreSheet
            open={moreOpen}
            onClose={onCloseMore}
            onNavigate={onNavigate}
            activeAppearance={activeAppearance}
            onSelectAppearance={onSelectAppearance}
            {...moreActions}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
