import type { Session, User } from "../types";
import { isObject } from "../archive/types";
import { isOAuthProviderName, oauthProviderNames, type OAuthProviderName } from "../auth/oauthProviders";
import { parseAccountAvatar, type AccountAvatarData, type AccountAvatarUpdate } from "../auth/accountAvatarValidation";
import {
  activeAccount,
  getSession,
  getSessionGeneration,
  isSessionCurrent,
  markCurrentRefreshRevokeOnArrival,
  parseSession,
  requireCurrent,
  revokeAccountSession,
  setSession,
  writeSession,
} from "./sessionState";
import {
  api,
  applicationRequest,
  requireApplicationApiBase,
  type AccountAuthorization,
} from "./applicationClient";

export type { AccountAvatarData, AccountAvatarUpdate };

export type AuthenticateAccountInput =
  | { email: string; password: string; displayName?: string; turnstileToken?: string }
  | { username: string; password: string; displayName?: string; turnstileToken?: string }
  | { identifier: string; password: string };

export async function authenticateAccount(
  mode: "login" | "register",
  input: AuthenticateAccountInput,
  signal?: AbortSignal,
): Promise<Session> {
  const session = parseSession(await api<unknown>(`/auth/${mode}`, "POST", input, false, signal));
  if (!session) throw new Error("账号服务返回了无效会话，请重试");
  return session;
}

const accountAvatarPath = "/me/avatar?discordAvatar=1&qqAvatar=1&linuxdoAvatar=1";

export async function getAccountAvatar(signal?: AbortSignal): Promise<AccountAvatarData> {
  return parseAccountAvatar(
    await applicationRequest<unknown>(accountAvatarPath, "GET", undefined, true, 1, signal, "required"),
  );
}

export async function patchAccountAvatar(input: AccountAvatarUpdate, signal?: AbortSignal): Promise<AccountAvatarData> {
  return parseAccountAvatar(
    await applicationRequest<unknown>(accountAvatarPath, "PATCH", input, true, 1, signal, "required"),
  );
}

export type EmailCodePurpose = "login" | "register" | "reset" | "verify" | "change-email" | "set-password";
export type EmailCodeRequest =
  | { purpose: "login" | "register" | "reset"; email: string; turnstileToken?: string }
  | { purpose: "verify"; password: string }
  | { purpose: "set-password" }
  | { purpose: "change-email"; email: string; password?: string };
type EmailCompletion = { email: string; code: string } & (
  | { purpose: "login" }
  | { purpose: "register"; password: string; displayName?: string }
  | { purpose: "reset"; password: string }
);
export type EmailAuthStatus = {
  enabled: boolean;
  registrationRequiresCode: boolean;
  usernameEnabled?: boolean;
  smsEnabled?: boolean;
  phone?: string;
  canChangePhone?: boolean;
  emailVerified?: boolean;
  hasPassword?: boolean;
  canChangePassword?: boolean;
  canChangeEmail?: boolean;
  canManageUsername?: boolean;
  accountMergeAvailable?: boolean;
  activeSessionCount?: number;
  turnstileRequired?: boolean;
  turnstileSiteKey?: string;
};

const optBool = (v: unknown) => v === undefined || typeof v === "boolean";
const optStr = (v: unknown) => v === undefined || typeof v === "string";

export async function getEmailAuthStatus(authenticated: boolean, signal?: AbortSignal): Promise<EmailAuthStatus> {
  const result = await applicationRequest<unknown>(
    "/auth/email/status",
    "GET",
    undefined,
    authenticated,
    1,
    signal,
    authenticated ? "required" : "anonymous",
  );
  if (
    !isObject(result) ||
    typeof result.enabled !== "boolean" ||
    typeof result.registrationRequiresCode !== "boolean" ||
    !optBool(result.usernameEnabled) || !optBool(result.smsEnabled) || !optStr(result.phone) ||
    !optBool(result.canChangePhone) || !optBool(result.emailVerified) || !optBool(result.hasPassword) ||
    !optBool(result.canChangePassword) || !optBool(result.canChangeEmail) || !optBool(result.canManageUsername) ||
    !optBool(result.accountMergeAvailable) || !optBool(result.turnstileRequired) || !optStr(result.turnstileSiteKey) ||
    (result.activeSessionCount !== undefined &&
      (typeof result.activeSessionCount !== "number" || !Number.isSafeInteger(result.activeSessionCount) || result.activeSessionCount < 0))
  ) {
    throw new Error("账号服务返回了无效的邮箱验证状态。");
  }
  return {
    enabled: result.enabled,
    registrationRequiresCode: result.registrationRequiresCode,
    usernameEnabled: result.usernameEnabled as boolean | undefined,
    smsEnabled: result.smsEnabled === true,
    phone: authenticated && typeof result.phone === "string" && result.phone ? result.phone : undefined,
    canChangePhone: authenticated && result.canChangePhone === true,
    emailVerified: authenticated ? (result.emailVerified as boolean | undefined) : undefined,
    hasPassword: authenticated ? (result.hasPassword as boolean | undefined) : undefined,
    canChangePassword: authenticated ? (result.canChangePassword as boolean | undefined) : undefined,
    canChangeEmail: authenticated ? (result.canChangeEmail as boolean | undefined) : undefined,
    canManageUsername: authenticated ? (result.canManageUsername as boolean | undefined) : undefined,
    accountMergeAvailable: authenticated && result.accountMergeAvailable === true,
    activeSessionCount: authenticated && typeof result.activeSessionCount === "number" ? result.activeSessionCount : undefined,
    turnstileRequired: result.turnstileRequired === true,
    turnstileSiteKey: typeof result.turnstileSiteKey === "string" && result.turnstileSiteKey ? result.turnstileSiteKey : undefined,
  };
}

export async function sendEmailCode(input: EmailCodeRequest, signal?: AbortSignal) {
  const authenticated = input.purpose === "verify" || input.purpose === "set-password" || input.purpose === "change-email";
  const result = await applicationRequest<unknown>(
    "/auth/email/code",
    "POST",
    input,
    authenticated,
    1,
    signal,
    authenticated ? "required" : "anonymous",
  );
  if (
    !isObject(result) ||
    typeof result.expiresIn !== "number" ||
    !Number.isSafeInteger(result.expiresIn) ||
    result.expiresIn <= 0 ||
    typeof result.retryAfter !== "number" ||
    !Number.isSafeInteger(result.retryAfter) ||
    result.retryAfter <= 0
  ) {
    throw new Error("账号服务返回了无效的验证码发送回执。");
  }
  return { expiresIn: result.expiresIn, retryAfter: result.retryAfter };
}

export async function completeEmailAuth(input: EmailCompletion, signal?: AbortSignal): Promise<Session> {
  const response = await applicationRequest<unknown>("/auth/email/complete", "POST", input, false, 1, signal, "anonymous");
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}

export async function verifyAccountEmail(code: string, signal?: AbortSignal): Promise<void> {
  const response = await applicationRequest<unknown>(
    "/auth/email/complete",
    "POST",
    { purpose: "verify", code },
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(response) || response.verified !== true) throw new Error("账号服务返回了无效的邮箱验证结果。");
}

export async function changeAccountPassword(currentPassword: string, newPassword: string, signal?: AbortSignal): Promise<Session> {
  const response = await applicationRequest<unknown>(
    "/auth/password",
    "POST",
    { currentPassword, newPassword },
    true,
    1,
    signal,
    "required",
  );
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}

export async function completeAccountPasswordSetup(code: string, password: string, signal?: AbortSignal): Promise<Session> {
  const response = await applicationRequest<unknown>(
    "/auth/email/complete",
    "POST",
    { purpose: "set-password", code, password },
    true,
    1,
    signal,
    "required",
  );
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}

export async function completeAccountEmailChange(email: string, code: string, signal?: AbortSignal): Promise<Session> {
  const response = await applicationRequest<unknown>(
    "/auth/email/complete",
    "POST",
    { purpose: "change-email", email, code },
    true,
    1,
    signal,
    "required",
  );
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}

export async function updateAccountUsername(
  username: string,
  currentPassword?: string,
  signal?: AbortSignal,
): Promise<User> {
  const response = await applicationRequest<unknown>(
    "/auth/username",
    "POST",
    { username, ...(currentPassword ? { currentPassword } : {}) },
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(response) || !activeAccount(response.user)) {
    throw new Error("账号服务返回了无效的账号信息，请重试。");
  }
  return response.user;
}

export async function previewAccountMerge(existingAccessToken: string, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>(
    "/auth/account/merge/preview",
    "POST",
    { existingAccessToken },
    true,
    1,
    signal,
    "required",
  );
  if (
    !isObject(result) ||
    typeof result.email !== "string" ||
    !result.email ||
    (result.sourceEmail !== undefined && typeof result.sourceEmail !== "string") ||
    typeof result.archives !== "number" ||
    !Number.isSafeInteger(result.archives) ||
    result.archives < 0 ||
    !Array.isArray(result.providers) ||
    !result.providers.length ||
    !result.providers.every(isOAuthProviderName) ||
    typeof result.confirmation !== "string" ||
    !/^\d{10}\.[A-Za-z0-9_-]{43}$/.test(result.confirmation)
  ) {
    throw new Error("账号服务返回了无效的合并预览。");
  }
  return {
    email: result.email,
    sourceEmail: result.sourceEmail,
    archives: result.archives,
    providers: result.providers as OAuthProviderName[],
    confirmation: result.confirmation,
  };
}

export async function confirmAccountMerge(existingAccessToken: string, confirmation: string, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>(
    "/auth/account/merge/confirm",
    "POST",
    { existingAccessToken, confirmation },
    true,
    1,
    signal,
    "required",
  );
  if (!isObject(result) || result.merged !== true) throw new Error("账号服务返回了无效的合并结果。");
}

export type OAuthIntent = "login" | "link";
export type DesktopOAuthReturn = { port: number; token: string };
type OAuthStartInput = { challenge: string; display?: "mobile"; desktopReturn?: DesktopOAuthReturn; webReturnUrl?: string } & (
  | { intent: "login" }
  | { intent: "link"; password?: string }
);
export type OAuthEmailProof = { email: string; code: string };
type OAuthStart = { attemptId: string; authorizationUrl: string; expiresIn: number };
type OAuthFinish = { status: "pending" | "email-verification-required" | "linked" } | { status: "signed-in"; session: Session };

const oauthAuthorization = (intent: OAuthIntent): AccountAuthorization => (intent === "link" ? "required" : "anonymous");

export async function getOAuthStatus(intent: OAuthIntent, signal?: AbortSignal) {
  const result = await applicationRequest<unknown>(
    "/auth/oauth/providers",
    "GET",
    undefined,
    intent === "link",
    1,
    signal,
    oauthAuthorization(intent),
  );
  if (
    !isObject(result) ||
    typeof result.githubLinked !== "boolean" ||
    (result.googleLinked !== undefined && typeof result.googleLinked !== "boolean") ||
    (result.discordLinked !== undefined && typeof result.discordLinked !== "boolean") ||
    (result.qqLinked !== undefined && typeof result.qqLinked !== "boolean") ||
    (result.linuxdoLinked !== undefined && typeof result.linuxdoLinked !== "boolean") ||
    !Array.isArray(result.providers)
  ) {
    throw new Error("账号服务返回了无效的授权状态。");
  }
  const providers = result.providers;
  return {
    providers: oauthProviderNames.filter((provider) => providers.includes(provider)),
    linked: {
      github: intent === "link" && result.githubLinked,
      google: intent === "link" && result.googleLinked === true,
      discord: intent === "link" && result.discordLinked === true,
      qq: intent === "link" && result.qqLinked === true,
      linuxdo: intent === "link" && result.linuxdoLinked === true,
    },
    oauthBrowserOrigin: typeof result.oauthBrowserOrigin === "string" ? result.oauthBrowserOrigin : undefined,
    desktopOAuthReturn: result.desktopOAuthReturn === true,
  };
}

export async function startOAuth(provider: OAuthProviderName, input: OAuthStartInput, signal?: AbortSignal): Promise<OAuthStart> {
  const result = await applicationRequest<unknown>(
    `/auth/oauth/${provider}/start`,
    "POST",
    input,
    input.intent === "link",
    1,
    signal,
    oauthAuthorization(input.intent),
  );
  if (
    !isObject(result) ||
    typeof result.attemptId !== "string" ||
    !result.attemptId ||
    typeof result.authorizationUrl !== "string" ||
    typeof result.expiresIn !== "number" ||
    !Number.isSafeInteger(result.expiresIn) ||
    result.expiresIn <= 0 ||
    result.expiresIn > 300
  ) {
    throw new Error("账号服务返回了无效的授权请求。");
  }
  return { attemptId: result.attemptId, authorizationUrl: result.authorizationUrl, expiresIn: result.expiresIn };
}

export async function approveOAuthReturn(
  provider: OAuthProviderName,
  input: { attemptId: string; returnTicket: string; action: "approve" | "cancel" },
  signal?: AbortSignal,
): Promise<"approved" | "cancelled"> {
  const result = await applicationRequest<unknown>(`/auth/oauth/${provider}/approve`, "POST", input, false, 1, signal, "anonymous");
  if (isObject(result) && (result.status === "approved" || result.status === "cancelled")) return result.status;
  throw new Error("账号服务返回了无效的授权确认结果，请重试。");
}

export async function finishOAuth(
  provider: OAuthProviderName,
  intent: OAuthIntent,
  input: { attemptId: string; verifier: string; returnTicket?: string; emailRegistration?: OAuthEmailProof },
  signal?: AbortSignal,
): Promise<OAuthFinish> {
  const result = await applicationRequest<unknown>(
    `/auth/oauth/${provider}/finish`,
    "POST",
    input,
    intent === "link",
    1,
    signal,
    oauthAuthorization(intent),
  );
  if (isObject(result)) {
    if (result.status === "pending") return { status: "pending" };
    if (intent === "link" && result.status === "linked") return { status: "linked" };
    if (intent === "login" && result.status === "email-verification-required") return { status: "email-verification-required" };
    if (intent === "login" && result.status === "signed-in") {
      const session = parseSession(result.session);
      if (session) return { status: "signed-in", session };
    }
  }
  throw new Error("账号服务返回了无效的授权结果，请重试。");
}

export async function unlinkOAuthProvider(
  provider: OAuthProviderName,
  currentPassword?: string,
  signal?: AbortSignal,
): Promise<void> {
  const body = currentPassword ? { currentPassword } : undefined;
  const result = await applicationRequest<unknown>(`/auth/oauth/${provider}`, "DELETE", body, true, 1, signal, "required");
  if (!isObject(result) || result.unlinked !== true) {
    throw new Error("账号服务返回了无效的解绑结果，请重试。");
  }
}

export async function logoutAllSessions(signal?: AbortSignal): Promise<number> {
  const result = await applicationRequest<unknown>("/auth/logout-all", "POST", undefined, true, 1, signal, "required");
  markCurrentRefreshRevokeOnArrival();
  setSession(null);
  if (isObject(result) && typeof result.revokedCount === "number" && Number.isSafeInteger(result.revokedCount)) {
    return result.revokedCount;
  }
  return 0;
}

export async function refreshAccountProfile() {
  const generation = getSessionGeneration();
  const user = await api<unknown>("/me");
  const session = getSession();
  if (session && activeAccount(user) && user.id === session.user.id && isSessionCurrent(generation)) {
    writeSession({ ...session, user });
  }
}

/** Refresh an expired access token through the normal session path before streaming. */
export async function currentChatAccessToken(signal?: AbortSignal): Promise<string> {
  const generation = getSessionGeneration();
  if (!getSession()) throw new Error("请先登录后使用服务端模型");
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  await api("/me");
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const token = getSession()?.accessToken;
  requireCurrent(generation);
  if (!token) throw new Error("会话已过期，请重新登录");
  return token;
}

export async function logout() {
  const session = getSession();
  const hadPendingRefresh = markCurrentRefreshRevokeOnArrival();
  setSession(null);
  try {
    if (session) await revokeAccountSession(session, requireApplicationApiBase(), !hadPendingRefresh);
  } catch {}
}
