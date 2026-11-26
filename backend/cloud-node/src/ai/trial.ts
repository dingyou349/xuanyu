import { createHmac } from "node:crypto";
import { ApiError } from "../errors.js";
import { normalizeClientNetwork } from "../lib/clientNetwork.js";
import { query, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { reserveGlobalDaily } from "./chatQuota.js";
import { lockAiAdmissionSwitch } from './admissionSwitch.js';
import type { PgDriver } from '../repos/pg/driver.js';

const verificationFailed = () => new ApiError(403, "AI_TRIAL_VERIFICATION_FAILED", "人机验证未通过，请重新验证");
const unavailable = () => new ApiError(503, "AI_TRIAL_UNAVAILABLE", "试用服务暂不可用，请稍后重试");

export { normalizeClientNetwork as normalizeTrialNetwork };

export interface TurnstileOptions {
  readonly secret: string;
  readonly hostnames: readonly string[];
  readonly fetch?: typeof fetch;
}

/** Tokens expire and are single-use; verify each one server-side. */
export function createTurnstileVerifier(options: TurnstileOptions): (token: string, ip: string, signal?: AbortSignal) => Promise<void> {
  const hosts = new Set(options.hostnames.map((host) => host.toLowerCase()));
  if (!options.secret || hosts.size === 0 || [...hosts].some((host) => !/^[a-z0-9.-]+$/.test(host))) {
    throw new Error("Invalid trial verification configuration");
  }
  const fetchImpl = options.fetch ?? fetch;
  return async (token, ip, signal) => {
    if (typeof token !== "string" || token.length < 1 || token.length > 2048) throw verificationFailed();
    try { normalizeClientNetwork(ip); } catch { throw verificationFailed(); }
    let response: Response, payload: unknown;
    try {
      response = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST", redirect: "manual", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: options.secret, response: token, remoteip: ip }).toString(),
      });
      if (!response.ok) throw new Error("Verification service failed");
      const body = await response.text();
      if (body.length > 32_768) throw new Error("Verification response too large");
      payload = JSON.parse(body);
    } catch { throw unavailable(); }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) throw unavailable();
    const result = payload as Record<string, unknown>;
    if (result.success !== true || result.action !== "ai_trial" || typeof result.hostname !== "string" || !hosts.has(result.hostname.toLowerCase())) {
      throw verificationFailed();
    }
  };
}

export interface TrialQuotaLimits {
  readonly globalDailyLimit: number;
  readonly globalTrialLimit: number;
  readonly identityLimit: number;
}

export interface TrialGuard {
  authorize(input: { device: string; token: string; ip: string; signal?: AbortSignal }): Promise<void | TrialAdmission>;
}

const INCREMENT = `
  INSERT INTO ai_trial_usage (scope, subject, request_count) VALUES ($1, $2, 1)
  ON CONFLICT (scope, subject) DO UPDATE SET request_count = ai_trial_usage.request_count + 1
  WHERE ai_trial_usage.request_count < $3 RETURNING request_count
`;

export interface TrustedTrialRoute { readonly model: string; readonly routeId: string; readonly mappingId: string }
export type TrialAdmission = { readonly mode: 'legacy' } | { readonly mode: 'commerce'; readonly route: TrustedTrialRoute };
export function createPgTrialQuota(driver: PgTransactionalDriver, secret: string, limits: TrialQuotaLimits,
  options: { readonly selectEnabled?: (tx: PgDriver) => Promise<TrustedTrialRoute> } = {}) {
  if (Buffer.byteLength(secret, "utf8") < 32 || Object.values(limits).some((n) => !Number.isSafeInteger(n) || n < 1 || n > 1_000_000)) {
    throw new Error("Invalid trial quota configuration");
  }
  const digest = (scope: string, value: string) => createHmac("sha256", secret).update(scope).update("\0").update(value).digest("hex");
  return Object.freeze({
    async reserve(device: string, ip: string): Promise<TrialAdmission> {
      if (typeof device !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(device)) throw verificationFailed();
      const network = normalizeClientNetwork(ip);
      return driver.withTransaction(async (tx) => {
        await tx.query(query("SELECT set_config('lock_timeout', '3s', true), set_config('statement_timeout', '5s', true)"));
        let state;
        try { state = await lockAiAdmissionSwitch(tx); } catch { throw unavailable(); }
        if (state?.enabled && (state.paused || !options.selectEnabled)) throw unavailable();
        const globalLimit = state?.enabled ? state.globalDailyLimit : limits.globalDailyLimit;
        if (globalLimit === 0) throw new ApiError(429, 'AI_DAILY_QUOTA_EXCEEDED', '全站今日模型调用次数已达上限，北京时间零点后恢复');
        await reserveGlobalDaily(tx, globalLimit);
        const entries: Array<[string, string, number]> = [
          ["global", "", limits.globalTrialLimit],
          ["device", digest("device", device), limits.identityLimit],
          ["network", digest("network", network), limits.identityLimit],
        ];
        for (const values of entries) {
          const result = await tx.query(query(INCREMENT, values));
          if (result.rows.length !== 1) throw new ApiError(429, "AI_TRIAL_LIMIT_EXCEEDED",
            values[0] === "global" ? "免登录试用已暂停，请登录后继续使用" : "此设备或网络的 5 次试用已用完，请登录后继续使用");
        }
        if (!state?.enabled) return { mode: 'legacy' } as const;
        // This is a server-only callback, executed while the switch and quota
        // locks are held. A missing/failed selector rolls the counters back.
        let route: TrustedTrialRoute;
        try { route = await options.selectEnabled!(tx); } catch { throw unavailable(); }
        if (!route || [route.model, route.routeId, route.mappingId].some(value => typeof value !== 'string' || !value || value.length > 255)) throw unavailable();
        return { mode: 'commerce', route } as const;
      });
    },
  });
}

export function createTrialGuard(options: {
  verify: (token: string, ip: string, signal?: AbortSignal) => Promise<void>;
  quota: { reserve(device: string, ip: string): Promise<void | TrialAdmission> };
}): TrialGuard {
  return Object.freeze({
    async authorize(input: { device: string; token: string; ip: string; signal?: AbortSignal }) {
      if (input.signal?.aborted) throw unavailable();
      await options.verify(input.token, input.ip, input.signal);
      if (input.signal?.aborted) throw unavailable();
      return options.quota.reserve(input.device, input.ip);
    },
  });
}
