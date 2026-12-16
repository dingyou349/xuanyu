import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  MAP_SHEET_PEEK_PX,
  MAP_SHEET_PEEK_SNAP,
  isInteractiveStageTarget,
  type MapSheetSnap,
  type Panel,
  type SheetSnap,
} from "./responsiveWorkbenchTypes";
import { getShellScrollTop, scrollShellTo } from "../../shell/shellScroll";

export interface UseWorkbenchStageFitOptions {
  phone: boolean;
  visible: boolean;
  isMapSheet: boolean;
  activePopupId: string | null;
  activeTrackedSnap: MapSheetSnap | SheetSnap | null;
  activePanel: Panel;
  sheetSnapPoint: SheetSnap;
  mapSnapPoint: MapSheetSnap;
  onCollapseMapSheet: () => void;
  onCloseSheet: () => void;
}

export function useWorkbenchStageFit({
  phone,
  visible,
  isMapSheet,
  activePopupId,
  activeTrackedSnap,
  activePanel,
  sheetSnapPoint,
  mapSnapPoint,
  onCollapseMapSheet,
  onCloseSheet,
}: UseWorkbenchStageFitOptions) {
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const stageInnerRef = useRef<HTMLDivElement>(null);
  const prevSplitLiveRef = useRef(false);
  const [liveDragState, setLiveDragState] = useState<{ swiping: boolean; occupiedPx: number | null }>({
    swiping: false,
    occupiedPx: null,
  });
  const [stageFit, setStageFit] = useState<{
    scale: number;
    fitHeightPx: number | null;
    scrollable: boolean;
  } | null>(null);
  const stageGestureRef = useRef<{
    pointers: Map<number, { x: number; y: number }>;
    multiTouch: boolean;
    moved: boolean;
    suppressClick: boolean;
  }>({
    pointers: new Map(),
    multiTouch: false,
    moved: false,
    suppressClick: false,
  });

  useEffect(() => {
    if (!activePopupId || activeTrackedSnap === null) {
      setLiveDragState((prev) => (prev.swiping || prev.occupiedPx !== null ? { swiping: false, occupiedPx: null } : prev));
      return;
    }
    let observer: MutationObserver | null = null;
    const attach = () => {
      const popup = document.getElementById(activePopupId);
      if (!popup) return false;
      const syncLiveDrag = () => {
        const swiping = popup.hasAttribute("data-swiping");
        if (!swiping) {
          setLiveDragState((prev) => (prev.swiping || prev.occupiedPx !== null ? { swiping: false, occupiedPx: null } : prev));
          return;
        }
        const vh = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 844;
        const rect = popup.getBoundingClientRect();
        let occupiedPx: number;
        if (rect.height > 0) {
          occupiedPx = Math.round(Math.min(vh * 0.92, Math.max(0, vh - rect.top)));
        } else {
          const movementY = Number.parseFloat(popup.style.getPropertyValue("--drawer-swipe-movement-y") || "0");
          const basePx = activeTrackedSnap === MAP_SHEET_PEEK_SNAP
            ? MAP_SHEET_PEEK_PX
            : Math.round(activeTrackedSnap * vh);
          occupiedPx = Math.round(Math.min(vh * 0.92, Math.max(0, basePx - (Number.isFinite(movementY) ? movementY : 0))));
        }
        setLiveDragState((prev) => (prev.swiping && prev.occupiedPx === occupiedPx ? prev : { swiping: true, occupiedPx }));
      };
      syncLiveDrag();
      observer = new MutationObserver(syncLiveDrag);
      observer.observe(popup, { attributes: true, attributeFilter: ["data-swiping", "style"] });
      return true;
    };
    const frame = attach() ? null : requestAnimationFrame(() => { attach(); });
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [activePopupId, activeTrackedSnap]);

  const currentVh = typeof window === "undefined"
    ? 844
    : (window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 844);
  const isSplitLive = Boolean(
    phone &&
    visible &&
    activeTrackedSnap !== null && (
      (liveDragState.swiping && liveDragState.occupiedPx !== null
        ? liveDragState.occupiedPx > MAP_SHEET_PEEK_PX + 24 && liveDragState.occupiedPx < currentVh * 0.84
        : activeTrackedSnap === 0.34 || activeTrackedSnap === 0.5)
    ),
  );

  useLayoutEffect(() => {
    const wasSplit = prevSplitLiveRef.current;
    prevSplitLiveRef.current = isSplitLive;
    if (!isSplitLive || activeTrackedSnap === null) {
      setStageFit((prev) => (prev === null ? prev : null));
      return;
    }
    if (!wasSplit && getShellScrollTop() > 36) {
      scrollShellTo({ top: 0, behavior: "smooth" });
    }
    const computeFit = () => {
      const wrap = stageWrapRef.current;
      const inner = stageInnerRef.current;
      if (!wrap || !inner) return;
      const vh = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight || 844;
      const popupEl = activePopupId ? document.getElementById(activePopupId) : null;
      const popupRect = popupEl?.getBoundingClientRect();
      const expectedOccupiedPx = activeTrackedSnap === MAP_SHEET_PEEK_SNAP
        ? MAP_SHEET_PEEK_PX
        : Math.round(activeTrackedSnap * vh);
      // Use real measured drawer top whenever the drawer is settled near/above its target height (handles safe-area/tabbar offsets like Qimen)
      const measuredOccupiedPx =
        popupRect && popupRect.height > 0 && popupRect.top > 40 && popupRect.top < vh - 80
          ? Math.round(vh - popupRect.top)
          : null;
      const occupiedPx = liveDragState.swiping && liveDragState.occupiedPx !== null
        ? liveDragState.occupiedPx
        : measuredOccupiedPx !== null
          ? Math.max(expectedOccupiedPx, measuredOccupiedPx)
          : expectedOccupiedPx;
      const rawTop = wrap.getBoundingClientRect().top;
      const stageTop = rawTop > 0 ? Math.max(48, Math.min(rawTop, vh * 0.34)) : 96;
      const availableH = Math.max(150, Math.floor(vh - stageTop - occupiedPx - 10));
      const naturalH = inner.scrollHeight || inner.offsetHeight;
      const scale = 1;
      const scrollable = naturalH > availableH + 2;
      const fitHeightPx: number | null = naturalH > 0 ? Math.min(naturalH, availableH) : null;
      setStageFit((prev) => (
        prev &&
        prev.scale === scale &&
        prev.fitHeightPx === fitHeightPx &&
        prev.scrollable === scrollable
          ? prev
          : { scale, fitHeightPx, scrollable }
      ));
    };
    computeFit();
    const rafId = requestAnimationFrame(computeFit);
    const popupNode = activePopupId ? document.getElementById(activePopupId) : null;
    const onPopupSettled = () => computeFit();
    popupNode?.addEventListener("transitionend", onPopupSettled);
    const ro = typeof ResizeObserver !== "undefined" && stageInnerRef.current
      ? new ResizeObserver(() => computeFit())
      : null;
    if (ro && stageInnerRef.current) ro.observe(stageInnerRef.current);
    const vv = window.visualViewport;
    window.addEventListener("resize", computeFit);
    vv?.addEventListener("resize", computeFit);
    return () => {
      cancelAnimationFrame(rafId);
      popupNode?.removeEventListener("transitionend", onPopupSettled);
      ro?.disconnect();
      window.removeEventListener("resize", computeFit);
      vv?.removeEventListener("resize", computeFit);
    };
  }, [isSplitLive, activePopupId, activeTrackedSnap, liveDragState.swiping, liveDragState.occupiedPx]);

  const handleStagePointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = stageGestureRef.current;
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size > 1) {
      state.multiTouch = true;
      state.suppressClick = true;
    } else {
      state.multiTouch = false;
      state.moved = false;
      state.suppressClick = false;
    }
  };

  const handleStagePointerMoveCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = stageGestureRef.current;
    const start = state.pointers.get(event.pointerId);
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
      state.moved = true;
      state.suppressClick = true;
    }
  };

  const handleStagePointerUpOrCancelCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    stageGestureRef.current.pointers.delete(event.pointerId);
  };

  const handleStageClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    // Ignore React synthetic clicks bubbling from portals (e.g. portaled inspector sheets or popovers)
    // whose DOM target does not live inside the stage container.
    if (event.target instanceof Node && !event.currentTarget.contains(event.target)) return;
    const state = stageGestureRef.current;
    if (state.suppressClick || state.multiTouch || state.moved) {
      state.suppressClick = false;
      return;
    }
    if (event.defaultPrevented) return;
    if (isMapSheet) {
      if (mapSnapPoint !== 0.34 && mapSnapPoint !== 0.5) return;
      if (isInteractiveStageTarget(event.target, event.currentTarget)) return;
      onCollapseMapSheet();
      return;
    }
    if (phone && activePanel !== null && (sheetSnapPoint === 0.34 || sheetSnapPoint === 0.5)) {
      if (isInteractiveStageTarget(event.target, event.currentTarget)) return;
      onCloseSheet();
    }
  };

  return {
    stageWrapRef,
    stageInnerRef,
    liveDragState,
    isSplitLive,
    stageFit,
    handleStagePointerDownCapture,
    handleStagePointerMoveCapture,
    handleStagePointerUpOrCancelCapture,
    handleStageClick,
  };
}
