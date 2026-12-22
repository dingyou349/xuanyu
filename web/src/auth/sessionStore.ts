import type { Session } from "../types";
import {
  deleteNativeVaultSecret,
  getNativeVaultSecret,
  isNativeVaultAvailable,
  NATIVE_VAULT_SLOTS,
  putNativeVaultSecret,
} from "../security/nativeVaultBridge";
import { readSessionBackup, writeSessionBackup } from "./sessionBackupIdb";
import {
  hasPersistedCookieSessionMarker,
  isCookieSessionMarker,
  isVaultSessionMarker,
  parseSessionMeta,
  PREFERRED_MODE_KEY,
  serializeSessionForDisk,
  SESSION_KEY,
  SESSION_META_KEY,
  type SessionMeta,
  type SessionPersistenceMode,
} from "./sessionStorageCodec";

export { hasPersistedCookieSessionMarker, type SessionPersistenceMode };

let memorySession: Session | null = null;
let memoryMeta: SessionMeta = { mode: "persistent", savedAt: 0 };
let storageBridgeBound = false;
let backupHydrationDone = false;

function readPreferredMode(): SessionPersistenceMode {
  try {
    if (sessionStorage.getItem(PREFERRED_MODE_KEY) === "ephemeral") return "ephemeral";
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

export function getSessionPersistenceMode(): SessionPersistenceMode {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) {
      if (parseSessionMeta(sessionStorage.getItem(SESSION_META_KEY), "ephemeral").mode === "ephemeral") {
        return "ephemeral";
      }
    }
  } catch { /* Restricted WebView */ }
  try {
    if (localStorage.getItem(SESSION_KEY)) return "persistent";
  } catch { /* Restricted WebView */ }
  return memorySession ? memoryMeta.mode : readPreferredMode();
}

export function getSessionSavedAt(): number | null {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) {
      const meta = parseSessionMeta(sessionStorage.getItem(SESSION_META_KEY), "ephemeral");
      if (meta.savedAt > 0) return meta.savedAt;
    }
  } catch { /* Restricted WebView */ }
  try {
    if (localStorage.getItem(SESSION_KEY)) {
      const meta = parseSessionMeta(localStorage.getItem(SESSION_META_KEY), "persistent");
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
      sourceSavedAt = parseSessionMeta(localStorage.getItem(SESSION_META_KEY), "persistent").savedAt;
    }
  } catch { /* Restricted WebView */ }

  if (!raw) {
    try {
      const tabRaw = sessionStorage.getItem(SESSION_KEY);
      readable = true;
      if (tabRaw) {
        const meta = parseSessionMeta(sessionStorage.getItem(SESSION_META_KEY), "persistent");
        raw = tabRaw;
        if (meta.mode === "ephemeral") {
          sourceMode = "ephemeral";
          sourceSavedAt = meta.savedAt;
        } else {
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
    const parsedRaw: unknown = JSON.parse(raw);
    if (isCookieSessionMarker(parsedRaw)) {
      if (
        memorySession &&
        memorySession.refreshTokenTransport === "cookie" &&
        memorySession.user.id === parsedRaw.user.id &&
        memorySession.accessToken
      ) {
        memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt || memoryMeta.savedAt };
        return memorySession;
      }
      memorySession = null;
      memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt };
      return null;
    }
    if (isVaultSessionMarker(parsedRaw)) {
      if (memorySession && memorySession.user.id === parsedRaw.user.id && memorySession.refreshToken) {
        const merged = parse({
          user: parsedRaw.user,
          accessToken: memorySession.accessToken || parsedRaw.accessToken,
          refreshToken: memorySession.refreshToken,
          expiresIn: parsedRaw.expiresIn,
          refreshTokenTransport: "token",
        });
        memorySession = merged;
        memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt || memoryMeta.savedAt };
        return merged;
      }
      memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt };
      return null;
    }
    const parsed = parse(parsedRaw);
    memorySession = parsed;
    memoryMeta = { mode: sourceMode, savedAt: sourceSavedAt };
    return parsed;
  } catch {
    memorySession = null;
    memoryMeta = { mode: "persistent", savedAt: 0 };
    return null;
  }
}

export function writePersistedSession(value: Session | null, modeOverride?: SessionPersistenceMode): void {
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
    if (isNativeVaultAvailable()) void deleteNativeVaultSecret(NATIVE_VAULT_SLOTS.AUTH_REFRESH);
    window.dispatchEvent(new Event("xuanyu:session"));
    return;
  }

  const effectiveMode: SessionPersistenceMode = modeOverride ?? (memorySession ? memoryMeta.mode : readPreferredMode());
  const isCookieMode = value.refreshTokenTransport === "cookie";
  const useNativeVault = !isCookieMode && isNativeVaultAvailable() && Boolean(value.refreshToken);
  if (useNativeVault) void putNativeVaultSecret(NATIVE_VAULT_SLOTS.AUTH_REFRESH, value.refreshToken);

  const serialized = serializeSessionForDisk(value, { isCookieMode, useNativeVault });
  const metaJson = JSON.stringify({ mode: effectiveMode, savedAt: now } satisfies SessionMeta);
  memorySession = value;
  memoryMeta = { mode: effectiveMode, savedAt: now };

  if (effectiveMode === "ephemeral") {
    try {
      sessionStorage.setItem(SESSION_KEY, serialized);
      sessionStorage.setItem(SESSION_META_KEY, metaJson);
    } catch { /* Restricted WebView */ }
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_META_KEY);
    } catch { /* Ignore */ }
    void writeSessionBackup(null, 0);
  } else {
    try {
      localStorage.setItem(SESSION_KEY, serialized);
      localStorage.setItem(SESSION_META_KEY, metaJson);
    } catch { /* Restricted WebView */ }
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_META_KEY);
      sessionStorage.removeItem(PREFERRED_MODE_KEY);
    } catch { /* Ignore */ }
    if (isCookieMode || useNativeVault) void writeSessionBackup(null, 0);
    else void writeSessionBackup(value, now);
  }
  window.dispatchEvent(new Event("xuanyu:session"));
}

/** Cold-start recovery from native OS vault (Tauri) or IndexedDB mirror (legacy browser token mode). */
export async function hydratePersistedSessionFromBackup(
  parse: (value: unknown) => Session | null,
): Promise<Session | null> {
  if (backupHydrationDone) return readPersistedSession(parse);
  backupHydrationDone = true;

  if (isNativeVaultAvailable()) {
    try {
      const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsedRaw: unknown = JSON.parse(raw);
        if (isVaultSessionMarker(parsedRaw)) {
          const vaultedRefresh = await getNativeVaultSecret(NATIVE_VAULT_SLOTS.AUTH_REFRESH);
          if (vaultedRefresh) {
            const restored = parse({
              user: parsedRaw.user,
              accessToken: parsedRaw.accessToken,
              refreshToken: vaultedRefresh,
              expiresIn: parsedRaw.expiresIn,
              refreshTokenTransport: "token",
            });
            if (restored) {
              memorySession = restored;
              window.dispatchEvent(new Event("xuanyu:session"));
              return restored;
            }
          }
        } else {
          const legacySession = parse(parsedRaw);
          if (legacySession && legacySession.refreshToken) {
            writePersistedSession(legacySession, getSessionPersistenceMode());
            return legacySession;
          }
        }
      }
    } catch { /* Ignore storage error */ }
  }

  if (hasPersistedCookieSessionMarker()) return readPersistedSession(parse);
  const existing = readPersistedSession(parse);
  if (existing) {
    if (getSessionPersistenceMode() === "persistent" && existing.refreshTokenTransport !== "cookie") {
      void writeSessionBackup(existing, getSessionSavedAt() ?? Date.now());
    }
    return existing;
  }
  const backup = await readSessionBackup(parse);
  if (!backup) return null;
  const current = readPersistedSession(parse);
  if (current) return current;
  if (isNativeVaultAvailable() && backup.session.refreshToken) {
    writePersistedSession(backup.session, "persistent");
    return backup.session;
  }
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

export function resetSessionBackupHydrationForTest(): void {
  backupHydrationDone = false;
  memorySession = null;
  memoryMeta = { mode: "persistent", savedAt: 0 };
}

export function bindCrossTabSessionSync(
  parse: (value: unknown) => Session | null,
  onExternalChange: (prev: Session | null, next: Session | null) => void,
): void {
  if (storageBridgeBound || typeof window === "undefined") return;
  storageBridgeBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY && event.key !== null) return;
    if (memorySession && memoryMeta.mode === "ephemeral") return;
    const prev = memorySession;
    let next: Session | null = null;
    if (event.newValue) {
      try {
        const parsedRaw: unknown = JSON.parse(event.newValue);
        if (isCookieSessionMarker(parsedRaw)) {
          if (
            prev &&
            prev.refreshTokenTransport === "cookie" &&
            prev.user.id === parsedRaw.user.id &&
            prev.accessToken
          ) {
            return;
          }
          next = null;
        } else {
          next = parse(parsedRaw);
        }
      } catch {
        next = null;
      }
    }
    memorySession = next;
    memoryMeta = { mode: "persistent", savedAt: next ? Date.now() : 0 };
    onExternalChange(prev, next);
  });
}
