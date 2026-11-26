import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError, apiErrors, type ApiErrorCode } from "../errors.js";
import { affectedRows, booleanColumn, query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { createPgSessionRepository } from "../repos/pg/sessions.js";
import { createPgUserRepository } from "../repos/pg/users.js";
import { allowedFields, asObject, textField } from "./input.js";
import { oauthNames, type OAuthProviderName } from "./oauth.js";
import type { PersistentAuthRuntime } from "./persistent.js";
import { unauthorized } from "./principal.js";
import type { AuthSessionContext } from "./service.js";

const PREVIEW_SECONDS = 120;
const PROTECTED_COMMERCE = ["admin_membership_grants", "ai_order_snapshots", "ai_grant_snapshots", "ai_benefits"] as const;

const mergeConflict = (code: ApiErrorCode, message: string) => new ApiError(409, code, message);
const unavailable = () => mergeConflict("ACCOUNT_MERGE_NOT_AVAILABLE", "请使用第三方账号登录，再验证要保留的原邮箱账号。");
const changed = () => mergeConflict("ACCOUNT_MERGE_PREVIEW_CHANGED", "合并内容或授权已变化，请重新核对预览。");

export async function assertAccountMergeStorage(driver: PgDriver) {
  await driver.query(query("SELECT source_account_id,primary_account_id,archive_count FROM auth_account_merges LIMIT 0"));
}

type Participants = { source: AuthSessionContext; primary: AuthSessionContext };

export function createAccountMerge({ driver, auth, secret }: {
  driver: PgTransactionalDriver;
  auth: PersistentAuthRuntime;
  secret: string;
}) {
  async function available(authorization: string): Promise<boolean> {
    const { user } = await auth.service.authenticate(authorization);
    if (user.role !== "USER" || user.passwordHash) return false;
    const result = await driver.query(query("SELECT 1 FROM auth_oauth_identities WHERE account_id=$1 LIMIT 1", [user.id]));
    return result.rows.length === 1;
  }

  async function authenticate(authorization: string | undefined, existingToken: string): Promise<Participants> {
    const source = await auth.service.authenticate(authorization);
    const primary = await auth.service.authenticate(`Bearer ${existingToken}`);
    if (source.user.id === primary.user.id) throw unavailable();
    return { source, primary };
  }

  async function checkSession(tx: PgDriver, context: AuthSessionContext) {
    const result = await tx.query(query(`SELECT origin.created_at > clock_timestamp() - interval '15 minutes' AS fresh
      FROM sessions AS active_session
      JOIN sessions AS origin ON origin.id=COALESCE(active_session.email_auth_family,active_session.id)
      WHERE active_session.id=$1 AND active_session.user_id=$2 AND origin.user_id=$2 AND active_session.revoked=false
        AND active_session.access_expires > clock_timestamp() AND active_session.refresh_expires > clock_timestamp()
      FOR UPDATE OF active_session`, [context.session.id, context.user.id]));
    if (!result.rows.length) throw unauthorized();
    if (!booleanColumn(result.rows[0]?.fresh, "session.fresh")) {
      throw mergeConflict("ACCOUNT_MERGE_REAUTH_REQUIRED", "请重新登录两个账号，再关联已有邮箱账号。");
    }
  }

  async function hasProtectedData(tx: PgDriver, userId: string) {
    const legacy = await tx.query(query(`SELECT EXISTS (SELECT 1 FROM purchase_orders WHERE user_id=$1)
      OR EXISTS (SELECT 1 FROM entitlements WHERE user_id=$1) AS protected`, [userId]));
    if (booleanColumn(legacy.rows[0]?.protected, "account.protected")) return true;
    const probes = PROTECTED_COMMERCE.map(table => `to_regclass('${table}') AS ${table}`);
    const tables = (await tx.query(query(`SELECT ${probes.join(", ")}`))).rows[0];
    for (const table of PROTECTED_COMMERCE) {
      if (!tables?.[table]) continue;
      const result = await tx.query(query(`SELECT 1 FROM ${table} WHERE user_id=$1 LIMIT 1`, [userId]));
      if (result.rows.length) return true;
    }
    return false;
  }

  async function inspect(tx: PgDriver, { source, primary }: Participants) {
    const users = createPgUserRepository(tx);
    const [first, second] = [source, primary].sort((a, b) => a.user.id.localeCompare(b.user.id));
    const firstUser = await users.findByIdForUpdate(first!.user.id);
    const secondUser = await users.findByIdForUpdate(second!.user.id);
    const sourceUser = first === source ? firstUser : secondUser;
    const primaryUser = first === source ? secondUser : firstUser;
    if (sourceUser?.status !== "ACTIVE" || primaryUser?.status !== "ACTIVE") throw unauthorized();
    if (sourceUser.role !== "USER" || sourceUser.passwordHash || primaryUser.role !== "USER" || !primaryUser.email) throw unavailable();
    await checkSession(tx, first!);
    await checkSession(tx, second!);

    const result = await tx.query(query("SELECT provider,account_id FROM auth_oauth_identities WHERE account_id IN ($1,$2) ORDER BY provider",
      [sourceUser.id, primaryUser.id]));
    const providers = result.rows.filter(row => row.account_id === sourceUser.id)
      .map(row => row.provider as OAuthProviderName);
    if (!providers.length || providers.some(provider => !Object.hasOwn(oauthNames, provider))) throw unavailable();
    if (result.rows.some(row => row.account_id === primaryUser.id && providers.includes(row.provider as OAuthProviderName))) {
      throw mergeConflict("ACCOUNT_MERGE_PROVIDER_CONFLICT", "两个账号已绑定同一平台的不同身份，请先核对第三方账号。");
    }
    if (await hasProtectedData(tx, sourceUser.id)) {
      throw mergeConflict("ACCOUNT_MERGE_COMMERCE_REVIEW", "当前账号有订单或权益记录，请联系支持处理账号合并。");
    }
    const charts = await tx.query(query("SELECT count(*)::integer AS count FROM saved_charts WHERE user_id=$1", [sourceUser.id]));
    const archives = Number(charts.rows[0]?.count);
    if (!Number.isSafeInteger(archives) || archives < 0) throw apiErrors.internal();
    return { email: primaryUser.email, sourceEmail: sourceUser.email || undefined, archives, providers };
  }

  function confirmationFor(participants: Participants, summary: Awaited<ReturnType<typeof inspect>>, deadline: number) {
    const { source, primary } = participants;
    const signature = createHmac("sha256", secret).update(JSON.stringify([
      "account-merge", source.user.id, source.session.id, primary.user.id, primary.session.id, summary, deadline,
    ])).digest("base64url");
    return `${deadline}.${signature}`;
  }

  async function preview(unsafe: unknown, authorization?: string) {
    const input = asObject(unsafe);
    allowedFields(input, ["existingAccessToken"]);
    const participants = await authenticate(authorization, textField(input, "existingAccessToken", 1, 8192));
    return driver.withTransaction(async tx => {
      const summary = await inspect(tx, participants);
      const deadline = Math.floor(Date.now() / 1000) + PREVIEW_SECONDS;
      return { ...summary, confirmation: confirmationFor(participants, summary, deadline), expiresIn: PREVIEW_SECONDS };
    });
  }

  async function confirm(unsafe: unknown, authorization?: string) {
    const input = asObject(unsafe);
    allowedFields(input, ["existingAccessToken", "confirmation"]);
    const participants = await authenticate(authorization, textField(input, "existingAccessToken", 1, 8192));
    const confirmation = textField(input, "confirmation", 1, 64);
    const match = /^(\d{10})\.[A-Za-z0-9_-]{43}$/.exec(confirmation);
    if (!match) throw apiErrors.invalidInput();
    const deadline = Number(match[1]);
    return driver.withTransaction(async tx => {
      const summary = await inspect(tx, participants);
      const verified = confirmationFor(participants, summary, deadline);
      const now = Math.floor(Date.now() / 1000);
      if (deadline <= now || deadline > now + PREVIEW_SECONDS || !timingSafeEqual(Buffer.from(verified), Buffer.from(confirmation))) {
        throw changed();
      }
      const sourceId = participants.source.user.id;
      const primaryId = participants.primary.user.id;
      const moved = await tx.query(query(`UPDATE saved_charts AS incoming SET user_id=$2::varchar,
        client_save_id=CASE WHEN EXISTS (
          SELECT 1 FROM saved_charts AS existing WHERE existing.user_id=$2 AND existing.client_save_id=incoming.client_save_id
        ) THEN NULL ELSE incoming.client_save_id END
        WHERE incoming.user_id=$1`, [sourceId, primaryId]));
      if (affectedRows(moved) !== summary.archives) throw changed();
      await tx.query(query("UPDATE auth_oauth_identities SET account_id=$2 WHERE account_id=$1", [sourceId, primaryId]));
      await tx.query(query("UPDATE accounts SET status='DISABLED' WHERE id=$1", [sourceId]));
      await createPgSessionRepository(tx).revokeAllForUser(sourceId);
      await tx.query(query("INSERT INTO auth_account_merges(source_account_id,primary_account_id,archive_count) VALUES($1,$2,$3)",
        [sourceId, primaryId, summary.archives]));
      return { merged: true } as const;
    });
  }

  return { available, preview, confirm };
}

export type AccountMerge = ReturnType<typeof createAccountMerge>;
