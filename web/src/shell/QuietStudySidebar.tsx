import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen, Compass, HelpCircle, MessageCircle, PanelLeftClose, PanelLeftOpen, Plus, Search, User, Users, Wrench } from "lucide-react";
import { Icon } from "../design/icons";
import { cloudAccountEnabled, communityEnabled } from "../cloudCapabilities";
import { getActiveProfile, isSampleProfile } from "../profile/profileManager";
import { prefetchCommandPalette, prefetchHelpSheet, prefetchRouteChunk, prefetchSmallTools } from "../routes/routePrefetch";
import type { ThemeId } from "../theme";
import type { PaperTone } from "./appearance";
import { resolveAppearanceMode, spatialModeForPage, type AppearanceMode, type SpatialMode } from "./PrecisionTopRail";
import "./quiet-study-sidebar.css";

const KeyboardShortcutsModal = lazy(() =>
  import("./KeyboardShortcutsModal").then(({ KeyboardShortcutsModal: Modal }) => ({
    default: Modal,
  })),
);

export const NEW_ORACLE_CHAT_EVENT = "xuanyu:new-oracle-chat";

interface SidebarSpace {
  id: SpatialMode;
  label: string;
  targetPage: string;
  icon: typeof MessageCircle;
}

const SIDEBAR_SPACES: readonly SidebarSpace[] = [
  { id: "home", label: "问策", targetPage: "home", icon: MessageCircle },
  { id: "chart", label: "排盘", targetPage: "techniques", icon: Compass },
  { id: "lidian", label: "历典", targetPage: "lidian", icon: BookOpen },
  { id: "community", label: "星社", targetPage: "community", icon: Users },
  { id: "profile", label: "档案", targetPage: "profile", icon: User },
];

const APPEARANCE_OPTIONS: readonly { mode: AppearanceMode; label: string }[] = [
  { mode: "xuan", label: "宣纸" },
  { mode: "snow", label: "素白" },
  { mode: "ink", label: "松墨" },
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
}

/**
 * 桌面可收起轻侧栏（组合 A · 静水书房壳层）：
 * 展开 236px 收纳新建问策、五大空间、档案入口与三套纸色切换；
 * 点击收起后平滑折至 0px 无干扰纯阅读画布（内部定宽不挤压文字）。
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
}: QuietStudySidebarProps) {
  const activeMode = spatialModeForPage(page);
  const activeAppearance = resolveAppearanceMode(theme, paperTone);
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
    window.addEventListener("storage", onProfileChange);
    return () => {
      window.removeEventListener("xuanyu:open-shortcuts", onOpenShortcuts);
      window.removeEventListener("xuanyu-profile-updated", onProfileChange);
      window.removeEventListener("storage", onProfileChange);
    };
  }, []);

  const activeProfile = useMemo(() => {
    void profileTick;
    return getActiveProfile();
  }, [profileTick]);
  const sampleProfile = isSampleProfile(activeProfile);

  const handleNewAsk = () => {
    onNavigate("home");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NEW_ORACLE_CHAT_EVENT));
    }
  };

  return (
    <>
      {collapsed && (
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          motionPreset="none"
          className="xy-study-rail-reopen fixed top-2.5 left-3 z-30"
          aria-label="展开侧边栏"
          title="展开侧边栏"
          onClick={onToggleCollapse}
        >
          <PanelLeftOpen className="size-4" aria-hidden="true" />
        </Button>
      )}

      <div
        className={`xy-study-rail-slot${collapsed ? " is-collapsed" : ""}`}
        aria-hidden={collapsed || undefined}
        inert={collapsed ? true : undefined}
      >
        <aside className="xy-study-rail xy-precision-rail" aria-label="主导航侧栏">
          <div className="xy-study-rail-top">
            <Button
              unstyled
              type="button"
              className="xy-study-brand"
              aria-label="返回玄语首页"
              onClick={() => onNavigate("home")}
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
              aria-label="收起侧栏进入纯阅读"
              title="收起侧栏进入纯阅读"
              onClick={onToggleCollapse}
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            motionPreset="none"
            className="xy-study-new-chat"
            onClick={handleNewAsk}
          >
            <span>开始一次新问策</span>
            <Plus className="size-4 text-xy-accent" aria-hidden="true" />
          </Button>

          <nav className="xy-study-nav" aria-label="主导航">
            {visibleSpaces.map((space) => {
              const active = activeMode === space.id;
              const NavIcon = space.icon;
              return (
                <Button
                  key={space.id}
                  unstyled
                  type="button"
                  className={`xy-study-nav-item${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onMouseEnter={() => prefetchRouteChunk(space.targetPage)}
                  onFocus={() => prefetchRouteChunk(space.targetPage)}
                  onClick={() => onNavigate(space.targetPage)}
                >
                  <NavIcon className="xy-study-nav-icon" aria-hidden="true" />
                  <span className="xy-study-nav-label">{space.label}</span>
                </Button>
              );
            })}
          </nav>

          <div className="xy-study-utils" role="group" aria-label="快捷工具">
            {onOpenCommandPalette && (
              <Button
                unstyled
                type="button"
                className="xy-study-util-btn"
                aria-label="搜索技法、档案或古籍"
                onMouseEnter={prefetchCommandPalette}
                onFocus={prefetchCommandPalette}
                onClick={onOpenCommandPalette}
              >
                <Search className="size-3.5" aria-hidden="true" />
                <span>快速检索</span>
              </Button>
            )}
            {onOpenTools && (
              <Button
                unstyled
                type="button"
                className="xy-study-util-btn"
                aria-label="实用小工具"
                onMouseEnter={prefetchSmallTools}
                onFocus={prefetchSmallTools}
                onClick={onOpenTools}
              >
                <Wrench className="size-3.5" aria-hidden="true" />
                <span>小工具</span>
              </Button>
            )}
            {onOpenHelp && (
              <Button
                unstyled
                type="button"
                className="xy-study-util-btn"
                aria-label="使用说明与帮助"
                onMouseEnter={prefetchHelpSheet}
                onFocus={prefetchHelpSheet}
                onClick={onOpenHelp}
              >
                <HelpCircle className="size-3.5" aria-hidden="true" />
                <span>帮助</span>
              </Button>
            )}
          </div>

          <div className="xy-study-spacer" />

          <div className="xy-study-foot">
            <Button
              unstyled
              type="button"
              className="xy-study-profile-card"
              aria-label="管理生辰档案"
              onClick={() => onNavigate("profile")}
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
              <div className="xy-study-theme-row" role="group" aria-label="外观纸色切换">
                <span className="xy-study-theme-title">纸色</span>
                <div className="xy-study-theme-pills">
                  {APPEARANCE_OPTIONS.map((opt) => {
                    const selected = activeAppearance === opt.mode;
                    return (
                      <Button
                        key={opt.mode}
                        unstyled
                        type="button"
                        className={`xy-study-theme-btn${selected ? " is-active" : ""}`}
                        aria-label={`切换${opt.label}主题`}
                        aria-pressed={selected}
                        onClick={() => onSelectAppearance(opt.mode)}
                      >
                        {opt.label}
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
