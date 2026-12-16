import { fingerprint } from "./verifyKernel";
import type { VerifyRunRecord } from "./certMatch";
import { isRecord, type VerifyClaimDocument, type VerifyClaimSpec } from "./verifyClaimTypes";
import {
  dropDraft,
  getDraft,
  listDrafts,
  pruneDrafts,
  putDraft,
  VERIFY_DRAFTS_KEY,
  type VerifyClaimDraft,
} from "./draftHistory";
import {
  CLAIM_ANCHOR_DRIFT_MAX,
  matchClaimFromSource,
  resolveClaimAnchor,
  type ClaimSourceQuery,
} from "./verifyAnchorMatch";
import {
  computeLibraryStats,
  exportVerifyBundle,
  type LibraryMultipleTestingStats,
} from "./verifyExportStats";
import type { VerifyClaimBridgePayload } from "./verifyNav";
import {
  claimVerdictText,
  partialReason,
  runConclusive,
  verdictLabel,
} from "./verifyVerdictStatus";

const VERIFY_CLAIMS_KEY = "xuanyu.verify.claims.v1";
const VERIFY_TRASH_KEY = "xuanyu.verify.trash.v1";
const RUN_LOG_MAX = 30;
export const VERIFY_CLAIMS_MAX = 300;
export const VERIFY_EVENT = "xuanyu:verify-claims-changed";

export {
  CLAIM_ANCHOR_DRIFT_MAX,
  claimVerdictText,
  computeLibraryStats,
  dropDraft,
  exportVerifyBundle,
  getDraft,
  listDrafts,
  matchClaimFromSource,
  partialReason,
  pruneDrafts,
  putDraft,
  resolveClaimAnchor,
  runConclusive,
  verdictLabel,
  type ClaimSourceQuery,
  type LibraryMultipleTestingStats,
  type VerifyClaimDraft,
};

export interface VerifyRunLogItem {
  at: number;
  mode: "app" | "trial" | "certificate";
  cases: number;
  verdict: string;
  p?: string;
}

export interface VerifyClaimVersion {
  fp: string;
  lockedAt: number;
  retiredAt: number;
  reason: string;
  sawResult: boolean;
  claim: VerifyClaimDocument;
  lastRun: VerifyRunRecord | null;
  runLog: VerifyRunLogItem[];
  fromRestore?: boolean;
  anonymized?: boolean;
}

export interface VerifyClaimEntry {
  id: string;
  title: string;
  source?: VerifyClaimBridgePayload | null;
  quote?: string;
  claim: VerifyClaimDocument;
  locked: { fp: string; at: number; anonymized?: boolean; viaCertificate?: boolean } | null;
  lastRun: VerifyRunRecord | null;
  runLog: VerifyRunLogItem[];
  versions: VerifyClaimVersion[];
  createdAt: number;
  updatedAt: number;
}

export class VerifyStorageError extends Error {}

function emitClaimsChanged(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(VERIFY_EVENT));
    }
  } catch {
    // Non-browser environment.
  }
}

export function subscribeClaims(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const watched = new Set([VERIFY_CLAIMS_KEY, VERIFY_TRASH_KEY, VERIFY_DRAFTS_KEY]);
  const onStorage = (e: StorageEvent) => {
    if (!e || e.key === null || watched.has(e.key)) fn();
  };
  window.addEventListener(VERIFY_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(VERIFY_EVENT, fn);
    window.removeEventListener("storage", onStorage);
  };
}

function readEntries(key: string, strict = false): VerifyClaimEntry[] {
  try {
    const raw = window.localStorage.getItem(key);
    const entries: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(entries)) throw new Error("Invalid Verify library");
    const valid = entries.filter(
      (x): x is VerifyClaimEntry => isRecord(x) && typeof x.id === "string",
    );
    if (strict && valid.length !== entries.length) throw new Error("Invalid Verify entry");
    return valid;
  } catch (cause) {
    if (strict) throw new VerifyStorageError("无法读取本地断语数据，请检查存储后重试。", { cause });
    return [];
  }
}

function saveEntries(key: string, entries: VerifyClaimEntry[], message?: string): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(entries));
    emitClaimsChanged();
  } catch (cause) {
    const quotaExceeded = cause instanceof DOMException && cause.name === "QuotaExceededError";
    throw new VerifyStorageError(
      message ??
        (quotaExceeded
          ? "本地存储空间不足。可永久删除回收站中无需保留的命题，腾出空间后重试。"
          : "无法保存本地断语，请检查存储后重试。"),
      { cause },
    );
  }
}

export function listClaims(strict = false): VerifyClaimEntry[] {
  return readEntries(VERIFY_CLAIMS_KEY, strict).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function checkClaimCapacity(list: VerifyClaimEntry[]): void {
  if (list.length >= VERIFY_CLAIMS_MAX) {
    throw new VerifyStorageError(`断语库已达到 ${VERIFY_CLAIMS_MAX} 条上限，请先移入回收站腾出空间。`);
  }
}

export function createClaimEntry(
  input: {
    title: string;
    claim: VerifyClaimSpec;
    source?: VerifyClaimBridgePayload | null;
    quote?: string;
  } & Partial<Pick<VerifyClaimEntry, "locked" | "lastRun" | "runLog" | "versions">>,
): VerifyClaimEntry {
  const existing = listClaims(true);
  checkClaimCapacity(existing);
  const now = Date.now();
  const entry: VerifyClaimEntry = {
    id: `clm_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    title: (input.title || input.claim?.title || "未命名命题").slice(0, 120),
    source: input.source ?? null,
    ...(input.quote ? { quote: input.quote.slice(0, 600) } : {}),
    claim: input.claim as VerifyClaimDocument,
    locked: input.locked ?? null,
    lastRun: input.lastRun ?? null,
    runLog: input.runLog ?? [],
    versions: input.versions ?? [],
    createdAt: now,
    updatedAt: now,
  };
  saveEntries(VERIFY_CLAIMS_KEY, [entry, ...existing]);
  return entry;
}

export function updateClaimEntry(
  id: string,
  patch: Partial<Omit<VerifyClaimEntry, "claim">> & { claim?: VerifyClaimSpec },
): VerifyClaimEntry | null {
  const list = listClaims(true);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return null;
  const updated: VerifyClaimEntry = {
    ...list[idx],
    ...patch,
    claim: (patch.claim ?? list[idx].claim) as VerifyClaimDocument,
    id,
    updatedAt: Date.now(),
  };
  list[idx] = updated;
  saveEntries(VERIFY_CLAIMS_KEY, list);
  return updated;
}

/** Upstream-compatible save helper (used by Dianji NoteClaimForm and Proof Desk). */
export function saveClaim(
  input: Partial<Omit<VerifyClaimEntry, "claim">> & { claim: VerifyClaimSpec },
  opts?: { reason?: string },
): { ok: boolean; entry: VerifyClaimEntry | null; full?: boolean; error?: string } {
  try {
    if (input.id) {
      const existing = listClaims(true).find((x) => x.id === input.id);
      if (existing) {
        if (existing.locked && fingerprint(input.claim) !== existing.locked.fp) {
          const revised = reviseLockedClaim(existing.id, input.claim, opts?.reason || "修订命题条件", input.title);
          return { ok: Boolean(revised), entry: revised };
        }
        const updated = updateClaimEntry(existing.id, input);
        return { ok: Boolean(updated), entry: updated };
      }
    }
    const created = createClaimEntry({
      title: input.title || input.claim?.title || "未命名命题",
      claim: input.claim,
      source: input.source ?? null,
      quote: input.quote || input.source?.sourceQuote,
      locked: input.locked ?? null,
      lastRun: input.lastRun ?? null,
      runLog: input.runLog ?? [],
      versions: input.versions ?? [],
    });
    return { ok: true, entry: created };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "断语保存失败。";
    return { ok: false, entry: null, full: msg.includes(`${VERIFY_CLAIMS_MAX}`), error: msg };
  }
}

export function duplicateClaim(id: string): VerifyClaimEntry | null {
  const entry = listClaims(true).find((x) => x.id === id);
  if (!entry) return null;
  return createClaimEntry({
    title: `${entry.title}（副本）`.slice(0, 120),
    claim: structuredClone(entry.claim),
    source: entry.source ? structuredClone(entry.source) : null,
    ...(entry.quote ? { quote: entry.quote } : {}),
  });
}

/** Pre-registration lock: pins the canonical SHA-256 fingerprint before viewing full data. */
export function lockClaim(id: string, opts?: { viaCertificate?: boolean }): VerifyClaimEntry | null {
  const list = listClaims(true);
  const entry = list.find((x) => x.id === id);
  if (!entry) return null;
  const fp = fingerprint(entry.claim);
  if (entry.locked && entry.locked.fp === fp) return entry;
  return updateClaimEntry(id, {
    locked: { fp, at: Date.now(), ...(opts?.viaCertificate ? { viaCertificate: true } : {}) },
  });
}

/** Revises a locked claim by archiving the locked snapshot into append-only `versions[]` first. */
export function reviseLockedClaim(
  id: string,
  newClaim: VerifyClaimSpec,
  reason: string,
  newTitle?: string,
): VerifyClaimEntry | null {
  const entry = listClaims(true).find((x) => x.id === id);
  if (!entry) return null;
  const now = Date.now();
  const versions = [...(entry.versions || [])];
  if (entry.locked) {
    versions.unshift({
      fp: entry.locked.fp,
      lockedAt: entry.locked.at,
      retiredAt: now,
      reason: reason.trim().slice(0, 200) || "修订命题条件",
      sawResult: runConclusive(entry.lastRun),
      claim: entry.claim,
      lastRun: entry.lastRun,
      runLog: entry.runLog || [],
    });
  }
  const updated = updateClaimEntry(id, {
    title: newTitle ? newTitle.slice(0, 120) : entry.title,
    claim: newClaim,
    locked: null,
    lastRun: null,
    runLog: [],
    versions,
  });
  dropDraft(id);
  return updated;
}

/** Records a completed run into the claim, never letting an incomplete/trial run overwrite a conclusive run. */
export function recordClaimRun(id: string, run: VerifyRunRecord): VerifyClaimEntry | null {
  const entry = listClaims(true).find((x) => x.id === id);
  if (!entry) return null;
  const st0 = run.statements[0];
  const logItem: VerifyRunLogItem = {
    at: run.at,
    mode: run.mode,
    cases: run.cases,
    verdict: st0?.verdict || "none",
    ...(st0?.p ? { p: st0.p } : {}),
  };
  const nextLog = [logItem, ...(entry.runLog || [])].slice(0, RUN_LOG_MAX);
  const keepPrev = runConclusive(entry.lastRun) && !runConclusive(run);
  return updateClaimEntry(id, {
    lastRun: keepPrev ? entry.lastRun : run,
    runLog: nextLog,
  });
}

export function deleteClaimEntry(id: string): boolean {
  const list = listClaims(true);
  const target = list.find((x) => x.id === id);
  if (!target) return false;
  const trash = listTrashedClaims(true);
  const previous = trash.find((x) => x.id === id);
  const trashed = previous ? mergeClaimEntries(target, previous) : target;
  saveEntries(VERIFY_TRASH_KEY, [trashed, ...trash.filter((x) => x.id !== id)]);
  saveEntries(VERIFY_CLAIMS_KEY, list.filter((x) => x.id !== id), "断语已复制到回收站，本地断语库仍保留原条目，请重试删除。");
  return true;
}

export function listTrashedClaims(strict = false): VerifyClaimEntry[] {
  return readEntries(VERIFY_TRASH_KEY, strict);
}

export function permanentlyDeleteTrashedClaim(id: string): boolean {
  const trash = listTrashedClaims(true);
  const remaining = trash.filter((entry) => entry.id !== id);
  if (remaining.length === trash.length) return false;
  saveEntries(VERIFY_TRASH_KEY, remaining, "无法永久删除该命题，请检查本地存储后重试。");
  dropDraft(id);
  return true;
}

export function restoreTrashedClaim(id: string): VerifyClaimEntry | null {
  const trash = listTrashedClaims(true);
  const target = trash.find((x) => x.id === id);
  if (!target) return null;
  const existing = listClaims(true);
  const hit = existing.find((x) => x.id === id);
  if (!hit) checkClaimCapacity(existing);
  const restored = hit ? mergeClaimEntries(hit, target) : target;
  saveEntries(VERIFY_CLAIMS_KEY, [restored, ...existing.filter((x) => x.id !== id)]);
  saveEntries(VERIFY_TRASH_KEY, trash.filter((x) => x.id !== id), "断语库已收到该条目，回收站仍保留副本，请重试恢复。");
  return restored;
}

/** Union merge of two claim entries (audit versions[] + runLog[] preserved with zero loss). */
export function mergeClaimEntries(local: VerifyClaimEntry, incoming: VerifyClaimEntry): VerifyClaimEntry {
  if (!incoming || incoming.id !== local.id) return local;
  const seenLog = new Set<string>();
  const unionLog = [...(local.runLog || []), ...(incoming.runLog || [])]
    .filter((x) => {
      const k = `${x.at}:${x.mode}`;
      if (seenLog.has(k)) return false;
      seenLog.add(k);
      return true;
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, RUN_LOG_MAX);

  const byVer = new Map<string, VerifyClaimVersion>();
  for (const v of [...(local.versions || []), ...(incoming.versions || [])]) {
    const k = `${v.fp}@${v.lockedAt}`;
    if (!byVer.has(k)) byVer.set(k, v);
  }
  const localFp = local.locked?.fp || fingerprint(local.claim);
  const inFp = incoming.locked?.fp || fingerprint(incoming.claim);
  if (inFp !== localFp && (incoming.locked || incoming.lastRun)) {
    const k = `${inFp}@${incoming.locked?.at || 0}`;
    if (!byVer.has(k)) {
      byVer.set(k, {
        fp: inFp,
        lockedAt: incoming.locked?.at || 0,
        retiredAt: incoming.updatedAt || Date.now(),
        reason: "导入合并归档",
        sawResult: runConclusive(incoming.lastRun),
        claim: incoming.claim,
        lastRun: incoming.lastRun,
        runLog: incoming.runLog || [],
        fromRestore: true,
      });
    }
  }
  const bestRun =
    runConclusive(incoming.lastRun) && !runConclusive(local.lastRun) && inFp === localFp
      ? incoming.lastRun
      : local.lastRun || (inFp === localFp ? incoming.lastRun : null);

  return {
    ...local,
    locked: local.locked || (inFp === localFp ? incoming.locked : null),
    lastRun: bestRun,
    runLog: unionLog,
    versions: Array.from(byVer.values()).sort((a, b) => (b.retiredAt || b.lockedAt) - (a.retiredAt || a.lockedAt)),
    updatedAt: Math.max(local.updatedAt || 0, incoming.updatedAt || 0),
  };
}
