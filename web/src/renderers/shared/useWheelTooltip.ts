import { useCallback, useState, type FocusEvent, type MouseEvent } from 'react';
import { useDismissOnOutsidePointer } from '../../hooks/useDismissOnOutsidePointer';

export interface WheelHoverInfo {
  x: number;
  y: number;
  text: string;
}

export function useWheelTooltip() {
  const [hoverInfo, setHoverInfo] = useState<WheelHoverInfo | null>(null);
  const showTooltip = useCallback((text: string, e: MouseEvent | FocusEvent) => {
    if (typeof window === 'undefined') return;
    const pointer = e as MouseEvent;
    const bounds = e.currentTarget.getBoundingClientRect();
    const hasPoint = typeof pointer.clientX === 'number' && typeof pointer.clientY === 'number' && (pointer.clientX !== 0 || pointer.clientY !== 0);
    setHoverInfo({
      x: hasPoint ? pointer.clientX : bounds.left + bounds.width / 2,
      y: hasPoint ? pointer.clientY : bounds.top + bounds.height / 2,
      text,
    });
  }, []);
  const hideTooltip = useCallback(() => setHoverInfo(null), []);
  useDismissOnOutsidePointer(Boolean(hoverInfo), hideTooltip, '[data-touch-tooltip-trigger]');
  const tooltipHandlers = useCallback(
    (text: string, onSelect?: () => void) => ({
      'data-touch-tooltip-trigger': 'true',
      onMouseEnter: (e: MouseEvent) => showTooltip(text, e),
      onMouseMove: (e: MouseEvent) => showTooltip(text, e),
      onClick: (e: MouseEvent) => {
        e.stopPropagation();
        showTooltip(text, e);
        onSelect?.();
      },
      onMouseLeave: hideTooltip,
    }),
    [showTooltip, hideTooltip],
  );
  return { hoverInfo, showTooltip, hideTooltip, tooltipHandlers };
}
