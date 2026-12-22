import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, isSessionCurrent, sendSmsCode, type SmsCodePurpose } from "../api";
import { cnPhoneSchema } from "../components/shared/form/schemas";
import { validateWithSchema } from "../components/shared/form/xuanyuForm";
import { emailAuthFailure } from "./useEmailAuth";

const DEFAULT_SMS_RESEND_SECONDS = 60;
const SMS_DELIVERY_STORAGE_KEY = "xuanyu.auth.sms.v1";

export function normalizeChinaMobileInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.startsWith("86") && digits.length > 11) {
    return digits.slice(2, 13);
  }
  return digits.slice(0, 11);
}

export function validChinaMobile(digits: string): boolean {
  return validateWithSchema(cnPhoneSchema, digits).ok;
}

export function smsAuthFailure(failure: unknown): string {
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "SMS_AUTH_DISABLED":
        return "短信验证码登录暂未开启，请使用其他方式登录。";
      case "SMS_DELIVERY_UNAVAILABLE":
        return "短信暂时无法发出，请稍后重试。";
      case "SMS_CODE_INVALID":
        return "短信验证码无效或已过期，请核对后重试或重新获取。";
      case "SMS_CODE_LOCKED":
        return "验证码错误次数过多，请重新获取短信验证码。";
      case "SMS_CODE_COOLDOWN":
        return failure.message || "获取过于频繁，请稍后再试。";
      case "PHONE_INVALID":
        return "请输入有效的 11 位中国大陆手机号。";
      case "PHONE_ALREADY_BOUND":
        return "该手机号已绑定其他玄语账号，请更换手机号或直接使用该手机号登录。";
      case "PHONE_ALREADY_SET":
        return "当前账号已绑定手机号，请使用更换手机号功能。";
      case "PHONE_UNCHANGED":
        return "新手机号与当前绑定手机号相同。";
      case "PHONE_CHANGE_UNAVAILABLE":
        return "管理员账号暂不支持绑定或更换手机号。";
      case "PHONE_LOGIN_UNAVAILABLE":
        return "管理员账号请使用邮箱与密码登录。";
    }
  }
  return emailAuthFailure(failure);
}

type Operation = "sending" | "submitting";
type SmsDelivery = { resendAt: number; expiresAt?: number; note?: string; error?: string };

function readStoredSmsDeliveries(): Record<string, SmsDelivery> {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(SMS_DELIVERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SmsDelivery> | null;
    if (!parsed || typeof parsed !== "object") return {};
    const now = Date.now();
    const cleaned: Record<string, SmsDelivery> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry.resendAt !== "number") continue;
      if (entry.resendAt > now || (typeof entry.expiresAt === "number" && entry.expiresAt > now)) {
        cleaned[key] = {
          resendAt: entry.resendAt,
          ...(typeof entry.expiresAt === "number" ? { expiresAt: entry.expiresAt } : {}),
          ...(typeof entry.note === "string" ? { note: entry.note } : {}),
        };
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeStoredSmsDeliveries(deliveries: Record<string, SmsDelivery>): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const now = Date.now();
    const persistable: Record<string, SmsDelivery> = {};
    for (const [key, entry] of Object.entries(deliveries)) {
      if (!entry || entry.error) continue;
      if (entry.resendAt > now || (entry.expiresAt !== undefined && entry.expiresAt > now)) {
        persistable[key] = {
          resendAt: entry.resendAt,
          ...(entry.expiresAt !== undefined ? { expiresAt: entry.expiresAt } : {}),
          ...(entry.note ? { note: entry.note } : {}),
        };
      }
    }
    if (Object.keys(persistable).length === 0) {
      sessionStorage.removeItem(SMS_DELIVERY_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SMS_DELIVERY_STORAGE_KEY, JSON.stringify(persistable));
    }
  } catch {
    /* Ignore restricted WebView storage errors */
  }
}

export function useSmsAuthFlow(purpose: SmsCodePurpose, phone11: string, generation: number) {
  const scope = `${generation}:sms:${purpose}:${phone11}`;
  const [pending, setPending] = useState<{ scope: string; operation: Operation } | null>(null);
  const [deliveries, setDeliveries] = useState<Record<string, SmsDelivery>>(() => readStoredSmsDeliveries());
  const [now, setNow] = useState(Date.now);
  const attempt = useRef<AbortController | null>(null);
  const delivery = deliveries[scope];
  const resendSeconds = delivery ? Math.max(0, Math.ceil((delivery.resendAt - now) / 1000)) : 0;
  const expired = delivery?.expiresAt !== undefined && delivery.expiresAt <= now;

  useLayoutEffect(() => {
    setNow(Date.now());
    setPending(null);
    return () => {
      attempt.current?.abort();
      attempt.current = null;
    };
  }, [scope]);

  useEffect(() => {
    if (!delivery) return;
    let timer: ReturnType<typeof setTimeout>;
    function updateTime() {
      const current = Date.now();
      setNow(current);
      const resendIn = delivery.resendAt - current;
      const expiresIn = (delivery.expiresAt ?? 0) - current;
      const delay = resendIn > 0 ? Math.min(1000, resendIn) : expiresIn;
      if (delay > 0) timer = setTimeout(updateTime, delay);
    }
    updateTime();
    return () => clearTimeout(timer);
  }, [delivery]);

  function cancel() {
    attempt.current?.abort();
    attempt.current = null;
    setPending(null);
  }

  async function run<T>(
    operation: Operation,
    request: (signal: AbortSignal) => Promise<T>,
    onSuccess: (value: T) => void,
    onFailure: (error: unknown) => void,
  ) {
    if (attempt.current || !isSessionCurrent(generation)) return;
    const controller = new AbortController();
    attempt.current = controller;
    const ownsAttempt = () =>
      attempt.current === controller && !controller.signal.aborted && isSessionCurrent(generation);
    setPending({ scope, operation });
    try {
      const result = await request(controller.signal);
      if (ownsAttempt()) onSuccess(result);
    } catch (failure) {
      if (ownsAttempt()) onFailure(failure);
    } finally {
      if (attempt.current === controller) {
        attempt.current = null;
        setPending(null);
      }
    }
  }

  function send(
    focusCode: () => void,
    options?: {
      password?: string;
      turnstileToken?: string;
      onSent?: () => void;
      onInvalidPassword?: () => void;
      onFailure?: (failure: unknown) => void;
    },
  ) {
    const startedAt = Date.now();
    if (delivery && delivery.resendAt > startedAt) return;
    const payload =
      purpose === "bind-phone"
        ? { purpose, phone: phone11 }
        : purpose === "change-phone"
          ? { purpose, phone: phone11, ...(options?.password !== undefined ? { password: options.password } : {}) }
          : { purpose, phone: phone11, ...(options?.turnstileToken ? { turnstileToken: options.turnstileToken } : {}) };

    void run(
      "sending",
      (signal) => sendSmsCode(payload, signal),
      ({ expiresIn, retryAfter }) => {
        const sentAt = Date.now();
        setNow(sentAt);
        const mins = Math.max(1, Math.round(expiresIn / 60));
        setDeliveries((current) => {
          const next = {
            ...current,
            [scope]: {
              note: `验证码已发送至 +86 ${phone11}，${mins} 分钟内有效。`,
              resendAt: sentAt + retryAfter * 1000,
              expiresAt: sentAt + expiresIn * 1000,
            },
          };
          writeStoredSmsDeliveries(next);
          return next;
        });
        options?.onSent?.();
        focusCode();
      },
      (failure) => {
        options?.onFailure?.(failure);
        if (options?.onInvalidPassword && failure instanceof ApiError && failure.code === "CURRENT_PASSWORD_INVALID") {
          options.onInvalidPassword();
          return;
        }
        const failedAt = Date.now();
        const limited = failure instanceof ApiError && failure.status === 429;
        const retryAfter = limited ? (failure.retryAfter ?? DEFAULT_SMS_RESEND_SECONDS) : 0;
        setNow(failedAt);
        setDeliveries((current) => {
          const prevExpires = current[scope]?.expiresAt;
          const next = {
            ...current,
            [scope]: {
              expiresAt: prevExpires !== undefined && prevExpires > failedAt ? prevExpires : undefined,
              error: smsAuthFailure(failure),
              resendAt: failedAt + retryAfter * 1000,
            },
          };
          writeStoredSmsDeliveries(next);
          return next;
        });
        if (limited) focusCode();
      },
    );
  }

  function clearDeliveryError() {
    setDeliveries((current) => {
      const entry = current[scope];
      if (!entry?.error) return current;
      return { ...current, [scope]: { ...entry, error: undefined } };
    });
  }

  return {
    pending: pending?.scope === scope ? pending.operation : null,
    resendSeconds,
    expired,
    delivery,
    cancel,
    clearDeliveryError,
    run,
    send,
  };
}
