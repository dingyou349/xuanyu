import type { Session } from "../types";
import { readSessionBackup, writeSessionBackup } from "./sessionBackupIdb";

const SESSION_KEY = "xuanyu.session";
const SESSION_META_KEY = "xuanyu.session.meta";
const PREFERRED_MODE_KEY = "xuanyu.session.preferredMode";

export type SessionPersistenceMode = "persistent" | "ephemeral";

interface SessionMeta {
  mode: SessionPersistenceMode;
  savedAt: number;
}

let memorySession: Session | null = null;
let memoryMeta: SessionMeta = { mode: "persistent", savedAt: 0 };
let storageBridgeBound = false;
let backupHydrationDone = false;

function readPreferredMode(): SessionPersistenceMode {
  try {
    const raw = sessionStorage.getItem(PREFERRED_MODE_KEY);
    if (raw === "ephemeral") return "ephemeral";
  } catch { /* Restricted WebView */ }
  return "persistent";
}

/** Remember whether the next login (including OAuth redirect/popup return) stays signed in across restarts. */
export function setPreferredSessionPersistence(mode: SessionPersistenceMode): void {
  try {
    if (mode === "ephemeral") sessionStorage.setItem(PREFERRED_MODE_KEY, "ephemeral");
    else sessionStorage.removeItem(PREFERRED_MODE_KEY);
  } catch { /* Restricted WebView */ }
}

export function getPreferredSessionPersistence(): SessionPersistenceMode {
  return readPreferredMode();
}

function parseMeta(raw: string | null, fallbackMode: SessionPersistenceMode): SessionMeta {
  if (!raw) return { mode: fallbackMode, savedAt: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<SessionMeta> | null;
    const mode: SessionPersistenceMode = parsed?.mode === "ephemeral" ? "ephemeral" : "persistent";
    const savedAt = typeof parsed?.savedAt === "number" && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
    return { mode, savedAt };
  } catch {
    return { mode: fallbackMode, savedAt: 0 };
  }
}

export function getSessionPersistenceMode(): SessionPersistenceMode {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) {
      const meta = parseMeta(sessionStorage.getItem(SESSION_META_KEY), "ephemeral");
      if (meta.mode === "ephemeral") return "ephemeral";
    }
  } catch { /* Restricted WebView */ }
  try {
    if (localStorage.getItem(SESSION_KEY)) {
      return "persistent";
    }
  } catch { /* Restricted WebView */ }
  return memorySession ? memoryMeta.mode : readPreferredMode();
}

export function getSessionSavedAt(): number | null {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) {
      const meta = parseMeta(sessionStorage.getItem(SESSION_META_KEY), "ephemeral");
      if (meta.savedAt > 0) return meta.savedAt;
    }
  } catch { /* Restricted WebView */ }
  try {
    if (localStorage.getItem(SESSION_KEY)) {
      const meta = parseMeta(localStorage.getItem(SESSION_META_KEY), "persistent");
      if (meta.savedAt > 0) return meta.savedAt;
    }
  } catch { /* Restricted WebView */ }
  return memoryMeta.savedAt > 0 ? memoryMeta.savedAt : null;
}

export function readPersistedSession(parse: (value: unknown) => Session | null): Session | null {
  let readable = false;
  let raw: string | null = null;
  let sourceMode: SessionPersistenceMode = "persistent";
  let sourceSavedAt = 0;

  try {
    raw = localStorage.getItem(SESSION_KEY);
    readable = true;
    if (raw) {
      const meta = parseMeta(localStorage.getItem(SESSION_META_KEY), "persistent");
      sourceMode = "persistent";
      sourceSavedAt = meta.savedAt;
    }
  } catch { /* Restricted WebView or private mode */ }

  if (!raw) {
    try {
      const tabRaw = sessionStorage.getItem(SESSION_KEY);
      readable = true;
      if (tabRaw) {
        const meta = parseMeta(sessionStorage.getItem(SESSION_META_KEY), "persistent");
        raw = tabRaw;
        if (meta.mode === "ephemeral") {
          sourceMode = "ephemeral";
          sourceSavedAt = meta.savedAt;
        } else {
          // Legacy sessionStorage migration from older builds -> promote to localStorage
          sourceMode = "persistent";
          sourceSavedAt = meta.savedAt || Date.now();
          try {
            localStorage.setItem(SESSION_KEY, tabRaw);
            localStorage.setItem(SESSION_META_KEY, JSON.stringify({ mode: "persistent", savedAt: sourceSavedAt }));
            sessionStorage.removeItem(SESSION_KEY);
            sessionStorage.removeItem(SESSION_META_KEY);
          } catch { /* Ignore migration failure */ }
        }
      }
    } catch { /* Restricted WebView */ }
  }

  if (!readable) return memorySession;
  if (!raw) {
    memorySession = null;
    memoryMeta = { mode: readPreferredMode(), savedAt: 0 };
    return null;
  }
  try {
    const parsed = parse(JSON.parse(raw));
    memorySession = parsed;
    memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt };
    return parsed;
  } catch {
    memorySession = null;
    memoryMeta = { mode: "persistent", savedAt: 0 };
    return null;
  }
}

export function writePersistedSession(
  value: Session | null,
  modeOverride?: SessionPersistenceMode,
): void {
  const now = Date.now();
  if (!value) {
    memorySession = null;
    memoryMeta = { mode: "persistent", savedAt: 0 };
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_META_KEY);
    } catch { /* Restricted WebView */ }
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_META_KEY);
      sessionStorage.removeItem(PREFERRED_MODE_KEY);
    } catch { /* Ignore */ }
    void writeSessionBackup(null, 0);
    window.dispatchEvent(new Event("xuanyu:session"));
    return;
  }

  const effectiveMode: SessionPersistenceMode =
    modeOverride ?? (memorySession ? memoryMeta.mode : readPreferredMode());
  const serialized = JSON.stringify(value);
  const metaJson = JSON.stringify({ mode: effectiveMode, savedAt: now } satisfies SessionMeta);

  memorySession = value;
  memoryMeta = { mode: effectiveMode, savedAt: now };

  if (effectiveMode === "ephemeral") {
    try {
      sessionStorage.setItem(SESSION_KEY, serialized);
      sessionStorage.setItem(SESSION_META_KEY, metaJson);
    } catch { /* Restricted WebView falls back to in-memory session */ }
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_META_KEY);
    } catch { /* Ignore */ }
    void writeSessionBackup(null, 0);
  } else {
    try {
      localStorage.setItem(SESSION_KEY, serialized);
      localStorage.setItem(SESSION_META_KEY, metaJson);
    } catch { /* Restricted WebView falls back to in-memory session */ }
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_META_KEY);
      sessionStorage.removeItem(PREFERRED_MODE_KEY);
    } catch { /* Ignore */ }
    void writeSessionBackup(value, now);
  }

  window.dispatchEvent(new Event("xuanyu:session"));
}

/**
 * Cold-start recovery: if Safari/WebView evicted localStorage while IndexedDB retained
 * the persistent session mirror, silently restore it back into localStorage.
 */
export async function hydratePersistedSessionFromBackup(
  parse: (value: unknown) => Session | null,
): Promise<Session | null> {
  if (backupHydrationDone) return readPersistedSession(parse);
  backupHydrationDone = true;
  const existing = readPersistedSession(parse);
  if (existing) {
    if (getSessionPersistenceMode() === "persistent") {
      void writeSessionBackup(existing, getSessionSavedAt() ?? Date.now());
    }
    return existing;
  }
  const backup = await readSessionBackup(parse);
  if (!backup) return null;
  // Re-check in case another tab or user signed in while reading IndexedDB.
  const current = readPersistedSession(parse);
  if (current) return current;
  memorySession = backup.session;
  memoryMeta = { mode: "persistent", savedAt: backup.savedAt };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(backup.session));
    localStorage.setItem(
      SESSION_META_KEY,
      JSON.stringify({ mode: "persistent", savedAt: backup.savedAt } satisfies SessionMeta),
    );
  } catch { /* Restricted WebView */ }
  window.dispatchEvent(new Event("xuanyu:session"));
  return backup.session;
}

export function bindCrossTabSessionSync(
  parse: (value: unknown) => Session | null,
  onExternalChange: (prev: Session | null, next: Session | null) => void,
): void {
  if (storageBridgeBound || typeof window === "undefined") return;
  storageBridgeBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY && event.key !== null) return;
    // Ignore localStorage broadcasts while this tab is intentionally running an ephemeral session.
    if (memorySession && memoryMeta.mode === "ephemeral") return;
    let next: Session | null = null;
    if (event.newValue) {
      try { next = parse(JSON.parse(event.newValue)); } catch { next = null; }
    }
    const prev = memorySession;
    memorySession = next;
    memoryMeta = { mode: "persistent", savedAt: next ? Date.now() : 0 };
    onExternalChange(prev, next);
  });
}
