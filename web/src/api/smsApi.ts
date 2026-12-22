import type { Session } from "../types";
import { isObject } from "../archive/types";
import { applicationRequest } from "./applicationClient";
import { parseSession } from "./sessionState";

export type SmsCodePurpose = "login" | "bind-phone" | "change-phone";

export type SmsCodeRequest =
  | { purpose: "login"; phone: string; turnstileToken?: string }
  | { purpose: "bind-phone"; phone: string }
  | { purpose: "change-phone"; phone: string; password?: string };

export interface SmsAuthStatus {
  enabled: boolean;
  codeTtlSeconds: number;
  cooldownSeconds: number;
  phone?: string;
  phoneBound?: boolean;
  canChangePhone?: boolean;
  turnstileRequired?: boolean;
  turnstileSiteKey?: string;
}

export async function getSmsAuthStatus(authenticated: boolean, signal?: AbortSignal): Promise<SmsAuthStatus> {
  const result = await applicationRequest<unknown>(
    "/auth/sms/status",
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
    typeof result.codeTtlSeconds !== "number" ||
    typeof result.cooldownSeconds !== "number" ||
    (result.phone !== undefined && typeof result.phone !== "string") ||
    (result.phoneBound !== undefined && typeof result.phoneBound !== "boolean") ||
    (result.canChangePhone !== undefined && typeof result.canChangePhone !== "boolean") ||
    (result.turnstileRequired !== undefined && typeof result.turnstileRequired !== "boolean") ||
    (result.turnstileSiteKey !== undefined && typeof result.turnstileSiteKey !== "string")
  ) {
    throw new Error("账号服务返回了无效的短信验证状态。");
  }
  return {
    enabled: result.enabled,
    codeTtlSeconds: result.codeTtlSeconds,
    cooldownSeconds: result.cooldownSeconds,
    phone: authenticated && result.phone ? result.phone : undefined,
    phoneBound: authenticated && result.phoneBound === true,
    canChangePhone: authenticated && result.canChangePhone === true,
    turnstileRequired: result.turnstileRequired === true,
    turnstileSiteKey: result.turnstileSiteKey || undefined,
  };
}

export async function sendSmsCode(
  input: SmsCodeRequest,
  signal?: AbortSignal,
): Promise<{ expiresIn: number; retryAfter: number }> {
  const authenticated = input.purpose === "bind-phone" || input.purpose === "change-phone";
  const result = await applicationRequest<unknown>(
    "/auth/sms/code",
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
    throw new Error("账号服务返回了无效的短信发送回执。");
  }
  return { expiresIn: result.expiresIn, retryAfter: result.retryAfter };
}

export async function completeSmsAuth(
  input: { purpose: SmsCodePurpose; phone: string; code: string },
  signal?: AbortSignal,
): Promise<Session> {
  const authenticated = input.purpose === "bind-phone" || input.purpose === "change-phone";
  const response = await applicationRequest<unknown>(
    "/auth/sms/complete",
    "POST",
    input,
    authenticated,
    1,
    signal,
    authenticated ? "required" : "anonymous",
  );
  const session = parseSession(response);
  if (!session) throw new Error("账号服务返回了无效会话，请重试。");
  return session;
}
