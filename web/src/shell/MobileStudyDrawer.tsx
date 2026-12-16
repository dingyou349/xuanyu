import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import {
  BookOpen,
  Compass,
  HelpCircle,
  MessageCircle,
  Search,
  SlidersHorizontal,
  SquarePen,
  User,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { getChatSessions, type ChatSession } from "../aiModelService";
import { cloudAccountEnabled, communityEnabled } from "../cloudCapabilities";
import { Icon } from "../design/icons";
import { haptic } from "../mobile/mobileHaptics";
import { RESTORE_ORACLE_CHAT_EVENT, SESSIONS_UPDATED_EVENT } from "../mobile/mobileHomeBridge";
import { getActiveProfile, isSampleProfile } from "../profile/profileManager";
import { prefetchCommandPalette, prefetchHelpSheet, prefetchRouteChunk, prefetchSmallTools } from "../routes/routePrefetch";
import type { ThemeId } from "../theme";
import type { PaperTone } from "./appearance";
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
  { id: "lidian", label: "历典", targetPage: "lidian", icon: BookOpen },
  { id: "community", label: "星社", targetPage: "community", icon: Users },
  { id: "profile", label: "档案", targetPage: "profile", icon: User },
];

const APPEARANCE_OPTIONS: readonly { mode: AppearanceMode; label: string }[] = [
  { mode: "xuan", label: "宣纸" },
  { mode: "snow", label: "素白" },
  { mode: "ink", label: "松墨" },
];

export interface MobileStudyDrawerProps {
  open: boolean;
  page: string;
  onClose: () => void;
  onNavigate: (page: string) => void;
  onOpenCommandPalette?: () => void;
  onOpenMore?: () => void;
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
  onOpenMore,
  theme = "paper",
  paperTone = "xuan",
  onSelectAppearance,
  onOpenTools,
  onOpenHelp,
  account,
}: MobileStudyDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; lastX: number; lastT: number; active: boolean; locked: boolean } | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const activeMode = spatialModeForPage(page);
  const activeAppearance = resolveAppearanceMode(theme, paperTone);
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
    window.addEventListener("hashchange", onRouteChange);
    window.addEventListener("popstate", onRouteChange);
    return () => {
      window.removeEventListener("hashchange", onRouteChange);
      window.removeEventListener("popstate", onRouteChange);
    };
  }, [onClose, open]);

  // Sync top-layer <dialog> state with `open` prop (graceful jsdom fallback when showModal is absent)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDragOffsetX(0);
      setIsDragging(false);
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute("open", "");
          }
        } else {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [open]);

  const activeProfile = useMemo(() => {
    void refreshTick;
    return getActiveProfile();
  }, [refreshTick]);
  const sampleProfile = isSampleProfile(activeProfile);

  const groupedSessions = useMemo(() => {
    void refreshTick;
    if (!open) return [];
    return groupRecentConversations(getChatSessions());
  }, [open, refreshTick]);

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

  // Horizontal swipe-left to dismiss the drawer smoothly with finger tracking
  const handleTouchStart = (event: ReactTouchEvent<HTMLDialogElement>) => {
    if (event.touches.length !== 1) return;
    const t = event.touches[0];
    if (!t) return;
    dragRef.current = { startX: t.clientX, startY: t.clientY, lastX: t.clientX, lastT: performance.now(), active: true, locked: false };
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDialogElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;
    const t = event.touches[0];
    if (!t) return;
    const dx = t.clientX - drag.startX;
    const dy = Math.abs(t.clientY - drag.startY);

    if (!drag.locked) {
      if (dy > 14 && dy > Math.abs(dx)) {
        drag.active = false;
        return;
      }
      if (dx < -10 && Math.abs(dx) > dy * 1.2) {
        drag.locked = true;
        setIsDragging(true);
      } else {
        return;
      }
    }

    const clamped = Math.min(0, dx);
    drag.lastX = t.clientX;
    drag.lastT = performance.now();
    setDragOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || !drag.locked) {
      setIsDragging(false);
      setDragOffsetX(0);
      return;
    }
    const width = sheetRef.current?.offsetWidth || 300;
    const dismissed = Math.abs(dragOffsetX) > width * 0.28;
    setIsDragging(false);
    setDragOffsetX(0);
    if (dismissed) {
      haptic("light");
      onClose();
    }
  };

  const sheetWidth = sheetRef.current?.offsetWidth || 300;
  const backdropOpacity = isDragging ? Math.max(0, 1 + dragOffsetX / sheetWidth) : open ? 1 : 0;

  return (
    <dialog
      ref={dialogRef}
      id="xy-mobile-study-drawer"
      className={`xy-mobile-drawer${open ? " is-open" : ""}${isDragging ? " is-dragging" : ""}`}
      aria-label="导航与对话记录"
      style={{ ["--xy-drawer-backdrop" as string]: String(backdropOpacity) }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
          onClose();
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <aside
        ref={sheetRef}
        className="xy-mobile-drawer-sheet"
        style={isDragging ? { transform: `translate3d(${Math.round(dragOffsetX)}px, 0, 0)` } : undefined}
      >
        <div className="xy-mobile-drawer-head">
          <div className="xy-mobile-drawer-brand">
            <BrandMark />
            <span className="xy-mobile-drawer-wordmark">玄语</span>
          </div>
          <div className="xy-mobile-drawer-head-actions">
            <Button type="button" variant="ghost" size="icon" motionPreset="none" className="xy-mobile-drawer-icon-btn" aria-label="开始新问策" title="开始新问策" onClick={handleNewChat}>
              <SquarePen className="size-[18px]" aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon" motionPreset="none" className="xy-mobile-drawer-icon-btn" aria-label="关闭侧栏" onClick={onClose}>
              <X className="size-[18px]" aria-hidden="true" />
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
                <Button key={space.id} unstyled type="button" className={`xy-mobile-drawer-space-item${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => { prefetchRouteChunk(space.targetPage); closeAndRun(() => onNavigate(space.targetPage)); }}>
                  <NavIcon className="size-[18px] shrink-0" aria-hidden="true" />
                  <span>{space.label}</span>
                </Button>
              );
            })}
          </nav>

          <MobileDrawerHistory groups={groupedSessions} onSelectSession={handleRestoreConversation} />

          <div className="xy-mobile-drawer-utils" role="group" aria-label="工具与设置">
            {onOpenTools ? (
              <Button unstyled type="button" className="xy-mobile-drawer-util-item" onClick={() => { prefetchSmallTools(); closeAndRun(onOpenTools); }}>
                <Wrench className="size-4 shrink-0" aria-hidden="true" />
                <span>实用小工具</span>
              </Button>
            ) : null}
            {onOpenHelp ? (
              <Button unstyled type="button" className="xy-mobile-drawer-util-item" onClick={() => { prefetchHelpSheet(); closeAndRun(onOpenHelp); }}>
                <HelpCircle className="size-4 shrink-0" aria-hidden="true" />
                <span>使用说明</span>
              </Button>
            ) : null}
            {onOpenMore ? (
              <Button unstyled type="button" className="xy-mobile-drawer-util-item" onClick={() => closeAndRun(onOpenMore)}>
                <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />
                <span>更多与偏好</span>
              </Button>
            ) : null}
          </div>
        </div>

        <footer className="xy-mobile-drawer-foot">
          <Button unstyled type="button" className="xy-mobile-drawer-profile" aria-label="管理生辰档案" onClick={() => closeAndRun(() => onNavigate("profile"))}>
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
          </Button>

          {onSelectAppearance ? (
            <div className="xy-mobile-drawer-theme" role="group" aria-label="外观纸色切换">
              <span className="xy-mobile-drawer-theme-label">纸色</span>
              <div className="xy-mobile-drawer-theme-pills">
                {APPEARANCE_OPTIONS.map((opt) => {
                  const selected = activeAppearance === opt.mode;
                  return (
                    <Button key={opt.mode} unstyled type="button" className={`xy-mobile-drawer-theme-btn${selected ? " is-active" : ""}`} aria-label={`切换${opt.label}主题`} aria-pressed={selected} onClick={() => { haptic("selection"); onSelectAppearance(opt.mode); }}>
                      {opt.label}
                    </Button>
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
