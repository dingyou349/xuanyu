import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { AnimatePresence, m } from "motion/react";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen, CalendarDays, Compass, HelpCircle, MessageCircle, MessageCirclePlus, PanelLeftClose, PanelLeftOpen, ScrollText, Search, Settings, User, Users, Wrench } from "lucide-react";
import { MotionSharedPill } from "../components/motion/MotionPrimitives";
import { Icon } from "../design/icons";
import { armSharedMorphOrigin } from "../design/sharedElementMorph";
import { STUDY_PANEL_SPRING, toMotionSpring } from "../design/motion";
import { cloudAccountEnabled, communityEnabled } from "../cloudCapabilities";
import { getActiveProfile, isSampleProfile } from "../profile/profileManager";
import { prefetchCommandPalette, prefetchHelpSheet, prefetchRouteChunk, prefetchSmallTools } from "../routes/routePrefetch";
import { openUnifiedSettings } from "../settings/settingsEvents";
import { AccentColorQuickPopover } from "../settings/AccentColorPicker";
import type { ThemeId } from "../theme";
import {
  APPEARANCE_OPTIONS,
  readAppearanceMode,
  subscribeAppearanceMode,
  type PaperTone,
} from "./appearance";
import { resolveAppearanceMode, spatialModeForPage, type AppearanceMode, type SpatialMode } from "./PrecisionTopRail";
import { SidebarRecentChats } from "./SidebarRecentChats";
import "./quiet-study-sidebar.css";

const KeyboardShortcutsModal = lazy(() =>
  import("./KeyboardShortcutsModal").then(({ KeyboardShortcutsModal: Modal }) => ({
    default: Modal,
  })),
);

export const NEW_ORACLE_CHAT_EVENT = "xuanyu:new-oracle-chat";
const REOPEN_TRANSITION = toMotionSpring(STUDY_PANEL_SPRING);

interface SidebarSpace {
  id: SpatialMode;
  label: string;
  targetPage: string;
  icon: typeof MessageCircle;
}

const SIDEBAR_SPACES: readonly SidebarSpace[] = [
  { id: "home", label: "问策", targetPage: "home", icon: MessageCircle },
  { id: "chart", label: "排盘", targetPage: "techniques", icon: Compass },
  { id: "lidian", label: "历典", targetPage: "lidian", icon: CalendarDays },
  { id: "dianji", label: "典籍", targetPage: "dianji", icon: BookOpen },
  { id: "xuanshi", label: "玄学史", targetPage: "xuanshi", icon: ScrollText },
  { id: "community", label: "星社", targetPage: "community", icon: Users },
  { id: "profile", label: "档案", targetPage: "profile", icon: User },
];



export interface QuietStudySidebarProps {
  page: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: (page: string) => void;
  onOpenCommandPalette?: () => void;
  theme?: ThemeId;
  paperTone?: PaperTone;
  onSelectAppearance?: (mode: AppearanceMode) => void;
  onOpenTools?: () => void;
  onOpenHelp?: () => void;
  account?: ReactNode;
  /** Compact 68px floating Liquid Glass icon rail for foldables (600–1023px & 1024–1279px default). */
  iconRail?: boolean;
  /** When expanded from iconRail on mid-width foldables (600–1023px), float over content as an overlay drawer. */
  overlayExpand?: boolean;
  onCloseOverlay?: () => void;
}

/**
 * 桌面与折叠屏自适应悬浮侧栏：
 * - 桌面展开（248px）收纳新建问策、五大空间、近期会话与三套外观；
 * - 折叠屏中屏（600–1023px）与三折叠默认态（1024–1279px）自动折为 68px 悬浮玻璃图标轨；
 * - 展开按钮在中屏下以悬浮玻璃抽屉覆盖画布不挤压盘面，在宽屏下平滑推开至 248px。
 */
export function QuietStudySidebar({
  page,
  collapsed,
  onToggleCollapse,
  onNavigate,
  onOpenCommandPalette,
  theme = "paper",
  paperTone = "xuan",
  onSelectAppearance,
  onOpenTools,
  onOpenHelp,
  account,
  iconRail = false,
  overlayExpand = false,
  onCloseOverlay,
}: QuietStudySidebarProps) {
  const activeMode = spatialModeForPage(page);
  const [prefAppearance, setPrefAppearance] = useState<AppearanceMode>(() => readAppearanceMode());
  useEffect(() => subscribeAppearanceMode(setPrefAppearance), []);
  const activeAppearance = prefAppearance === "system" ? "system" : resolveAppearanceMode(theme, paperTone);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profileTick, setProfileTick] = useState(0);
  const showCommunity = communityEnabled();
  const showAccount = cloudAccountEnabled() && Boolean(account);
  const visibleSpaces = useMemo(
    () => (showCommunity ? SIDEBAR_SPACES : SIDEBAR_SPACES.filter((space) => space.id !== "community")),
    [showCommunity],
  );

  useEffect(() => {
    const onOpenShortcuts = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      setShortcutsOpen((prev) => !prev);
    };
    const onProfileChange = () => setProfileTick((n) => n + 1);
    window.addEventListener("xuanyu:open-shortcuts", onOpenShortcuts);
    window.addEventListener("xuanyu-profile-updated", onProfileChange);
    window.addEventListener("xuanyu:active_profile_changed", onProfileChange);
    window.addEventListener("xuanyu:profiles_changed", onProfileChange);
    window.addEventListener("storage", onProfileChange);
    return () => {
      window.removeEventListener("xuanyu:open-shortcuts", onOpenShortcuts);
      window.removeEventListener("xuanyu-profile-updated", onProfileChange);
      window.removeEventListener("xuanyu:active_profile_changed", onProfileChange);
      window.removeEventListener("xuanyu:profiles_changed", onProfileChange);
      window.removeEventListener("storage", onProfileChange);
    };
  }, []);

  const activeProfile = useMemo(() => {
    void profileTick;
    return getActiveProfile();
  }, [profileTick]);
  const sampleProfile = isSampleProfile(activeProfile);

  const overlayActive = overlayExpand && !iconRail && !collapsed;

  useEffect(() => {
    if (!overlayActive || !onCloseOverlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseOverlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlayActive, onCloseOverlay]);

  const navigateAndClose = (target: string) => {
    onNavigate(target);
    if (overlayActive) onCloseOverlay?.();
  };

  const handleNewAsk = () => {
    navigateAndClose("home");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NEW_ORACLE_CHAT_EVENT));
    }
  };

  const handleOpenPalette = () => {
    if (overlayActive) onCloseOverlay?.();
    onOpenCommandPalette?.();
  };

  const slotClass = [
    "xy-study-rail-slot",
    collapsed ? "is-collapsed" : "",
    iconRail && !collapsed ? "is-icon-rail" : "",
    overlayActive ? "is-overlay-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      {overlayActive && (
        <div
          className="xy-study-rail-scrim fixed inset-0"
          role="presentation"
          aria-hidden="true"
          onClick={onCloseOverlay}
        />
      )}
      <AnimatePresence>
        {collapsed && (
          <m.div
            key="rail-reopen"
            className="xy-study-rail-reopen-slot"
            initial={{ opacity: 0, x: -10, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -10, scale: 0.94 }}
            transition={REOPEN_TRANSITION}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              motionPreset="none"
              className="xy-study-rail-reopen xy-ios-glass-orb"
              aria-label="展开侧边栏"
              title="展开侧边栏"
              onClick={onToggleCollapse}
            >
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      <div
        className={slotClass}
        data-rail-mode={collapsed ? "collapsed" : iconRail ? "icon" : overlayActive ? "overlay" : "expanded"}
        aria-hidden={collapsed || undefined}
        inert={collapsed ? true : undefined}
      >
        <aside
          className={`xy-study-rail xy-precision-rail xy-ios-glass-panel${overlayActive ? " fixed top-2 left-2 bottom-2" : ""}`}
          aria-label="主导航侧栏"
        >
          <div className="xy-study-rail-top">
            <Button
              unstyled
              type="button"
              className="xy-study-brand"
              aria-label="返回玄语首页"
              title="玄语首页"
              onClick={() => navigateAndClose("home")}
            >
              <BrandMark />
              <span className="xy-study-brand-name">玄语</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              motionPreset="none"
              className="xy-study-collapse-btn"
              aria-label={iconRail ? "展开侧边栏" : "收起侧栏进入纯阅读"}
              title={iconRail ? "展开侧边栏" : "收起侧栏"}
              onClick={onToggleCollapse}
            >
              {iconRail ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </Button>
          </div>

          <div className="xy-study-primary-actions">
            <Button
              unstyled
              type="button"
              className="xy-study-nav-item xy-study-new-chat"
              aria-label="新对话"
              title="新对话"
              onClick={handleNewAsk}
            >
              <MessageCirclePlus className="xy-study-nav-icon" aria-hidden="true" />
              <span className="xy-study-nav-label">新对话</span>
            </Button>
            {onOpenCommandPalette && (
              <Button
                unstyled
                type="button"
                className="xy-study-nav-item"
                aria-label="搜索技法、档案或古籍"
                title="搜索技法、档案或古籍 (⌘K)"
                onMouseEnter={prefetchCommandPalette}
                onFocus={prefetchCommandPalette}
                onClick={(event) => {
                  armSharedMorphOrigin(event.currentTarget, ".xy-cmd-dialog");
                  handleOpenPalette();
                }}
              >
                <Search className="xy-study-nav-icon" aria-hidden="true" />
                <span className="xy-study-nav-label">搜索</span>
                <kbd className="xy-study-kbd">⌘K</kbd>
              </Button>
            )}
          </div>

          <nav className="xy-study-nav" aria-label="主导航">
            {visibleSpaces.map((space) => {
              const active = activeMode === space.id;
              const NavIcon = space.icon;
              return (
                <Button
                  key={space.id}
                  unstyled
                  type="button"
                  className={`xy-study-nav-item has-motion-pill${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  aria-label={space.label}
                  title={space.label}
                  onMouseEnter={() => prefetchRouteChunk(space.targetPage)}
                  onFocus={() => prefetchRouteChunk(space.targetPage)}
                  onClick={() => navigateAndClose(space.targetPage)}
                >
                  {active && (
                    <MotionSharedPill
                      layoutId="xy-study-nav-pill"
                      variant="nav"
                      className="xy-study-nav-pill-bg"
                    />
                  )}
                  <NavIcon className="xy-study-nav-icon relative z-[1]" aria-hidden="true" />
                  <span className="xy-study-nav-label relative z-[1]">{space.label}</span>
                </Button>
              );
            })}
          </nav>

          <div className="xy-study-scroll-body">
            <SidebarRecentChats onSelectChat={() => navigateAndClose("home")} />
          </div>

          <div className="xy-study-foot">
            <div className="xy-study-utils-inline" role="group" aria-label="快捷工具">
              <Button
                unstyled
                type="button"
                className="xy-study-util-btn"
                aria-label="打开设置"
                title="设置"
                onClick={() => {
                  if (overlayActive) onCloseOverlay?.();
                  openUnifiedSettings();
                }}
              >
                <Settings className="size-3.5" aria-hidden="true" />
                <span>设置</span>
              </Button>
              {onOpenTools && (
                <Button
                  unstyled
                  type="button"
                  className="xy-study-util-btn xy-study-util-secondary"
                  aria-label="实用小工具"
                  title="工具"
                  onMouseEnter={prefetchSmallTools}
                  onFocus={prefetchSmallTools}
                  onClick={() => {
                    if (overlayActive) onCloseOverlay?.();
                    onOpenTools();
                  }}
                >
                  <Wrench className="size-3.5" aria-hidden="true" />
                  <span>工具</span>
                </Button>
              )}
              {onOpenHelp && (
                <Button
                  unstyled
                  type="button"
                  className="xy-study-util-btn xy-study-util-secondary"
                  aria-label="使用说明与帮助"
                  title="帮助"
                  onMouseEnter={prefetchHelpSheet}
                  onFocus={prefetchHelpSheet}
                  onClick={() => {
                    if (overlayActive) onCloseOverlay?.();
                    onOpenHelp();
                  }}
                >
                  <HelpCircle className="size-3.5" aria-hidden="true" />
                  <span>帮助</span>
                </Button>
              )}
            </div>

            <Button
              unstyled
              type="button"
              className="xy-study-profile-card"
              aria-label="管理生辰档案"
              onClick={() => navigateAndClose("profile")}
            >
              <span className="xy-study-profile-main">
                <strong className="xy-study-profile-name">
                  {activeProfile?.name || "我的命盘"}
                  {sampleProfile ? "（示例）" : ""}
                </strong>
                <span className="xy-study-profile-meta">
                  {activeProfile?.date || "1990-01-01"}
                  {activeProfile?.cityName ? ` · ${activeProfile.cityName}` : ""}
                </span>
              </span>
              <span className="xy-study-profile-cta">
                {sampleProfile ? "填生辰" : <Icon name="chevron" size={14} />}
              </span>
            </Button>

            {onSelectAppearance && (
              <div className="xy-study-theme-row" role="group" aria-label="外观模式切换">
                <div className="inline-flex items-center gap-1.5">
                  <span className="xy-study-theme-title">外观</span>
                  <AccentColorQuickPopover compact />
                </div>
                <div className="xy-study-theme-pills">
                  {APPEARANCE_OPTIONS.map((opt) => {
                    const selected = activeAppearance === opt.mode;
                    return (
                      <Button
                        key={opt.mode}
                        unstyled
                        type="button"
                        className={`xy-study-theme-btn has-motion-pill${selected ? " is-active" : ""}`}
                        aria-label={`切换${opt.label}主题`}
                        aria-pressed={selected}
                        onClick={() => onSelectAppearance(opt.mode)}
                      >
                        {selected && (
                          <MotionSharedPill
                            layoutId="xy-study-theme-pill"
                            className="xy-study-theme-pill-bg"
                          />
                        )}
                        <span className="relative z-[1]">{opt.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {showAccount ? <div className="xy-rail-account xy-study-account">{account}</div> : null}
          </div>
        </aside>
      </div>

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
