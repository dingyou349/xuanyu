/**
 * Persisted dirty drafts for locked claims + page-level undo/redo stack.
 * Unlocked claims save immediately; locked claims stage edits into a persisted
 * draft until you explicitly save a new revision (archiving the locked version).
 */

import { isRecord, type VerifyClaimDocument, type VerifyClaimSpec } from "./verifyClaimTypes";

export const VERIFY_DRAFTS_KEY = "xuanyu.verify.drafts.v1";
export const VERIFY_DRAFTS_MAX = 100;
export const UNDO_MAX = 100;
export const COALESCE_MS = 1500;

export interface VerifyClaimDraft {
  id: string;
  claim: VerifyClaimDocument;
  baseFp: string;
  at: number;
}

export interface VerifyUndoStep {
  id: string;
  label: string;
  key?: string;
  at: number;
  undo: () => boolean | void;
  redo: () => boolean | void;
}

export interface VerifyUndoStack {
  past: VerifyUndoStep[];
  future: VerifyUndoStep[];
}

export function emptyUndo(): VerifyUndoStack {
  return { past: [], future: [] };
}

export function undoPush(
  stack: VerifyUndoStack | null | undefined,
  entry: Omit<VerifyUndoStep, "at">,
  now?: number,
): VerifyUndoStack {
  const s = stack || emptyUndo();
  const at = typeof now === "number" && Number.isFinite(now) ? now : Date.now();
  const top = s.past[s.past.length - 1];
  if (entry.key && top && top.key === entry.key && at - top.at < COALESCE_MS) {
    const merged: VerifyUndoStep = { ...top, redo: entry.redo, at };
    return { past: [...s.past.slice(0, -1), merged], future: [] };
  }
  return { past: [...s.past, { ...entry, at }].slice(-UNDO_MAX), future: [] };
}

export function undoTake(stack: VerifyUndoStack | null | undefined): {
  stack: VerifyUndoStack;
  entry: VerifyUndoStep;
} | null {
  if (!stack || !stack.past.length) return null;
  const entry = stack.past[stack.past.length - 1];
  return {
    stack: {
      past: stack.past.slice(0, -1),
      future: [entry, ...stack.future].slice(0, UNDO_MAX),
    },
    entry,
  };
}

export function redoTake(stack: VerifyUndoStack | null | undefined): {
  stack: VerifyUndoStack;
  entry: VerifyUndoStep;
} | null {
  if (!stack || !stack.future.length) return null;
  const entry = stack.future[0];
  return {
    stack: {
      past: [...stack.past, entry].slice(-UNDO_MAX),
      future: stack.future.slice(1),
    },
    entry,
  };
}

export function undoTakeEntry(
  stack: VerifyUndoStack | null | undefined,
  entry: VerifyUndoStep,
): { stack: VerifyUndoStack; entry: VerifyUndoStep } | null {
  if (!stack) return null;
  const idx = stack.past.indexOf(entry);
  if (idx < 0) return null;
  return {
    stack: {
      past: [...stack.past.slice(0, idx), ...stack.past.slice(idx + 1)],
      future: [entry, ...stack.future].slice(0, UNDO_MAX),
    },
    entry,
  };
}

function readDraftsRaw(): VerifyClaimDraft[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = window.localStorage.getItem(VERIFY_DRAFTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is VerifyClaimDraft =>
          isRecord(x) && typeof x.id === "string" && isRecord(x.claim),
      )
      .map((x) => ({
        id: x.id.slice(0, 64),
        claim: x.claim,
        baseFp: `${x.baseFp || ""}`.slice(0, 80),
        at: Number.isFinite(Number(x.at)) ? Number(x.at) : 0,
      }))
      .sort((a, b) => b.at - a.at)
      .slice(0, VERIFY_DRAFTS_MAX);
  } catch {
    return [];
  }
}

function writeDraftsRaw(list: VerifyClaimDraft[]): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(VERIFY_DRAFTS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function listDrafts(): VerifyClaimDraft[] {
  return readDraftsRaw();
}

export function getDraft(id: string | undefined): VerifyClaimDraft | null {
  if (!id) return null;
  return readDraftsRaw().find((item) => item.id === id) || null;
}

export function putDraft(
  id: string,
  claim: VerifyClaimSpec | null,
  baseFp = "",
): { ok: boolean } {
  if (!id) return { ok: false };
  const all = readDraftsRaw();
  const rest = all.filter((item) => item.id !== id);
  if (!claim && rest.length === all.length) return { ok: true };
  const next: VerifyClaimDraft[] = claim
    ? [
        {
          id: id.slice(0, 64),
          claim: claim as VerifyClaimDocument,
          baseFp: `${baseFp || ""}`.slice(0, 80),
          at: Date.now(),
        },
        ...rest,
      ].slice(0, VERIFY_DRAFTS_MAX)
    : rest;
  return { ok: writeDraftsRaw(next) };
}

export function dropDraft(id: string): { ok: boolean } {
  return putDraft(id, null);
}

/** Drops drafts whose claim is no longer locked or no longer exists in library/trash. */
export function pruneDrafts(
  liveLockedIds: ReadonlySet<string>,
  trashedIds: ReadonlySet<string>,
): { ok: boolean; dropped: number } {
  const all = readDraftsRaw();
  if (!all.length) return { ok: true, dropped: 0 };
  const keep = all.filter((d) => liveLockedIds.has(d.id) || trashedIds.has(d.id));
  if (keep.length === all.length) return { ok: true, dropped: 0 };
  return { ok: writeDraftsRaw(keep), dropped: all.length - keep.length };
}
