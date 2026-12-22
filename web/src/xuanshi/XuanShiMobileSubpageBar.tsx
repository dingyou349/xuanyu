import React, { useEffect, useRef, useState } from "react";
import { LayoutGrid, Search, Sparkles } from "lucide-react";
import { MotionSharedPill } from "../components/motion/MotionPrimitives";
import { BottomSheet } from "../components/ui/adaptive-dialog-sheets";
import { haptic } from "../mobile/mobileHaptics";
import { NAV_SECTIONS, SUBPAGES, type SubpageKey } from "./xuanshiNavConfig";

export interface XuanShiMobileSubpageBarProps {
  subpage: SubpageKey;
  readingImmersive: boolean;
  readingProgress: number;
  onSelectSubpage: (key: SubpageKey) => void;
  onOpenCompanion?: () => void;
}

/**
 * 中国玄学史移动端 / 折叠屏中屏 iOS 26 原生胶囊导航栏：
 * 左侧可横滑分馆液态胶囊条（自动居中当前分馆）+ 右侧「全部分馆网格抽屉 / 搜索 / 灵枢伴读」圆形玻璃球。
 */
export function XuanShiMobileSubpageBar({
  subpage,
  readingImmersive,
  readingProgress,
  onSelectSubpage,
  onOpenCompanion,
}: XuanShiMobileSubpageBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const strip = stripRef.current;
    const active = activeRef.current;
    if (!strip || !active) return;
    const targetLeft = active.offsetLeft - Math.max(0, (strip.clientWidth - active.offsetWidth) / 2);
    if (typeof strip.scrollTo === "function") {
      strip.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
    } else {
      strip.scrollLeft = Math.max(0, targetLeft);
    }
  }, [subpage]);

  const choose = (key: SubpageKey) => {
    haptic("selection");
    setSheetOpen(false);
    onSelectSubpage(key);
  };

  return (
    <>
      <nav
        className="xuanshi-mobile-navigation xy-xs-ios-mnav"
        data-immersive={readingImmersive ? "true" : undefined}
        aria-label="玄学史分馆导航"
      >
        <div className="xy-xs-ios-mnav-row">
          <div
            ref={stripRef}
            className="xy-xs-ios-capsule-strip"
            role="tablist"
            aria-label="玄学史分馆"
            data-testid="xuanshi-mobile-capsule-strip"
          >
            {SUBPAGES.map((item) => {
              const active = subpage === item.key;
              const ItemIcon = item.icon;
              return (
                <button
                  key={item.key}
                  ref={active ? activeRef : undefined}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-current={active ? "page" : undefined}
                  className={`xy-xs-ios-capsule-btn has-motion-pill${active ? " is-active" : ""}`}
                  onClick={() => choose(item.key)}
                >
                  {active && <MotionSharedPill layoutId="xy-xs-mobile-subpage-pill" className="xy-xs-ios-capsule-pill" />}
                  <ItemIcon className="relative z-[1] size-3.5 shrink-0" aria-hidden="true" />
                  <span className="relative z-[1]">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="xy-xs-ios-mnav-actions">
            <button
              type="button"
              className="xy-xs-ios-orb-btn"
              aria-label="展开全部玄学史分馆"
              data-testid="xuanshi-mobile-all-subpages-btn"
              onClick={() => {
                haptic("selection");
                setSheetOpen(true);
              }}
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`xy-xs-ios-orb-btn${subpage === "search" ? " is-active" : ""}`}
              aria-label="打开统一搜索"
              aria-current={subpage === "search" ? "page" : undefined}
              onClick={() => choose("search")}
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            {onOpenCompanion && (
              <button
                type="button"
                className="xy-xs-ios-orb-btn is-accent"
                aria-label="打开灵枢伴读"
                data-testid="xuanshi-mobile-companion-btn"
                onClick={() => {
                  haptic("selection");
                  onOpenCompanion();
                }}
              >
                <Sparkles className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div className="xuanshi-reading-progress" aria-hidden="true">
          <span className="xuanshi-reading-progress-fill" style={{ transform: `scaleX(${readingProgress})` }} />
        </div>
      </nav>

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="中国玄学史 · 全部分馆">
        <div className="xy-xs-all-sheet" data-testid="xuanshi-mobile-subpage-sheet">
          <section className="xy-xs-all-section">
            <div className="xy-xs-all-section-title">入口总览</div>
            <div className="xy-xs-all-grid">
              {(() => {
                const overview = SUBPAGES[0];
                const OverviewIcon = overview.icon;
                const active = subpage === overview.key;
                return (
                  <button
                    type="button"
                    className={`xy-xs-all-card xy-ios-glass-card${active ? " is-active" : ""}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => choose(overview.key)}
                  >
                    <span className="xy-xs-all-card-icon"><OverviewIcon className="size-4" aria-hidden="true" /></span>
                    <span className="xy-xs-all-card-label">{overview.label}</span>
                  </button>
                );
              })()}
            </div>
          </section>

          {NAV_SECTIONS.map(({ group, items }) => (
            <section className="xy-xs-all-section" key={group}>
              <div className="xy-xs-all-section-title">{group}</div>
              <div className="xy-xs-all-grid">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = subpage === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`xy-xs-all-card xy-ios-glass-card${active ? " is-active" : ""}`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => choose(item.key)}
                    >
                      <span className="xy-xs-all-card-icon"><Icon className="size-4" aria-hidden="true" /></span>
                      <span className="xy-xs-all-card-label">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </BottomSheet>
    </>
  );
}
