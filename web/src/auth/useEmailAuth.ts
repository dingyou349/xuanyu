import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, getEmailAuthStatus, getSessionGeneration, isSessionCurrent, sendEmailCode, subscribeSession, type EmailAuthStatus, type EmailCodePurpose } from "../api";

const defaultResendSeconds = 60;
const OTP_DELIVERY_STORAGE_KEY = "xuanyu.auth.otp.v1";

export function useEmailAuthStatus(authenticated: boolean, enabled = true) {
  const generation = useSyncExternalStore(subscribeSession, getSessionGeneration, getSessionGeneration);
  const [reloadTick, setReloadTick] = useState(0);
  const [result, setResult] = useState<{ generation: number; tick: number; status: EmailAuthStatus | null } | null>(null);

  const refresh = useCallback(() => {
    setReloadTick((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted || !isSessionCurrent(generation)) return;
      void getEmailAuthStatus(authenticated, controller.signal)
        .then((status) => {
          if (!controller.signal.aborted && isSessionCurrent(generation)) {
            setResult({ generation, tick: reloadTick, status });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted && isSessionCurrent(generation)) {
            setResult((prev) => (prev?.generation === generation ? prev : { generation, tick: reloadTick, status: null }));
          }
        });
    });
    return () => controller.abort();
  }, [authenticated, enabled, generation, reloadTick]);

  const matched = enabled && result?.generation === generation;
  return {
    generation,
    status: matched ? result.status : null,
    loaded: !enabled || matched,
    refresh,
  };
}

export const validEmailCode = (code: string) => /^[0-9]{6}$/.test(code);
export const validUsername = (value: string) => /^[a-zA-Z0-9][a-zA-Z0-9_-]{2,23}$/.test(value.trim());

const COMMON_WEAK_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "00000000",
  "11111111",
  "password",
  "qwertyui",
  "qwerty123",
  "abcdefgh",
]);

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: {
    minLength: boolean;
    hasVariety: boolean;
    notWeak: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const chars = [...password];
  const minLength = chars.length >= 8;
  const hasLetter = /\p{L}/u.test(password);
  const hasDigit = /\p{N}/u.test(password);
  const hasSymbol = /[^\p{L}\p{N}\s]/u.test(password);
  const classes = Number(hasLetter) + Number(hasDigit) + Number(hasSymbol);
  const hasVariety = classes >= 2;
  const repeated = chars.length > 0 && chars.every((ch) => ch === chars[0]);
  const notWeak = Boolean(password.trim()) && !COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) && !repeated;

  if (!password) {
    return { score: 0, label: "待输入", checks: { minLength: false, hasVariety: false, notWeak: false } };
  }
  if (!minLength || !hasVariety || !notWeak) {
    return { score: 1, label: "较弱", checks: { minLength, hasVariety, notWeak } };
  }
  if (chars.length >= 12 && classes >= 3) {
    return { score: 4, label: "很强", checks: { minLength, hasVariety, notWeak } };
  }
  if (chars.length >= 10 || classes >= 3) {
    return { score: 3, label: "良好", checks: { minLength, hasVariety, notWeak } };
  }
  return { score: 2, label: "一般", checks: { minLength, hasVariety, notWeak } };
}

export function validateNewPassword(password: string): string | null {
  if ([...password].length < 8) return "密码至少 8 位。";
  if (new TextEncoder().encode(password).length > 72) return "密码过长，请适当缩短后再试。";
  const strength = evaluatePasswordStrength(password);
  if (!strength.checks.notWeak || !strength.checks.hasVariety) {
    return "密码过于简单，请至少使用 8 位并包含字母与数字或符号中的两种。";
  }
  return null;
}

export function emailAuthFailure(failure: unknown): string {
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "EMAIL_CODE_INVALID": return "验证码无效或已过期，请核对后重试，或重新发送。";
      case "EMAIL_CODE_COOLDOWN": return failure.message || "验证码发送过于频繁，请稍后重试。";
      case "EMAIL_DELIVERY_UNAVAILABLE": return "暂时无法发送验证码，请稍后重试。";
      case "EMAIL_AUTH_DISABLED": return "邮箱验证码暂不可用，请稍后重试。";
      case "EMAIL_EXISTS": return "此邮箱已被其他账号注册。";
      case "EMAIL_ADDRESS_INVALID": return "请输入有效的常用邮箱地址。";
      case "EMAIL_DISPOSABLE": return "暂不支持临时邮箱，请换用常用邮箱。";
      case "EMAIL_UNCHANGED": return "新邮箱与当前绑定邮箱相同。";
      case "EMAIL_NOT_VERIFIED": return "请先完成邮箱验证后再执行此操作。";
      case "EMAIL_VERIFICATION_UNAVAILABLE": return "此账号无需通过此入口验证邮箱。";
      case "EMAIL_CHANGE_UNAVAILABLE": return "管理员账号请前往管理台修改绑定邮箱。";
      case "PASSWORD_REQUIRED_FOR_EMAIL_CHANGE": return "请先通过邮箱验证码设置密码，再更换绑定邮箱。";
      case "CURRENT_PASSWORD_INVALID":
      case "EMAIL_VERIFICATION_PASSWORD_INVALID": return "当前账号密码不正确，请重试。";
      case "PASSWORD_UNCHANGED": return "新密码不能与当前密码相同。";
      case "PASSWORD_TOO_WEAK": return "密码过于简单，请至少使用 8 位并包含字母与数字或符号中的两种。";
      case "PASSWORD_CHANGE_UNAVAILABLE": return "管理员账号请前往管理台修改密码。";
      case "PASSWORD_NOT_SET": return "当前账号尚未设置密码，请先通过邮箱验证码设置密码。";
      case "PASSWORD_ALREADY_SET": return "此账号已设置密码，请使用修改密码。";
      case "USERNAME_EXISTS": return "此用户名已被使用，请换一个试试。";
      case "USERNAME_RESERVED": return "该用户名为系统保留名称，请换一个试试。";
      case "USERNAME_UNCHANGED": return "新用户名与当前用户名相同。";
      case "USERNAME_CHANGE_UNAVAILABLE": return "管理员账号暂不支持修改用户名。";
      case "USERNAME_UNAVAILABLE": return "用户名服务暂不可用，请稍后重试。";
      case "TURNSTILE_REQUIRED": return "请先完成人机安全验证后再继续。";
      case "TURNSTILE_FAILED": return "人机安全验证未通过或已过期，请刷新验证后重试。";
      case "TURNSTILE_UNAVAILABLE": return "安全验证服务暂不可用，请稍后重试。";
      case "ACCOUNT_DISABLED": return "账号状态异常或已停用，暂不可登录或操作。";
      case "AUTH_THROTTLE_UNAVAILABLE": return "账号服务暂不可用，请稍后重试。";
      case "LOGIN_THROTTLED": return "登录尝试过多，请稍后再试。";
      case "OAUTH_LAST_CREDENTIAL": return "不能解绑唯一的登录方式，请先设置密码或绑定其他登录方式。";
      case "OAUTH_REAUTH_REQUIRED": return "当前登录时间较长，请重新登录后再操作第三方账号绑定或解绑。";
    }
    if (failure.status === 429) return "操作过于频繁，请稍后重试。";
  }
  return failure instanceof Error ? failure.message : "账号服务暂不可用，请重试。";
}

type Operation = "sending" | "submitting";
type Delivery = { resendAt: number; expiresAt?: number; note?: string; error?: string };

function readStoredDeliveries(): Record<string, Delivery> {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(OTP_DELIVERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Delivery> | null;
    if (!parsed || typeof parsed !== "object") return {};
    const now = Date.now();
    const cleaned: Record<string, Delivery> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry.resendAt !== "number") continue;
      const aliveResend = entry.resendAt > now;
      const aliveCode = typeof entry.expiresAt === "number" && entry.expiresAt > now;
      if (aliveResend || aliveCode) {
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

function writeStoredDeliveries(deliveries: Record<string, Delivery>): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const now = Date.now();
    const persistable: Record<string, Delivery> = {};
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
      sessionStorage.removeItem(OTP_DELIVERY_STORAGE_KEY);
    } else {
      sessionStorage.setItem(OTP_DELIVERY_STORAGE_KEY, JSON.stringify(persistable));
    }
  } catch { /* Ignore restricted WebView storage errors */ }
}

export function useEmailAuthFlow(purpose: EmailCodePurpose | "password" | "username", email: string, generation: number) {
  const scope = `${generation}:${purpose}:${email}`;
  const [pending, setPending] = useState<{ scope: string; operation: Operation } | null>(null);
  const [deliveries, setDeliveries] = useState<Record<string, Delivery>>(() => readStoredDeliveries());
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
    const ownsAttempt = () => attempt.current === controller && !controller.signal.aborted && isSessionCurrent(generation);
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
    credentials?: { password?: string; turnstileToken?: string; onInvalid?: () => void; onFailure?: (failure: unknown) => void },
  ) {
    const startedAt = Date.now();
    if (purpose === "password" || purpose === "username" || (delivery && delivery.resendAt > startedAt)) return;
    const payload =
      purpose === "verify"
        ? { purpose, password: credentials?.password ?? "" }
        : purpose === "set-password"
          ? { purpose }
          : purpose === "change-email"
            ? { purpose, email, ...(credentials?.password !== undefined ? { password: credentials.password } : {}) }
            : { purpose, email, ...(credentials?.turnstileToken ? { turnstileToken: credentials.turnstileToken } : {}) };
    void run(
      "sending",
      (signal) => sendEmailCode(payload, signal),
      ({ expiresIn, retryAfter }) => {
        const sentAt = Date.now();
        setNow(sentAt);
        const note =
          purpose === "verify" || purpose === "set-password" || purpose === "change-email"
            ? "验证码已发送，请检查收件箱和垃圾邮件。"
            : "如果该邮箱符合发送条件，验证码将发送。请检查收件箱和垃圾邮件。";
        setDeliveries((current) => {
          const next = {
            ...current,
            [scope]: { note, resendAt: sentAt + retryAfter * 1000, expiresAt: sentAt + expiresIn * 1000 },
          };
          writeStoredDeliveries(next);
          return next;
        });
        focusCode();
      },
      (failure) => {
        credentials?.onFailure?.(failure);
        if (credentials?.onInvalid && failure instanceof ApiError && failure.code === "EMAIL_VERIFICATION_PASSWORD_INVALID") {
          credentials.onInvalid();
          return;
        }
        const failedAt = Date.now();
        const limited = failure instanceof ApiError && failure.status === 429;
        const unavailable = failure instanceof ApiError && failure.code === "EMAIL_DELIVERY_UNAVAILABLE";
        const retryAfter = limited ? (failure.retryAfter ?? defaultResendSeconds) : unavailable ? (failure.retryAfter ?? 0) : 0;
        setNow(failedAt);
        setDeliveries((current) => {
          const prevExpires = current[scope]?.expiresAt;
          const next = {
            ...current,
            [scope]: {
              expiresAt: prevExpires !== undefined && prevExpires > failedAt ? prevExpires : undefined,
              error: emailAuthFailure(failure),
              resendAt: failedAt + retryAfter * 1000,
            },
          };
          writeStoredDeliveries(next);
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
