import { useCallback, useEffect, useRef, useState } from "react";
import { Compass, MessageCircle, Search, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { preferredScrollBehavior } from "../design/motion";
import { haptic } from "../mobile/mobileHaptics";
import { useMobileHomeState } from "../mobile/mobileHomeBridge";
import { spatialModeForPage, type SpatialMode } from "./PrecisionTopRail";
import "./precision-rail.css";

interface DockTabDefinition {
  id: SpatialMode;
  label: string;
  icon: typeof MessageCircle;
  page: string;
}

const LEFT_TABS: readonly DockTabDefinition[] = [
  { id: "home", label: "问策", icon: MessageCircle, page: "home" },
  { id: "chart", label: "排盘", icon: Compass, page: "chart" },
];

const RIGHT_TABS: readonly DockTabDefinition[] = [
  { id: "community", label: "星社", icon: Users, page: "community" },
  { id: "profile", label: "档案", icon: User, page: "profile" },
];

export interface FloatingInstrumentDockProps {
  page: string;
  onNavigate: (page: string) => void;
  onOpenCommandPalette?: () => void;
  onQuickAskAi?: () => void;
  /** Gracefully tucks dock out of the way on deep scroll, virtual keyboard, or active home Oracle pane. */
  tucked?: boolean;
}

/**
 * Mobile Floating Instrument Dock (<1024px).
 * Replaces the legacy 5-tab BottomTabBar with a precision floating pill:
 *   星台 | 排盘 | [灵枢 ⌘K / 问策 Orb] | 历典 | 档案
 * Tap center orb -> Command Palette (or Quick Ask); long-press -> Quick Ask.
 */
export function FloatingInstrumentDock({
  page,
  onNavigate,
  onOpenCommandPalette,
  onQuickAskAi,
  tucked = false,
}: FloatingInstrumentDockProps) {
  const activeMode = spatialModeForPage(page);
  const mobileHome = useMobileHomeState();
  const keyboardOpen =
    typeof document !== "undefined" && document.documentElement.getAttribute("data-mobile-keyboard") === "open";
  const effectiveTucked =
    page === "home" && mobileHome.pane === "oracle" ? keyboardOpen : tucked;
  const longPressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const lastPointerType = useRef<string>("");
  const [pressingOrb, setPressingOrb] = useState(false);

  const clearTimer = useCallback(() => {
    setPressingOrb(false);
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const scrollActivePageToTop = useCallback(() => {
    const behavior = preferredScrollBehavior();
    const main = document.getElementById("xy-main");
    if (main && main.scrollTop > 0) {
      if (typeof main.scrollTo === "function") main.scrollTo({ top: 0, behavior });
      else main.scrollTop = 0;
    }
    const scrollScope: ParentNode = main ?? document;
    for (const root of scrollScope.querySelectorAll<HTMLElement>("[data-scroll-top-root]")) {
      if (root.scrollTop > 0) {
        if (typeof root.scrollTo === "function") root.scrollTo({ top: 0, behavior });
        else root.scrollTop = 0;
      }
    }
    if (typeof window !== "undefined" && window.scrollY > 0) {
      window.scrollTo?.({ top: 0, behavior });
    }
  }, []);

  const renderTab = (tab: DockTabDefinition) => {
    const isActive = activeMode === tab.id;
    const TabIcon = tab.icon;
    return (
      <Button
        key={tab.id}
        type="button"
        variant="ghost"
        size="sm"
        motionPreset="none"
        data-mode={tab.id}
        aria-label={tab.label}
        aria-current={isActive ? "page" : undefined}
        className={`xy-dock-item h-[46px] min-h-[46px] min-w-[44px] px-1 ${isActive ? "is-active" : ""}`.trim()}
        onClick={() => {
          haptic("selection");
          if (isActive && page === tab.page) {
            scrollActivePageToTop();
            return;
          }
          onNavigate(tab.page);
        }}
      >
        <TabIcon className="size-[19px]" strokeWidth={isActive ? 2 : 1.7} aria-hidden="true" />
        <span className="xy-dock-label">{tab.label}</span>
        <span className="xy-dock-pip" aria-hidden="true" />
      </Button>
    );
  };

  return (
    <nav
      className="xy-instrument-dock xy-tabbar"
      aria-label="主导航"
      data-active-mode={activeMode}
      data-tucked={effectiveTucked ? "true" : "false"}
      aria-hidden={effectiveTucked ? true : undefined}
      inert={effectiveTucked ? true : undefined}
    >
      {LEFT_TABS.map(renderTab)}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        motionPreset="none"
        aria-label="灵枢指令盘与随身问策"
        aria-description="轻触打开灵枢指令盘，长按呼出随身问策"
        title="轻触指令盘 · 长按随身问策"
        aria-haspopup="dialog"
        data-pressing={pressingOrb ? "true" : "false"}
        className="xy-dock-item xy-dock-orb-btn xy-tabbar-item-center h-[46px] min-h-[46px] min-w-[44px] px-1"
        onPointerDown={(event) => {
          lastPointerType.current = event.pointerType;
          if (event.button !== 0 && event.pointerType === "mouse") return;
          longPressed.current = false;
          clearTimer();
          if (onQuickAskAi) {
            setPressingOrb(true);
            longPressTimer.current = window.setTimeout(() => {
              longPressed.current = true;
              setPressingOrb(false);
              haptic("medium");
              onQuickAskAi();
            }, 420);
          }
        }}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onPointerLeave={clearTimer}
        onContextMenu={(event) => {
          if (onQuickAskAi && lastPointerType.current !== "mouse") {
            event.preventDefault();
            return;
          }
          clearTimer();
        }}
        onClick={() => {
          clearTimer();
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          haptic("light");
          if (onOpenCommandPalette) {
            onOpenCommandPalette();
          } else if (onQuickAskAi) {
            onQuickAskAi();
          } else {
            onNavigate("ai");
          }
        }}
      >
        {pressingOrb && onQuickAskAi ? (
          <span className="xy-sr-only" role="status" aria-live="polite">
            继续按住呼出随身问策
          </span>
        ) : null}
        <span className="xy-dock-orb" aria-hidden="true">
          <Search className="size-4" strokeWidth={1.85} />
        </span>
        <span className="xy-dock-label">检索</span>
      </Button>

      {RIGHT_TABS.map(renderTab)}
    </nav>
  );
}
