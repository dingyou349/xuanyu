import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, getEmailAuthStatus, getSessionGeneration, isSessionCurrent, sendEmailCode, subscribeSession, type EmailCodePurpose } from "../api";

const defaultResendSeconds = 60;

export function useEmailAuthStatus(authenticated: boolean, enabled = true) {
  const generation = useSyncExternalStore(subscribeSession, getSessionGeneration, getSessionGeneration);
  const [result, setResult] = useState<{ generation: number; status: Awaited<ReturnType<typeof getEmailAuthStatus>> } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted || !isSessionCurrent(generation)) return;
      void getEmailAuthStatus(authenticated, controller.signal).then((status) => {
        if (!controller.signal.aborted && isSessionCurrent(generation)) setResult({ generation, status });
      }).catch(() => { /* Older account services do not expose email verification. */ });
    });
    return () => controller.abort();
  }, [authenticated, enabled, generation]);
  return { generation, status: enabled && result?.generation === generation ? result.status : null };
}

export const validEmailCode = (code: string) => /^[0-9]{6}$/.test(code);

export function emailAuthFailure(failure: unknown): string {
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "EMAIL_CODE_INVALID": return "验证码无效或已过期，请核对后重试，或重新发送。";
      case "EMAIL_CODE_COOLDOWN": return "验证码发送过于频繁，请稍后重试。";
      case "EMAIL_DELIVERY_UNAVAILABLE": return "暂时无法发送验证码，请稍后重试。";
      case "EMAIL_AUTH_DISABLED": return "邮箱验证码暂不可用，请稍后重试。";
      case "EMAIL_EXISTS": return "此邮箱已注册，可切换到登录。";
    }
    if (failure.status === 429) return "操作过于频繁，请稍后重试。";
  }
  return failure instanceof Error ? failure.message : "账号服务暂不可用，请重试。";
}

type Operation = "sending" | "submitting";
type Delivery = { resendAt: number; expiresAt?: number; note: string };

export function useEmailAuthFlow(purpose: EmailCodePurpose | "password", email: string, generation: number) {
  const scope = `${generation}:${purpose}:${email}`;
  const [pending, setPending] = useState<{ scope: string; operation: Operation } | null>(null);
  const [deliveries, setDeliveries] = useState<Record<string, Delivery>>({});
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

  async function run<T>(operation: Operation, request: (signal: AbortSignal) => Promise<T>,
    onSuccess: (value: T) => void, onFailure: (error: unknown) => void) {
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

  function send(focusCode: () => void, credentials?: { password: string; onInvalid: () => void }) {
    const startedAt = Date.now();
    if (purpose === "password" || (delivery && delivery.resendAt > startedAt)) return;
    void run("sending", (signal) => sendEmailCode(purpose === "verify" ? { purpose, password: credentials?.password ?? "" } : { purpose, email }, signal),
      ({ expiresIn, retryAfter }) => {
        const sentAt = Date.now();
        setNow(sentAt);
        const note = purpose === "verify"
          ? "验证码已发送，请检查收件箱和垃圾邮件。"
          : "如果该邮箱符合发送条件，验证码将发送。请检查收件箱和垃圾邮件。";
        setDeliveries((current) => ({
          ...current, [scope]: { note, resendAt: sentAt + retryAfter * 1000, expiresAt: sentAt + expiresIn * 1000 },
        }));
        focusCode();
      }, (failure) => {
        if (credentials && failure instanceof ApiError && failure.code === "EMAIL_VERIFICATION_PASSWORD_INVALID") {
          credentials.onInvalid();
          return;
        }
        const failedAt = Date.now();
        const limited = failure instanceof ApiError && failure.status === 429;
        const unavailable = failure instanceof ApiError && failure.code === "EMAIL_DELIVERY_UNAVAILABLE";
        const retryAfter = limited || unavailable ? failure.retryAfter ?? defaultResendSeconds : 0;
        setNow(failedAt);
        setDeliveries((current) => ({
          ...current,
          [scope]: { expiresAt: current[scope]?.expiresAt, note: emailAuthFailure(failure), resendAt: failedAt + retryAfter * 1000 },
        }));
        if (limited) focusCode();
      });
  }

  return {
    pending: pending?.scope === scope ? pending.operation : null,
    resendSeconds, expired, delivery, cancel, run, send,
  };
}
