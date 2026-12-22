import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  CalendarDays,
  Compass,
  HelpCircle,
  MessageCircle,
  MessageCirclePlus,
  ScrollText,
  Search,
  Settings,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { MotionSharedPill } from "../components/motion/MotionPrimitives";
import { getChatSessions, type ChatSession } from "../aiModelService";
import { cloudAccountEnabled, communityEnabled } from "../cloudCapabilities";
import { Icon } from "../design/icons";
import { REDUCED_MOTION } from "../design/motion";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { haptic } from "../mobile/mobileHaptics";
import { useMobileDrawerMotion } from "./useMobileDrawerMotion";
import {
  RESTORE_ORACLE_CHAT_EVENT,
  SESSIONS_UPDATED_EVENT,
  useMobileHomeState,
} from "../mobile/mobileHomeBridge";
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
import { NEW_ORACLE_CHAT_EVENT } from "./QuietStudySidebar";
import { groupRecentConversations, MobileDrawerHistory } from "./MobileDrawerHistory";
import "./mobile-study-drawer.css";

interface DrawerSpace {
  id: SpatialMode;
  label: string;
  targetPage: string;
  icon: typeof MessageCircle;
}

const ALL_DRAWER_SPACES: readonly DrawerSpace[] = [
  { id: "home", label: "问策", targetPage: "home", icon: MessageCircle },
  { id: "chart", label: "排盘", targetPage: "techniques", icon: Compass },
  { id: "lidian", label: "历典", targetPage: "lidian", icon: CalendarDays },
  { id: "dianji", label: "典籍", targetPage: "dianji", icon: BookOpen },
  { id: "xuanshi", label: "玄学史", targetPage: "xuanshi", icon: ScrollText },
  { id: "community", label: "星社", targetPage: "community", icon: Users },
  { id: "profile", label: "档案", targetPage: "profile", icon: User },
];



export interface MobileStudyDrawerProps {
  open: boolean;
  page: string;
  onClose: () => void;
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
 * Mobile Left Slide-Out Navigation Drawer (Claude / ChatGPT mobile paradigm):
 * Unifies Search, New Chat, Primary Spaces, Time-Grouped Conversation History,
 * Active Profile, Theme Swatches, and Account in one edge-swipeable top-layer dialog.
 */
export function MobileStudyDrawer({
  open,
  page,
  onClose,
  onNavigate,
  onOpenCommandPalette,
  theme = "paper",
  paperTone = "xuan",
  onSelectAppearance,
  onOpenTools,
  onOpenHelp,
  account,
}: MobileStudyDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const [refreshTick, setRefreshTick] = useState(0);
  const { publishedSessions } = useMobileHomeState();
  const {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handlePointerDown,
    handleClickCapture,
    shouldSuppressBackdropClick,
  } = useMobileDrawerMotion({
    open,
    reduced,
    dialogRef,
    sheetRef,
    onClose,
  });

  const activeMode = spatialModeForPage(page);
  const [prefAppearance, setPrefAppearance] = useState<AppearanceMode>(() => readAppearanceMode());
  useEffect(() => subscribeAppearanceMode(setPrefAppearance), []);
  const activeAppearance = prefAppearance === "system" ? "system" : resolveAppearanceMode(theme, paperTone);
  const showCommunity = communityEnabled();
  const showAccount = cloudAccountEnabled() && Boolean(account);

  const spaces = useMemo(
    () => (showCommunity ? ALL_DRAWER_SPACES : ALL_DRAWER_SPACES.filter((s) => s.id !== "community")),
    [showCommunity],
  );

  useEffect(() => {
    const bump = () => setRefreshTick((n) => n + 1);
    window.addEventListener("storage", bump);
    window.addEventListener("xuanyu-profile-updated", bump);
    window.addEventListener(SESSIONS_UPDATED_EVENT, bump);
    return () => {
      window.removeEventListener("storage", bump);
      window.removeEventListener("xuanyu-profile-updated", bump);
      window.removeEventListener(SESSIONS_UPDATED_EVENT, bump);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setRefreshTick((n) => n + 1);
    const onRouteChange = () => onClose();
    window.addEventListener("popstate", onRouteChange);
    return () => {
      window.removeEventListener("popstate", onRouteChange);
    };
  }, [onClose, open]);

  const activeProfile = useMemo(() => {
    void refreshTick;
    return getActiveProfile();
  }, [refreshTick]);
  const sampleProfile = isSampleProfile(activeProfile);

  const groupedSessions = useMemo(() => {
    void refreshTick;
    if (!open) return [];
    return groupRecentConversations(publishedSessions ?? getChatSessions());
  }, [open, publishedSessions, refreshTick]);

  const closeAndRun = useCallback(
    (action: () => void) => {
      haptic("selection");
      onClose();
      action();
    },
    [onClose],
  );

  const handleNewChat = useCallback(() => {
    closeAndRun(() => {
      onNavigate("home");
      window.dispatchEvent(new CustomEvent(NEW_ORACLE_CHAT_EVENT));
    });
  }, [closeAndRun, onNavigate]);

  const handleRestoreConversation = useCallback(
    (session: ChatSession) => {
      closeAndRun(() => {
        onNavigate("home");
        window.dispatchEvent(
          new CustomEvent(RESTORE_ORACLE_CHAT_EVENT, {
            detail: { sessionId: session.id },
          }),
        );
      });
    },
    [closeAndRun, onNavigate],
  );

  return (
    <dialog
      ref={dialogRef}
      id="xy-mobile-study-drawer"
      className={`xy-mobile-drawer${open ? " is-open" : ""}`}
      aria-label="导航与对话记录"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClickCapture={handleClickCapture}
      onClick={(event) => {
        if (shouldSuppressBackdropClick()) return;
        const target = event.target as Element | null;
        if (target?.closest?.('[data-slot="popover-positioner"], [data-slot="popover-content"]')) return;
        if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
          onClose();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => handleTouchEnd(false)}
      onTouchCancel={() => handleTouchEnd(true)}
      onPointerDown={handlePointerDown}
    >
      <aside
        ref={sheetRef}
        className="xy-mobile-drawer-sheet xy-ios-glass-panel"
      >
        <div className="xy-mobile-drawer-head">
          <div className="xy-mobile-drawer-brand">
            <BrandMark />
            <span className="xy-mobile-drawer-wordmark">玄语</span>
          </div>
          <div className="xy-mobile-drawer-head-actions">
            <Button unstyled type="button" className="xy-mobile-drawer-icon-btn" aria-label="开始新问策" title="开始新问策" onClick={handleNewChat}>
              <MessageCirclePlus className="size-[17px]" aria-hidden="true" />
            </Button>
            <Button unstyled type="button" className="xy-mobile-drawer-icon-btn" aria-label="关闭侧栏" onClick={onClose}>
              <X className="size-[17px]" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {onOpenCommandPalette ? (
          <div className="xy-mobile-drawer-search-wrap">
            <Button unstyled type="button" className="xy-mobile-drawer-search" aria-label="搜索对话、技法或古籍" onClick={() => { prefetchCommandPalette(); closeAndRun(onOpenCommandPalette); }}>
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <span>搜索对话、技法或古籍…</span>
            </Button>
          </div>
        ) : null}

        <div className="xy-mobile-drawer-scroll">
          <nav className="xy-mobile-drawer-spaces" aria-label="主导航">
            {spaces.map((space) => {
              const active = activeMode === space.id;
              const NavIcon = space.icon;
              return (
                <Button key={space.id} unstyled type="button" className={`xy-mobile-drawer-space-item has-motion-pill${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => { prefetchRouteChunk(space.targetPage); closeAndRun(() => onNavigate(space.targetPage)); }}>
                  {active && <MotionSharedPill layoutId="xy-mobile-drawer-space-pill" className="xy-mobile-drawer-space-pill" />}
                  <span className="xy-mobile-drawer-space-icon" aria-hidden="true">
                    <NavIcon className="size-[17px]" />
                  </span>
                  <span className="relative z-[1] flex-1 truncate">{space.label}</span>
                </Button>
              );
            })}
          </nav>

          <MobileDrawerHistory groups={groupedSessions} onSelectSession={handleRestoreConversation} />

          <div className="xy-mobile-drawer-utils" role="group" aria-label="工具与设置">
            <Button unstyled type="button" className="xy-mobile-drawer-util-item" aria-label="打开设置" onClick={() => closeAndRun(() => openUnifiedSettings())}>
              <Settings className="size-[16px] shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">设置</span>
              <Icon name="chevron" size={13} className="xy-mobile-drawer-util-chevron" />
            </Button>
            {onOpenTools ? (
              <Button unstyled type="button" className="xy-mobile-drawer-util-item" onClick={() => { prefetchSmallTools(); closeAndRun(onOpenTools); }}>
                <Wrench className="size-[16px] shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate">实用小工具</span>
                <Icon name="chevron" size={13} className="xy-mobile-drawer-util-chevron" />
              </Button>
            ) : null}
            {onOpenHelp ? (
              <Button unstyled type="button" className="xy-mobile-drawer-util-item" onClick={() => { prefetchHelpSheet(); closeAndRun(onOpenHelp); }}>
                <HelpCircle className="size-[16px] shrink-0" aria-hidden="true" />
                <span className="flex-1 truncate">使用说明</span>
                <Icon name="chevron" size={13} className="xy-mobile-drawer-util-chevron" />
              </Button>
            ) : null}
          </div>
        </div>

        <footer className="xy-mobile-drawer-foot">
          <button type="button" className="xy-mobile-drawer-profile" aria-label="管理生辰档案" onClick={() => closeAndRun(() => onNavigate("profile"))}>
            <span className="xy-mobile-drawer-profile-avatar" aria-hidden="true">
              {Array.from((activeProfile?.name || "我").trim())[0] || "我"}
            </span>
            <span className="xy-mobile-drawer-profile-main">
              <strong className="xy-mobile-drawer-profile-name">
                {activeProfile?.name || "我的命盘"}{sampleProfile ? "（示例）" : ""}
              </strong>
              <span className="xy-mobile-drawer-profile-meta">
                {activeProfile?.date || "点击完善生辰"}{activeProfile?.cityName ? ` · ${activeProfile.cityName}` : ""}
              </span>
            </span>
            <span className="xy-mobile-drawer-profile-cta">
              {sampleProfile ? "填生辰" : <Icon name="chevron" size={14} />}
            </span>
          </button>

          {onSelectAppearance ? (
            <div className="xy-mobile-drawer-theme" role="group" aria-label="外观模式切换">
              <div className="inline-flex items-center gap-2">
                <span className="xy-mobile-drawer-theme-label">外观</span>
                <AccentColorQuickPopover container={dialogRef} />
              </div>
              <div className="xy-mobile-drawer-theme-pills">
                {APPEARANCE_OPTIONS.map((opt) => {
                  const selected = activeAppearance === opt.mode;
                  return (
                    <button key={opt.mode} type="button" className={`xy-mobile-drawer-theme-btn has-motion-pill${selected ? " is-active" : ""}`} aria-label={`切换${opt.label}主题`} aria-pressed={selected} onClick={() => { haptic("selection"); onSelectAppearance(opt.mode); }}>
                      {selected && <MotionSharedPill layoutId="xy-mobile-drawer-theme-pill" className="xy-mobile-drawer-theme-pill-bg" />}
                      <span className="relative z-[1]">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {showAccount ? <div className="xy-mobile-drawer-account">{account}</div> : null}
        </footer>
      </aside>
    </dialog>
  );
}
