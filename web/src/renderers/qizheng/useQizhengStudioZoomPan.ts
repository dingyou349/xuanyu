import React, { useRef, useState } from 'react';

function pointerNumber(value: unknown, fallback = 0): number {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

export function useQizhengStudioZoomPan() {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panGesture = useRef({
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const canPan = zoomLevel > 1.0001;
  const hasPan = panOffset.x !== 0 || panOffset.y !== 0;

  const changeZoom = (delta: number) => {
    const next = Math.min(1.6, Math.max(0.7, Math.round((zoomLevel + delta) * 10) / 10));
    setZoomLevel(next);
    if (next <= 1) setPanOffset({ x: 0, y: 0 });
  };

  const resetView = () => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
    setIsPanning(false);
    panGesture.current.pointerId = null;
  };

  const handlePanDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canPan) return;
    const pointerId = pointerNumber(event.pointerId);
    panGesture.current = {
      pointerId,
      startX: pointerNumber(event.clientX),
      startY: pointerNumber(event.clientY),
      originX: panOffset.x,
      originY: panOffset.y,
    };
    try {
      event.currentTarget.setPointerCapture?.(pointerId);
    } catch {
      /* ignore */
    }
    setIsPanning(true);
  };

  const handlePanMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = panGesture.current;
    if (gesture.pointerId === null || gesture.pointerId !== pointerNumber(event.pointerId)) return;
    setPanOffset({
      x: gesture.originX + pointerNumber(event.clientX) - gesture.startX,
      y: gesture.originY + pointerNumber(event.clientY) - gesture.startY,
    });
  };

  const handleWheelZoom = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    changeZoom(event.deltaY < 0 ? 0.1 : -0.1);
  };

  const handlePanEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = panGesture.current;
    const pointerId = pointerNumber(event.pointerId);
    if (gesture.pointerId === null || gesture.pointerId !== pointerId) return;
    try {
      event.currentTarget.releasePointerCapture?.(pointerId);
    } catch {
      /* ignore */
    }
    panGesture.current.pointerId = null;
    setIsPanning(false);
  };

  return {
    zoomLevel,
    panOffset,
    isPanning,
    canPan,
    hasPan,
    changeZoom,
    resetView,
    handlePanDown,
    handlePanMove,
    handleWheelZoom,
    handlePanEnd,
  };
}
