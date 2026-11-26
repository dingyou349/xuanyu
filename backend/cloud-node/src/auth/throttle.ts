import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { ApiError } from "../errors.js";
import { normalizeClientNetwork } from "../lib/clientNetwork.js";
import { query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";

export type AuthThrottleAction = "register" | "login" | "refresh" | "oauth-start" | "oauth-callback" |
  "email-send" | "email-complete" | "email-delivery" | "register-email-send" | "console-email-send" | "console-email-complete" |
  "console-recovery-request" | "console-recovery-send" | "console-recovery-complete";

/** A durable limit checked before expensive account operations. */
export interface AuthThrottle {
  check(action: AuthThrottleAction, clientIp: string, account?: string, transaction?: PgDriver): Promise<void>;
}

export interface AuthThrottleLimits {
  readonly registerGlobal: number;
  readonly registerIp: number;
  readonly loginGlobal: number;
  readonly loginIp: number;
  readonly loginAccount: number;
  readonly refreshGlobal: number;
  readonly refreshIp: number;
}

const DEFAULT_LIMITS: AuthThrottleLimits = Object.freeze({
  registerGlobal: 50, registerIp: 5, loginGlobal: 5000, loginIp: 30, loginAccount: 20, refreshGlobal: 20_000, refreshIp: 60,
});
const ONE_DAY = 86_400;
const FIFTEEN_MINUTES = 900;
const OAUTH_LIMITS = {
  "oauth-start": { daily: 5000, perIp: 20 },
  "oauth-callback": { daily: 7500, perIp: 40 },
} as const;
const EMAIL_LIMITS = {
  "email-send": { daily: 250, perIp: 12, perEmail: 8, emailWindow: ONE_DAY },
  "email-complete": { daily: 2500, perIp: 30, perEmail: 25, emailWindow: FIFTEEN_MINUTES },
} as const;
const SIGNUP_MAIL_LIMITS = { daily: 60, perNetwork: 5, perMailbox: 3 } as const;
const INCREMENT = `
  INSERT INTO auth_rate_usage (scope, bucket, subject, attempts)
  VALUES ($1, floor(extract(epoch from CURRENT_TIMESTAMP) / $2)::bigint, $3, 1)
  ON CONFLICT (scope, bucket, subject) DO UPDATE SET attempts = auth_rate_usage.attempts + 1
  WHERE auth_rate_usage.attempts < $4
  RETURNING attempts
`;

/** Atomically limits global, source and account attempts, including failures. */
export function createPgAuthThrottle(
  driver: PgTransactionalDriver, secret: string, limits: AuthThrottleLimits = DEFAULT_LIMITS, emailSendDaily: number = EMAIL_LIMITS["email-send"].daily,
): AuthThrottle {
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("Authentication throttle secret is too short");
  if ([...Object.values(limits), emailSendDaily].some((value) => !Number.isSafeInteger(value) || value < 1 || value > 1_000_000)) {
    throw new Error("Invalid authentication throttle limits");
  }
  const digest = (scope: string, value: string) => createHmac("sha256", secret).update(scope).update("\0").update(value).digest("hex");
  return Object.freeze({
    async check(action: AuthThrottleAction, clientIp: string, account?: string, transaction?: PgDriver): Promise<void> {
      // IPv4-mapped IPv6 is the same source as the corresponding IPv4 address.
      const ip = clientIp.toLowerCase().startsWith("::ffff:") && isIP(clientIp.slice(7)) === 4 ? clientIp.slice(7) : clientIp;
      if (!isIP(ip) || (account !== undefined && (account.length > 1024 || account.length === 0))) {
        throw new Error("Invalid authentication throttle identity");
      }
      const emailScope = action === "register-email-send" ? "email-send" : action;
      const emailAction = emailScope === "console-email-send" || emailScope === "console-recovery-send" || emailScope === "console-recovery-request" ? "email-send"
        : emailScope === "console-email-complete" || emailScope === "console-recovery-complete" ? "email-complete" : emailScope;
      const entries: Array<[string, number, string, number]> = action === "email-delivery"
        ? [["email-delivery-global", ONE_DAY, "", emailSendDaily]]
        : emailAction === "email-send" || emailAction === "email-complete"
        ? [[`${emailScope}-global`, ONE_DAY, "", EMAIL_LIMITS[emailAction].daily],
          [`${emailScope}-ip`, FIFTEEN_MINUTES, digest(`${emailScope}-ip`, ip), EMAIL_LIMITS[emailAction].perIp],
          ...(account ? [[`${emailScope}-account`, EMAIL_LIMITS[emailAction].emailWindow, digest(`${emailScope}-account`, account), EMAIL_LIMITS[emailAction].perEmail] as [string, number, string, number]] : [])]
        : action === "oauth-start" || action === "oauth-callback"
        ? [[`${action}-global`, ONE_DAY, "", OAUTH_LIMITS[action].daily],
          [`${action}-ip`, FIFTEEN_MINUTES, digest(`${action}-ip`, ip), OAUTH_LIMITS[action].perIp]]
        : action === "register"
        ? [["register-global", ONE_DAY, "", limits.registerGlobal],
          ["register-ip", ONE_DAY, digest("register-ip", normalizeClientNetwork(ip)), limits.registerIp]]
        : action === "refresh"
          ? [["refresh-global", ONE_DAY, "", limits.refreshGlobal], ["refresh-ip", FIFTEEN_MINUTES, digest("refresh-ip", ip), limits.refreshIp]]
          : [["login-global", ONE_DAY, "", limits.loginGlobal], ["login-ip", FIFTEEN_MINUTES, digest("login-ip", ip), limits.loginIp],
          ...(account ? [["login-account", FIFTEEN_MINUTES, digest("login-account", account), limits.loginAccount] as [string, number, string, number]] : [])];
      if (action === "register" && account) {
        entries.push(["register-account", ONE_DAY, digest("register-account", account), 1]);
      }
      if (action === "register-email-send") {
        if (!account) throw new Error("Missing registration mailbox");
        entries.push(
          ["register-email-global", ONE_DAY, "", SIGNUP_MAIL_LIMITS.daily],
          ["register-email-ip", FIFTEEN_MINUTES, digest("register-email-ip", normalizeClientNetwork(ip)), SIGNUP_MAIL_LIMITS.perNetwork],
          ["register-email-account", ONE_DAY, digest("register-email-account", account), SIGNUP_MAIL_LIMITS.perMailbox],
        );
      }
      const increment = async (tx: PgDriver) => {
        await tx.query(query("SELECT set_config('lock_timeout', '3s', true), set_config('statement_timeout', '5s', true)"));
        for (const values of entries) {
          const result = await tx.query(query(INCREMENT, values));
          if (result.rows.length !== 1) throw new ApiError(429, "AUTH_RATE_LIMITED", "操作过于频繁，请稍后再试");
        }
      };
      if (transaction) await increment(transaction);
      else await driver.withTransaction(increment);
    },
  });
}
