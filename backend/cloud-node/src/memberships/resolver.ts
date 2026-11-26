import { booleanColumn, numberColumn, parseInstant, query, textColumn, textColumnOrNull, type PgDriver } from '../repos/pg/driver.js';
import { ConsoleError } from '../console/http.js';

export type MembershipStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';
export interface Membership {
  id: string; userId: string; userEmail: string; userDisplayName: string; productId: string; productName: string;
  source: 'PURCHASE' | 'MANUAL'; orderId: string | null; startsAt: string; expiresAt: string;
  status: MembershipStatus; version: number; reason: string | null; createdAt: string;
}

/** Both sources are kept as independent historical intervals. */
export const MEMBERSHIP_ROWS = `
  SELECT 'purchase:' || e.id AS id, e.user_id, a.email AS user_email,
    a.display_name AS user_display_name, e.product_id,
    o.product_name AS product_name, 'PURCHASE' AS source,
    e.order_id, e.starts_at, e.expires_at, e.revoked, e.admin_version AS version,
    NULL::text AS reason, e.created_at
  FROM entitlements e LEFT JOIN accounts a ON a.id = e.user_id
    LEFT JOIN purchase_orders o ON o.id = e.order_id
  UNION ALL
  SELECT 'manual:' || g.id AS id, g.user_id, a.email AS user_email,
    a.display_name AS user_display_name, g.product_id,
    p.name AS product_name, 'MANUAL' AS source,
    NULL::text AS order_id, g.starts_at, g.expires_at, g.revoked, g.version,
    g.reason, g.created_at
  FROM admin_membership_grants g LEFT JOIN accounts a ON a.id = g.user_id
    LEFT JOIN products p ON p.id = g.product_id`;

/** The $1 timestamp is shared by status filtering and response mapping. */
export const MEMBERSHIP_CTE = `WITH membership_rows AS (${MEMBERSHIP_ROWS}), membership_view AS (
  SELECT membership_rows.*, CASE WHEN revoked THEN 'REVOKED' WHEN starts_at IS NULL OR expires_at IS NULL OR expires_at <= starts_at THEN 'UNKNOWN'
    WHEN starts_at > $1::timestamptz THEN 'SCHEDULED'
    WHEN expires_at <= $1::timestamptz THEN 'EXPIRED' ELSE 'ACTIVE' END AS membership_status
  FROM membership_rows)`;

/** Preserve PostgreSQL microseconds while normalizing offsets to UTC. */
export function isoInstant(value: unknown, column: string): string {
  if (value === null || value === undefined) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史记录缺少必要时间，无法完整读取');
  const result = parseInstant(value, column).toISOString();
  if (typeof value !== 'string') return result;
  const fraction = /[T ]\d{2}:\d{2}:\d{2}\.(\d+)/.exec(value)?.[1];
  return fraction && fraction.length > 3 && /[1-9]/.test(fraction.slice(3))
    ? result.replace(/\.\d{3}Z$/, `.${fraction.padEnd(6, '0').slice(0, 6)}Z`) : result;
}

function requiredText(value: unknown, column: string): string {
  if (value === null || value === undefined) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史记录缺少必要字段，无法完整读取');
  return textColumn(value, column);
}
export function wireVersion(value: unknown, column: string): number {
  const number = numberColumn(value, column);
  if (!Number.isSafeInteger(number) || number < 0) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史版本超出可安全表示范围');
  return number;
}

export function membershipFromRow(row: Record<string, unknown>): Membership {
  // The query derives status, but also validate the underlying boolean column.
  booleanColumn(row.revoked, 'membership.revoked');
  if (row.membership_status === 'UNKNOWN') throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史权益时间无效，无法完整读取');
  return {
    id: textColumn(row.id, 'membership.id'), userId: requiredText(row.user_id, 'membership.user_id'),
    userEmail: textColumnOrNull(row.user_email, 'membership.user_email') ?? '',
    userDisplayName: requiredText(row.user_display_name, 'membership.user_display_name'),
    productId: requiredText(row.product_id, 'membership.product_id'), productName: requiredText(row.product_name, 'membership.product_name'),
    source: textColumn(row.source, 'membership.source') as Membership['source'], orderId: textColumnOrNull(row.order_id, 'membership.order_id'),
    startsAt: isoInstant(row.starts_at, 'membership.starts_at'), expiresAt: isoInstant(row.expires_at, 'membership.expires_at'),
    status: textColumn(row.membership_status, 'membership.status') as MembershipStatus,
    version: wireVersion(row.version, 'membership.version'), reason: textColumnOrNull(row.reason, 'membership.reason'),
    createdAt: isoInstant(row.created_at, 'membership.created_at'),
  };
}

/** Shared read model for future user-facing consumers; this does not alter legacy API shapes. */
export async function resolveUserMemberships(driver: PgDriver, userId: string, now: Date, options: { includeAi?: boolean } = {}): Promise<Membership[]> {
  const installed = await driver.query(query("SELECT to_regclass('public.ai_commerce_state') IS NOT NULL AS installed"));
  const filter = !options.includeAi && booleanColumn(installed.rows[0]?.installed, 'commerce.installed') ? ` AND NOT EXISTS (
    SELECT 1 FROM ai_order_snapshots s WHERE s.order_id=membership_view.order_id AND s.product_type='AI_ONLY')
    AND NOT EXISTS (SELECT 1 FROM ai_grant_snapshots s WHERE 'manual:' || s.grant_id=membership_view.id AND s.product_type='AI_ONLY')` : '';
  const result = await driver.query(query(`${MEMBERSHIP_CTE} SELECT * FROM membership_view WHERE user_id = $2${filter} ORDER BY created_at DESC NULLS LAST, id DESC`, [now.toISOString(), userId]));
  return result.rows.map(membershipFromRow);
}
