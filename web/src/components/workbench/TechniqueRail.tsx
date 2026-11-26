import { Fragment, type ReactNode } from "react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { XQSelect, type XQSelectOption } from "../xq-ui/XQSelect";
import { TechniqueTabList } from "./TechniqueTabList";
import "./technique-rail.css";

export function useTechniqueRail(itemCount: number) {
  const compact = useMediaQuery(RESPONSIVE_QUERIES.shellCompact);
  const narrow = useMediaQuery(RESPONSIVE_QUERIES.techniqueTabs);
  const placement = compact || narrow ? "top" : "right";
  return { placement, orientation: placement === "right" ? "vertical" : "horizontal", picker: narrow && itemCount >= 7 } as const;
}

export type TechniqueRailLayoutState = ReturnType<typeof useTechniqueRail>;

interface TechniqueRailProps<T extends string> {
  layout: TechniqueRailLayoutState;
  label: string;
  navigationLabel?: string;
  pickerLabel?: string;
  value: T;
  items: XQSelectOption<T>[];
  onSelect: (value: T) => void;
  onReselect?: (value: T) => void;
  testId?: string;
}

/** Use within a controlled Tabs root. Narrow layouts keep one selectable entry point. */
export function TechniqueRail<T extends string>({ layout, label, navigationLabel, pickerLabel = `选择${label}`,
  value, items, onSelect, onReselect, testId }: TechniqueRailProps<T>) {
  if (items.length < 2) return null;
  return (
    <div data-technique-rail-slot={layout.placement}>
      <nav className="xy-technique-rail" aria-label={navigationLabel ?? label} data-testid={testId}
        data-workbench-rail={layout.placement} data-rail-picker={layout.picker || undefined} data-solid-glass="frame">
        {(layout.placement === "right" || layout.picker) && <span className="xy-technique-rail-caption" aria-hidden="true">子技法</span>}
        {layout.picker
          ? <XQSelect ariaLabel={pickerLabel} value={value} options={items} onChange={onSelect} />
          : <TechniqueTabList label={label} value={value} items={items} onReselect={onReselect} />}
      </nav>
    </div>
  );
}

/** Keep the actual stage mounted while the navigation changes position. */
export function TechniqueRailLayout({ placement, navigation, className, children }: {
  placement: TechniqueRailLayoutState["placement"];
  navigation: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const rail = <Fragment key="navigation">{navigation}</Fragment>;
  const stage = <Fragment key="stage">{children}</Fragment>;
  return <div className={cn("xy-technique-rail-layout", className)} data-rail-placement={navigation ? placement : undefined}>
    {placement === "top" ? [rail, stage] : [stage, rail]}
  </div>;
}
