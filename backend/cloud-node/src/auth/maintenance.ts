import { query, type PgTransactionalDriver } from "../repos/pg/driver.js";

/** Delete only old rate buckets and sessions that can no longer authenticate. */
export async function pruneExpiredAuthData(driver: PgTransactionalDriver): Promise<void> {
  await driver.withTransaction(async (tx) => {
    await tx.query(query("SELECT set_config('lock_timeout', '3s', true), set_config('statement_timeout', '5s', true)"));
    await tx.query(query(`DELETE FROM auth_rate_usage WHERE ctid IN (
      SELECT ctid FROM auth_rate_usage WHERE
        (scope IN ('register-global', 'register-ip', 'register-account', 'register-email-global', 'register-email-account',
          'login-global', 'refresh-global', 'oauth-start-global', 'oauth-callback-global',
          'email-send-global', 'email-send-account', 'email-complete-global', 'email-delivery-global')
          AND bucket < floor(extract(epoch from CURRENT_TIMESTAMP) / 86400)::bigint - 7)
        OR (scope IN ('login-ip', 'login-account', 'refresh-ip', 'oauth-start-ip', 'oauth-callback-ip',
          'email-send-ip', 'email-complete-ip', 'email-complete-account', 'register-email-ip')
          AND bucket < floor(extract(epoch from CURRENT_TIMESTAMP) / 900)::bigint - 2)
      LIMIT 5000)`));
    await tx.query(query(`DELETE FROM sessions WHERE id IN (
      SELECT id FROM sessions WHERE
        (revoked = true AND created_at < CURRENT_TIMESTAMP - interval '2 days')
        OR refresh_expires < CURRENT_TIMESTAMP - interval '7 days'
      LIMIT 5000)`));
  });
}
