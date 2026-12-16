import { useRef, type KeyboardEvent } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabScrollFades } from "@/components/ui/useTabScrollFades";
import { QUANTIFIED_VIEWS, type QuantifiedView } from "../../design/techniqueMenu";
import { haptic } from "../../mobile/mobileHaptics";

export interface QuantViewTabsProps {
  value: QuantifiedView;
  onChange: (next: QuantifiedView) => void;
  compact?: boolean;
}

/**
 * Compact Apple HIG segmented tablist for 量化盘's 4 sub-views
 * (行星中点 / 90°中点盘 / 图形星历 / 六宫框), mounted inline inside StudioCommandBar
 * on desktop (`pill`) and full-width (`rounded`) in compact viewports.
 */
export function QuantViewTabs({ value, onChange, compact = false }: QuantViewTabsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const { fadeStart, fadeEnd } = useTabScrollFades({
    listRef,
    activeKey: value,
    enabled: compact,
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = QUANTIFIED_VIEWS.map((t) => t.id);
    let nextIdx = -1;
    if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = keys.length - 1;
    if (nextIdx < 0) return;
    event.preventDefault();
    const nextKey = keys[nextIdx];
    if (nextKey !== value) {
      haptic("selection");
      onChange(nextKey);
    }
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>(".aux-quant-view-tab");
    buttons[nextIdx]?.focus();
  };

  return (
    <Tabs
      unstyled
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string" && next !== value) {
          haptic("selection");
          onChange(next as QuantifiedView);
        }
      }}
      className={compact ? "w-full min-w-0" : "min-w-0"}
    >
      <TabsList
        ref={listRef}
        unstyled
        variant="segmented"
        shape={compact ? "rounded" : "pill"}
        fill={compact}
        fadeStart={fadeStart}
        fadeEnd={fadeEnd}
        activateOnFocus
        onKeyDown={handleKeyDown}
        aria-label="量化盘视图"
        className={`aux-quant-view-tabs${compact ? " is-compact" : ""}`}
      >
        {QUANTIFIED_VIEWS.map((item) => (
          <TabsTrigger
            unstyled
            key={item.id}
            value={item.id}
            className={`aux-quant-view-tab${value === item.id ? " is-active" : ""}`}
          >
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
