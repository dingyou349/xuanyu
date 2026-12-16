import { useCallback, useEffect, useState } from "react";

export interface ChartCrossHighlightState {
  selectedId: string | null;
  hoveredId: string | null;
  highlightedPair: [string, string] | null;
  /** Effective active point (hover takes precedence over locked selection). */
  activeId: string | null;
  select: (id: string | null) => void;
  toggleSelect: (id: string) => void;
  hover: (id: string | null) => void;
  selectPair: (pair: [string, string] | null) => void;
  togglePair: (a: string, b: string) => void;
  clear: () => void;
  isSelected: (id: string) => boolean;
  isHovered: (id: string) => boolean;
  isPairSelected: (a: string, b: string) => boolean;
}

function samePair(pair: [string, string] | null, a: string, b: string): boolean {
  if (!pair) return false;
  return (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a);
}

/**
 * Shared bidirectional highlight controller connecting StudioProTable rows
 * with chart / board / wheel / map / 3D stages.
 * Passing `scopeKey` clears stale selections when switching charts or tabs.
 */
export function useChartCrossHighlight(scopeKey?: string | number | null): ChartCrossHighlightState {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [highlightedPair, setHighlightedPair] = useState<[string, string] | null>(null);

  useEffect(() => {
    setSelectedId(null);
    setHoveredId(null);
    setHighlightedPair(null);
  }, [scopeKey]);

  const select = useCallback((id: string | null) => {
    setHighlightedPair(null);
    setSelectedId(id);
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setHighlightedPair(null);
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const hover = useCallback((id: string | null) => {
    setHoveredId(id);
  }, []);

  const selectPair = useCallback((pair: [string, string] | null) => {
    setSelectedId(null);
    setHighlightedPair(pair);
  }, []);

  const togglePair = useCallback((a: string, b: string) => {
    setSelectedId(null);
    setHighlightedPair((prev) => (samePair(prev, a, b) ? null : [a, b]));
  }, []);

  const clear = useCallback(() => {
    setSelectedId(null);
    setHoveredId(null);
    setHighlightedPair(null);
  }, []);

  const isSelected = useCallback((id: string) => selectedId === id, [selectedId]);
  const isHovered = useCallback((id: string) => hoveredId === id, [hoveredId]);
  const isPairSelected = useCallback((a: string, b: string) => samePair(highlightedPair, a, b), [highlightedPair]);

  return {
    selectedId,
    hoveredId,
    highlightedPair,
    activeId: hoveredId ?? selectedId,
    select,
    toggleSelect,
    hover,
    selectPair,
    togglePair,
    clear,
    isSelected,
    isHovered,
    isPairSelected,
  };
}
