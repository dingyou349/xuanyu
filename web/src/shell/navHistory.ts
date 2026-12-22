// In-memory navigation history for Ctrl+[ / Ctrl+] (Cmd+[ / Cmd+]) stepping.
const MAX_HISTORY = 50;

export interface NavHistoryEntry {
  route: string;
  label?: string;
}

let stack: NavHistoryEntry[] = [];
let index = -1;
let jumpingRoute: string | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  });
}

export function visitPage(route: string, label?: string): void {
  const normalized = route.trim();
  if (!normalized) return;
  if (jumpingRoute && jumpingRoute === normalized) {
    jumpingRoute = null;
    if (label && stack[index]) stack[index] = { route: normalized, label };
    notify();
    return;
  }
  jumpingRoute = null;
  const current = stack[index];
  if (current && current.route === normalized) return;
  stack = stack.slice(0, index + 1).concat([{ route: normalized, label }]).slice(-MAX_HISTORY);
  index = stack.length - 1;
  notify();
}

export function canGoBack(): boolean {
  return index > 0;
}

export function canGoForward(): boolean {
  return index >= 0 && index < stack.length - 1;
}

export function stepPage(delta: -1 | 1): NavHistoryEntry | null {
  const target = index + delta;
  if (target < 0 || target >= stack.length) return null;
  index = target;
  const entry = stack[index];
  if (!entry) return null;
  jumpingRoute = entry.route;
  notify();
  return { ...entry };
}

export function subscribeNavHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function __resetNavHistoryForTests(): void {
  stack = [];
  index = -1;
  jumpingRoute = null;
  listeners.clear();
}
