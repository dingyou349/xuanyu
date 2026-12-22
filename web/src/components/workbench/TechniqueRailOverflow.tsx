import { useRef, useState } from "react";
import { BottomSheet } from "../ui/adaptive-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { TechniqueSubgroupSheet, type SubgroupSheetItem } from "../technique-switcher";
import { Icon } from "../../design/icons";
import { haptic } from "../../mobile/mobileHaptics";

const SWIPE_LOCK_PX = 10;
const SWIPE_COMMIT_PX = 36;

export interface TechniqueRailOverflowProps<T extends string> {
  compact: boolean;
  /** Mobile Apple HIG single swipeable pill replacing truncated tab strips. */
  swipeable?: boolean;
  activeLabel?: string;
  label: string;
  pickerLabel: string;
  value: T;
  items: readonly SubgroupSheetItem<T>[];
  onSelect: (value: T) => void;
}

/**
 * Flat sub-technique browser & mobile swipeable single pill:
 * - Desktop (>= 8 subtabs): viewport-aware Base UI Popover (flat 2-column cards + plain guides)
 * - Mobile (<= 767px, swipeable): full-width Apple HIG swipeable pill + flat iOS BottomSheet
 */
export function TechniqueRailOverflow<T extends string>({
  compact,
  swipeable = false,
  activeLabel,
  label,
  pickerLabel,
  value,
  items,
  onSelect,
}: TechniqueRailOverflowProps<T>) {
  const [open, setOpen] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const suppressNextClick = useRef(false);
  const swipeState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dx: number;
    locked: boolean;
    aborted: boolean;
  } | null>(null);

  function handleSelect(next: T) {
    haptic("selection");
    setOpen(false);
    onSelect(next);
  }

  function stepItem(delta: 1 | -1) {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length < 2) return;
    const idx = enabled.findIndex((item) => item.value === value);
    const currentIndex = idx >= 0 ? idx : 0;
    const nextItem = enabled[(currentIndex + delta + enabled.length) % enabled.length];
    if (!nextItem || nextItem.value === value) return;
    haptic("selection");
    onSelect(nextItem.value);
  }

  function handlePillPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (!swipeable || event.pointerType === "mouse") return;
    swipeState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      locked: false,
      aborted: false,
    };
  }

  function handlePillPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const state = swipeState.current;
    if (!state || state.pointerId !== event.pointerId || state.aborted) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.locked) {
      if (Math.abs(dx) < SWIPE_LOCK_PX && Math.abs(dy) < SWIPE_LOCK_PX) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        state.aborted = true;
        setSwipeOffset(0);
        return;
      }
      state.locked = true;
    }
    state.dx = dx;
    setSwipeOffset(Math.max(-18, Math.min(18, Math.round(dx * 0.28))));
  }

  function finishPillSwipe(event: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const state = swipeState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    swipeState.current = null;
    setSwipeOffset(0);
    if (!cancelled && state.locked && Math.abs(state.dx) >= SWIPE_COMMIT_PX) {
      suppressNextClick.current = true;
      stepItem(state.dx < 0 ? 1 : -1);
      window.setTimeout(() => {
        suppressNextClick.current = false;
      }, 240);
    }
  }

  const triggerText = compact ? `全部 ${items.length}` : `全部 ${items.length} 项`;
  const sheetTitle = label.endsWith("子技法") ? label : `${label}`;

  if (compact) {
    return (
      <>
        {swipeable ? (
          <button
            type="button"
            className="xy-rail-swipe-pill xy-ios-glass-pill"
            aria-label={pickerLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-description="轻触展开全部子技法，左右轻扫切换相邻技法"
            data-swiping={swipeOffset !== 0 ? "true" : undefined}
            style={swipeOffset !== 0 ? { transform: `translate3d(${swipeOffset}px, 0, 0)` } : undefined}
            onPointerDown={handlePillPointerDown}
            onPointerMove={handlePillPointerMove}
            onPointerUp={(e) => finishPillSwipe(e, false)}
            onPointerCancel={(e) => finishPillSwipe(e, true)}
            onClick={() => {
              if (suppressNextClick.current) {
                suppressNextClick.current = false;
                return;
              }
              haptic("selection");
              setOpen(true);
            }}
          >
            <span className="xy-rail-swipe-copy">
              <strong className="xy-rail-swipe-label">{activeLabel ?? items[0]?.label ?? label}</strong>
              <small className="xy-rail-swipe-hint" aria-hidden="true">轻扫切技法</small>
            </span>
            <span className="xy-rail-swipe-trail">
              <span className="xy-rail-swipe-count">{triggerText}</span>
              <Icon name="down" size={12} aria-hidden="true" />
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="xy-rail-overflow-trigger"
            aria-label={pickerLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => {
              haptic("selection");
              setOpen(true);
            }}
          >
            <Icon name="grid" size={13} aria-hidden="true" />
            <span>{triggerText}</span>
            <Icon name="down" size={11} aria-hidden="true" />
          </button>
        )}

        <BottomSheet
          open={open}
          title={sheetTitle}
          onClose={() => setOpen(false)}
          className="xy-rail-sheet"
        >
          <TechniqueSubgroupSheet
            flat
            items={items}
            currentValue={value}
            twoColumn={false}
            searchable={items.length >= 10}
            searchLabel={`筛选${sheetTitle}`}
            onSelect={handleSelect}
          />
        </BottomSheet>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="xy-rail-overflow-trigger"
            aria-label={pickerLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            title={`展开查看全部 ${items.length} 个子技法`}
          >
            <Icon name="grid" size={13} aria-hidden="true" />
            <span>{triggerText}</span>
            <Icon name="down" size={11} aria-hidden="true" />
          </button>
        }
      />
      <PopoverContent
        align="end"
        side="bottom"
        sideOffset={8}
        collisionPadding={12}
        className="xy-rail-popover"
      >
        <div className="xy-rail-popover-head">
          <div className="min-w-0 flex-1">
            <h3 className="xy-rail-popover-title">{sheetTitle}</h3>
            <p className="xy-rail-popover-sub">共 {items.length} 项子技法 · 点选直达</p>
          </div>
          <button
            type="button"
            className="xy-rail-popover-close"
            aria-label="收起子技法面板"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" size={15} />
          </button>
        </div>

        <TechniqueSubgroupSheet
          flat
          items={items}
          currentValue={value}
          twoColumn
          searchable={items.length >= 10}
          searchLabel={`筛选${sheetTitle}`}
          onSelect={handleSelect}
          bodyClassName="xy-rail-popover-scroll"
        />
      </PopoverContent>
    </Popover>
  );
}
