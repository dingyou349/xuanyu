import React, { useRef } from "react";
import { MotionSharedPill } from "../../components/motion/MotionPrimitives";

export interface DianjiTabItem<K extends string = string> {
  key: K;
  label: string;
  count?: number;
  title?: string;
}

export interface DianjiTabBarProps<K extends string = string> {
  tabs: ReadonlyArray<DianjiTabItem<K>>;
  value: K;
  onChange: (key: K) => void;
  idBase: string;
  ariaLabel: string;
  className?: string;
}

/**
 * WAI-ARIA APG Tabs bar for the 5-tab Dianji reader inspector (`实体 / 笔记 / 引用 / 书内检索 / 本书`):
 * ArrowLeft / ArrowRight / Home / End switch tabs immediately and move focus, preventing reader shortcuts
 * from hijacking arrow keys, with `99+` count badges and screen-reader count text.
 */
export function DianjiTabBar<K extends string = string>({
  tabs,
  value,
  onChange,
  idBase,
  ariaLabel,
  className = "",
}: DianjiTabBarProps<K>) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!tabs.length) return;
    const keys = tabs.map((t) => t.key);
    const at = keys.indexOf(value);
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (at + 1 + keys.length) % keys.length;
    else if (e.key === "ArrowLeft") nextIdx = (at - 1 + keys.length) % keys.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = keys.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    onChange(keys[nextIdx]);
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[nextIdx]?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`xy-dj-tabbar${className ? ` ${className}` : ""}`}
      onKeyDown={handleKeyDown}
    >
      {tabs.map((tab) => {
        const selected = value === tab.key;
        const count = typeof tab.count === "number" && tab.count > 0 ? tab.count : 0;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`${idBase}-tab-${tab.key}`}
            aria-selected={selected}
            aria-controls={selected ? `${idBase}-page-${tab.key}` : undefined}
            tabIndex={selected ? 0 : -1}
            title={tab.title || undefined}
            className={`xy-dj-tabbar-btn relative${selected ? " is-on" : ""}`}
            onClick={() => onChange(tab.key)}
          >
            {selected && <MotionSharedPill layoutId={`${idBase}-pill`} variant="tab" />}
            <span className="relative z-[1]">{tab.label}</span>
            {count > 0 && (
              <>
                <span className="xy-dj-tabbar-count xy-telemetry-num relative z-[1]" aria-hidden="true">
                  {count > 99 ? "99+" : count}
                </span>
                <span className="sr-only">，{count} 条</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}
