import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { EmailCodeSender } from '../auth/emailDelivery.js';
import type { AuthThrottle } from '../auth/throttle.js';
import { affectedRows, query, type PgDriver } from '../repos/pg/driver.js';
import { ConsoleError } from './http.js';

const EXPIRY_SECONDS = 600;
const RESEND_SECONDS = 60;
const MAX_FAILURES = 5;

export type ConsoleEmailMfaOptions = { secret: string; send: EmailCodeSender; dailyLimit?: number } |
  { secret?: never; send?: never; dailyLimit?: never };
type Purpose = 'login' | 'enroll' | 'reset';
const deliveryPurpose = { login: 'console-login', enroll: 'console-verify', reset: 'console-reset' } as const;
interface Binding {
  userId: string;
  version: number;
  platform: 'web' | 'native';
  sessionId: string | null;
}
export const invalidConsoleEmailCode = () => new ConsoleError(400, 'EMAIL_CODE_INVALID', '验证码无效或已过期，请检查后重试或重新发送。');
const unavailable = () => new ConsoleError(503, 'EMAIL_DELIVERY_UNAVAILABLE', '验证码邮件暂时无法发送，请稍后重试。');

function maskEmail(email: string) {
  const [local, domain] = email.split('@');
  return `${[...(local ?? '')][0] ?? ''}***@${domain ?? ''}`;
}

export function consoleEmailProof(body: Record<string, unknown>) {
  const { challengeId, code } = body;
  if (typeof challengeId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(challengeId) ||
      typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) throw invalidConsoleEmailCode();
  return { challengeId, code };
}

export function consoleEmailTicket(challengeId = randomUUID()) {
  return { challengeId, expiresIn: EXPIRY_SECONDS };
}

export async function assertConsoleEmailMfaStorage(driver: PgDriver) {
  await driver.query(query('SELECT user_id,email,verified_at FROM admin_console_email_factors LIMIT 0'));
  await driver.query(query(`SELECT user_id,purpose,id,email,account_version,platform,console_session_id,code_hash,failures,sent_at,expires_at
    FROM admin_console_email_challenges LIMIT 0`));
  await driver.query(query('SELECT user_id,email,account_version,created_at,expires_at FROM admin_console_password_recovery_grants LIMIT 0'));
}

export function createConsoleEmailMfa(options: ConsoleEmailMfaOptions, driver: PgDriver, now: () => Date, throttle?: AuthThrottle) {
  const { secret, send } = options;
  if (secret && Buffer.byteLength(secret, 'utf8') < 32) throw new Error('Console email verification secret is too short');
  function hash(id: string, purpose: Purpose, code: string) {
    if (!secret) throw unavailable();
    return createHmac('sha256', secret).update(JSON.stringify(['console-email-mfa:v1', id, purpose, code])).digest('hex');
  }

  async function factor(tx: PgDriver, userId: string): Promise<string | null> {
    const row = (await tx.query(query('SELECT email FROM admin_console_email_factors WHERE user_id=$1', [userId]))).rows[0];
    return row ? String(row.email) : null;
  }

  async function bindFactor(tx: PgDriver, userId: string, email: string) {
    await tx.query(query(`INSERT INTO admin_console_email_factors(user_id,email,verified_at) VALUES($1,$2,$3)
      ON CONFLICT (user_id) DO UPDATE SET email=excluded.email,verified_at=excluded.verified_at`, [userId, email, now().toISOString()]));
  }

  async function initialRecoveryEmail(tx: PgDriver, binding: Binding, expiresAfter = now()): Promise<string | null> {
    const row = (await tx.query(query(`SELECT email FROM admin_console_password_recovery_grants
      WHERE user_id=$1 AND account_version=$2 AND expires_at>$3::timestamptz`,
    [binding.userId, binding.version, expiresAfter.toISOString()]))).rows[0];
    return row ? String(row.email) : null;
  }

  async function status(userId: string) {
    const email = await factor(driver, userId);
    return { configured: email !== null, deliveryAvailable: !!send, deliveryHint: email === null ? null : maskEmail(email) };
  }

  async function reserve(tx: PgDriver, binding: Binding, purpose: Purpose, email: string, id = randomUUID()) {
    if (!send) throw unavailable();
    const at = now();
    const result = await tx.query(query(`INSERT INTO admin_console_email_challenges
      (user_id,purpose,id,email,account_version,platform,console_session_id,sent_at,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (user_id,purpose) DO UPDATE SET id=excluded.id,email=excluded.email,account_version=excluded.account_version,
        platform=excluded.platform,console_session_id=excluded.console_session_id,code_hash=NULL,failures=0,
        sent_at=excluded.sent_at,expires_at=excluded.expires_at
      WHERE admin_console_email_challenges.sent_at <= $10::timestamptz`,
    [binding.userId, purpose, id, email, binding.version, binding.platform, binding.sessionId,
      at.toISOString(), new Date(at.getTime() + EXPIRY_SECONDS * 1000).toISOString(), new Date(at.getTime() - RESEND_SECONDS * 1000).toISOString()]));
    if (affectedRows(result) !== 1) throw new ConsoleError(429, 'EMAIL_CODE_RATE_LIMITED', '请等待 60 秒后再重新发送。');
    return { id, userId: binding.userId, purpose, email };
  }

  async function checkDeliveryLimits(purpose: Purpose, userId: string, ip: string) {
    if (!send) throw unavailable();
    await throttle?.check(purpose === 'reset' ? 'console-recovery-send' : 'console-email-send', ip, userId);
    await throttle?.check('email-delivery', ip);
  }

  async function deliverReserved(pending: Awaited<ReturnType<typeof reserve>>, storage: PgDriver = driver) {
    if (!send) throw unavailable();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const codeHash = hash(pending.id, pending.purpose, code);
    try { await send({ to: pending.email, purpose: deliveryPurpose[pending.purpose], code }); }
    catch { throw unavailable(); }
    const saved = await storage.query(query(`UPDATE admin_console_email_challenges SET code_hash=$2 WHERE id=$1 AND expires_at > $3::timestamptz`,
      [pending.id, codeHash, now().toISOString()]));
    if (affectedRows(saved) !== 1) throw unavailable();
    return { emailCodeRequired: true as const, deliveryHint: maskEmail(pending.email), ...consoleEmailTicket(pending.id) };
  }

  async function deliver(pending: Awaited<ReturnType<typeof reserve>>, ip: string) {
    await checkDeliveryLimits(pending.purpose, pending.userId, ip);
    return deliverReserved(pending);
  }

  async function maySendRecovery(userId: string) {
    const recent = await driver.query(query(`SELECT 1 FROM admin_console_email_challenges
      WHERE user_id=$1 AND purpose='reset' AND sent_at>$2::timestamptz`,
    [userId, new Date(now().getTime() - RESEND_SECONDS * 1000).toISOString()]));
    return recent.rows.length === 0;
  }

  async function challengeOwner(challengeId: string, purpose: 'login' | 'reset', ip: string) {
    if (purpose === 'reset') await throttle?.check('console-recovery-complete', ip);
    const row = (await driver.query(query(`SELECT user_id FROM admin_console_email_challenges
      WHERE id=$1 AND purpose=$2 AND code_hash IS NOT NULL AND expires_at>$3::timestamptz`,
    [challengeId, purpose, now().toISOString()]))).rows[0];
    if (!row) throw invalidConsoleEmailCode();
    const userId = String(row.user_id);
    if (purpose === 'login') await throttle?.check('console-email-complete', ip, userId);
    return userId;
  }

  async function consume(tx: PgDriver, binding: Binding, purpose: Purpose, proof: ReturnType<typeof consoleEmailProof>) {
    const row = (await tx.query(query(`SELECT email,code_hash FROM admin_console_email_challenges
      WHERE user_id=$1 AND purpose=$2 AND id=$3 AND account_version=$4 AND platform=$5 AND console_session_id IS NOT DISTINCT FROM $6::text
      AND failures < $7 AND code_hash IS NOT NULL AND expires_at > $8::timestamptz FOR UPDATE`,
    [binding.userId, purpose, proof.challengeId, binding.version, binding.platform, binding.sessionId, MAX_FAILURES, now().toISOString()]))).rows[0];
    if (!row) return null;
    const expected = Buffer.from(String(row.code_hash), 'hex');
    const supplied = Buffer.from(hash(proof.challengeId, purpose, proof.code), 'hex');
    if (!timingSafeEqual(expected, supplied)) {
      await tx.query(query(`UPDATE admin_console_email_challenges SET failures=failures+1,
        code_hash=CASE WHEN failures+1 >= $2 THEN NULL ELSE code_hash END WHERE id=$1`, [proof.challengeId, MAX_FAILURES]));
      return null;
    }
    await tx.query(query('UPDATE admin_console_email_challenges SET code_hash=NULL WHERE id=$1', [proof.challengeId]));
    return String(row.email);
  }

  return { factor, bindFactor, initialRecoveryEmail, status, reserve, deliver, maySendRecovery, checkDeliveryLimits,
    deliverReserved, challengeOwner, consume };
}
