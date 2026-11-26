import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/design/cn";
import { HolographicLayers } from "./holographic-surface";
import { Tabs, TabsList, TabsTrigger } from "./tabs";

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
  /** Draw the shared foil and provide stable hit areas within a holographic motion scope. */
  holographic?: boolean;
  "aria-label"?: string;
}

/** A controlled tab list for panels rendered by the caller. */
export function TabNavigation<T extends string>({ value, items, onValueChange, holographic = false, "aria-label": label }: TabNavigationProps<T>) {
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

  return <Tabs unstyled className="min-w-0" value={value} onValueChange={(next) => {
    if (typeof next === "string") onValueChange(next as T);
  }}>
    <TabsList unstyled fill className="xy-tabs" aria-label={label} onKeyDownCapture={onKeyDown}>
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
