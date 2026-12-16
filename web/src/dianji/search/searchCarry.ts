/**
 * Lightweight handoff store between Shelf FullTextHint and DianJiSearch
 * so clicking a specific book pill in FullTextHint pre-filters Search to that book
 * without requiring DianJiWorkspace prop changes.
 */
export interface PendingSearchCarry {
  query: string;
  books?: string[];
  openGraph?: boolean;
}

let pendingCarry: PendingSearchCarry | null = null;

export function setPendingSearchCarry(carry: PendingSearchCarry | null): void {
  pendingCarry = carry ? { ...carry, query: carry.query.trim() } : null;
}

export function consumePendingSearchCarry(query: string): PendingSearchCarry | null {
  const q = `${query || ""}`.trim();
  if (!pendingCarry || !q || pendingCarry.query !== q) return null;
  const hit = pendingCarry;
  pendingCarry = null;
  return hit;
}
