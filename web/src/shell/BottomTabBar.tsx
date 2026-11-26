import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useEffect, useRef } from "react";
import { Icon, type IconName } from "../design/icons";
import { PrimaryNavIndicator } from "./PrimaryNavIndicator";

interface TabDefinition {
  id: string;
  label: string;
  icon: IconName;
  page: string;
  isCenterAi?: boolean;
}

/**
 * 一级根底栏五栏：观象 / 万象 / ✦ 问策 / 历典 / 我的。
 * 中轴「问策」是全局 AI 灵枢：轻点进入 AI 主页，长按直接唤起随身问策。
 */
const TABS: TabDefinition[] = [
  { id: "home", label: "观象", icon: "home", page: "home" },
  { id: "technique", label: "万象", icon: "technique", page: "techniques" },
  { id: "ai", label: "问策", icon: "ai", page: "ai", isCenterAi: true },
  { id: "lidian", label: "历典", icon: "compass", page: "lidian" },
  { id: "profile", label: "我的", icon: "user", page: "profile" },
];

export interface BottomTabBarProps {
  active: string;
  onNavigate: (page: string) => void;
  onMore?: () => void;
  onQuickAskAi?: () => void;
}

/**
 * Mobile-only primary navigation for the root stack. Content destinations stay
 * in 我的 / 更多; push-stack pages render no root bar at all.
 */
export function BottomTabBar({ active, onNavigate, onQuickAskAi }: BottomTabBarProps) {
  const longPressTimer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const keyboard = useRef(false);

  const clearTimer = useCallback(() => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  // 底栏卸载（进入推栈页、跨过 1024px 断点、壳层重挂）时必须清掉待发定时器，
  // 否则 420ms 后仍会对已卸载的壳层调用 onQuickAskAi。
  useEffect(() => clearTimer, [clearTimer]);

  return (
    <nav className="xy-tabbar" aria-label="主导航">
      {TABS.map((tab) => {
        const isActive = active === tab.id;
        if (tab.isCenterAi) {
          return (
            <ShadcnButton
              key={tab.id}
              variant="ghost"
              type="button"
              aria-label={tab.label}
              aria-current={isActive ? "page" : undefined}
              className={`xy-tabbar-item xy-tabbar-item-center ${isActive ? "is-active" : ""}`.trim()}
              onPointerDown={(event) => {
                // 只有主键/触摸/笔起手进入长按；桌面右键与中键直接放过。
                if (event.button !== 0 && event.pointerType === "mouse") return;
                longPressed.current = false;
                clearTimer();
                if (onQuickAskAi) {
                  longPressTimer.current = window.setTimeout(() => {
                    longPressed.current = true;
                    onQuickAskAi();
                  }, 420);
                }
              }}
              onPointerUp={clearTimer}
              onPointerCancel={clearTimer}
              onPointerLeave={clearTimer}
              onContextMenu={clearTimer}
              onClick={(event) => {
                clearTimer();
                if (longPressed.current) {
                  longPressed.current = false;
                  return;
                }
                keyboard.current = event.detail === 0;
                onNavigate(tab.page);
              }}
            >
              <span className="xy-tabbar-ai-orb" aria-hidden="true">
                <Icon name={tab.icon} size={18} />
              </span>
              <span>{tab.label}</span>
              <span data-primary-nav-anchor aria-hidden="true" />
            </ShadcnButton>
          );
        }
        return (
          <ShadcnButton
            key={tab.id}
            variant="ghost"
            type="button"
            aria-label={tab.label}
            aria-current={isActive ? "page" : undefined}
            className={`xy-tabbar-item ${isActive ? "is-active" : ""}`.trim()}
            onClick={(event) => { keyboard.current = event.detail === 0; onNavigate(tab.page); }}
          >
            <Icon name={tab.icon} size={22} />
            <span>{tab.label}</span>
            <span data-primary-nav-anchor aria-hidden="true" />
          </ShadcnButton>
        );
      })}
      <PrimaryNavIndicator active={active} axis="x" keyboard={keyboard} />
    </nav>
  );
}
