import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Compass, Search, Star, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerTitle } from "../components/ui/drawer";
import { revealWorkbenchItem } from "../components/workbench/revealWorkbenchTab";
import {
  ORDERED_DIRECTION_TECHNIQUES,
  TECHNIQUE_CATEGORY_LABELS,
  type TechniqueMeta,
} from "./directionConstants";
import { renderDirectionTechniqueIcon } from "./directionIcons";
import "../styles/modules/astro/astro-overlays-ios27.css";

type SheetFilterKey = "all" | "favorites" | TechniqueMeta["category"];

const SHEET_FILTER_PILLS: ReadonlyArray<{ key: SheetFilterKey; label: string }> = [
  { key: "all", label: "全部" },
  { key: "favorites", label: "收藏" },
  { key: "cycle", label: "近期行运" },
  { key: "return", label: "年度返照" },
  { key: "core", label: "人生大限" },
  { key: "classical", label: "古典精算" },
];

export interface DirectionTechniqueSheetProps {
  open: boolean;
  visible: boolean;
  currentTab: string;
  featuredKeys: ReadonlySet<string>;
  phone?: boolean;
  favorites?: readonly string[];
  onToggleFavorite?: (key: string) => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onOpenChange: (open: boolean) => void;
  onSelectTechnique: (tab: string) => void;
  onPrepare: (tab: string, phase: "hover" | "press" | "leave") => void;
}

export function DirectionTechniqueSheet({
  open,
  visible,
  currentTab,
  featuredKeys,
  phone = false,
  favorites = [],
  onToggleFavorite,
  triggerRef,
  onOpenChange,
  onSelectTechnique,
  onPrepare,
}: DirectionTechniqueSheetProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SheetFilterKey>("all");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  useEffect(() => {
    if (!open || !visible) {
      setQuery("");
      setFilter("all");
    }
  }, [open, visible]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const item = selectedRef.current;
      const scroller = scrollerRef.current;
      if (item && scroller) revealWorkbenchItem(item, scroller, true);
    });
    return () => cancelAnimationFrame(frame);
  }, [currentTab, open]);

  const needle = query.trim().toLowerCase();

  const visibleTechniques = useMemo(
    () =>
      ORDERED_DIRECTION_TECHNIQUES.filter((t) => {
        if (filter === "favorites" && !favoriteSet.has(t.key)) return false;
        if (filter !== "all" && filter !== "favorites" && t.category !== filter) return false;
        if (!needle) return true;
        const categoryLabel = TECHNIQUE_CATEGORY_LABELS[t.category];
        return (
          t.name.toLowerCase().includes(needle) ||
          (t.altName?.toLowerCase().includes(needle) ?? false) ||
          t.desc.toLowerCase().includes(needle) ||
          t.key.toLowerCase().includes(needle) ||
          categoryLabel.toLowerCase().includes(needle)
        );
      }),
    [needle, filter, favoriteSet],
  );

  const choose = (key: string) => {
    onSelectTechnique(key);
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} snapPoints={[0.56, 0.9]} showSwipeHandle>
      <DrawerContent
        className="mobile-drawer-sheet direction-techniques-drawer"
        overlayClassName="direction-techniques-overlay"
        finalFocus={() => (visible ? triggerRef.current : false)}
      >
        <div className="drawer-header">
          <DrawerTitle render={<h3 />}>
            全部星运推运技法 ({ORDERED_DIRECTION_TECHNIQUES.length})
          </DrawerTitle>
          <ShadcnButton
            variant="ghost"
            size="icon-sm"
            type="button"
            className="drawer-close"
            aria-label="关闭全部技法"
            onClick={() => onOpenChange(false)}
          >
            <X size={16} aria-hidden="true" />
          </ShadcnButton>
        </div>

        <div className="direction-drawer-search">
          <div className="direction-drawer-search-box">
            <Search size={14} className="direction-drawer-search-icon" aria-hidden="true" />
            <ShadcnInput
              type="search"
              aria-label="搜索星运技法"
              placeholder="搜索技法名称或说明…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="direction-drawer-search-input pl-8 pr-8"
            />
            {query && (
              <button
                type="button"
                className="direction-rail-search-clear"
                aria-label="清除技法搜索"
                onClick={() => setQuery("")}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="direction-drawer-filters" role="group" aria-label="按场景筛选技法">
            {SHEET_FILTER_PILLS.map((pill) => {
              const active = filter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  className={`direction-drawer-filter-pill${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => setFilter(pill.key)}
                >
                  <span>{pill.label}</span>
                  {pill.key === "favorites" && favorites.length > 0 && (
                    <small className="xy-telemetry-num">{favorites.length}</small>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="direction-drawer-legend" role="note">
          <span className="direction-tab-featured-dot" aria-hidden="true" />
          <span>点星标可将常用技法固定到顶部快捷条</span>
        </div>

        <div ref={scrollerRef} className="drawer-body tech-categories-scroll">
          {phone && !needle && filter === "all" && (
            <button
              type="button"
              className={`direction-drawer-overview-card${currentTab === "overview" ? " is-active" : ""}`}
              aria-current={currentTab === "overview" ? "page" : undefined}
              onClick={() => choose("overview")}
            >
              <span className="direction-drawer-overview-icon" aria-hidden="true">
                <Compass size={18} />
              </span>
              <span className="direction-drawer-overview-copy">
                <strong>此刻运势总览</strong>
                <small>当下法达星限 · 年度小限 · 今日精准行运一站总览</small>
              </span>
            </button>
          )}

          {visibleTechniques.length === 0 ? (
            <p className="direction-drawer-empty">
              {filter === "favorites"
                ? "暂未收藏推运技法，点按技法卡片右侧星标即可固定。"
                : "未找到匹配的推运技法，请尝试其他关键词。"}
            </p>
          ) : (
            <div className="category-grid">
              {visibleTechniques.map((t) => {
                const pinned = favoriteSet.has(t.key);
                return (
                  <div
                    key={t.key}
                    className={`tech-grid-card-wrap${currentTab === t.key ? " is-active" : ""}`}
                  >
                    <ShadcnButton
                      variant="outline"
                      ref={currentTab === t.key ? selectedRef : undefined}
                      type="button"
                      className={`tech-grid-card h-auto justify-start text-left whitespace-normal ${currentTab === t.key ? "active" : ""}`}
                      aria-current={currentTab === t.key ? "page" : undefined}
                      onPointerEnter={(event) => {
                        if (event.pointerType === "mouse") onPrepare(t.key, "hover");
                      }}
                      onPointerLeave={() => onPrepare(t.key, "leave")}
                      onPointerDown={() => onPrepare(t.key, "press")}
                      onClick={() => choose(t.key)}
                    >
                      <span className="tech-card-icon" aria-hidden="true">
                        {renderDirectionTechniqueIcon(t.key, 18)}
                      </span>
                      <div className="tech-card-info">
                        <strong>
                          {featuredKeys.has(t.key) && (
                            <span className="direction-tab-featured-dot" aria-hidden="true" />
                          )}
                          {t.name}
                        </strong>
                        <small>{t.desc}</small>
                      </div>
                    </ShadcnButton>
                    {onToggleFavorite && (
                      <button
                        type="button"
                        className={`tech-card-star-btn${pinned ? " is-pinned" : ""}`}
                        aria-label={pinned ? `取消收藏${t.name}` : `收藏${t.name}`}
                        aria-pressed={pinned}
                        onClick={() => onToggleFavorite(t.key)}
                      >
                        <Star size={15} fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
