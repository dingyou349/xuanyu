import { useEffect } from "react";
import type { Chart } from "../types";
import type { ChartAnchorRef, TurnProvenanceRecord } from "./provenanceContracts";

const ORACLE_ASK_EVENT = "xuanyu:oracle-ask";
const ORACLE_PROJECT_EVENT = "xuanyu:oracle-project";

/**
 * Snapshot of the active chart/case premise carried across bridge boundaries
 * so `#home` DualCoreObservatory or `#chart` restores the exact turn chart.
 */
export type OracleSubjectSnapshot = NonNullable<TurnProvenanceRecord["chartPremise"]>;

export interface OracleAskPayload {
  /** Short badge displayed above the composer (e.g. "⊕ 福点 · 双子座 03°33′ 2宫"). */
  label: string;
  /** Ready-to-edit or ready-to-send prompt injected into the Oracle composer. */
  prompt: string;
  /** Optional technique hint (e.g. "astrology", "bazi", "ziwei", "huangli"). */
  technique?: string;
  /** Optional legacy anchor string or structured ChartAnchorRef. */
  anchor?: string | ChartAnchorRef;
  /** Optional structured ChartAnchorRef when `anchor` carries legacy display text. */
  anchorRef?: ChartAnchorRef;
  /** Optional chart to mount into the Oracle session when dispatched. */
  chart?: Chart | null;
  /** Optional partner chart to mount when dispatching from a synastry/pair workbench. */
  partnerChart?: Chart | null;
  /** Optional lightweight premise snapshot for provenance & board restoration. */
  subjectSnapshot?: OracleSubjectSnapshot;
  /** Optional raw context text (e.g. almanac day summary) when no full chart is attached. */
  context?: string;
  /** Optional evidence id linked to this ask action. */
  evidenceId?: string;
  /** Whether projection/follow-up should keep user on `#home`. */
  stayOnHome?: boolean;
  /** Send immediately instead of only prefilling (defaults to false). */
  autoSend?: boolean;
}

export interface OracleProjectPayload {
  /** Chart calculation kind (e.g. "astrology", "bazi", "ziwei", "qizhengkin", "qimen", "liureng-gods", "guazhan", "india"). */
  kind: string;
  /** Target menu id from TECHNIQUE_MENU (e.g. "astrochart", "bazi", "ziwei", "guolao", "dunjia", "liureng", "guazhan", "indiachart"). */
  menu?: string;
  /** Optional subtab id. */
  subtab?: string;
  /** Human label for status feedback (e.g. "紫微斗数 · 命宫"). */
  label?: string;
  /** Optional anchor text matched in the answer or structured ChartAnchorRef. */
  anchor?: string | ChartAnchorRef;
  /** Optional structured ChartAnchorRef for precision board highlighting. */
  anchorRef?: ChartAnchorRef;
  /** Optional turn premise snapshot so projection restores the answer's exact chart. */
  subjectSnapshot?: OracleSubjectSnapshot;
  /** When true, keep the user on `#home` Dual-Core Observatory instead of navigating to `#chart`. */
  stayOnHome?: boolean;
  /** Optional evidence entry id matched by the clicked citation. */
  evidenceId?: string;
  /** Optional originating assistant message id for "back to answer" navigation. */
  sourceMessageId?: string;
}

/**
 * Extract a structured `ChartAnchorRef` from a bridge payload when present
 * on either `anchorRef` or `anchor` (object form).
 */
export function resolveOracleAnchorRef(
  payload: Pick<OracleAskPayload | OracleProjectPayload, "anchor" | "anchorRef"> | null | undefined,
): ChartAnchorRef | undefined {
  if (!payload) return undefined;
  if (payload.anchorRef) return payload.anchorRef;
  if (payload.anchor && typeof payload.anchor === "object") return payload.anchor;
  return undefined;
}

/**
 * Extract a human-readable anchor text string from a bridge payload.
 */
export function resolveOracleAnchorText(
  payload: Pick<OracleAskPayload | OracleProjectPayload, "anchor" | "anchorRef"> | null | undefined,
): string | undefined {
  if (!payload) return undefined;
  if (typeof payload.anchor === "string") return payload.anchor;
  if (payload.anchor && typeof payload.anchor === "object") {
    return payload.anchor.highlightText || payload.anchor.label || payload.anchor.entityKey;
  }
  return payload.anchorRef?.highlightText || payload.anchorRef?.label || payload.anchorRef?.entityKey;
}

let pendingOracleAsk: OracleAskPayload | null = null;

export function peekPendingOracleAsk(): OracleAskPayload | null {
  return pendingOracleAsk;
}

export function consumePendingOracleAsk(): OracleAskPayload | null {
  const value = pendingOracleAsk;
  pendingOracleAsk = null;
  return value;
}

/**
 * Dispatch a precision "✦ 追问此象" handoff from the Observatory Dial or any chart
 * (Astro / BaZi / ZiWei) or Dianji quote straight into the AI Oracle composer.
 */
export function dispatchOracleAsk(payload: OracleAskPayload): void {
  pendingOracleAsk = payload;
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OracleAskPayload>(ORACLE_ASK_EVENT, { detail: payload }));
}

/**
 * Dispatch a projection request from an AI Oracle Celestial Citation Chip or completed
 * Pi tool run into the adjacent Dual-Core Observatory Stage (without leaving `#home`).
 */
export function dispatchOracleProject(payload: OracleProjectPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OracleProjectPayload>(ORACLE_PROJECT_EVENT, { detail: payload }));
}

export function useOracleAskListener(
  handler: (payload: OracleAskPayload) => void,
  options?: { consume?: boolean },
): void {
  const consume = options?.consume ?? false;
  useEffect(() => {
    if (typeof window === "undefined") return;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<OracleAskPayload>).detail;
      if (!detail || typeof detail.prompt !== "string") return;
      if (consume) {
        pendingOracleAsk = null;
      }
      handler(detail);
    };
    window.addEventListener(ORACLE_ASK_EVENT, listener);
    return () => window.removeEventListener(ORACLE_ASK_EVENT, listener);
  }, [handler, consume]);
}

export function useOracleProjectListener(handler: (payload: OracleProjectPayload) => void): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<OracleProjectPayload>).detail;
      if (!detail || typeof detail.kind !== "string") return;
      handler(detail);
    };
    window.addEventListener(ORACLE_PROJECT_EVENT, listener);
    return () => window.removeEventListener(ORACLE_PROJECT_EVENT, listener);
  }, [handler]);
}
