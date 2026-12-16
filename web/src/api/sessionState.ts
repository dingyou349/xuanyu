import type { Session, User } from "../types";
import { clearCloudWorkbenchViews } from "../routes/workbenchSession";
import {
  bindCrossTabSessionSync,
  getPreferredSessionPersistence,
  getSessionPersistenceMode,
  getSessionSavedAt,
  hydratePersistedSessionFromBackup,
  readPersistedSession,
  setPreferredSessionPersistence,
  writePersistedSession,
  type SessionPersistenceMode,
} from "../auth/sessionStore";
import { ApiError, readApiErrorPayload } from "./errors";
import { rawApiRequest } from "./httpTransport";

export const writeSession = writePersistedSession;
export {
  getPreferredSessionPersistence,
  getSessionPersistenceMode,
  getSessionSavedAt,
  setPreferredSessionPersistence,
  type SessionPersistenceMode,
};

let sessionGeneration = 0;
let refreshWork: { generation: number; promise: Promise<void>; revokeOnArrival: boolean } | null = null;

export function getSession(): Session | null {
  return readPersistedSession(parseSession);
}

export function hydrateSessionBackup(): Promise<Session | null> {
  return hydratePersistedSessionFromBackup(parseSession);
}

export function activeAccount(value: unknown): value is User {
  const user = value as Partial<User> | null;
  return Boolean(
    user &&
      typeof user.id === "string" &&
      user.id &&
      typeof user.email === "string" &&
      (user.email || user.role === "USER") &&
      (user.username === undefined || typeof user.username === "string") &&
      typeof user.displayName === "string" &&
      (user.role === "USER" || user.role === "ADMIN") &&
      user.status === "ACTIVE",
  );
}

export function parseSession(value: unknown): Session | null {
  const session = value as Partial<Session> | null;
  if (
    !session ||
    !activeAccount(session.user) ||
    typeof session.accessToken !== "string" ||
    !session.accessToken ||
    typeof session.refreshToken !== "string" ||
    !session.refreshToken ||
    typeof session.expiresIn !== "number" ||
    !Number.isSafeInteger(session.expiresIn) ||
    session.expiresIn <= 0
  ) {
    return null;
  }
  return {
    user: session.user,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
  };
}

export function setSession(value: Session | null, mode?: SessionPersistenceMode) {
  const current = getSession();
  if (
    !value ||
    current?.user.id !== value.user.id ||
    current?.accessToken !== value.accessToken ||
    current?.refreshToken !== value.refreshToken
  ) {
    sessionGeneration++;
    refreshWork = null;
    clearCloudWorkbenchViews();
  }
  writeSession(value, mode);
}

export const getSessionGeneration = () => sessionGeneration;

export const isSessionCurrent = (generation: number) => generation === sessionGeneration;

export function subscribeSession(onChange: () => void) {
  bindCrossTabSessionSync(parseSession, (prev, next) => {
    if (
      prev?.user.id !== next?.user.id ||
      prev?.accessToken !== next?.accessToken ||
      prev?.refreshToken !== next?.refreshToken
    ) {
      // Only bump generation and wipe cloud workbench views when account changes or logs out;
      // a same-user token rotation from another tab seamlessly updates tokens in place.
      const accountChanged = !next || prev?.user.id !== next.user.id;
      if (accountChanged) {
        sessionGeneration++;
        refreshWork = null;
        clearCloudWorkbenchViews();
      }
      window.dispatchEvent(new Event("xuanyu:session"));
    }
  });
  window.addEventListener("xuanyu:session", onChange);
  return () => window.removeEventListener("xuanyu:session", onChange);
}

export function requireCurrent(generation: number) {
  if (!isSessionCurrent(generation)) throw Error("会话已变更，请重新操作");
}

export function markCurrentRefreshRevokeOnArrival(): boolean {
  const pending = refreshWork?.generation === getSessionGeneration() ? refreshWork : null;
  if (pending) pending.revokeOnArrival = true;
  return Boolean(pending);
}

export async function revokeAccountSession(session: Session, origin: string, recoverExpired = false) {
  try {
    const result = await rawApiRequest("/auth/logout", "POST", session, undefined, undefined, origin, true);
    if (!recoverExpired || result.response.status !== 401) return;
    const refreshed = await rawApiRequest(
      "/auth/refresh",
      "POST",
      null,
      { refreshToken: session.refreshToken },
      undefined,
      origin,
      true,
    );
    const renewed = refreshed.response.ok ? parseSession(refreshed.data) : null;
    if (renewed?.user.id === session.user.id) {
      await rawApiRequest("/auth/logout", "POST", renewed, undefined, undefined, origin, true);
    }
  } catch {}
}

/**
 * Coordinates token rotation across browser tabs using the Web Locks API when available,
 * preventing simultaneous tabs from racing against single-use refresh token rotation.
 */
async function withCrossTabRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks && typeof locks.request === "function") {
    return locks.request("xuanyu.auth.refresh", { mode: "exclusive" }, task);
  }
  return task();
}

function hasAnotherTabRotated(latest: Session | null, target: Session): boolean {
  return Boolean(
    latest &&
      latest.user.id === target.user.id &&
      (latest.accessToken !== target.accessToken || latest.refreshToken !== target.refreshToken),
  );
}

export async function refreshSessionSingleFlight(
  session: Session,
  v1Origin: string,
  generation: number,
  signal?: AbortSignal,
): Promise<void> {
  if (getSession()?.accessToken !== session.accessToken) return;
  if (!refreshWork || refreshWork.generation !== generation) {
    const work = { generation, promise: Promise.resolve(), revokeOnArrival: false };
    work.promise = (async () => {
      try {
        await withCrossTabRefreshLock(async () => {
          requireCurrent(generation);
          // Re-check persisted storage inside the lock: if a sibling tab rotated tokens
          // while we were waiting, adopt the newer session immediately without re-sending.
          const latestBefore = getSession();
          if (hasAnotherTabRotated(latestBefore, session)) {
            return;
          }
          if (!latestBefore || latestBefore.user.id !== session.user.id) {
            requireCurrent(generation);
            throw new ApiError("会话已变更，请重新登录", 401, "UNAUTHORIZED");
          }

          const refreshed = await rawApiRequest(
            "/auth/refresh",
            "POST",
            null,
            { refreshToken: latestBefore.refreshToken },
            undefined,
            v1Origin,
            true,
          );
          const next = refreshed.response.ok ? parseSession(refreshed.data) : null;
          if (work.revokeOnArrival && next?.user.id === session.user.id) {
            void revokeAccountSession(next, v1Origin);
          }
          requireCurrent(generation);
          if (!refreshed.response.ok) {
            // Re-check storage before wiping: a concurrent tab may have committed a newer
            // rotated session while this request was in flight.
            const latestAfter = getSession();
            if (hasAnotherTabRotated(latestAfter, latestBefore)) {
              return;
            }
            if (refreshed.response.status === 401) setSession(null);
            const errorPayload = readApiErrorPayload(refreshed.data);
            throw new ApiError(
              errorPayload.message ||
                (refreshed.response.status === 401 ? "会话已过期，请重新登录" : "暂时无法恢复会话，请稍后重试"),
              refreshed.response.status,
              errorPayload.code,
            );
          }
          if (!next || next.user.id !== session.user.id) throw Error("账号服务返回了无效会话，请重试");
          writeSession(next);
        });
      } finally {
        if (refreshWork === work) refreshWork = null;
      }
    })();
    refreshWork = work;
  }
  await refreshWork.promise;
  requireCurrent(generation);
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
}
