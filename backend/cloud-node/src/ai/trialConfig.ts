import { ConfigError } from "../config.js";

export interface TrialConfig {
  readonly secret: string;
  readonly hmacSecret: string;
  readonly hostnames: readonly string[];
  readonly globalTrialLimit: number;
}

export function resolveTrialConfig(env: NodeJS.ProcessEnv): TrialConfig | null {
  const enabled = env.HOROSA_AI_TRIAL_ENABLED?.trim() ?? "";
  if (!enabled || enabled === "0") return null;
  if (enabled !== "1") throw new ConfigError("HOROSA_AI_TRIAL_ENABLED 必须为 0 或 1");
  const secret = env.HOROSA_TURNSTILE_SECRET ?? "";
  const hmacSecret = env.HOROSA_TRIAL_HMAC_SECRET ?? "";
  const hostnames = (env.HOROSA_TRIAL_HOSTNAMES ?? "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  const rawLimit = env.HOROSA_TRIAL_GLOBAL_LIMIT?.trim() || "500";
  if (!secret || /[\r\n\0]/.test(secret) || Buffer.byteLength(hmacSecret, "utf8") < 32 || /[\r\n\0]/.test(hmacSecret) ||
      hostnames.length === 0 || hostnames.some((host) => !/^[a-z0-9.-]+$/.test(host)) || !/^\d+$/.test(rawLimit)) {
    throw new ConfigError("试用验证配置不完整或无效");
  }
  const globalTrialLimit = Number(rawLimit);
  if (!Number.isSafeInteger(globalTrialLimit) || globalTrialLimit < 1 || globalTrialLimit > 1_000_000) throw new ConfigError("试用总额度无效");
  return { secret, hmacSecret, hostnames: [...new Set(hostnames)], globalTrialLimit };
}
