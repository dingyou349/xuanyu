import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useRef, useState } from "react";
import { renderMotionBodyPortal } from "../components/motion/MotionPrimitives";
import { useInterruptiblePresence } from "../components/motion/useInterruptiblePresence";
import { Icon } from "../design/icons";
import { REDUCED_MOTION } from "../design/motion";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { haptic } from "../mobile/mobileHaptics";
import {
  originPageLabel,
  PRIMARY_SECTION_NAV,
  useRecentTechniques,
  type OriginRootPage,
  type RecentTechniqueEntry,
} from "../routes/workbenchNavigationHistory";

const LONG_PRESS_MS = 380;
const MOVE_CANCEL_PX = 10;
const MAX_VISIBLE_RECENT = 6;

export interface MobileBackButtonProps {
  label: string;
  originPage?: OriginRootPage;
  inSubstep?: boolean;
  currentTechniqueKey?: string;
  onBack: () => void;
  onNavigateSection?: (page: string) => void;
  onJumpRecentTechnique?: (entry: RecentTechniqueEntry) => void;
}

/**
 * 手机端顶栏返回按钮：
 * - 单击：立即退回来源主板块（或先退回当前技法的盘面子步骤），零延迟；
 * - 长按（380ms）或右键：呼出类 iOS 导航历史浮层，一步直达五大主板块或最近浏览过的任意技法。
 */
export function MobileBackButton({
  label,
  originPage = "techniques",
  inSubstep = false,
  currentTechniqueKey,
  onBack,
  onNavigateSection,
  onJumpRecentTechnique,
}: MobileBackButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted: menuMounted, active: menuActive, onExitSettled } = useInterruptiblePresence(menuOpen, {
    reduced,
    fallbackMs: 240,
  });
  const [pressing, setPressing] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const recentTrail = useRecentTechniques();

  const canOpenMenu = Boolean(onNavigateSection || onJumpRecentTechnique);
  const recentItems = onJumpRecentTechnique
    ? recentTrail.filter((item) => item.key !== currentTechniqueKey).slice(0, MAX_VISIBLE_RECENT)
    : [];

  const clearLongPress = useCallback(() => {
    setPressing(false);
    startPosRef.current = null;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => buttonRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, closeMenu]);

  const openMenu = useCallback(() => {
    if (!canOpenMenu) return;
    haptic("medium");
    setMenuOpen(true);
  }, [canOpenMenu]);

  const handleSelectSection = (targetPage: OriginRootPage) => {
    haptic("selection");
    closeMenu(false);
    if (targetPage === originPage && !inSubstep) {
      onBack();
      return;
    }
    onNavigateSection?.(targetPage);
  };

  const handleSelectRecent = (entry: RecentTechniqueEntry) => {
    haptic("selection");
    closeMenu(false);
    onJumpRecentTechnique?.(entry);
  };

  const originText = originPageLabel(originPage);

  return (
    <>
      <ShadcnButton
        ref={buttonRef}
        unstyled
        type="button"
        className={`xy-mobile-topbar-back xy-ios-glass-orb${pressing ? " is-holding" : ""}${menuOpen ? " is-menu-open" : ""}`}
        aria-label={label}
        aria-haspopup={canOpenMenu ? "menu" : undefined}
        aria-expanded={canOpenMenu ? menuOpen : undefined}
        title={canOpenMenu ? `${label}（长按可选主板块与最近技法）` : label}
        onPointerDown={(event) => {
          if (!canOpenMenu) return;
          if (event.pointerType === "mouse" && event.button !== 0) return;
          suppressClickRef.current = false;
          setPressing(true);
          startPosRef.current = { x: event.clientX, y: event.clientY };
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            setPressing(false);
            suppressClickRef.current = true;
            openMenu();
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(event) => {
          const start = startPosRef.current;
          if (!start) return;
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_CANCEL_PX) {
            clearLongPress();
          }
        }}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerLeave={clearLongPress}
        onContextMenu={(event) => {
          if (!canOpenMenu) return;
          event.preventDefault();
          clearLongPress();
          suppressClickRef.current = true;
          openMenu();
        }}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          haptic("light");
          onBack();
        }}
      >
        <Icon name="arrowLeft" size={19} />
      </ShadcnButton>

      {renderMotionBodyPortal(
        menuMounted ? (
          <div className="xy-back-menu-layer" data-state={menuActive ? "open" : "closing"}>
            <div
              className="xy-back-menu-backdrop"
              aria-hidden="true"
              onClick={() => closeMenu(false)}
            />
            <div
              className="xy-back-menu-popover"
              role="menu"
              aria-label="快速返回与最近浏览"
              aria-hidden={!menuActive || undefined}
              onTransitionEnd={(event) => {
                if (!menuActive && event.target === event.currentTarget) onExitSettled();
              }}
            >
              <div className="xy-back-menu-head">
                <span className="xy-back-menu-title">快速返回</span>
                <span className="xy-back-menu-origin">来源 · {originText}</span>
              </div>

              {onNavigateSection ? (
                <div className="xy-back-menu-sections" role="group" aria-label="主板块直达">
                  {PRIMARY_SECTION_NAV.map((item) => {
                    const isOrigin = item.page === originPage;
                    return (
                      <button
                        key={item.page}
                        type="button"
                        role="menuitem"
                        className={`xy-back-menu-section-btn${isOrigin ? " is-origin" : ""}`}
                        onClick={() => handleSelectSection(item.page)}
                      >
                        <Icon name={item.icon} size={15} aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {recentItems.length > 0 ? (
                <div className="xy-back-menu-recent">
                  <div className="xy-back-menu-subtitle">最近浏览技法</div>
                  <div className="xy-back-menu-list">
                    {recentItems.map((entry) => (
                      <button
                        key={entry.key}
                        type="button"
                        role="menuitem"
                        className="xy-back-menu-item"
                        onClick={() => handleSelectRecent(entry)}
                      >
                        <Icon name="technique" size={14} aria-hidden="true" />
                        <span className="xy-back-menu-item-label">{entry.label}</span>
                        <Icon name="arrowRight" size={13} aria-hidden="true" className="xy-back-menu-item-arrow" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null,
      )}
    </>
  );
}
