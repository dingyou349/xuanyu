import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../design/icons";
import { useSolarTerm } from "../design/useSolarTerm";
import { prefetchCommandPalette, prefetchHelpSheet, prefetchRouteChunk, prefetchSmallTools } from "../routes/routePrefetch";
import type { ThemeId } from "../theme";
import {
  readAppearanceMode,
  type AppearanceMode,
  type PaperTone,
} from "./appearance";
import { AppearanceSwatchPopover } from "./AppearanceSwatchPopover";
import "./precision-rail.css";

const KeyboardShortcutsModal = lazy(() =>
  import("./KeyboardShortcutsModal").then(({ KeyboardShortcutsModal: Modal }) => ({
    default: Modal,
  })),
);

export type { AppearanceMode };
export type SpatialMode = "home" | "chart" | "community" | "lidian" | "dianji" | "xuanshi" | "profile";

interface SpatialSegment {
  id: SpatialMode;
  label: string;
  targetPage: string;
  title: string;
}

const SPATIAL_SEGMENTS: readonly SpatialSegment[] = [
  { id: "home", label: "问策", targetPage: "home", title: "问策 · 灵枢智能体中枢 × 实时星象仪" },
  { id: "chart", label: "排盘", targetPage: "chart", title: "排盘 · 全画幅术数工作台" },
  { id: "lidian", label: "历典", targetPage: "lidian", title: "历典 · 节气通书、名人星盘与三维星图" },
  { id: "dianji", label: "典籍", targetPage: "dianji", title: "典籍 · 186 部术数古籍书房与全文检索" },
  { id: "xuanshi", label: "玄学史", targetPage: "xuanshi", title: "中国玄学史 · 历代天象、名家列传与史料图谱" },
  { id: "community", label: "星社", targetPage: "community", title: "星社 · 活盘研习社、每日共鸣墙与隐私合盘" },
  { id: "profile", label: "档案", targetPage: "profile", title: "档案 · 命盘存档与个人设置" },
];

const LIDIAN_SUBPAGE_LABELS: Record<string, string> = {
  verify: "验证",
  planetarium: "天文馆",
  astrodata: "星盘库",
};

export function spatialModeForPage(page: string): SpatialMode {
  switch (page) {
    case "home":
    case "ai":
      return "home";
    case "chart":
    case "direction":
    case "techniques":
      return "chart";
    case "community":
      return "community";
    case "lidian":
    case "astrodata":
    case "planetarium":
    case "verify":
      return "lidian";
    case "dianji":
      return "dianji";
    case "xuanshi":
      return "xuanshi";
    case "profile":
    case "history":
    case "member":
      return "profile";
    default:
      return "home";
  }
}

export function resolveAppearanceMode(theme?: ThemeId, _paperTone?: PaperTone): AppearanceMode {
  const pref = readAppearanceMode();
  if (pref === "system") return "system";
  if (theme === "paper") return "light";
  if (theme === "ink") return "dark";
  return pref;
}

export interface PrecisionTopRailProps {
  page: string;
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
 * Desktop Spatial Observatory Top Rail (48px).
 * Replaces the legacy 206px sidebar with a single horological instrument bar:
 * Left: Brand + Live Solar Term & Pentad telemetry
 * Center: 4-mode spatial segmented switcher with sliding indicator
 * Right: ⌘K 灵枢指令盘 trigger, 3-state instant theme switcher, utilities & account
 */
export function PrecisionTopRail({
  page,
  onNavigate,
  onOpenCommandPalette,
  theme = "ink",
  paperTone = "xuan",
  onSelectAppearance,
  onOpenTools,
  onOpenHelp,
  account,
}: PrecisionTopRailProps) {
  const solarTerm = useSolarTerm();
  const activeMode = spatialModeForPage(page);
  const activeAppearance = resolveAppearanceMode(theme, paperTone);
  const navPlatform =
    typeof navigator !== "undefined"
      ? ((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
          navigator.platform ||
          navigator.userAgent ||
          "")
      : "";
  const isApplePlatform = /Mac|iPhone|iPad|iPod/i.test(navPlatform);
  const commandShortcutLabel = isApplePlatform ? "⌘K" : "Ctrl K";
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const onOpenShortcuts = (event: Event) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      setShortcutsOpen((prev) => !prev);
    };
    window.addEventListener("xuanyu:open-shortcuts", onOpenShortcuts);
    return () => window.removeEventListener("xuanyu:open-shortcuts", onOpenShortcuts);
  }, []);

  const segmentsRef = useRef<HTMLElement>(null);
  const buttonRefs = useRef<Partial<Record<SpatialMode, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measureIndicator = useCallback(() => {
    const container = segmentsRef.current;
    const activeEl = buttonRefs.current[activeMode];
    if (!container || !activeEl) return;
    if (activeEl.offsetWidth > 0) {
      setIndicator({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        ready: true,
      });
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const activeRect = activeEl.getBoundingClientRect();
    if (activeRect.width <= 0) return;
    setIndicator({
      left: activeRect.left - containerRect.left - container.clientLeft,
      width: activeRect.width,
      ready: true,
    });
  }, [activeMode]);

  useLayoutEffect(() => {
    measureIndicator();
    const settleFrame = requestAnimationFrame(measureIndicator);
    const container = segmentsRef.current;
    const activeEl = buttonRefs.current[activeMode];
    if (!container || typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(settleFrame);
    }
    const observer = new ResizeObserver(measureIndicator);
    observer.observe(container);
    if (activeEl) observer.observe(activeEl);
    window.addEventListener("resize", measureIndicator);
    return () => {
      cancelAnimationFrame(settleFrame);
      observer.disconnect();
      window.removeEventListener("resize", measureIndicator);
    };
  }, [measureIndicator, activeMode, page]);

  return (
    <header className="xy-precision-rail" data-liquid-glass="rail" role="banner" aria-label="顶部空间导航">
      <div className="xy-rail-inner">
      {/* Left: Brand & Live Solar Term Telemetry */}
      <div className="xy-rail-left">
        <Button
          unstyled
          type="button"
          className="xy-rail-brand"
          aria-label="玄语首页"
          title="回到灵枢问策中枢"
          onClick={() => onNavigate("home")}
        >
          <BrandMark />
          <span className="xy-rail-wordmark">玄语</span>
        </Button>

        <span className="xy-rail-divider" aria-hidden="true" />

        <Button
          unstyled
          type="button"
          className="xy-rail-term-pill"
          aria-label={`当前节气 ${solarTerm.current.name} ${solarTerm.pentad.label}，点击打开历典`}
          title={`${solarTerm.current.name} · ${solarTerm.pentad.label}${solarTerm.pentad.name} · 第 ${solarTerm.dayInto}/${solarTerm.spanDays} 日 · ${solarTerm.current.traditionalColor}`}
          onClick={() => onNavigate("lidian")}
        >
          <span className="xy-rail-term-dot" aria-hidden="true" />
          <span className="xy-rail-term-name">{solarTerm.current.name}</span>
          <span className="xy-rail-term-sep" aria-hidden="true">·</span>
          <span className="xy-rail-term-pentad">{solarTerm.pentad.label}</span>
          <span className="xy-rail-term-day xy-telemetry-num">
            第{solarTerm.dayInto}/{solarTerm.spanDays}日
          </span>
        </Button>
      </div>

      {/* Center: 4-Mode Precision Spatial Switcher */}
      <div className="xy-rail-center">
        <nav ref={segmentsRef} className="xy-rail-segments" data-active-mode={activeMode} aria-label="主导航">
          <span
            className="xy-rail-indicator"
            aria-hidden="true"
            style={{
              opacity: indicator.ready ? 1 : 0,
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`,
            }}
          />
          {SPATIAL_SEGMENTS.map((segment) => {
            const isActive = activeMode === segment.id;
            const subLabel =
              isActive && segment.id === "lidian"
                ? LIDIAN_SUBPAGE_LABELS[page]
                : undefined;
            return (
              <Button
                key={segment.id}
                unstyled
                ref={(node: HTMLButtonElement | null) => {
                  buttonRefs.current[segment.id] = node;
                }}
                type="button"
                data-mode={segment.id}
                className={`xy-rail-segment-btn ${isActive ? "is-active" : ""}`.trim()}
                aria-current={isActive ? "page" : undefined}
                title={subLabel ? `${segment.label} · ${subLabel}` : segment.title}
                onPointerEnter={() => prefetchRouteChunk(segment.targetPage)}
                onFocus={() => prefetchRouteChunk(segment.targetPage)}
                onClick={() => onNavigate(segment.targetPage)}
              >
                <span className="xy-rail-segment-pip" aria-hidden="true" />
                <span>{segment.label}</span>
                {subLabel ? (
                  <span className="xy-rail-segment-sub">· {subLabel}</span>
                ) : null}
              </Button>
            );
          })}
        </nav>
      </div>

      {/* Right: ⌘K Trigger + 3-State Theme Switcher + Utilities & Account */}
      <div className="xy-rail-right">
        {onOpenCommandPalette && (
          <Button
            unstyled
            type="button"
            className="xy-rail-cmd-trigger"
            aria-label={`打开灵枢指令盘（${commandShortcutLabel}）`}
            aria-haspopup="dialog"
            title={`搜索技法、档案或指令（${commandShortcutLabel}）`}
            onPointerEnter={prefetchCommandPalette}
            onFocus={prefetchCommandPalette}
            onClick={onOpenCommandPalette}
          >
            <Icon name="search" size={14} />
            <span className="xy-rail-cmd-placeholder">搜索技法、档案或指令...</span>
            <span className="xy-rail-cmd-short" aria-hidden="true">灵枢</span>
            <kbd className="xy-kbd">{commandShortcutLabel}</kbd>
          </Button>
        )}

        {onSelectAppearance && (
          <AppearanceSwatchPopover
            activeAppearance={activeAppearance}
            onSelectAppearance={onSelectAppearance}
            onOpenStore={() => onNavigate("member")}
          />
        )}

        {onOpenTools && (
          <Button
            unstyled
            type="button"
            className="xy-rail-util-btn"
            aria-label="实用小工具"
            title="实用小工具"
            aria-haspopup="dialog"
            onPointerEnter={prefetchSmallTools}
            onFocus={prefetchSmallTools}
            onClick={onOpenTools}
          >
            <Icon name="compass" size={16} />
          </Button>
        )}

        {onOpenHelp && (
          <Button
            unstyled
            type="button"
            className="xy-rail-util-btn"
            aria-label="操作手册"
            title="操作手册与帮助"
            aria-haspopup="dialog"
            onPointerEnter={prefetchHelpSheet}
            onFocus={prefetchHelpSheet}
            onClick={onOpenHelp}
          >
            <Icon name="info" size={16} />
          </Button>
        )}

        {account ? <div className="xy-rail-account">{account}</div> : null}
      </div>
      </div>
      {shortcutsOpen ? (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal open onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      ) : null}
    </header>
  );
}
