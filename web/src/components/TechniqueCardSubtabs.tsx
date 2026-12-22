import { useMemo, useState } from "react";
import { matchesTechniqueSubtab, matchingTechniqueViews, techniqueSubtabSearchLabel, type QuantifiedView, type TechniqueSubtab } from "../design/techniqueMenu";
import { prefetchTechniqueWorkspace } from "../routes/routePrefetch";
import "./technique-switcher/technique-switcher-shared.css";
import "./technique-switcher/technique-switcher-sheet.css";

interface SubtabEntry {
  tab: TechniqueSubtab;
  label: string;
  view?: QuantifiedView;
}

export function TechniqueCardSubtabs({ label, tabs, query, maxVisible, searching = false, onSelect, isCurrent }: {
  label: string;
  tabs: readonly TechniqueSubtab[];
  query: string;
  /** 未搜索时默认最多展示的子项数；超出部分折叠在「其余 N 项」按钮后。 */
  maxVisible?: number;
  /** 搜索父技法名时也自动展开全部子项。 */
  searching?: boolean;
  onSelect: (id: string, view?: QuantifiedView) => void;
  isCurrent: (tab: TechniqueSubtab) => boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  const entries = useMemo(() => {
    if (!tabs.length) return [];
    const entryFor = (tab: TechniqueSubtab): SubtabEntry => ({ tab, label: techniqueSubtabSearchLabel(tab, query) });
    const matches = tabs.flatMap<SubtabEntry>((tab) => {
      const views = matchingTechniqueViews(tab, query);
      if (views.length) return views.map((view) => ({ tab, label: `${tab.label} · ${view.label}`, view: view.id }));
      return matchesTechniqueSubtab(tab, query) ? [entryFor(tab)] : [];
    });
    return matches.length ? matches : tabs.map(entryFor);
  }, [query, tabs]);

  if (!entries.length) return null;

  const isSearching = searching || query.trim().length > 0;
  // 仅多出 1 项时直接展示，避免出现「其余 1 项」按钮占位与正文等宽。
  const canCollapse = Boolean(maxVisible && maxVisible > 0 && !isSearching && entries.length > maxVisible + 1);

  let visibleEntries = entries;
  if (canCollapse && !expanded && maxVisible) {
    const head = entries.slice(0, maxVisible);
    const activeOutside = entries.slice(maxVisible).find((item) => !item.view && isCurrent(item.tab));
    visibleEntries = activeOutside ? [...head.slice(0, maxVisible - 1), activeOutside] : head;
  }
  const hiddenCount = entries.length - visibleEntries.length;

  return (
    <div className="xy-ts-subtabs-dock xy-menu-subtabs" role="group" aria-label={`${label}子技法`}>
      {visibleEntries.map(({ tab, label: itemLabel, view }) => {
        const warm = () => prefetchTechniqueWorkspace(tab.kind, tab.variant ?? (tab.kind === "zeri" ? tab.id : undefined));
        return (
          <button
            key={view ? `${tab.id}/${view}` : tab.id}
            type="button"
            className="xy-ts-subtab-pill xy-menu-subtab xy-technique-card-option"
            aria-current={(!view && isCurrent(tab)) || undefined}
            title={tab.plainGuide ?? itemLabel}
            onPointerEnter={warm}
            onFocus={warm}
            onTouchStart={warm}
            onClick={() => onSelect(tab.id, view)}
          >
            {itemLabel}
          </button>
        );
      })}
      {canCollapse && (
        <button
          type="button"
          className="xy-ts-subtab-more xy-wx-subtab-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "收起" : `其余 ${hiddenCount} 项`}
        </button>
      )}
    </div>
  );
}
