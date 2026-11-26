import { randomUUID } from "node:crypto";
import { apiErrors } from "../errors.js";
import { affectedRows, query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { createPgSessionRepository } from "../repos/pg/sessions.js";
import { createPgUserRepository } from "../repos/pg/users.js";
import type { NewSession, SessionRow } from "../repos/sessions.js";
import type { UserRow } from "../repos/users.js";
import { resolveAuthConfig } from "./config.js";
import { createAuthHandlers, createPrincipalResolver } from "./runtime.js";
import { createAuthService, prepareAuthSession } from "./service.js";
import { createJwtService } from "./tokens.js";
import { requireAdmin, unauthorized } from "./principal.js";

/** PostgreSQL account identities and sessions share the established auth contract. */
export function createPersistentAuthRuntime(options: { driver: PgTransactionalDriver; env?: NodeJS.ProcessEnv; consoleAdministration?: boolean }) {
  const config = resolveAuthConfig({ env: options.env ?? process.env });
  const users = createPgUserRepository(options.driver);
  const sessionRepository = createPgSessionRepository(options.driver);
  const sessions = Object.freeze({ ...sessionRepository,
    // Serialize issuance with account changes, then verify the latest status while holding the lock.
    insert: (session: Parameters<typeof sessionRepository.insert>[0]) => options.driver.withTransaction(async tx => {
      const account = await tx.query(query('SELECT status FROM accounts WHERE id = $1 FOR UPDATE', [session.userId]));
      if (account.rows[0]?.status !== 'ACTIVE') throw unauthorized();
      return createPgSessionRepository(tx).insert(session);
    }),
  });
  const setUserStatus = (id: string, status: string, actorId?: string) => options.driver.withTransaction(async tx => {
    if (options.consoleAdministration) {
      // Lock the actor and target in the same deterministic order as the
      // console commands, then recheck the actor before committing a change.
      if (!actorId) throw unauthorized();
      const locked = new Map<string, Record<string, unknown>>();
      for (const accountId of [...new Set([actorId, id])].sort()) {
        const result = await tx.query(query('SELECT id,status,role,admin_version FROM accounts WHERE id=$1 FOR UPDATE', [accountId]));
        if (result.rows[0]) locked.set(accountId, result.rows[0]);
      }
      const actor = locked.get(actorId);
      if (!actor || actor.status !== 'ACTIVE') throw unauthorized();
      requireAdmin({ userId: actorId, role: actor.role === 'ADMIN' ? 'ADMIN' : 'USER' });
      if (id === actorId && status === 'DISABLED') throw apiErrors.invalidInput();
      const target = locked.get(id);
      if (!target) throw apiErrors.notFound();
      const version = Number(target.admin_version);
      if (!Number.isSafeInteger(version) || version < 0 || version >= Number.MAX_SAFE_INTEGER) throw apiErrors.conflict();
      const updated = await createPgUserRepository(tx).updateStatus(id, status);
      await tx.query(query('UPDATE accounts SET admin_version=admin_version+1 WHERE id=$1', [id]));
      let revoked = 0;
      if (status === 'DISABLED') {
        revoked = await createPgSessionRepository(tx).revokeAllForUser(id);
        const consoleSessions = await tx.query(query('UPDATE admin_console_sessions SET revoked=true WHERE user_id=$1 AND revoked=false', [id]));
        revoked += affectedRows(consoleSessions);
      }
      const at = new Date().toISOString();
      await tx.query(query('INSERT INTO audits(id,created_at,actor,action,target) VALUES($1,$2,$3,$4,$5)',
        [randomUUID(), at, actorId, 'USER_' + status, id]));
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb)`,
        [randomUUID(), at, actorId, 'USER_STATUS_CHANGED', id, '旧版管理接口状态调整', randomUUID(),
          JSON.stringify({ status: target.status, version }), JSON.stringify({ status: updated.status, version: version + 1, sessionsRevoked: revoked })]));
      return { user: updated, auditRecorded: true as const };
    }
    // UPDATE locks the account until commit. The separate revoke statement sees
    // sessions committed before that lock was obtained under READ COMMITTED.
    const updated = await createPgUserRepository(tx).updateStatus(id, status);
    if (status === 'DISABLED') await createPgSessionRepository(tx).revokeAllForUser(id);
    return updated;
  });
  const jwt = createJwtService({ algorithm: config.jwt.algorithm, kid: config.jwt.kid,
    secret: config.jwt.secret, privateKeyPem: config.jwt.privateKeyPem, publicKeyPem: config.jwt.publicKeyPem });
  // Readiness can be established by production or a test after the additive migration.
  let carryEmailSessionFamily = false;
  function enableEmailSessionContinuity() { carryEmailSessionFamily = true; }
  async function storeSession(user: UserRow, session: NewSession, previous?: SessionRow): Promise<SessionRow> {
    return options.driver.withTransaction(async tx => {
      const account = await tx.query(query('SELECT status,password_hash,role FROM accounts WHERE id = $1 FOR UPDATE', [user.id]));
      const current = account.rows[0];
      if (!current || current.status !== 'ACTIVE' || current.password_hash !== user.passwordHash || current.role !== user.role) {
        throw unauthorized();
      }
      const repository = createPgSessionRepository(tx);
      if (previous && !await repository.consumeRefresh(previous, new Date())) throw unauthorized();
      const issued = await repository.insert(session);
      if (previous && carryEmailSessionFamily) {
        await tx.query(query(`UPDATE sessions SET email_auth_family = (SELECT COALESCE(email_auth_family,id) FROM sessions WHERE id=$2)
          WHERE id=$1`, [issued.id, previous.id]));
      }
      return issued;
    });
  }
  const service = createAuthService({ users, sessions, jwt, bcryptCost: config.bcryptCost,
    issueSession: storeSession,
    rotateSession: (user, previous, next) => storeSession(user, next, previous),
    registerAccount: (account, prepare) => options.driver.withTransaction(async tx => {
      const user = await createPgUserRepository(tx).insert(account);
      const { row, tokens } = prepare(user);
      await createPgSessionRepository(tx).insert(row);
      return tokens;
    }),
    loginAttemptLimit: config.loginAttemptLimit, loginAttemptWindowSeconds: config.loginAttemptWindowSeconds,
    accessTtlSeconds: config.accessTtlSeconds, refreshTtlSeconds: config.refreshTtlSeconds });
  // The credential transaction has already resolved and locked this account.
  const issueSessionForLockedAccount = async (tx: PgDriver, user: UserRow) => {
    const { row, tokens } = prepareAuthSession(user, jwt, new Date(), config.accessTtlSeconds, config.refreshTtlSeconds);
    await createPgSessionRepository(tx).insert(row);
    return tokens;
  };
  return Object.freeze({ config, users, sessions, service, setUserStatus,
    issueSessionForLockedAccount, enableEmailSessionContinuity,
    handlers: createAuthHandlers(service), resolvePrincipal: createPrincipalResolver(service) });
}

export type PersistentAuthRuntime = ReturnType<typeof createPersistentAuthRuntime>;
