import type { Session } from "../types";
import { requireApplicationApiBase } from "../api/applicationClient";
import {
  getSession,
  getSessionGeneration,
  getSessionSavedAt,
  hasPersistedCookieSessionMarker,
  hydrateSessionBackup,
  refreshSessionSingleFlight,
  restoreCookieSessionOnBoot,
} from "../api/sessionState";

const REFRESH_LEAD_MS = 120_000;
const RESUME_REFRESH_LEAD_MS = 180_000;
const MIN_TIMER_DELAY_MS = 15_000;
const FOCUS_THROTTLE_MS = 30_000;

/**
 * Decode JWT `exp` claim (milliseconds) without verifying signature on the client.
 * Falls back to `savedAt + expiresIn * 1000` for opaque/test tokens.
 */
export function resolveAccessTokenExpiryMs(session: Session): number | null {
  const parts = session.accessToken.split(".");
  if (parts.length === 3 && parts[1]) {
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded)) as { exp?: unknown };
      if (typeof payload.exp === "number" && Number.isFinite(payload.exp) && payload.exp > 0) {
        return payload.exp * 1000;
      }
    } catch {
      /* Fall back to savedAt + expiresIn */
    }
  }
  const savedAt = getSessionSavedAt();
  if (savedAt && session.expiresIn > 0) {
    return savedAt + session.expiresIn * 1000;
  }
  return null;
}

/** Decode JWT `exp` claim for refresh token (milliseconds) when available. */
export function resolveRefreshTokenExpiryMs(session: Session): number | null {
  if (!session.refreshToken) return null;
  const parts = session.refreshToken.split(".");
  if (parts.length === 3 && parts[1]) {
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded)) as { exp?: unknown };
      if (typeof payload.exp === "number" && Number.isFinite(payload.exp) && payload.exp > 0) {
        return payload.exp * 1000;
      }
    } catch {
      /* Ignore opaque refresh tokens */
    }
  }
  return null;
}

/**
 * Mounts proactive silent session keepalive:
 * - Restores persistent session from IndexedDB mirror if localStorage was evicted
 * - Pre-refreshes access token ~2 min before expiry while the tab is visible & online
 * - Silently renews expired/near-expiry tokens when returning to the tab or regaining network
 * Network outages never clear the session; only an authoritative 401 with unchanged refreshToken does.
 */
export function startSessionKeepalive(): () => void {
  if (typeof window === "undefined") return () => {};

  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastResumeCheck = 0;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const silentRefreshIfNeeded = async (leadMs: number) => {
    if (disposed) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const session = getSession();
    if (!session) {
      if (hasPersistedCookieSessionMarker()) {
        try {
          await restoreCookieSessionOnBoot(requireApplicationApiBase());
        } catch {
          // Keep marker intact across transient network outages.
        } finally {
          if (!disposed) scheduleNext();
        }
      }
      return;
    }
    const expMs = resolveAccessTokenExpiryMs(session);
    if (expMs === null) return;
    if (expMs - Date.now() > leadMs) return;

    const generation = getSessionGeneration();
    try {
      const origin = requireApplicationApiBase();
      await refreshSessionSingleFlight(session, origin, generation);
    } catch {
      // Transient network errors or already-handled 401s must stay silent in background keepalive.
    } finally {
      if (!disposed) scheduleNext();
    }
  };

  const scheduleNext = () => {
    clearTimer();
    if (disposed) return;
    const session = getSession();
    if (!session) return;
    const expMs = resolveAccessTokenExpiryMs(session);
    if (expMs === null) return;
    const remaining = expMs - Date.now();
    if (remaining <= REFRESH_LEAD_MS) {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") {
        timer = setTimeout(() => {
          void silentRefreshIfNeeded(REFRESH_LEAD_MS);
        }, MIN_TIMER_DELAY_MS);
      }
      return;
    }
    const delay = Math.max(MIN_TIMER_DELAY_MS, Math.min(remaining - REFRESH_LEAD_MS, 24 * 60 * 60 * 1000));
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void silentRefreshIfNeeded(REFRESH_LEAD_MS);
    }, delay);
  };

  const handleResume = (force = false) => {
    if (disposed) return;
    const now = Date.now();
    if (!force && now - lastResumeCheck < FOCUS_THROTTLE_MS) return;
    lastResumeCheck = now;
    void silentRefreshIfNeeded(RESUME_REFRESH_LEAD_MS);
    scheduleNext();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      handleResume(true);
    }
  };
  const onOnline = () => handleResume(true);
  const onFocus = () => handleResume(false);
  const onSessionChange = () => scheduleNext();

  window.addEventListener("xuanyu:session", onSessionChange);
  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisibilityChange);

  // Hydrate backup / OS vault / HttpOnly cookie session on cold boot, then schedule proactive renewal.
  void hydrateSessionBackup().then(async (restored) => {
    if (disposed) return;
    if (restored) {
      void silentRefreshIfNeeded(RESUME_REFRESH_LEAD_MS);
    } else if (hasPersistedCookieSessionMarker()) {
      try {
        await restoreCookieSessionOnBoot(requireApplicationApiBase());
      } catch {
        // Transient network outage keeps cookie marker intact until online/focus resume.
      }
    }
    scheduleNext();
  });

  return () => {
    disposed = true;
    clearTimer();
    window.removeEventListener("xuanyu:session", onSessionChange);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
