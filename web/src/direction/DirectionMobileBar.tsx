import { useMemo, useRef, useState, type RefObject } from "react";
import { CalendarClock, Compass, LayoutGrid, MoreHorizontal, Sparkles } from "lucide-react";
import { Icon } from "@/design/icons";
import { Button as ShadcnButton } from "@/components/ui/button";
import { haptic } from "../mobile/mobileHaptics";
import { TechniqueTabList } from "../components/workbench/TechniqueTabList";
import { DIRECTION_TECHNIQUES, ORDERED_DIRECTION_TECHNIQUES } from "./directionConstants";
import { renderDirectionTechniqueIcon } from "./directionIcons";

export interface DirectionMobileBarProps {
  currentTab: string;
  currentTechniqueName?: string;
  compactTechniqueRail: boolean;
  techniquePickerOnly: boolean;
  autoLoading?: boolean;
  hasChart?: boolean;
  favorites?: readonly string[];
  techniqueDrawerOpen: boolean;
  techniqueDrawerTrigger: RefObject<HTMLButtonElement | null>;
  onSelectTechnique: (tab: string) => void;
  onPrepare: (tab: string, phase: "hover" | "press" | "leave") => void;
  onOpenTechniqueDrawer: () => void;
  onOpenDisplay: () => void;
  onOpenRadixEditor: () => void;
  onOpenToolsDrawer: () => void;
  onAskAi?: () => void;
}

const SWIPE_LOCK_PX = 10;
const SWIPE_COMMIT_PX = 36;

export function DirectionMobileBar({
  currentTab,
  currentTechniqueName,
  compactTechniqueRail,
  techniquePickerOnly,
  autoLoading = false,
  hasChart = false,
  favorites = [],
  techniqueDrawerOpen,
  techniqueDrawerTrigger,
  onSelectTechnique,
  onPrepare,
  onOpenTechniqueDrawer,
  onOpenRadixEditor,
  onOpenToolsDrawer,
  onAskAi,
}: DirectionMobileBarProps) {
  const swipeState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dx: number;
    locked: boolean;
    aborted: boolean;
  } | null>(null);
  const suppressNextClick = useRef(false);
  const [swipeOffset, setSwipeOffset] = useState(0);

  const quickRibbonItems = useMemo(() => {
    const byKey = new Map(DIRECTION_TECHNIQUES.map((t) => [t.key, t]));
    const keys: string[] = [];
    if (currentTab !== "overview" && byKey.has(currentTab) && !favorites.includes(currentTab)) {
      keys.push(currentTab);
    }
    for (const fav of favorites) {
      if (byKey.has(fav) && !keys.includes(fav)) keys.push(fav);
    }
    return keys
      .slice(0, 8)
      .map((key) => byKey.get(key))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [currentTab, favorites]);

  const stepTechnique = (delta: 1 | -1) => {
    const idx = ORDERED_DIRECTION_TECHNIQUES.findIndex((t) => t.key === currentTab);
    const currentIndex = idx >= 0 ? idx : 0;
    const nextIndex =
      (currentIndex + delta + ORDERED_DIRECTION_TECHNIQUES.length) %
      ORDERED_DIRECTION_TECHNIQUES.length;
    const nextTech = ORDERED_DIRECTION_TECHNIQUES[nextIndex];
    if (!nextTech) return;
    haptic("selection");
    onSelectTechnique(nextTech.key);
  };

  const handlePillPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!techniquePickerOnly || event.pointerType === "mouse") return;
    swipeState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      locked: false,
      aborted: false,
    };
    const idx = ORDERED_DIRECTION_TECHNIQUES.findIndex((t) => t.key === currentTab);
    if (idx >= 0) {
      const next = ORDERED_DIRECTION_TECHNIQUES[(idx + 1) % ORDERED_DIRECTION_TECHNIQUES.length];
      if (next) onPrepare(next.key, "hover");
    }
  };

  const handlePillPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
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
  };

  const finishPillSwipe = (event: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const state = swipeState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    swipeState.current = null;
    setSwipeOffset(0);
    if (!cancelled && state.locked && Math.abs(state.dx) >= SWIPE_COMMIT_PX) {
      suppressNextClick.current = true;
      stepTechnique(state.dx < 0 ? 1 : -1);
      window.setTimeout(() => {
        suppressNextClick.current = false;
      }, 240);
    }
  };

  const displayName = currentTab === "overview" ? "此刻运势" : currentTechniqueName;

  return (
    <div className="mobile-direction-ribbon-wrap" data-phone-bar={techniquePickerOnly ? "true" : undefined}>
      <div className="mobile-direction-ribbon-bar" data-phone-bar={techniquePickerOnly ? "true" : undefined}>
        {compactTechniqueRail && !techniquePickerOnly && (
          <TechniqueTabList
            value={currentTab}
            label="推运技法列表"
            className="mobile-ribbon-scroll"
            tabClassName="ribbon-tab-chip"
            activeClassName="active"
            onPrepare={onPrepare}
            density="compact"
            items={ORDERED_DIRECTION_TECHNIQUES.map((t) => ({
              value: t.key,
              label: <span className="chip-name">{t.name}</span>,
              title: t.desc,
            }))}
          />
        )}
        <ShadcnButton
          variant={techniquePickerOnly ? "glass-pill" : "outline"}
          size="compact"
          ref={techniqueDrawerTrigger}
          type="button"
          className={`all-techniques-btn${techniquePickerOnly ? " rounded-full border-0" : ""}`}
          data-picker-only={techniquePickerOnly ? "" : undefined}
          data-swiping={swipeOffset !== 0 ? "true" : undefined}
          aria-haspopup="dialog"
          aria-expanded={techniqueDrawerOpen}
          aria-description={techniquePickerOnly ? "轻触展开全部技法，左右轻扫切换相邻技法" : undefined}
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
            onOpenTechniqueDrawer();
          }}
          title={`展开全部${ORDERED_DIRECTION_TECHNIQUES.length}项推运技法`}
        >
          {techniquePickerOnly ? (
            <>
              <span className="direction-current-technique-icon" aria-hidden="true">
                {currentTab === "overview" ? (
                  <Compass size={16} aria-hidden="true" />
                ) : (
                  renderDirectionTechniqueIcon(currentTab, 16)
                )}
              </span>
              <span className="direction-current-technique">
                <span className="xy-sr-only">推运技法 </span>
                <strong>{displayName}</strong>
                <small aria-hidden="true">33 项</small>
              </span>
              <Icon name="down" size={14} />
            </>
          ) : (
            <>全部技法 ({ORDERED_DIRECTION_TECHNIQUES.length}) ▾</>
          )}
        </ShadcnButton>
        {techniquePickerOnly ? (
          <>
            {onAskAi && (
              <ShadcnButton
                variant="glass-orb"
                size="icon"
                type="button"
                className="direction-mobile-icon-btn direction-mobile-ai-btn rounded-full border-0"
                aria-label="在灵枢中追问当前运限"
                title="问 AI 解读当前运限"
                disabled={!hasChart || autoLoading}
                onClick={() => {
                  haptic("selection");
                  onAskAi();
                }}
              >
                <Sparkles size={16} aria-hidden="true" />
              </ShadcnButton>
            )}
            <ShadcnButton
              variant="glass-orb"
              size="icon"
              type="button"
              className="direction-mobile-icon-btn rounded-full border-0"
              aria-label="查看或编辑本命基准"
              title="查看或编辑本命基准"
              disabled={autoLoading}
              onClick={() => {
                haptic("selection");
                onOpenRadixEditor();
              }}
            >
              <CalendarClock size={16} aria-hidden="true" />
            </ShadcnButton>
            <ShadcnButton
              variant="glass-orb"
              size="icon"
              type="button"
              className="direction-mobile-icon-btn rounded-full border-0"
              aria-label="星运工具（移动）"
              title="星运工具与盘面显示"
              onClick={() => {
                haptic("selection");
                onOpenToolsDrawer();
              }}
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </ShadcnButton>
          </>
        ) : (
          <ShadcnButton
            variant="outline"
            size="compact"
            type="button"
            className="direction-tools-trigger"
            aria-label="星运工具（移动）"
            onClick={onOpenToolsDrawer}
          >
            <MoreHorizontal size={15} aria-hidden="true" />
            <span>工具</span>
          </ShadcnButton>
        )}
      </div>

      {techniquePickerOnly && (
        <div className="direction-mobile-quick-strip" role="group" aria-label="快捷推运切换">
          <button
            type="button"
            className={`direction-mobile-quick-pill${currentTab === "overview" ? " is-active" : ""}`}
            aria-pressed={currentTab === "overview"}
            onClick={() => {
              haptic("selection");
              onSelectTechnique("overview");
            }}
          >
            <Compass size={13} aria-hidden="true" />
            <span>此刻总览</span>
          </button>
          {quickRibbonItems.map((tech) => {
            const active = currentTab === tech.key;
            return (
              <button
                key={tech.key}
                type="button"
                className={`direction-mobile-quick-pill${active ? " is-active" : ""}`}
                aria-pressed={active}
                onPointerDown={() => onPrepare(tech.key, "press")}
                onClick={() => {
                  haptic("selection");
                  onSelectTechnique(tech.key);
                }}
              >
                <span>{tech.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            className="direction-mobile-quick-pill direction-mobile-quick-all"
            onClick={() => {
              haptic("selection");
              onOpenTechniqueDrawer();
            }}
          >
            <LayoutGrid size={13} aria-hidden="true" />
            <span>全部 33 项</span>
          </button>
        </div>
      )}
    </div>
  );
}
