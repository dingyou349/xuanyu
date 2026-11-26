import { commerceEnabled, commerceInstalled, currentProductRule, snapshotGrant, validateProductRule } from '../ai/commerce.js';
import { createHash, randomUUID } from 'node:crypto';
import { isoInstant, MEMBERSHIP_CTE, membershipFromRow, resolveUserMemberships, wireVersion, type Membership } from '../memberships/resolver.js';
import { affectedRows, booleanColumn, numberColumn, query, textColumn, textColumnOrNull, type PgDriver, type PgParam, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { ConsoleError, objectBody } from './http.js';
import { likePattern, pageInput, pageResult, type PageInput } from './pagination.js';

export interface CommandContext { userId: string; requestId: string; idempotencyKey: string }
interface ConsoleUser { id: string; email: string; displayName: string; role: string; status: 'ACTIVE' | 'DISABLED'; createdAt: string; version: number; membershipRevision: number }
interface Product { id: string; name: string; description: string; amountFen: number; durationDays: number; enabled: boolean; version: number;
  lastChange: { action: string; actorId: string; createdAt: string } | null }
interface Order { id: string; userId: string; userEmail: string; productId: string; productName: string; amountFen: number; durationDays: number; status: 'PENDING' | 'PAID' | 'CLOSED' | 'REFUNDED'; createdAt: string; version: number; refundRequested: boolean }
interface AuditEvent { id: string; createdAt: string; actorId: string; action: string; targetId: string; reason: string; requestId: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }
interface Draft { userId: string; productId: string; durationDays: number; mode: 'EXTEND' | 'IMMEDIATE' }
interface MembershipPreview extends Draft { startsAt: string; expiresAt: string; currentExpiresAt: string | null; version: number }

const ACCOUNT_COLUMNS = `a.id, a.created_at,
  a.email, a.display_name, a.role, a.status, a.admin_version, a.membership_revision`;
const ORDER_COLUMNS = `o.id, o.user_id, a.email AS user_email, o.product_id,
  o.product_name, o.amount_fen, o.duration_days, o.status,
  o.created_at, o.version, o.refund_requested`;
const AUDIT_COLUMNS = `e.id, e.created_at, e.actor_id, e.action, e.target_id, e.reason, e.request_id, e.before_json, e.after_json`;

function invalid(): never { throw new ConsoleError(400, 'INVALID_INPUT', '请求参数不正确'); }
function missing(): never { throw new ConsoleError(404, 'NOT_FOUND', '记录不存在'); }
function conflict(): never { throw new ConsoleError(409, 'CONFLICT', '数据已变更，请刷新后重试'); }
function fields(value: unknown, names: readonly string[]): Record<string, unknown> {
  const object = objectBody(value);
  if (Object.keys(object).some(key => !names.includes(key)) || names.some(key => !(key in object))) return invalid();
  return object;
}
function identifier(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 255 || /[\x00-\x1f]/.test(value)) return invalid();
  return value;
}
function version(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return invalid();
  return value;
}
function canAdvance(value: number): void {
  if (value >= Number.MAX_SAFE_INTEGER) throw new ConsoleError(503, 'INCOMPLETE_DATA', '当前版本无法安全递增');
}
function reason(value: unknown): string {
  if (typeof value !== 'string') return invalid();
  const trimmed = value.trim();
  if ([...trimmed].length < 3 || [...trimmed].length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(trimmed)) return invalid();
  return trimmed;
}
function requiredText(value: unknown, column: string): string {
  if (value === null || value === undefined) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史记录缺少必要字段，无法完整读取');
  return textColumn(value, column);
}
function draftFrom(body: Record<string, unknown>): Draft {
  const durationDays = body.durationDays;
  if (typeof durationDays !== 'number' || !Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 36500 ||
      (body.mode !== 'EXTEND' && body.mode !== 'IMMEDIATE')) return invalid();
  return { userId: identifier(body.userId), productId: identifier(body.productId), durationDays, mode: body.mode };
}
function accountFromRow(row: Record<string, unknown>): ConsoleUser {
  if (row.status !== 'ACTIVE' && row.status !== 'DISABLED') throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史账号状态无效，无法完整读取');
  return { id: textColumn(row.id, 'accounts.id'), email: textColumnOrNull(row.email, 'accounts.email') ?? '',
    displayName: requiredText(row.display_name, 'accounts.display_name'), role: requiredText(row.role, 'accounts.role'),
    status: row.status, createdAt: isoInstant(row.created_at, 'accounts.created_at'),
    version: wireVersion(row.admin_version, 'accounts.admin_version'), membershipRevision: wireVersion(row.membership_revision, 'accounts.membership_revision') };
}

async function accountLoginMethods(driver: PgDriver, id: string) {
  const [schema] = (await driver.query(query(`SELECT
    EXISTS (SELECT 1 FROM pg_catalog.pg_attribute
      WHERE attrelid='accounts'::regclass AND attname='email_verified_at' AND NOT attisdropped) AS has_email_verification,
    to_regclass('auth_oauth_identities') IS NOT NULL AS has_oauth`))).rows;
  const hasEmailVerification = booleanColumn(schema?.has_email_verification, 'accounts.has_email_verification');
  const hasOAuth = booleanColumn(schema?.has_oauth, 'accounts.has_oauth');
  const emailVerification = hasEmailVerification ? 'email_verified_at IS NOT NULL' : 'NULL::boolean';
  const [account, identities] = await Promise.all([
    driver.query(query(`SELECT NULLIF(password_hash, '') IS NOT NULL AS password_configured,
      ${emailVerification} AS email_verified FROM accounts WHERE id=$1`, [id])),
    hasOAuth ? driver.query(query(`SELECT provider,created_at FROM auth_oauth_identities
      WHERE account_id=$1 ORDER BY created_at,provider`, [id])) : null,
  ]);
  const row = account.rows[0];
  if (!row) return missing();
  return {
    passwordConfigured: booleanColumn(row.password_configured, 'accounts.password_configured'),
    emailVerified: row.email_verified === null ? null : booleanColumn(row.email_verified, 'accounts.email_verified'),
    oauth: identities?.rows.map(identity => ({
      provider: textColumn(identity.provider, 'auth_oauth_identities.provider'),
      linkedAt: isoInstant(identity.created_at, 'auth_oauth_identities.created_at'),
    })) ?? null,
  };
}

function productFromRow(row: Record<string, unknown>): Product {
  return { id: textColumn(row.id, 'products.id'), name: requiredText(row.name, 'products.name'), description: requiredText(row.description, 'products.description'),
    amountFen: numberColumn(row.amount_fen, 'products.amount_fen'), durationDays: numberColumn(row.duration_days, 'products.duration_days'), enabled: booleanColumn(row.enabled, 'products.enabled'),
    version: wireVersion(row.admin_version, 'products.admin_version'),
    lastChange: row.change_action ? { action: textColumn(row.change_action, 'audit.action'), actorId: textColumn(row.change_actor, 'audit.actor_id'), createdAt: isoInstant(row.change_at, 'audit.created_at') } : null };
}
function productFields(body: Record<string, unknown>, creating: boolean) {
  const name = creating ? body.name : undefined, description = body.description;
  if (creating && (typeof name !== 'string' || [...name.trim()].length < 1 || [...name.trim()].length > 100 || /[\x00-\x1f]/.test(name))) return invalid();
  if (typeof description !== 'string' || [...description].length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(description)) return invalid();
  if (typeof body.amountFen !== 'number' || !Number.isSafeInteger(body.amountFen) || body.amountFen < 1 || body.amountFen > 1_000_000 ||
      typeof body.durationDays !== 'number' || !Number.isSafeInteger(body.durationDays) || body.durationDays < 1 || body.durationDays > 3660 ||
      typeof body.enabled !== 'boolean') return invalid();
  return { name: typeof name === 'string' ? name.trim() : undefined, description, amountFen: body.amountFen, durationDays: body.durationDays, enabled: body.enabled };
}
function orderFromRow(row: Record<string, unknown>): Order {
  if (row.status !== 'PENDING' && row.status !== 'PAID' && row.status !== 'CLOSED' && row.status !== 'REFUNDED')
    throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史订单状态无效，无法完整读取');
  return { id: textColumn(row.id, 'orders.id'), userId: requiredText(row.user_id, 'orders.user_id'), userEmail: textColumnOrNull(row.user_email, 'orders.user_email') ?? '',
    productId: requiredText(row.product_id, 'orders.product_id'), productName: requiredText(row.product_name, 'orders.product_name'),
    amountFen: numberColumn(row.amount_fen, 'orders.amount_fen'), durationDays: numberColumn(row.duration_days, 'orders.duration_days'),
    status: row.status, createdAt: isoInstant(row.created_at, 'orders.created_at'),
    version: wireVersion(row.version, 'orders.version'), refundRequested: booleanColumn(row.refund_requested, 'orders.refund_requested') };
}
function jsonObject(value: unknown): Record<string, unknown> | null {
  if (value === null || value === undefined) return null;
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid stored audit JSON');
  return parsed as Record<string, unknown>;
}
function auditFromRow(row: Record<string, unknown>): AuditEvent {
  return { id: textColumn(row.id, 'audit.id'), createdAt: isoInstant(row.created_at, 'audit.created_at'),
    actorId: textColumn(row.actor_id, 'audit.actor_id'), action: textColumn(row.action, 'audit.action'), targetId: textColumn(row.target_id, 'audit.target_id'),
    reason: textColumn(row.reason, 'audit.reason'), requestId: textColumn(row.request_id, 'audit.request_id'), before: jsonObject(row.before_json), after: jsonObject(row.after_json) };
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
}
function commandHash(operation: string, target: string, body: unknown): string {
  return createHash('sha256').update(stableJson({ operation, target, body })).digest('hex');
}
function validateCommand(command: CommandContext): void {
  identifier(command.userId);
  if (typeof command.requestId !== 'string' || !command.requestId || command.requestId.length > 255 ||
      typeof command.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(command.idempotencyKey)) return invalid();
}

class Filters {
  readonly clauses: string[] = [];
  readonly values: PgParam[];
  constructor(initial: PgParam[] = []) { this.values = initial; }
  bind(value: PgParam): string { this.values.push(value); return `$${this.values.length}`; }
  add(sql: string): void { this.clauses.push(sql); }
  where(): string { return this.clauses.length ? `WHERE ${this.clauses.join(' AND ')}` : ''; }
  page(input: PageInput, dateColumn: string, idColumn: string): void {
    if (input.cursor) this.add(`((${dateColumn}, ${idColumn}) < (${this.bind(input.cursor.createdAt)}::timestamptz, ${this.bind(input.cursor.id)}) OR ${dateColumn} IS NULL)`);
  }
  limit(input: PageInput): string { return this.bind(input.limit + 1); }
}
function userSearch(filter: Filters, input: PageInput, id: string, email: string, display: string): void {
  if (input.search) { const parameter = filter.bind(likePattern(input.search));
    filter.add(`(${id} ILIKE ${parameter} ESCAPE '\\' OR ${email} ILIKE ${parameter} ESCAPE '\\' OR ${display} ILIKE ${parameter} ESCAPE '\\')`); }
}

export function createConsoleBusiness(options: { driver: PgTransactionalDriver; now?: () => Date }) {
  const { driver } = options;
  const now = options.now ?? (() => new Date());

  // Keep the CLI's migration boundary stable across storage detection and the
  // read. Otherwise a newly installed snapshot table can appear after we have
  // chosen the legacy projection and AI-only records can be labelled members.
  async function readCommerce<T>(work: (db: PgDriver, installed: boolean) => Promise<T>): Promise<T> {
    return driver.withTransaction(async db => {
      await db.query(query('SELECT pg_advisory_xact_lock_shared($1,$2)', [0x484f524f, 0x5341434f]));
      const installed = await commerceInstalled(db);
      if (installed) await commerceEnabled(db, true);
      return work(db, installed);
    });
  }

  async function account(db: PgDriver, id: string, lock = false): Promise<ConsoleUser | null> {
    const result = await db.query(query(`SELECT ${ACCOUNT_COLUMNS} FROM accounts a WHERE a.id = $1${lock ? ' FOR UPDATE' : ''}`, [id]));
    return result.rows[0] ? accountFromRow(result.rows[0]) : null;
  }
  async function lockedAccounts(db: PgDriver, actorId: string, targetId: string): Promise<ConsoleUser> {
    const found = new Map<string, ConsoleUser>();
    for (const id of [...new Set([actorId, targetId])].sort()) {
      const row = await account(db, id, true);
      if (row) found.set(id, row);
    }
    const actor = found.get(actorId);
    if (!actor || actor.role !== 'ADMIN' || actor.status !== 'ACTIVE') throw new ConsoleError(403, 'FORBIDDEN', '管理员身份已失效');
    return found.get(targetId) ?? missing();
  }
  async function mutate<T>(targetId: string, body: unknown, command: CommandContext, operation: string,
    work: (db: PgDriver, target: ConsoleUser, at: Date) => Promise<T>): Promise<T> {
    validateCommand(command);
    const hash = commandHash(operation, targetId, body);
    return driver.withTransaction(async db => {
      await commerceEnabled(db, true);
      const target = await lockedAccounts(db, command.userId, targetId);
      const at = now();
      const inserted = await db.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
        VALUES($1,$2,$3,$4) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`, [command.userId, command.idempotencyKey, hash, at.toISOString()]));
      if (!inserted.rows.length) {
        const existing = await db.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2', [command.userId, command.idempotencyKey]));
        const row = existing.rows[0];
        if (!row || row.request_hash !== hash || row.response_json === null) return conflict();
        return (typeof row.response_json === 'string' ? JSON.parse(row.response_json) : row.response_json) as T;
      }
      const result = await work(db, target, at);
      await db.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2', [command.userId, command.idempotencyKey, JSON.stringify(result)]));
      return result;
    });
  }
  async function audit(db: PgDriver, at: Date, command: CommandContext, action: string, targetId: string, why: string,
    before: object | null, after: object | null): Promise<void> {
    await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb)`, [randomUUID(), at.toISOString(), command.userId, action, targetId, why, command.requestId,
      before === null ? null : JSON.stringify(before), after === null ? null : JSON.stringify(after)]));
  }
  async function mutateProduct<T>(target: string, body: unknown, command: CommandContext, operation: string,
    work: (db: PgDriver, at: Date) => Promise<T>): Promise<T> {
    validateCommand(command);
    const hash = commandHash(operation, target, body);
    return driver.withTransaction(async db => {
      await lockedAccounts(db, command.userId, command.userId);
      const at = now();
      const inserted = await db.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
        VALUES($1,$2,$3,$4) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`, [command.userId, command.idempotencyKey, hash, at.toISOString()]));
      if (!inserted.rows.length) {
        const result = await db.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2', [command.userId, command.idempotencyKey]));
        const row = result.rows[0];
        if (!row || row.request_hash !== hash || row.response_json === null) return conflict();
        return (typeof row.response_json === 'string' ? JSON.parse(row.response_json) : row.response_json) as T;
      }
      const result = await work(db, at);
      await db.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2', [command.userId, command.idempotencyKey, JSON.stringify(result)]));
      return result;
    });
  }
  async function revokeSessions(db: PgDriver, userId: string): Promise<number> {
    const main = await db.query(query('UPDATE sessions SET revoked=true WHERE user_id=$1 AND revoked=false', [userId]));
    const console = await db.query(query('UPDATE admin_console_sessions SET revoked=true WHERE user_id=$1 AND revoked=false', [userId]));
    return affectedRows(main) + affectedRows(console);
  }
  async function membershipById(db: PgDriver, id: string, at: Date): Promise<Membership | null> {
    const result = await db.query(query(`${MEMBERSHIP_CTE} SELECT * FROM membership_view WHERE id=$2`, [at.toISOString(), id]));
    return result.rows[0] ? membershipFromRow(result.rows[0]) : null;
  }
  async function preview(db: PgDriver, draft: Draft, at: Date): Promise<MembershipPreview> {
    const result = await db.query(query(`SELECT a.membership_revision, p.enabled, expiry.current_expires_at, expiry.missing_dates, allocation.starts_at,
      allocation.starts_at + ($4::integer * INTERVAL '86400 seconds') AS expires_at
      FROM accounts a CROSS JOIN products p
      CROSS JOIN LATERAL (SELECT MAX(expires_at) AS current_expires_at,
        COUNT(*) FILTER (WHERE starts_at IS NULL OR expires_at IS NULL OR expires_at <= starts_at) AS missing_dates FROM (
        SELECT starts_at,expires_at FROM entitlements WHERE user_id=$1 AND product_id=$2 AND revoked=false
        UNION ALL SELECT starts_at,expires_at FROM admin_membership_grants WHERE user_id=$1 AND product_id=$2 AND revoked=false) previous) expiry
      CROSS JOIN LATERAL (SELECT CASE WHEN $5='EXTEND' THEN GREATEST($3::timestamptz,COALESCE(expiry.current_expires_at,$3::timestamptz))
        ELSE $3::timestamptz END AS starts_at) allocation
      WHERE a.id=$1 AND p.id=$2`, [draft.userId, draft.productId, at.toISOString(), draft.durationDays, draft.mode]));
    const row = result.rows[0];
    if (!row) return missing();
    if (!booleanColumn(row.enabled, 'products.enabled')) return invalid();
    if (numberColumn(row.missing_dates, 'membership.missing_dates') > 0) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益缺少必要时间，无法准确计算续期');
    const current = row.current_expires_at === null ? null : isoInstant(row.current_expires_at, 'membership.current_expires_at');
    return { ...draft, startsAt: isoInstant(row.starts_at, 'membership.starts_at'), expiresAt: isoInstant(row.expires_at, 'membership.expires_at'),
      currentExpiresAt: current, version: wireVersion(row.membership_revision, 'accounts.membership_revision') };
  }

  return {
    async overview() {
      const at = now();
      return readCommerce(async (db, installed) => {
      const membershipOnly = installed ? ` AND NOT EXISTS (SELECT 1 FROM ai_order_snapshots s WHERE s.order_id=membership_view.order_id AND s.product_type='AI_ONLY')
        AND NOT EXISTS (SELECT 1 FROM ai_grant_snapshots s WHERE 'manual:' || s.grant_id=membership_view.id AND s.product_type='AI_ONLY')` : '';
      const result = await db.query(query(`${MEMBERSHIP_CTE} SELECT
        (SELECT COUNT(*) FROM accounts) AS users_total,
        (SELECT COUNT(*) FROM accounts WHERE status='ACTIVE') AS users_active,
        (SELECT COUNT(*) FROM accounts WHERE status='DISABLED') AS users_disabled,
        (SELECT COUNT(*) FROM accounts WHERE status IS NULL OR status NOT IN ('ACTIVE','DISABLED')) AS users_unknown,
        (SELECT COUNT(*) FROM membership_view WHERE membership_status='ACTIVE'${membershipOnly}) AS memberships_active,
        (SELECT COUNT(*) FROM membership_view WHERE membership_status='SCHEDULED'${membershipOnly}) AS memberships_scheduled,
        (SELECT COUNT(*) FROM membership_view WHERE membership_status='EXPIRED'${membershipOnly}) AS memberships_expired,
        (SELECT COUNT(*) FROM membership_view WHERE membership_status='REVOKED'${membershipOnly}) AS memberships_revoked,
        (SELECT COUNT(*) FROM membership_view WHERE membership_status='UNKNOWN'${membershipOnly}) AS memberships_unknown,
        (SELECT COUNT(*) FROM purchase_orders) AS orders_total,
        (SELECT COUNT(*) FROM purchase_orders WHERE status='PAID') AS orders_paid`, [at.toISOString()]));
      const row = result.rows[0]!;
      const n = (key: string) => numberColumn(row[key], key);
      if (n('users_unknown') > 0) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史账号缺少有效状态，无法准确统计');
      if (n('memberships_unknown') > 0) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益缺少必要时间，无法准确统计');
      return { users: { total: n('users_total'), active: n('users_active'), disabled: n('users_disabled') },
        memberships: { active: n('memberships_active'), scheduled: n('memberships_scheduled'), expired: n('memberships_expired'), revoked: n('memberships_revoked') },
        orders: { total: n('orders_total'), paid: n('orders_paid') }, persistence: 'postgresql' as const, serverTime: at.toISOString() };
      });
    },
    async listUsers(params: Record<string, unknown>) {
      const input = pageInput(params, 'users', ['ACTIVE', 'DISABLED']);
      const f = new Filters(input.membershipStatus ? [now().toISOString()] : []);
      userSearch(f, input, 'a.id', 'a.email', 'a.display_name');
      if (input.status) f.add(`a.status=${f.bind(input.status)}`);
      if (input.userId) f.add(`a.id=${f.bind(input.userId)}`);
      if (input.createdFrom) f.add(`a.created_at >= (${f.bind(input.createdFrom)}::date::timestamp AT TIME ZONE 'Asia/Shanghai')`);
      if (input.createdThrough) f.add(`a.created_at < ((${f.bind(input.createdThrough)}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')`);
      const date = 'a.created_at';
      if (input.membershipStatus) {
        // Read completeness and the page in one statement so concurrent changes
        // cannot turn an incomplete history into a falsely classified account.
        const scopedWhere = f.where();
        f.clauses.length = 0;
        const state = input.membershipStatus === 'NO_ACTIVE' ? 'ACTIVE' : input.membershipStatus;
        const exists = `EXISTS (SELECT 1 FROM membership_view m WHERE m.user_id=a.id AND m.membership_status=${f.bind(state)})`;
        f.add(input.membershipStatus === 'NO_ACTIVE' ? `NOT ${exists}` : exists);
        f.page(input, date, 'a.id');
        const limit = f.limit(input);
        const result = await driver.query(query(`${MEMBERSHIP_CTE}, scoped AS (SELECT ${ACCOUNT_COLUMNS} FROM accounts a ${scopedWhere}),
          incomplete AS (SELECT COUNT(*) AS n FROM membership_view m JOIN scoped a ON a.id=m.user_id WHERE m.membership_status='UNKNOWN'),
          selected AS (SELECT a.* FROM scoped a ${f.where()} ORDER BY ${date} DESC NULLS LAST,a.id DESC LIMIT ${limit})
          SELECT incomplete.n AS incomplete_count,selected.* FROM incomplete LEFT JOIN selected ON true
          ORDER BY selected.created_at DESC NULLS LAST,selected.id DESC`, f.values));
        if (numberColumn(result.rows[0]?.incomplete_count, 'membership.incomplete_count') > 0)
          throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益时间无效，无法准确筛选');
        return pageResult(result.rows.filter(row => row.id !== null), input, accountFromRow);
      }
      f.page(input, date, 'a.id');
      const limit = f.limit(input);
      const result = await driver.query(query(`SELECT ${ACCOUNT_COLUMNS} FROM accounts a ${f.where()} ORDER BY ${date} DESC NULLS LAST,a.id DESC LIMIT ${limit}`, f.values));
      return pageResult(result.rows, input, accountFromRow);
    },
    async getUser(id: string) {
      identifier(id);
      const user = await account(driver, id);
      if (!user) return missing();
      const at = now();
      const [memberships, orders, audits, sessions, loginMethods] = await Promise.all([
        resolveUserMemberships(driver, id, at, { includeAi: true }),
        driver.query(query(`SELECT ${ORDER_COLUMNS} FROM purchase_orders o LEFT JOIN accounts a ON a.id=o.user_id
          WHERE o.user_id=$1 ORDER BY o.created_at DESC NULLS LAST,o.id DESC LIMIT 100`, [id])),
        driver.query(query(`SELECT ${AUDIT_COLUMNS} FROM admin_audit_events e WHERE e.target_id=$1 ORDER BY e.created_at DESC,e.id DESC LIMIT 100`, [id])),
        driver.query(query(`SELECT
          (SELECT COUNT(*) FROM sessions WHERE user_id=$1 AND revoked=false AND refresh_expires>$2::timestamptz) AS user_sessions,
          (SELECT COUNT(*) FROM admin_console_sessions WHERE user_id=$1 AND revoked=false AND refresh_expires>$2::timestamptz) AS console_sessions`, [id, at.toISOString()])).catch(() => null),
        accountLoginMethods(driver, id),
      ]);
      return { user, memberships, orders: orders.rows.map(orderFromRow), audits: audits.rows.map(auditFromRow), loginMethods,
        sessions: sessions ? { userSessions: numberColumn(sessions.rows[0]?.user_sessions, 'sessions.count'), consoleSessions: numberColumn(sessions.rows[0]?.console_sessions, 'console_sessions.count') } : null };
    },
    async setUserStatus(id: string, value: unknown, command: CommandContext) {
      identifier(id);
      const body = fields(value, ['status', 'expectedVersion', 'reason']);
      if (body.status !== 'ACTIVE' && body.status !== 'DISABLED') return invalid();
      const expected = version(body.expectedVersion), why = reason(body.reason), status = body.status;
      return mutate(id, body, command, `PATCH /users/${id}/status`, async (db, target, at) => {
        if (target.version !== expected) return conflict();
        canAdvance(target.version);
        if (status === 'DISABLED' && id === command.userId) return conflict();
        if (status === 'DISABLED' && target.status === 'ACTIVE' && target.role === 'ADMIN') {
          const count = await db.query(query("SELECT COUNT(*) AS n FROM accounts WHERE role='ADMIN' AND status='ACTIVE'"));
          if (numberColumn(count.rows[0]?.n, 'admins.count') <= 1) return conflict();
        }
        await db.query(query('UPDATE accounts SET status=$2,admin_version=admin_version+1 WHERE id=$1', [id, status]));
        const revoked = status === 'DISABLED' ? await revokeSessions(db, id) : 0;
        const updated = await account(db, id);
        if (!updated) return missing();
        await audit(db, at, command, 'USER_STATUS_CHANGED', id, why, { status: target.status, version: target.version }, { status: updated.status, version: updated.version, sessionsRevoked: revoked });
        return updated;
      });
    },
    async revokeUserSessions(id: string, value: unknown, command: CommandContext) {
      identifier(id);
      const body = fields(value, ['expectedVersion', 'reason']);
      const expected = version(body.expectedVersion), why = reason(body.reason);
      return mutate(id, body, command, `POST /users/${id}/sessions/revoke`, async (db, target, at) => {
        if (target.version !== expected) return conflict();
        canAdvance(target.version);
        const revoked = await revokeSessions(db, id);
        await db.query(query('UPDATE accounts SET admin_version=admin_version+1 WHERE id=$1', [id]));
        const updated = await account(db, id);
        if (!updated) return missing();
        await audit(db, at, command, 'USER_SESSIONS_REVOKED', id, why, { version: target.version }, { version: updated.version, sessionsRevoked: revoked });
        return { revoked, user: updated };
      });
    },
    async listBenefits(params: Record<string, unknown>) {
      const input = pageInput(params, 'ai-benefits', ['ACTIVE', 'SCHEDULED', 'EXPIRED', 'REVOKED']);
      return readCommerce(async (db, installed) => {
      const snapshotColumns = installed ? `COALESCE(s.product_type,g.product_type,'MEMBERSHIP') AS product_type,
        COALESCE(s.rule_version,g.rule_version) AS rule_version,COALESCE(s.rule_json,g.rule_json) AS rule_json,
        (s.order_id IS NOT NULL OR g.grant_id IS NOT NULL) AS snapshot_available` :
        `'MEMBERSHIP'::text AS product_type,NULL::bigint AS rule_version,NULL::jsonb AS rule_json,false AS snapshot_available`;
      const snapshotJoins = installed ? `LEFT JOIN ai_order_snapshots s ON s.order_id=m.order_id AND m.source='PURCHASE'
        LEFT JOIN ai_grant_snapshots g ON 'manual:' || g.grant_id=m.id AND m.source='MANUAL'` : '';
      const f = new Filters([now().toISOString()]);
      userSearch(f, input, 'm.user_id', 'm.user_email', 'm.user_display_name');
      if (input.userId) f.add(`m.user_id=${f.bind(input.userId)}`);
      const scopedWhere = f.where();
      f.clauses.length = 0;
      if (input.status) f.add(`m.membership_status=${f.bind(input.status)}`);
      f.page(input, 'm.created_at', 'm.id');
      const limit = f.limit(input);
      const result = await db.query(query(`${MEMBERSHIP_CTE}, scoped AS (SELECT m.*,${snapshotColumns}
          FROM membership_view m ${snapshotJoins} ${scopedWhere}),
        incomplete AS (SELECT COUNT(*) AS n FROM scoped WHERE membership_status='UNKNOWN'),
        selected AS (SELECT m.* FROM scoped m ${f.where()} ORDER BY m.created_at DESC NULLS LAST,m.id DESC LIMIT ${limit})
        SELECT incomplete.n AS incomplete_count,selected.* FROM incomplete LEFT JOIN selected ON true
        ORDER BY selected.created_at DESC NULLS LAST,selected.id DESC`, f.values));
      if (numberColumn(result.rows[0]?.incomplete_count, 'benefit.incomplete_count') > 0)
        throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益缺少必要时间，无法准确读取');
      return pageResult(result.rows.filter(row => row.id !== null), input, row => {
        const membership = membershipFromRow(row);
        if (row.product_type !== 'MEMBERSHIP' && row.product_type !== 'AI_ONLY') throw new ConsoleError(503, 'INCOMPLETE_DATA', '权益类型无效');
        const raw = typeof row.rule_json === 'string' ? JSON.parse(row.rule_json) : row.rule_json ?? null;
        return { ...membership, productType: row.product_type, snapshotAvailable: booleanColumn(row.snapshot_available, 'benefit.snapshot_available'),
          ruleVersion: row.rule_version === null ? null : wireVersion(row.rule_version, 'benefit.rule_version'), aiRule: validateProductRule(row.product_type, raw) };
      });
      });
    },
    async listMemberships(params: Record<string, unknown>) {
      const input = pageInput(params, 'memberships', ['ACTIVE', 'SCHEDULED', 'EXPIRED', 'REVOKED']);
      const at = now().toISOString();
      const f = new Filters([at]);
      userSearch(f, input, 'm.user_id', 'm.user_email', 'm.user_display_name');
      if (input.userId) f.add(`m.user_id=${f.bind(input.userId)}`);
      if (input.status) {
        // Keep completeness and page results in one statement/snapshot so a
        // concurrent change cannot turn a partial status filter into success.
        const scopedWhere = f.where();
        f.clauses.length = 0;
        f.add(`m.membership_status=${f.bind(input.status)}`);
        f.page(input, 'm.created_at', 'm.id');
        const limit = f.limit(input);
        const result = await driver.query(query(`${MEMBERSHIP_CTE}, scoped AS (SELECT m.* FROM membership_view m ${scopedWhere}),
          incomplete AS (SELECT COUNT(*) AS n FROM scoped WHERE membership_status='UNKNOWN'),
          selected AS (SELECT m.* FROM scoped m ${f.where()} ORDER BY m.created_at DESC NULLS LAST,m.id DESC LIMIT ${limit})
          SELECT incomplete.n AS incomplete_count,selected.* FROM incomplete LEFT JOIN selected ON true
          ORDER BY selected.created_at DESC NULLS LAST,selected.id DESC`, f.values));
        if (numberColumn(result.rows[0]?.incomplete_count, 'membership.incomplete_count') > 0)
          throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益缺少必要时间，无法准确筛选');
        return pageResult(result.rows.filter(row => row.id !== null), input, membershipFromRow);
      }
      f.page(input, 'm.created_at', 'm.id');
      const limit = f.limit(input);
      const result = await driver.query(query(`${MEMBERSHIP_CTE} SELECT m.* FROM membership_view m ${f.where()} ORDER BY m.created_at DESC NULLS LAST,m.id DESC LIMIT ${limit}`, f.values));
      return pageResult(result.rows, input, membershipFromRow);
    },
    async listProducts() {
      const result = await driver.query(query(`SELECT p.id,p.name,p.description,p.amount_fen,p.duration_days,p.enabled,p.admin_version,
        change.action AS change_action,change.actor_id AS change_actor,change.created_at AS change_at
        FROM products p LEFT JOIN LATERAL (SELECT action,actor_id,created_at FROM admin_audit_events
          WHERE target_id=p.id AND action IN ('PRODUCT_CREATED','PRODUCT_UPDATED')
          ORDER BY (after_json->>'version'=p.admin_version::text) DESC NULLS LAST,created_at DESC,id DESC LIMIT 1) change ON true
        ORDER BY p.created_at ASC NULLS FIRST,p.id ASC`));
      return result.rows.map(productFromRow);
    },
    async getProductAiRule(id: string) {
      identifier(id);
      return readCommerce(async (db, installed) => {
        if (!installed) throw new ConsoleError(503, 'AI_NOT_CONFIGURED', 'AI 套餐存储尚未安装');
        const product = await db.query(query('SELECT id FROM products WHERE id=$1 FOR SHARE', [id]));
        if (!product.rows.length) return missing();
        return currentProductRule(db, id);
      });
    },
    async createProduct(value: unknown, command: CommandContext) {
      const body = fields(value, ['name','description','amountFen','durationDays','enabled','reason']);
      const values = productFields(body, true), why = reason(body.reason);
      return mutateProduct('', body, command, 'POST /products', async (db, at) => {
        const id = randomUUID();
        await db.query(query('INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled,admin_version) VALUES($1,$2,$3,$4,$5,$6,$7,0)',
          [id,at.toISOString(),values.name!,values.description,values.amountFen,values.durationDays,values.enabled]));
        const after = {id,name:values.name!,description:values.description,amountFen:values.amountFen,durationDays:values.durationDays,enabled:values.enabled,version:0};
        await audit(db,at,command,'PRODUCT_CREATED',id,why,null,after);
        return {...after,lastChange:{action:'PRODUCT_CREATED',actorId:command.userId,createdAt:at.toISOString()}};
      });
    },
    async updateProduct(id: string, value: unknown, command: CommandContext) {
      identifier(id);
      const body = fields(value, ['description','amountFen','durationDays','enabled','expectedVersion','reason']);
      const values = productFields(body, false), expected = version(body.expectedVersion), why = reason(body.reason);
      return mutateProduct(id, body, command, `PATCH /products/${id}`, async (db, at) => {
        const locked = await db.query(query('SELECT id,name,description,amount_fen,duration_days,enabled,admin_version FROM products WHERE id=$1 FOR UPDATE', [id]));
        if (!locked.rows[0]) return missing();
        const before = productFromRow(locked.rows[0]);
        if (before.version !== expected) throw new ConsoleError(409, 'CONFLICT', `套餐已变更，当前版本为 ${before.version}；请刷新并重新预览`);
        canAdvance(before.version);
        const updated = await db.query(query(`UPDATE products SET description=$2,amount_fen=$3,duration_days=$4,enabled=$5,admin_version=admin_version+1
          WHERE id=$1 AND admin_version=$6 RETURNING id,name,description,amount_fen,duration_days,enabled,admin_version`,
          [id,values.description,values.amountFen,values.durationDays,values.enabled,expected]));
        if (!updated.rows[0]) return conflict();
        const after = productFromRow(updated.rows[0]);
        await audit(db,at,command,'PRODUCT_UPDATED',id,why,before,after);
        return {...after,lastChange:{action:'PRODUCT_UPDATED',actorId:command.userId,createdAt:at.toISOString()}};
      });
    },
    async publishProductRule(id: string, value: unknown, command: CommandContext) {
      identifier(id);
      const body = fields(value, ['productType','aiRule','expectedVersion','reason']);
      const rule = validateProductRule(body.productType, body.aiRule), expected = version(body.expectedVersion), why = reason(body.reason);
      return mutateProduct(id, body, command, `POST /products/${id}/ai-rule`, async (db, at) => {
        const product = await db.query(query('SELECT id FROM products WHERE id=$1 FOR UPDATE', [id]));
        if (!product.rows.length) return missing();
        const before = await currentProductRule(db, id);
        if ((before.ruleVersion ?? 0) !== expected) return conflict();
        canAdvance(expected);
        if (rule) for (const modelId of Object.keys(rule.modelUnits)) {
          if (!(await db.query(query('SELECT id FROM ai_platform_models WHERE id=$1', [modelId]))).rows.length) return invalid();
        }
        const next = expected + 1;
        await db.query(query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,$2,$3,$4::jsonb)',
          [id,next,String(body.productType),rule === null ? null : JSON.stringify(rule)]));
        await db.query(query('INSERT INTO ai_product_rules(product_id,rule_version) VALUES($1,$2) ON CONFLICT(product_id) DO UPDATE SET rule_version=EXCLUDED.rule_version', [id,next]));
        const after = { productType: body.productType, ruleVersion: next, aiRule: rule };
        await audit(db,at,command,'PRODUCT_AI_RULE_PUBLISHED',id,why,before,after);
        return after;
      });
    },
    async previewMembership(value: unknown) {
      const body = fields(value, ['userId', 'productId', 'durationDays', 'mode']);
      return preview(driver, draftFrom(body), now());
    },
    async createMembership(value: unknown, command: CommandContext) {
      const body = fields(value, ['userId', 'productId', 'durationDays', 'mode', 'reason', 'expectedVersion']);
      const draft = draftFrom(body), expected = version(body.expectedVersion), why = reason(body.reason);
      return mutate(draft.userId, body, command, 'POST /memberships', async (db, target, at) => {
        if (target.membershipRevision !== expected) return conflict();
        canAdvance(target.membershipRevision);
        await db.query(query('SELECT id FROM products WHERE id=$1 FOR SHARE', [draft.productId]));
        const period = await preview(db, draft, at);
        const id = randomUUID();
        await db.query(query(`INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id)
          VALUES($1,$2,$3,$4,$5,$6,false,0,$7,$8)`, [id, at.toISOString(), draft.userId, draft.productId, period.startsAt, period.expiresAt, why, command.userId]));
        await snapshotGrant(db, id, draft.productId, draft.durationDays);
        await db.query(query('UPDATE accounts SET membership_revision=membership_revision+1 WHERE id=$1', [draft.userId]));
        const result = await membershipById(db, `manual:${id}`, at);
        if (!result) throw new Error('Grant not returned');
        await audit(db, at, command, 'MEMBERSHIP_GRANTED', draft.userId, why, null, result);
        return result;
      });
    },
    async revokeMembership(id: string, value: unknown, command: CommandContext) {
      if (typeof id !== 'string' || id.length > 264 || /[\x00-\x1f]/.test(id)) return invalid();
      const match = /^(purchase|manual):(.+)$/.exec(id);
      if (!match || !match[2] || match[2].length > 255) return invalid();
      const body = fields(value, ['expectedVersion', 'reason']);
      const expected = version(body.expectedVersion), why = reason(body.reason);
      const before = await membershipById(driver, id, now());
      if (!before) return missing();
      return mutate(before.userId, body, command, `POST /memberships/${id}/revoke`, async (db, target, at) => {
        const current = await membershipById(db, id, at);
        if (!current || current.userId !== before.userId) return missing();
        if (current.version !== expected || current.status === 'REVOKED') return conflict();
        canAdvance(current.version); canAdvance(target.membershipRevision);
        if (match[1] === 'purchase') await db.query(query('UPDATE entitlements SET revoked=true,admin_version=admin_version+1 WHERE id=$1', [match[2]! ]));
        else await db.query(query('UPDATE admin_membership_grants SET revoked=true,version=version+1 WHERE id=$1', [match[2]! ]));
        await db.query(query('UPDATE accounts SET membership_revision=membership_revision+1 WHERE id=$1', [current.userId]));
        const updated = await membershipById(db, id, at);
        if (!updated) return missing();
        await audit(db, at, command, 'MEMBERSHIP_REVOKED', current.userId, why, current, updated);
        return updated;
      });
    },
    async listOrders(params: Record<string, unknown>) {
      const input = pageInput(params, 'orders', ['PENDING', 'PAID', 'CLOSED', 'REFUNDED']);
      const f = new Filters();
      userSearch(f, input, 'o.user_id', 'a.email', 'a.display_name');
      if (input.status) f.add(`o.status=${f.bind(input.status)}`);
      if (input.userId) f.add(`o.user_id=${f.bind(input.userId)}`);
      const date = 'o.created_at';
      f.page(input, date, 'o.id');
      const limit = f.limit(input);
      const result = await driver.query(query(`SELECT ${ORDER_COLUMNS} FROM purchase_orders o LEFT JOIN accounts a ON a.id=o.user_id
        ${f.where()} ORDER BY ${date} DESC NULLS LAST,o.id DESC LIMIT ${limit}`, f.values));
      return pageResult(result.rows, input, orderFromRow);
    },
    async listAudits(params: Record<string, unknown>) {
      const input = pageInput(params, 'audits', []);
      const f = new Filters();
      userSearch(f, input, 'e.target_id', 'a.email', 'a.display_name');
      if (input.userId) f.add(`e.target_id=${f.bind(input.userId)}`);
      f.page(input, 'e.created_at', 'e.id');
      const limit = f.limit(input);
      const result = await driver.query(query(`SELECT ${AUDIT_COLUMNS} FROM admin_audit_events e LEFT JOIN accounts a ON a.id=e.target_id
        ${f.where()} ORDER BY e.created_at DESC,e.id DESC LIMIT ${limit}`, f.values));
      return pageResult(result.rows, input, auditFromRow);
    },
  };
}
