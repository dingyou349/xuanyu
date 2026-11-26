import { Button } from "@/components/ui/button";
import { matchesTechniqueSubtab, matchingTechniqueViews, techniqueSubtabSearchLabel, type QuantifiedView, type TechniqueSubtab } from "../design/techniqueMenu";

interface SubtabEntry {
  tab: TechniqueSubtab;
  label: string;
  view?: QuantifiedView;
}

export function TechniqueCardSubtabs({ label, tabs, query, onSelect, isCurrent }: {
  label: string;
  tabs: readonly TechniqueSubtab[];
  query: string;
  onSelect: (id: string, view?: QuantifiedView) => void;
  isCurrent?: (tab: TechniqueSubtab) => boolean;
}) {
  if (!tabs.length) return null;
  const entryFor = (tab: TechniqueSubtab): SubtabEntry => ({ tab, label: techniqueSubtabSearchLabel(tab, query) });
  const matches = tabs.flatMap<SubtabEntry>(tab => {
    const views = matchingTechniqueViews(tab, query);
    if (views.length) return views.map(view => ({ tab, label: `${tab.label} · ${view.label}`, view: view.id }));
    return matchesTechniqueSubtab(tab, query) ? [entryFor(tab)] : [];
  });
  const entries = matches.length ? matches : tabs.map(entryFor);

  return (
    <div className="xy-menu-subtabs" role="group" aria-label={`${label}子技法`}>
      {entries.map(({ tab, label, view }) => (
        <Button
          key={view ? `${tab.id}/${view}` : tab.id}
          type="button"
          variant="ghost"
          size="sm"
          className="xy-menu-subtab xy-technique-card-option"
          aria-current={(!view && isCurrent?.(tab)) || undefined}
          onClick={() => onSelect(tab.id, view)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
