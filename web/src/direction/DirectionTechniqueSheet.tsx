import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Search, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerTitle } from "../components/ui/drawer";
import { revealWorkbenchItem } from "../components/workbench/revealWorkbenchTab";
import {
  ORDERED_DIRECTION_TECHNIQUES,
  TECHNIQUE_CATEGORY_LABELS,
} from "./directionConstants";
import { renderDirectionTechniqueIcon } from "./directionIcons";

export interface DirectionTechniqueSheetProps {
  open: boolean;
  visible: boolean;
  currentTab: string;
  featuredKeys: ReadonlySet<string>;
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
  triggerRef,
  onOpenChange,
  onSelectTechnique,
  onPrepare,
}: DirectionTechniqueSheetProps) {
  const [query, setQuery] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !visible) setQuery("");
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
    [needle],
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
        </div>

        <div className="direction-drawer-legend" role="note">
          <span className="direction-tab-featured-dot" aria-hidden="true" />
          <span>圆点标记为常用推运技法</span>
        </div>

        <div ref={scrollerRef} className="drawer-body tech-categories-scroll">
          {visibleTechniques.length === 0 ? (
            <p className="direction-drawer-empty">未找到匹配的推运技法，请尝试其他关键词。</p>
          ) : (
            <div className="category-grid">
              {visibleTechniques.map((t) => (
                <ShadcnButton
                  variant="outline"
                  key={t.key}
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
              ))}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
