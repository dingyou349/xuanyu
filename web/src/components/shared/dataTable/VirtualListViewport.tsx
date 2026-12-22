import { observeElementRect, useVirtualizer, type Rect } from "@tanstack/react-virtual";
import { useCallback, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from "react";

export interface VirtualListViewportHandle {
  scrollToIndex: (index: number, align?: "auto" | "start" | "center" | "end") => void;
}

export interface VirtualListViewportProps<T> {
  items: readonly T[];
  getItemKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  estimateSize: number;
  overscan?: number;
  /** Minimum item count before engaging windowed virtualization (avoids nested scroll on tiny lists). */
  virtualizeThreshold?: number;
  /** Viewport max-height when virtualized (CSS length, default "70vh"). */
  maxHeight?: string;
  /** Gap between items in px when virtualized. */
  gap?: number;
  className?: string;
  innerClassName?: string;
  role?: string;
  ariaLabel?: string;
  tabIndex?: number;
  /** Force virtualization even in test environments with 0-height layout boxes. */
  forceVirtual?: boolean;
  ref?: Ref<VirtualListViewportHandle>;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const FALLBACK_RECT: Rect = { width: 800, height: 600 };

function observeViewportRect<T extends Element>(
  instance: Parameters<typeof observeElementRect<T>>[0],
  cb: (rect: Rect) => void,
) {
  return observeElementRect(instance, (rect) => {
    cb(rect.height > 0 ? rect : FALLBACK_RECT);
  });
}

export function VirtualListViewport<T>({
  items,
  getItemKey,
  renderItem,
  estimateSize,
  overscan = 6,
  virtualizeThreshold = 48,
  maxHeight = "70dvh",
  gap = 0,
  className,
  innerClassName,
  role,
  ariaLabel,
  tabIndex,
  forceVirtual = false,
  ref,
}: VirtualListViewportProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const shouldVirtualize = forceVirtual || items.length >= virtualizeThreshold;
  const getScrollElement = useCallback(() => scrollRef.current, []);
  const estimateItemSize = useCallback(() => estimateSize, [estimateSize]);
  const resolveItemKey = useCallback((index: number) => getItemKey(items[index]!, index), [getItemKey, items]);

  const virtualizer = useVirtualizer({
    count: shouldVirtualize ? items.length : 0,
    getScrollElement,
    estimateSize: estimateItemSize,
    overscan,
    gap,
    enabled: shouldVirtualize,
    getItemKey: resolveItemKey,
    initialRect: FALLBACK_RECT,
    observeElementRect: observeViewportRect,
    useFlushSync: false,
  });

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index, align = "center") => {
        if (!shouldVirtualize) return;
        virtualizer.scrollToIndex(index, {
          align,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      },
    }),
    [shouldVirtualize, virtualizer],
  );

  if (!shouldVirtualize) {
    return (
      <div className={className} role={role} aria-label={ariaLabel} tabIndex={tabIndex}>
        {items.map((item, index) => (
          <div key={getItemKey(item, index)}>{renderItem(item, index)}</div>
        ))}
      </div>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();
  const containerStyle: CSSProperties = {
    maxHeight,
    overflowY: "auto",
    overflowAnchor: "none",
    WebkitOverflowScrolling: "touch",
  };

  return (
    <div
      ref={scrollRef}
      className={className}
      style={containerStyle}
      role={role}
      aria-label={ariaLabel}
      tabIndex={tabIndex}
      data-virtualized="true"
    >
      <div
        className={innerClassName}
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualItems.map((virtualRow) => {
          const item = items[virtualRow.index]!;
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={forceVirtual ? undefined : virtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translate3d(0, ${virtualRow.start}px, 0)`,
                contain: "layout style",
              }}
            >
              {renderItem(item, virtualRow.index)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
