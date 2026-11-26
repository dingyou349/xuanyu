import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { ApiError, apiErrors } from "../errors.js";
import { booleanColumn, query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { createPgSessionRepository } from "../repos/pg/sessions.js";
import { createPgUserRepository } from "../repos/pg/users.js";
import type { UserRow } from "../repos/users.js";
import type { EmailCodePurpose, EmailCodeSender } from "./emailDelivery.js";
import { allowedFields, asObject, emailField, passwordField, textField } from "./input.js";
import { hashPassword, verifyAccountPassword } from "./password.js";
import type { PersistentAuthRuntime } from "./persistent.js";
import { unauthorized } from "./principal.js";
import { registrationMailbox } from "./registrationEmail.js";
import type { AuthSessionContext, IssuedTokens } from "./service.js";
import type { AuthThrottle, AuthThrottleAction } from "./throttle.js";

export type { EmailCodeMessage } from "./emailDelivery.js";

const EXPIRY_SECONDS = 600;
const RETRY_SECONDS = 60;
const MAX_FAILURES = 5;
const MAX_PENDING_EMAILS = 16;
const pendingResponse = { expiresIn: EXPIRY_SECONDS, retryAfter: RETRY_SECONDS } as const;
const invalid = () => new ApiError(400, "EMAIL_CODE_INVALID", "验证码无效或已过期，请检查后重试或重新发送。");
const unavailable = () => new ApiError(503, "EMAIL_DELIVERY_UNAVAILABLE", "邮件服务暂不可用，请稍后重试。");

function readPurpose(value: unknown): EmailCodePurpose {
  if (value === "login" || value === "register" || value === "reset" || value === "verify") return value;
  throw apiErrors.invalidInput();
}

function readEmailCode(input: Record<string, unknown>): string {
  const code = textField(input, "code", 6, 6);
  if (!/^\d{6}$/.test(code)) throw apiErrors.invalidInput();
  return code;
}

export async function assertEmailAuthenticationStorage(driver: PgDriver) {
  await driver.query(query("SELECT email_verified_at,email_credential_reset_at FROM accounts LIMIT 0"));
  await driver.query(query("SELECT email_auth_family FROM sessions LIMIT 0"));
  await driver.query(query("SELECT purpose,email_key,id,account_id,session_family,code_hash,failures,sent_at,expires_at FROM auth_email_challenges LIMIT 0"));
}

export async function pruneExpiredEmailChallenges(driver: PgDriver) {
  await driver.query(query(`DELETE FROM auth_email_challenges AS challenge USING (
    SELECT purpose,email_key FROM auth_email_challenges WHERE expires_at <= clock_timestamp()
    ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED
  ) AS expired WHERE challenge.purpose=expired.purpose AND challenge.email_key=expired.email_key`));
}

async function verifiedEmail(driver: PgDriver, userId: string): Promise<boolean> {
  const row = (await driver.query(query("SELECT email_verified_at IS NOT NULL AS verified FROM accounts WHERE id = $1", [userId]))).rows[0];
  return row ? booleanColumn(row.verified, "accounts.email_verified_at") : false;
}

export async function recordVerifiedEmail(driver: PgDriver, userId: string): Promise<void> {
  await driver.query(query("UPDATE accounts SET email_verified_at = COALESCE(email_verified_at, clock_timestamp()) WHERE id = $1", [userId]));
}

async function requireCurrentSession(tx: PgDriver, session: AuthSessionContext): Promise<string> {
  const result = await tx.query(query(`SELECT COALESCE(email_auth_family,id) AS family FROM sessions WHERE id = $1 AND user_id = $2 AND revoked = false
    AND access_expires > clock_timestamp() AND refresh_expires > clock_timestamp() FOR UPDATE`, [session.session.id, session.user.id]));
  const family = result.rows[0]?.family;
  if (typeof family !== "string") throw unauthorized();
  return family;
}

export interface EmailAuthenticationOptions {
  readonly driver: PgTransactionalDriver;
  readonly auth: PersistentAuthRuntime;
  readonly throttle: AuthThrottle;
  readonly secret: string;
  readonly send: EmailCodeSender;
  readonly onDeliveryError?: () => void;
  readonly rejectReservedRegistrationEmail?: boolean;
}

export function createEmailAuthentication(options: EmailAuthenticationOptions) {
  const { driver, auth, throttle, secret } = options;
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("Email verification secret is too short");
  auth.enableEmailSessionContinuity();
  const deliveries = new Set<Promise<boolean>>();
  const digest = (...parts: string[]) => createHmac("sha256", secret).update(JSON.stringify(parts)).digest("hex");

  async function checkLimit(action: AuthThrottleAction, ip: string, email?: string, tx?: PgDriver): Promise<void> {
    try { await throttle.check(action, ip, email, tx); }
    catch (error) {
      if (error instanceof ApiError && error.status === 429) throw error;
      throw new ApiError(503, "AUTH_THROTTLE_UNAVAILABLE", "账号服务暂不可用，请稍后重试。");
    }
  }

  async function status(authorization?: string) {
    const availability = { enabled: true, registrationRequiresCode: true } as const;
    if (!authorization) return availability;
    const { user } = await auth.service.authenticate(authorization);
    const emailVerified = await verifiedEmail(driver, user.id);
    return !emailVerified && (user.role === "ADMIN" || !user.passwordHash) ? availability : { ...availability, emailVerified };
  }

  async function identify(input: Record<string, unknown>, purpose: EmailCodePurpose, authorization?: string) {
    const session = purpose === "verify" ? await auth.service.authenticate(authorization) : undefined;
    const email = emailField(session ? { email: session.user.email } : input);
    const registrationKey = purpose === "register" ? registrationMailbox(email, options.rejectReservedRegistrationEmail) : undefined;
    return { email, emailKey: digest("email", email), session, registrationKey };
  }

  async function consumeCode(tx: PgDriver, purpose: EmailCodePurpose, emailKey: string, code: string,
    binding?: { accountId: string; family: string }) {
    const row = (await tx.query(query(`SELECT id,account_id,session_family,code_hash,failures,sent_at,
      expires_at > clock_timestamp() AS live FROM auth_email_challenges
      WHERE purpose = $1 AND email_key = $2 FOR UPDATE`, [purpose, emailKey]))).rows[0];
    if (!row || !booleanColumn(row.live, "auth_email_challenges.live") ||
        typeof row.code_hash !== "string" || Number(row.failures) >= MAX_FAILURES) return invalid();
    if (binding && (row.account_id !== binding.accountId || row.session_family !== binding.family)) return invalid();
    const expected = Buffer.from(row.code_hash, "hex");
    const proof = Buffer.from(digest("code", purpose, emailKey, String(row.id), code), "hex");
    if (!timingSafeEqual(expected, proof)) {
      await tx.query(query(`UPDATE auth_email_challenges SET failures=failures+1,
        code_hash=CASE WHEN failures+1 >= $3 THEN NULL ELSE code_hash END WHERE purpose=$1 AND email_key=$2`,
      [purpose, emailKey, MAX_FAILURES]));
      return invalid();
    }
    await tx.query(query("UPDATE auth_email_challenges SET code_hash=NULL WHERE purpose=$1 AND email_key=$2", [purpose, emailKey]));
    return row;
  }

  async function registerAccount(tx: PgDriver, registration: { email: string; emailKey: string; registrationKey?: string },
    code: string, ip: string, displayName: string, password?: string): Promise<UserRow | ApiError> {
    const proof = await consumeCode(tx, "register", registration.emailKey, code);
    if (proof instanceof ApiError) return proof;
    await checkLimit("register", ip, registration.registrationKey, tx);
    const passwordHash = password === undefined ? null : await hashPassword(password, auth.config.bcryptCost);
    const user = await createPgUserRepository(tx).insertIfEmailAvailable({ email: registration.email, displayName, passwordHash });
    if (!user) return apiErrors.emailExists();
    await recordVerifiedEmail(tx, user.id);
    return user;
  }

  // This entry point is called only inside the transaction that has verified
  // the original OAuth attempt and locked the provider identity.
  async function registerWithProof(tx: PgDriver, body: unknown, ip: string, displayName: string) {
    const input = asObject(body);
    allowedFields(input, ["email", "code"]);
    const code = readEmailCode(input);
    const registration = await identify(input, "register");
    await checkLimit("email-complete", ip, registration.registrationKey, tx);
    return registerAccount(tx, registration, code, ip, displayName);
  }

  async function eligibleAccount(purpose: EmailCodePurpose, email: string, session?: AuthSessionContext): Promise<UserRow | null> {
    const user = session?.user ?? await auth.users.findByEmail(email);
    if (purpose === "register") return user;
    if (!user || user.status !== "ACTIVE") return null;
    if (purpose === "verify") return user;
    if (user.role === "ADMIN" || !await verifiedEmail(driver, user.id)) return null;
    return user;
  }

  function scheduleDelivery(purpose: EmailCodePurpose, email: string, emailKey: string, id: string, ip: string) {
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const codeHash = digest("code", purpose, emailKey, id, code);
    const work = (async () => {
      try {
        await checkLimit("email-delivery", ip);
        await options.send({ to: email, purpose, code });
        await driver.query(query(`UPDATE auth_email_challenges SET code_hash = $4
          WHERE purpose = $1 AND email_key = $2 AND id = $3 AND expires_at > clock_timestamp()`, [purpose, emailKey, id, codeHash]));
        return true;
      } catch {
        options.onDeliveryError?.();
        return false;
      }
    })().finally(() => { deliveries.delete(work); });
    deliveries.add(work);
    return work;
  }

  async function send(body: unknown, authorization: string | undefined, ip: string) {
    const input = asObject(body);
    const purpose = readPurpose(input.purpose);
    allowedFields(input, purpose === "verify" ? ["purpose", "password"] : ["purpose", "email"]);
    const { email, emailKey, session, registrationKey } = await identify(input, purpose, authorization);
    if (session && (session.user.role === "ADMIN" || !session.user.passwordHash || await verifiedEmail(driver, session.user.id))) {
      throw new ApiError(403, "EMAIL_VERIFICATION_UNAVAILABLE", "此账号无需通过此入口验证邮箱。");
    }
    await checkLimit(registrationKey ? "register-email-send" : "email-send", ip, registrationKey ?? email);
    if (deliveries.size >= MAX_PENDING_EMAILS) throw unavailable();
    if (purpose === "verify" && !await verifyAccountPassword(textField(input, "password", 1, 256), session?.user.passwordHash)) {
      throw new ApiError(403, "EMAIL_VERIFICATION_PASSWORD_INVALID", "当前账号密码不正确，请重试。");
    }
    const user = await eligibleAccount(purpose, email, session);
    const deliver = purpose === "register" ? user === null : user !== null;
    const id = randomUUID();
    const reserve = async (tx: PgDriver, family: string | null = null) => tx.query(query(`INSERT INTO auth_email_challenges AS challenge
      (purpose,email_key,id,account_id,session_family,sent_at,expires_at)
      VALUES ($1,$2,$3,$4,$5,clock_timestamp(),clock_timestamp() + $6 * interval '1 second')
      ON CONFLICT (purpose,email_key) DO UPDATE SET id=EXCLUDED.id,account_id=EXCLUDED.account_id,session_family=EXCLUDED.session_family,
        code_hash=NULL,failures=0,sent_at=EXCLUDED.sent_at,expires_at=EXCLUDED.expires_at
      WHERE challenge.sent_at <= clock_timestamp() - $7 * interval '1 second' RETURNING id`,
    [purpose, emailKey, id, deliver ? user?.id ?? null : null, family, EXPIRY_SECONDS, RETRY_SECONDS]));
    const reserved = session ? await driver.withTransaction(async tx => {
      const current = await createPgUserRepository(tx).findByIdForUpdate(session.user.id);
      if (!current || current.status !== "ACTIVE" || current.email !== email || current.passwordHash !== session.user.passwordHash) throw unauthorized();
      return reserve(tx, await requireCurrentSession(tx, session));
    }) : await reserve(driver);
    if (!reserved.rows.length) throw new ApiError(429, "EMAIL_CODE_COOLDOWN", "请等待 60 秒后再发送验证码。");
    // Respond identically on eligible and ineligible addresses. Provider latency and rejection stay off the public response path.
    if (deliveries.size >= MAX_PENDING_EMAILS) throw unavailable();
    if (deliver) {
      const delivery = scheduleDelivery(purpose, email, emailKey, id, ip);
      if (purpose === "verify" && !await delivery) throw unavailable();
    }
    return pendingResponse;
  }

  async function complete(body: unknown, authorization: string | undefined, ip: string): Promise<IssuedTokens | { verified: true }> {
    const input = asObject(body);
    const purpose = readPurpose(input.purpose);
    const fields = purpose === "verify" ? ["purpose", "code"] : ["purpose", "code", "email"];
    if (purpose === "register" || purpose === "reset") fields.push("password");
    if (purpose === "register") fields.push("displayName");
    allowedFields(input, fields);
    const code = readEmailCode(input);
    const password = purpose === "register" || purpose === "reset" ? passwordField(input) : undefined;
    const displayName = purpose === "register" ? textField(input, "displayName", 1, 40).trim() : undefined;
    if (displayName === "") throw apiErrors.invalidInput();
    const { email, emailKey, session, registrationKey } = await identify(input, purpose, authorization);
    await checkLimit("email-complete", ip, registrationKey ?? email);

    const outcome = await driver.withTransaction(async tx => {
      if (purpose === "register") {
        const user = await registerAccount(tx, { email, emailKey, registrationKey }, code, ip, displayName!, password!);
        return user instanceof ApiError ? user : auth.issueSessionForLockedAccount(tx, user);
      }

      const users = createPgUserRepository(tx);
      // Verification sends acquire account and session locks before locking the challenge.
      const verifying = session ? await users.findByIdForUpdate(session.user.id) : null;
      let binding: { accountId: string; family: string } | undefined;
      if (session) {
        if (!verifying || verifying.status !== "ACTIVE" || verifying.email !== email) throw unauthorized();
        binding = { accountId: session.user.id, family: await requireCurrentSession(tx, session) };
      }
      const row = await consumeCode(tx, purpose, emailKey, code, binding);
      if (row instanceof ApiError) return row;

      const user = verifying ?? (typeof row.account_id === "string" ? await users.findByIdForUpdate(row.account_id) : null);
      if (!user || user.status !== "ACTIVE" || user.email !== email) return invalid();
      if (purpose === "verify") {
        await recordVerifiedEmail(tx, user.id);
        return { verified: true } as const;
      }
      if (user.role === "ADMIN" || !await verifiedEmail(tx, user.id)) return invalid();
      const confirmed = await tx.query(query(`SELECT id FROM accounts WHERE id=$1 AND
        (email_credential_reset_at IS NULL OR email_credential_reset_at < $2::timestamptz)`, [user.id, String(row.sent_at)]));
      if (!confirmed.rows.length) return invalid();
      if (purpose === "reset") {
        await tx.query(query("UPDATE accounts SET password_hash=$2,email_credential_reset_at=clock_timestamp() WHERE id=$1",
          [user.id, await hashPassword(password!, auth.config.bcryptCost)]));
        await createPgSessionRepository(tx).revokeAllForUser(user.id);
      }
      return auth.issueSessionForLockedAccount(tx, user);
    });
    if (outcome instanceof ApiError) throw outcome;
    return outcome;
  }

  return Object.freeze({ status, send, complete, registerWithProof, drain: async () => { await Promise.all(deliveries); } });
}

export type EmailAuthentication = ReturnType<typeof createEmailAuthentication>;
