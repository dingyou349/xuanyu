import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { TabsList, TabsTrigger } from "../ui/tabs";
import { cn } from "../../design/cn";
import { revealWorkbenchTab } from "./revealWorkbenchTab";

export interface TechniqueTabItem<T extends string> {
  value: T;
  label: ReactNode;
  accessibleLabel?: string;
  title?: string;
  group?: string;
  disabled?: boolean;
  /** Visually collapsed into the family overflow popover while staying in DOM order. */
  overflowHidden?: boolean;
}

interface TechniqueTabListProps<T extends string> {
  value: T;
  items: readonly TechniqueTabItem<T>[];
  label: string;
  className?: string;
  tabClassName?: string;
  activeClassName?: string;
  density?: "compact" | "default" | "comfortable";
  /** Distribute horizontal tabs across available width (default false for compact Apple pills). */
  fill?: boolean;
  /** Some calculation workspaces allow clicking the current technique again. */
  onReselect?: (value: T) => void;
  onPrepare?: (value: T, phase: "hover" | "press" | "leave") => void;
}

/** Shared workbench segmented navigation; selection, roving focus and panel IDs belong to Base UI Tabs. */
export function TechniqueTabList<T extends string>({
  value,
  items,
  label,
  className,
  tabClassName,
  activeClassName,
  density = "default",
  fill = false,
  onReselect,
  onPrepare,
}: TechniqueTabListProps<T>) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tabs = list.current;
    const active = tabs?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!tabs || !active) return;
    const vertical = tabs.dataset.orientation === "vertical";
    revealWorkbenchTab(active, tabs, vertical);
  }, [value, items.length]);

  return (
    <TabsList
      unstyled
      variant="segmented"
      shape="rounded"
      fill={fill}
      activateOnFocus
      revealActive={false}
      ref={list}
      aria-label={label}
      className={cn("xy-technique-tab-list", className)}
      data-density={density}
    >
      {items.map((item) => (
        <Fragment key={item.value}>
          <TabsTrigger
            unstyled
            value={item.value}
            disabled={item.disabled || item.overflowHidden}
            hidden={item.overflowHidden || undefined}
            aria-hidden={item.overflowHidden || undefined}
            data-rail-overflow={item.overflowHidden || undefined}
            aria-label={item.accessibleLabel}
            title={item.title}
            className={cn("xy-technique-tab", tabClassName, value === item.value && activeClassName)}
            onPointerEnter={
              onPrepare &&
              ((event) => {
                if (!item.disabled && event.pointerType === "mouse") onPrepare(item.value, "hover");
              })
            }
            onPointerLeave={onPrepare && (() => onPrepare(item.value, "leave"))}
            onPointerDown={
              onPrepare &&
              (() => {
                if (!item.disabled) onPrepare(item.value, "press");
              })
            }
            onClick={() => {
              if (value === item.value) onReselect?.(item.value);
            }}
          >
            {item.label}
          </TabsTrigger>
        </Fragment>
      ))}
    </TabsList>
  );
}
