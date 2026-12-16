import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDismissOnOutsidePointer } from "../../hooks/useDismissOnOutsidePointer";

export function useAstroWheelHover(containerRef: React.RefObject<HTMLDivElement | null>) {
  const [activeHover, setActiveHover] = useState<string | null>(null);
  const [pinnedHudId, setPinnedHudId] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const hoverLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverLeaveTimer = useCallback(() => {
    if (hoverLeaveTimerRef.current) {
      clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
  }, []);
  useEffect(() => clearHoverLeaveTimer, [clearHoverLeaveTimer]);

  const resolvePointerPos = (e: React.MouseEvent) => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    if (e.clientX !== 0 || e.clientY !== 0) {
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    const targetRect = e.currentTarget.getBoundingClientRect();
    return {
      x: targetRect.left + targetRect.width / 2 - rect.left,
      y: targetRect.top + targetRect.height / 2 - rect.top,
    };
  };

  const handlePlanetMouseEnter = (planetId: string, e: React.MouseEvent) => {
    clearHoverLeaveTimer();
    setActiveHover(planetId);
    const pos = resolvePointerPos(e);
    if (pos) setHoverPos(pos);
  };

  const handlePlanetMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const dismissTelemetryHud = useCallback(() => {
    clearHoverLeaveTimer();
    setPinnedHudId(null);
    setActiveHover(null);
    setHoverPos(null);
  }, [clearHoverLeaveTimer]);

  const handlePlanetMouseLeave = useCallback(() => {
    clearHoverLeaveTimer();
    hoverLeaveTimerRef.current = setTimeout(() => {
      hoverLeaveTimerRef.current = null;
      setActiveHover(null);
      setHoverPos(null);
    }, 180);
  }, [clearHoverLeaveTimer]);

  const handlePlanetClick = (planetId: string, e: React.MouseEvent) => {
    clearHoverLeaveTimer();
    if (pinnedHudId === planetId) {
      dismissTelemetryHud();
      return;
    }
    setPinnedHudId(planetId);
    setActiveHover(planetId);
    const pos = resolvePointerPos(e);
    if (pos) setHoverPos(pos);
  };

  useEffect(() => {
    if (!pinnedHudId && !activeHover) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissTelemetryHud();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pinnedHudId, activeHover, dismissTelemetryHud]);

  useDismissOnOutsidePointer(Boolean(pinnedHudId || activeHover), dismissTelemetryHud, [
    ".wheel-planet-popover",
    ".wheel-telemetry-hud",
    "[data-touch-tooltip-trigger]",
    "[data-natal-point]",
    ".planet-column-node",
  ]);

  return {
    activeHover,
    pinnedHudId,
    setPinnedHudId,
    hoverPos,
    clearHoverLeaveTimer,
    handlePlanetMouseEnter,
    handlePlanetMouseMove,
    handlePlanetMouseLeave,
    handlePlanetClick,
    dismissTelemetryHud,
  };
}
