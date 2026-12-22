import { Button as ShadcnButton } from "@/components/ui/button";
import React, { memo, useRef } from "react";

export interface HorizontalChipOption {
  value: string;
  label: string;
  idleClassName?: string;
  activeClassName?: string;
}

export interface XuanShiHorizontalChipRailProps {
  ariaLabel: string;
  options: readonly HorizontalChipOption[];
  value: string;
  trailingNote?: React.ReactNode;
  className?: string;
  onSelect: (value: string) => void;
  onPrefetch?: (value: string) => void;
}

const CHIP_ACTIVE_CLS =
  "is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast";

/**
 * 玄学史多行一览筛选胶囊组：
 * 全部平铺换行展示（不需横向滚动），保留原位液态浸润态、悬停预取与键盘方向键步进。
 */
export const XuanShiHorizontalChipRail: React.FC<XuanShiHorizontalChipRailProps> = memo(({
  ariaLabel,
  options,
  value,
  trailingNote,
  className = "",
  onSelect,
  onPrefetch,
}) => {
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (options.length < 2) return;
    const curIndex = options.findIndex((o) => o.value === value);
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = Math.min(options.length - 1, (curIndex < 0 ? 0 : curIndex) + 1);
    else if (event.key === "ArrowLeft") nextIndex = Math.max(0, (curIndex < 0 ? 0 : curIndex) - 1);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    if (nextIndex < 0 || nextIndex === curIndex) return;

    event.preventDefault();
    const target = options[nextIndex]!;
    onSelect(target.value);
    itemRefs.current.get(target.value)?.focus({ preventScroll: true });
  };

  return (
    <div
      className={`xuanshi-ev-rail-primary${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <ShadcnButton
            key={opt.value || "__all__"}
            ref={(node) => {
              if (node) itemRefs.current.set(opt.value, node);
              else itemRefs.current.delete(opt.value);
            }}
            variant="pill"
            size="compact"
            motionPreset="press"
            type="button"
            className={`xuanshi-ios-chip chip relative isolate shrink-0 rounded-full ${
              active ? `${opt.activeClassName ?? "chip-vermilion"} ${CHIP_ACTIVE_CLS}` : (opt.idleClassName ?? "")
            }`}
            aria-pressed={active}
            onPointerEnter={() => onPrefetch?.(opt.value)}
            onFocus={() => onPrefetch?.(opt.value)}
            onClick={() => onSelect(opt.value)}
          >
            {opt.label}
          </ShadcnButton>
        );
      })}
      {trailingNote}
    </div>
  );
});
