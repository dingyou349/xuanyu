import { Fragment, useMemo, type ReactNode } from "react";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import type { FieldSelectOption } from "../shared/FieldSelect";
import type { SubgroupSheetItem } from "../technique-switcher";
import { TechniqueRailOverflow } from "./TechniqueRailOverflow";
import { TechniqueTabList } from "./TechniqueTabList";
import "./technique-rail.css";

export interface TechniqueRailItem<T extends string> extends FieldSelectOption<T> {
  group?: string;
  title?: string;
  plainGuide?: string;
}

/**
 * Threshold above which a family rail adds a flat overview popover on desktop
 * while keeping all sub-techniques directly accessible in the flat strip.
 * 7-item families (e.g. 合盘) render all 7 tabs directly in one segmented bar.
 */
export const LARGE_FAMILY_RAIL_THRESHOLD = 8;

export function useTechniqueRail(itemCount: number) {
  const compact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const placement = "top" as "top" | "right";
  return {
    placement,
    orientation: "horizontal" as "horizontal" | "vertical",
    picker: itemCount >= LARGE_FAMILY_RAIL_THRESHOLD,
    compact,
  };
}

export type TechniqueRailLayoutState = ReturnType<typeof useTechniqueRail>;

interface TechniqueRailProps<T extends string> {
  layout: TechniqueRailLayoutState | { placement: "top" | "right"; orientation: "horizontal" | "vertical"; picker: boolean; compact?: boolean };
  label: string;
  navigationLabel?: string;
  pickerLabel?: string;
  value: T;
  items: TechniqueRailItem<T>[];
  onSelect: (value: T) => void;
  onReselect?: (value: T) => void;
  testId?: string;
}

/**
 * Flat Apple HIG family sub-technique navigation bar:
 * - Desktop (<= 7 subtabs): single-row flat segmented control, zero hidden tabs.
 * - Desktop (>= 8 subtabs): all subtabs flat in a smooth scrollable strip + right flat overview popover.
 * - Mobile (<= 4 subtabs): crisp single-row segmented control.
 * - Mobile (>= 5 subtabs or picker): tactile swipeable single pill + flat iOS BottomSheet.
 */
export function TechniqueRail<T extends string>({
  layout,
  label,
  navigationLabel,
  pickerLabel = `选择${label}`,
  value,
  items,
  onSelect,
  onReselect,
  testId,
}: TechniqueRailProps<T>) {
  const detectedCompact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const compact = layout.compact ?? detectedCompact;
  const hasDesktopOverview = layout.picker || items.length >= LARGE_FAMILY_RAIL_THRESHOLD;
  const mobileSwipePill = compact && (hasDesktopOverview || items.length >= 5);

  const activeItem = useMemo(
    () => items.find((item) => item.value === value) ?? items[0],
    [items, value],
  );

  const overflowItems = useMemo<SubgroupSheetItem<T>[]>(
    () =>
      items.map((item) => ({
        value: item.value,
        label: item.label,
        group: item.group,
        plainGuide: item.plainGuide ?? item.title,
        title: item.title,
        disabled: item.disabled,
      })),
    [items],
  );

  if (items.length < 2) return null;

  return (
    <div data-technique-rail-slot={layout.placement}>
      <nav
        className={cn(
          "xy-technique-rail",
          mobileSwipePill ? "is-mobile-swipe" : hasDesktopOverview ? "is-flat-scrollable" : "is-segmented",
        )}
        aria-label={navigationLabel ?? label}
        data-testid={testId}
        data-workbench-rail={layout.placement}
        data-rail-picker={(hasDesktopOverview || mobileSwipePill) || undefined}
        data-solid-glass="frame"
      >
        {mobileSwipePill ? (
          <TechniqueRailOverflow
            compact
            swipeable
            activeLabel={activeItem?.label}
            label={label}
            pickerLabel={pickerLabel}
            value={value}
            items={overflowItems}
            onSelect={onSelect}
          />
        ) : (
          <>
            <div className="xy-technique-rail-strip">
              <TechniqueTabList
                label={label}
                value={value}
                items={items}
                fill={!hasDesktopOverview && items.length <= 7}
                onReselect={onReselect}
              />
            </div>

            {hasDesktopOverview ? (
              <TechniqueRailOverflow
                compact={false}
                label={label}
                pickerLabel={pickerLabel}
                value={value}
                items={overflowItems}
                onSelect={onSelect}
              />
            ) : null}
          </>
        )}
      </nav>
    </div>
  );
}

/** Keep the actual stage mounted while the navigation changes position. */
export function TechniqueRailLayout({
  placement,
  navigation,
  className,
  children,
}: {
  placement: TechniqueRailLayoutState["placement"];
  navigation: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const rail = <Fragment key="navigation">{navigation}</Fragment>;
  const stage = <Fragment key="stage">{children}</Fragment>;
  return (
    <div className={cn("xy-technique-rail-layout", className)} data-rail-placement={navigation ? placement : undefined}>
      {placement === "top" ? [rail, stage] : [stage, rail]}
    </div>
  );
}
