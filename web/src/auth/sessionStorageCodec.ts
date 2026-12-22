import type { Session, User } from "../types";

export const SESSION_KEY = "xuanyu.session";
export const SESSION_META_KEY = "xuanyu.session.meta";
export const PREFERRED_MODE_KEY = "xuanyu.session.preferredMode";

export type SessionPersistenceMode = "persistent" | "ephemeral";

export interface SessionMeta {
  mode: SessionPersistenceMode;
  savedAt: number;
}

export interface CookieSessionMarker {
  user: User;
  expiresIn: number;
  refreshTokenTransport: "cookie";
}

export interface VaultSessionMarker {
  user: User;
  accessToken: string;
  expiresIn: number;
  refreshTokenTransport: "vault";
}

export function isCookieSessionMarker(value: unknown): value is CookieSessionMarker {
  if (!value || typeof value !== "object") return false;
  const rec = value as Record<string, unknown>;
  return (
    rec.refreshTokenTransport === "cookie" &&
    !rec.accessToken &&
    !rec.refreshToken &&
    typeof rec.expiresIn === "number" &&
    Boolean(rec.user && typeof rec.user === "object")
  );
}

export function isVaultSessionMarker(value: unknown): value is VaultSessionMarker {
  if (!value || typeof value !== "object") return false;
  const rec = value as Record<string, unknown>;
  return (
    rec.refreshTokenTransport === "vault" &&
    typeof rec.accessToken === "string" &&
    rec.accessToken.length > 0 &&
    !rec.refreshToken &&
    typeof rec.expiresIn === "number" &&
    Boolean(rec.user && typeof rec.user === "object")
  );
}

export function parseSessionMeta(raw: string | null, fallbackMode: SessionPersistenceMode): SessionMeta {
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

export function serializeSessionForDisk(
  value: Session,
  options: { isCookieMode: boolean; useNativeVault: boolean },
): string {
  if (options.isCookieMode) {
    const marker: CookieSessionMarker = {
      user: value.user,
      expiresIn: value.expiresIn,
      refreshTokenTransport: "cookie",
    };
    return JSON.stringify(marker);
  }
  if (options.useNativeVault) {
    const marker: VaultSessionMarker = {
      user: value.user,
      accessToken: value.accessToken,
      expiresIn: value.expiresIn,
      refreshTokenTransport: "vault",
    };
    return JSON.stringify(marker);
  }
  return JSON.stringify(value);
}

export function hasPersistedCookieSessionMarker(): boolean {
  const getters = [
    () => {
      try {
        return localStorage.getItem(SESSION_KEY);
      } catch {
        return null;
      }
    },
    () => {
      try {
        return sessionStorage.getItem(SESSION_KEY);
      } catch {
        return null;
      }
    },
  ];
  for (const get of getters) {
    const raw = get();
    if (!raw) continue;
    try {
      if (isCookieSessionMarker(JSON.parse(raw))) return true;
    } catch {
      /* Ignore malformed entry */
    }
  }
  return false;
}
