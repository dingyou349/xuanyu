import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/design/cn";
import { HolographicLayers } from "./holographic-surface";
import { Tabs, TabsList, TabsTrigger, type TabsListShape, type TabsListVariant } from "./tabs";
import { useTabScrollFades } from "./useTabScrollFades";

export interface TabNavigationItem<T extends string> {
  value: T;
  label: ReactNode;
  id?: string;
  controlsId?: string;
  disabled?: boolean;
}

export interface TabNavigationProps<T extends string> {
  value: T;
  items: TabNavigationItem<T>[];
  onValueChange: (value: T) => void;
  /** Visual grammar: hairline line, precision segmented track, or compact inset sub-segmented track. */
  variant?: TabsListVariant;
  /** Corner geometry for segmented controls (`rounded` 10px/7px for decks/drawers, `pill` 999px for toolbars). */
  shape?: TabsListShape;
  /** Distribute horizontal tabs across available width (defaults to true). */
  fill?: boolean;
  /** Optional class on the Tabs root wrapper. */
  className?: string;
  /** Optional class on the inner TabsList element. */
  listClassName?: string;
  /** Automatically reveal the active tab horizontally when overflowing (defaults to true). */
  revealActive?: boolean;
  /** Draw the shared foil and provide stable hit areas within a holographic motion scope. */
  holographic?: boolean;
  "aria-label"?: string;
}

/** A controlled tab list for panels rendered by the caller. */
export function TabNavigation<T extends string>({
  value,
  items,
  onValueChange,
  variant = "line",
  shape = "rounded",
  fill = true,
  className,
  listClassName,
  revealActive = true,
  holographic = false,
  "aria-label": label,
}: TabNavigationProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const itemSignature = items.map((item) => `${item.value}:${item.disabled ? 1 : 0}`).join("|");
  const { fadeStart, fadeEnd } = useTabScrollFades({
    listRef,
    activeKey: value,
    itemSignature,
    revealActive,
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const enabledItems = items.filter((item) => !item.disabled);
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      .filter((button) => !button.disabled && button.getAttribute("aria-disabled") !== "true");
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0 || !buttons.length) return;
    const last = buttons.length - 1;
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? last
      : event.key === "ArrowRight" ? (index + 1) % buttons.length
        : (index + last) % buttons.length;
    const next = enabledItems[nextIndex];
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    onValueChange(next.value);
    buttons[nextIndex].focus();
  };

  return <Tabs unstyled className={cn("min-w-0", className)} value={value} onValueChange={(next) => {
    if (typeof next === "string") onValueChange(next as T);
  }}>
    <TabsList
      ref={listRef}
      unstyled
      fill={fill}
      variant={variant}
      shape={shape}
      fadeStart={fadeStart}
      fadeEnd={fadeEnd}
      className={cn("xy-tabs", listClassName)}
      aria-label={label}
      onKeyDownCapture={onKeyDown}
    >
      {items.map((item) => {
        const trigger = <TabsTrigger unstyled key={item.value} value={item.value}
          id={item.id} aria-controls={item.controlsId} disabled={item.disabled}
          className={cn(
            value === item.value && "is-active active",
            holographic && "xy-holographic-card [--xy-tab-hover:transparent]",
          )}
          onClick={() => { if (value === item.value) onValueChange(item.value); }}>
          {holographic && <HolographicLayers />}
          {item.label}
        </TabsTrigger>;
        return holographic ? <div key={item.value} role="presentation" className="xy-holographic-slot grid shrink-0">{trigger}</div> : trigger;
      })}
    </TabsList>
  </Tabs>;
}
