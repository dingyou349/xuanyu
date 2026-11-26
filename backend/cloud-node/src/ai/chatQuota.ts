import { ApiError } from "../errors.js";
import { ConfigError } from "../config.js";
import { query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { lockAiAdmissionSwitch } from './admissionSwitch.js';

/** Reserve one server-model attempt before contacting the upstream provider. */
export interface ChatQuota {
  reserve(ownerId: string): Promise<void>;
}

export interface ChatQuotaLimits {
  readonly userDailyLimit: number;
  readonly globalDailyLimit: number;
}

const GLOBAL_OWNER = ""; // Account IDs are non-empty, so this row cannot identify an account.
const MAX_DAILY_LIMIT = 1_000_000;

function limit(name: string, raw: string | undefined, fallback: number): number {
  const value = raw?.trim() ?? "";
  if (value === "") return fallback;
  if (!/^\d+$/.test(value)) throw new ConfigError(`${name} 必须是正整数`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_DAILY_LIMIT) {
    throw new ConfigError(`${name} 必须在 1–${MAX_DAILY_LIMIT} 之间`);
  }
  return parsed;
}

export function resolveChatQuotaLimits(env: NodeJS.ProcessEnv): ChatQuotaLimits {
  return Object.freeze({
    userDailyLimit: limit("HOROSA_AI_USER_DAILY_LIMIT", env.HOROSA_AI_USER_DAILY_LIMIT, 10),
    globalDailyLimit: limit("HOROSA_AI_GLOBAL_DAILY_LIMIT", env.HOROSA_AI_GLOBAL_DAILY_LIMIT, 200),
  });
}

const RESERVE = `
  INSERT INTO ai_chat_daily_usage (quota_day, owner_id, request_count)
  VALUES ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, $1, 1)
  ON CONFLICT (quota_day, owner_id) DO UPDATE
  SET request_count = ai_chat_daily_usage.request_count + 1
  WHERE ai_chat_daily_usage.request_count < $2
  RETURNING request_count
`;

/** Shared by signed-in and trial requests in the same database transaction. */
export async function reserveGlobalDaily(tx: PgDriver, globalDailyLimit: number): Promise<void> {
  const global = await tx.query(query(RESERVE, [GLOBAL_OWNER, globalDailyLimit]));
  if (global.rows.length !== 1) throw new ApiError(429, "AI_DAILY_QUOTA_EXCEEDED", "全站今日模型调用次数已达上限，北京时间零点后恢复");
}

/**
 * Both counters are reserved in one transaction, always taking the global row
 * first. A failed account reservation rolls back the global increment as well.
 * CURRENT_TIMESTAMP is fixed for the entire PostgreSQL transaction.
 */
export function createPgChatQuota(driver: PgTransactionalDriver, limits: ChatQuotaLimits,
  options: { readonly enforceLegacyDaily?: boolean } = {}): ChatQuota {
  for (const value of [limits.userDailyLimit, limits.globalDailyLimit]) {
    if (!Number.isSafeInteger(value) || value < 1 || value > MAX_DAILY_LIMIT) throw new ConfigError("AI 每日额度无效");
  }
  return Object.freeze({
    async reserve(ownerId: string): Promise<void> {
      if (typeof ownerId !== "string" || ownerId === GLOBAL_OWNER || ownerId.length > 255) {
        throw new Error("Invalid quota owner");
      }
      await driver.withTransaction(async (tx) => {
        // A stuck quota transaction must not occupy all streaming slots indefinitely.
        await tx.query(query("SELECT set_config('lock_timeout', '3s', true), set_config('statement_timeout', '5s', true)"));
        // Until the upgraded path supplies a ledger reservation, never let an
        // enabled request escape through the old quota/provider path.
        let state;
        try { state = await lockAiAdmissionSwitch(tx); }
        catch { throw new ApiError(503, 'AI_QUOTA_UNAVAILABLE', '模型额度服务暂不可用，请稍后重试'); }
        if (state?.enabled) throw new ApiError(503, 'AI_QUOTA_UNAVAILABLE', '模型额度服务暂不可用，请稍后重试');
        if (options.enforceLegacyDaily === false) return;
        await reserveGlobalDaily(tx, limits.globalDailyLimit);
        const owner = await tx.query(query(RESERVE, [ownerId, limits.userDailyLimit]));
        if (owner.rows.length !== 1) throw new ApiError(429, "AI_DAILY_QUOTA_EXCEEDED", "您的今日模型调用次数已达上限，北京时间零点后恢复");
      });
    },
  });
}
