import {
  activeAccount,
  applicationRequest,
  getSession,
  getSessionGeneration,
  isSessionCurrent,
  setSession,
  writeSession,
} from "../api";
import type { User } from "../types";

export type ActiveDeviceSession = {
  id: string;
  current: boolean;
  deviceLabel: string;
  platform: string;
  authMethod: string;
  location: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseActiveDeviceSession(value: unknown): ActiveDeviceSession | null {
  if (!isObject(value)) return null;
  if (
    typeof value.id !== "string" || !value.id ||
    typeof value.current !== "boolean" ||
    typeof value.deviceLabel !== "string" ||
    typeof value.platform !== "string" ||
    typeof value.authMethod !== "string" ||
    typeof value.location !== "string" ||
    typeof value.createdAt !== "string" ||
    typeof value.lastSeenAt !== "string" ||
    typeof value.expiresAt !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    current: value.current,
    deviceLabel: value.deviceLabel,
    platform: value.platform,
    authMethod: value.authMethod,
    location: value.location,
    createdAt: value.createdAt,
    lastSeenAt: value.lastSeenAt,
    expiresAt: value.expiresAt,
  };
}

export async function updateAccountDisplayName(
  displayName: string,
  signal?: AbortSignal,
): Promise<User> {
  const generation = getSessionGeneration();
  const response = await applicationRequest<unknown>(
    "/me",
    "PATCH",
    { displayName },
    true,
    1,
    signal,
    "required",
  );
  if (!activeAccount(response)) {
    throw new Error("账号服务返回了无效的账号信息，请重试。");
  }
  const session = getSession();
  if (session && session.user.id === response.id && isSessionCurrent(generation)) {
    writeSession({ ...session, user: response });
  }
  return response;
}

export async function listAccountSessions(
  signal?: AbortSignal,
): Promise<{ sessions: ActiveDeviceSession[]; total: number }> {
  const result = await applicationRequest<unknown>(
    "/auth/sessions",
    "GET",
    undefined,
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(result) || !Array.isArray(result.sessions)) {
    throw new Error("账号服务返回了无效的设备列表，请重试。");
  }
  const sessions: ActiveDeviceSession[] = [];
  for (const item of result.sessions) {
    const parsed = parseActiveDeviceSession(item);
    if (!parsed) throw new Error("账号服务返回了无效的设备会话数据，请重试。");
    sessions.push(parsed);
  }
  const total =
    typeof result.total === "number" && Number.isSafeInteger(result.total) && result.total >= 0
      ? result.total
      : sessions.length;
  return { sessions, total };
}

export async function revokeAccountSession(
  sessionId: string,
  signal?: AbortSignal,
): Promise<{ revokedCurrent: boolean }> {
  const result = await applicationRequest<unknown>(
    `/auth/sessions/${encodeURIComponent(sessionId)}`,
    "DELETE",
    undefined,
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(result) || result.ok !== true || typeof result.revokedCurrent !== "boolean") {
    throw new Error("账号服务返回了无效的设备下线结果，请重试。");
  }
  if (result.revokedCurrent) {
    setSession(null);
  }
  return { revokedCurrent: result.revokedCurrent };
}

export async function revokeOtherAccountSessions(signal?: AbortSignal): Promise<number> {
  const result = await applicationRequest<unknown>(
    "/auth/sessions/revoke-others",
    "POST",
    undefined,
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(result) || result.ok !== true) {
    throw new Error("账号服务返回了无效的操作结果，请重试。");
  }
  return typeof result.revokedCount === "number" && Number.isSafeInteger(result.revokedCount)
    ? result.revokedCount
    : 0;
}
