import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import type { OrchestrationResult } from "./types";

export function profileIdentityKey(profile: UserProfile | null | undefined): string {
  if (!profile) return "";
  return [
    profile.id, profile.name, profile.gender, profile.date,
    profile.time, profile.zone, profile.latitude, profile.longitude,
  ].join("|");
}

export function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Coalesces high-frequency SSE text/reasoning deltas onto animation frames (~60fps)
 * so fast streaming models never flood React + Markdown re-renders, while guaranteeing
 * immediate synchronous flushing on synthesis/followups/completion/abort and in unit tests.
 */
export interface StreamDeltaCoalescer {
  push: (fullMarkdown: string, reasoningDelta?: string) => void;
  flush: () => void;
  cancel: () => void;
}

export function stripPartnerFromOrchestration(
  orchestration: OrchestrationResult | null,
): OrchestrationResult | null {
  if (!orchestration) return null;
  return {
    ...orchestration,
    groundedFacts: orchestration.groundedFacts.filter(
      (f) => f.key !== "relative" && f.kind !== "synastry",
    ),
    projection: {
      ...orchestration.projection,
      partnerChart: null,
      secondaryCharts: Object.fromEntries(
        Object.entries(orchestration.projection.secondaryCharts).filter(([k]) => k !== "synastry"),
      ),
    },
  };
}

export function mergeReusableChartsIntoOrchestration(
  orchestration: OrchestrationResult,
  reusableSelfCharts?: Record<string, Chart>,
): OrchestrationResult {
  if (!reusableSelfCharts) return orchestration;
  return {
    ...orchestration,
    projection: {
      ...orchestration.projection,
      secondaryCharts: { ...reusableSelfCharts, ...orchestration.projection.secondaryCharts },
    },
  };
}

export function createStreamDeltaCoalescer(
  onFlush: (markdown: string | null, reasoningDelta: string) => void,
): StreamDeltaCoalescer {
  const isTest = (import.meta as { env?: { MODE?: string } }).env?.MODE === "test";
  const canUseRaf = !isTest && typeof requestAnimationFrame === "function";

  let rafId: number | null = null;
  let pendingMarkdown: string | null = null;
  let pendingReasoning = "";

  const cancel = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingMarkdown = null;
    pendingReasoning = "";
  };

  const flush = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (pendingMarkdown === null && !pendingReasoning) return;
    const md = pendingMarkdown;
    const reasoning = pendingReasoning;
    pendingMarkdown = null;
    pendingReasoning = "";
    onFlush(md, reasoning);
  };

  const push = (fullMarkdown: string, reasoningDelta?: string) => {
    if (!canUseRaf) {
      onFlush(fullMarkdown, reasoningDelta ?? "");
      return;
    }
    pendingMarkdown = fullMarkdown;
    if (reasoningDelta) pendingReasoning += reasoningDelta;
    if (rafId === null) {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        flush();
      });
    }
  };

  return { push, flush, cancel };
}

let chunksWarmed = false;

/**
 * Warms the lazy turn orchestration and streaming client modules during browser idle time
 * so the user's first message never stalls on JS chunk parsing.
 */
export function warmAgentTurnModulesIdle(): void {
  if (chunksWarmed || typeof window === "undefined") return;
  const isTest = (import.meta as { env?: { MODE?: string } }).env?.MODE === "test";
  if (isTest) return;
  chunksWarmed = true;
  const run = () => {
    void import("./multiDimOrchestrator").catch(() => {});
    void import("./agentStreamClient").catch(() => {});
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
  if (typeof win.requestIdleCallback === "function") {
    win.requestIdleCallback(run, { timeout: 1500 });
  } else {
    setTimeout(run, 400);
  }
}
