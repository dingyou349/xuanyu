import "@/styles/modules/direction/direction-rail.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LayoutGrid, Search, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { TabsList, TabsTrigger } from "../components/ui/tabs";
import { cn } from "../design/cn";
import { revealWorkbenchTab } from "../components/workbench/revealWorkbenchTab";
import {
  ORDERED_DIRECTION_TECHNIQUES,
  TECHNIQUE_CATEGORY_LABELS,
  type TechniqueMeta,
} from "./directionConstants";
import { renderDirectionTechniqueIcon } from "./directionIcons";

export interface DirectionDesktopRailProps {
  currentTab: string;
  featuredKeys: ReadonlySet<string>;
  toolsSlot?: ReactNode;
  drawerOpen: boolean;
  collapsed?: boolean;
  onOpenDrawer: () => void;
  onPrepare: (tab: string, phase: "hover" | "press" | "leave") => void;
}

function matchesQuery(tech: TechniqueMeta, needle: string): boolean {
  if (!needle) return true;
  const categoryLabel = TECHNIQUE_CATEGORY_LABELS[tech.category];
  return (
    tech.name.toLowerCase().includes(needle) ||
    (tech.altName?.toLowerCase().includes(needle) ?? false) ||
    tech.desc.toLowerCase().includes(needle) ||
    tech.key.toLowerCase().includes(needle) ||
    categoryLabel.toLowerCase().includes(needle)
  );
}

export function DirectionDesktopRail({
  currentTab,
  featuredKeys,
  toolsSlot,
  drawerOpen,
  collapsed = false,
  onOpenDrawer,
  onPrepare,
}: DirectionDesktopRailProps) {
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (collapsed) return;
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (list && active) revealWorkbenchTab(active, list, true);
  }, [currentTab, query, collapsed]);

  const needle = query.trim().toLowerCase();

  const visibleTechniques = useMemo(
    () => ORDERED_DIRECTION_TECHNIQUES.filter((tech) => matchesQuery(tech, needle)),
    [needle],
  );

  return (
    <aside
      className="desktop-direction-tabs-sidebar xy-ios-glass-panel"
      aria-label="星运技法导航"
      data-collapsed={collapsed ? "true" : undefined}
      aria-hidden={collapsed || undefined}
      inert={collapsed || undefined}
    >
      {toolsSlot}
      <div className="direction-rail-header">
        <div className="direction-rail-search">
          <Search size={13} className="direction-rail-search-icon" aria-hidden="true" />
          <ShadcnInput
            type="search"
            aria-label="筛选星运技法"
            placeholder="搜索技法…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="direction-rail-search-input h-8 pl-7 pr-7 text-[12.5px]"
          />
          {query && (
            <button
              type="button"
              className="direction-rail-search-clear"
              aria-label="清除星运技法筛选"
              onClick={() => setQuery("")}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <TabsList
        fill
        activateOnFocus
        ref={listRef}
        aria-label="推运技法列表"
        className="xy-technique-tab-list tabs-list-vertical direction-rail-flat-list flex w-full justify-start items-stretch border-0"
        data-density="compact"
      >
        {visibleTechniques.length === 0 ? (
          <p className="direction-rail-empty">未找到匹配的推运技法，请更换关键词。</p>
        ) : (
          visibleTechniques.map((t) => (
            <TabsTrigger
              key={t.key}
              value={t.key}
              title={t.desc}
              className={cn(
                "xy-technique-tab sidebar-tab-item w-full justify-start",
                currentTab === t.key && "active",
              )}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onPrepare(t.key, "hover");
              }}
              onPointerLeave={() => onPrepare(t.key, "leave")}
              onPointerDown={() => onPrepare(t.key, "press")}
            >
              <span className="direction-rail-tab-icon" aria-hidden="true">
                {renderDirectionTechniqueIcon(t.key, 14)}
              </span>
              <span className="tab-name">{t.name}</span>
              {featuredKeys.has(t.key) && (
                <span className="direction-tab-featured-dot" aria-hidden="true" />
              )}
            </TabsTrigger>
          ))
        )}
      </TabsList>

      <div className="direction-rail-footer">
        <div
          className="direction-rail-legend"
          role="note"
          title="圆点标记为常用推运技法"
        >
          <span className="direction-tab-featured-dot" aria-hidden="true" />
          <span>常用</span>
        </div>
        <ShadcnButton
          variant="ghost"
          size="compact"
          type="button"
          className="direction-rail-more"
          aria-label="更多星运技法"
          title="查看全部 33 项技法说明总览"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          onClick={onOpenDrawer}
        >
          <LayoutGrid size={13} aria-hidden="true" />
          <span>总览</span>
        </ShadcnButton>
      </div>
    </aside>
  );
}
