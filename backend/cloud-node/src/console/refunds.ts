import { createHash, randomUUID } from 'node:crypto';
import type { Principal } from '../auth/principal.js';
import { ApiError, apiErrors } from '../errors.js';
import { isoInstant, wireVersion } from '../memberships/resolver.js';
import type { PersistentOrderRuntime } from '../orders/persistent.js';
import { booleanColumn, numberColumn, query, textColumn, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import type { CommandContext } from './business.js';
import { ConsoleError, objectBody } from './http.js';

interface ConsoleOrder {
  id: string; userId: string; userEmail: string; productId: string; productName: string;
  amountFen: number; durationDays: number; status: 'PENDING' | 'PAID' | 'CLOSED' | 'REFUNDED';
  createdAt: string; version: number; refundRequested: boolean;
}

function invalid(): never { throw new ConsoleError(400, 'INVALID_INPUT', '请求参数不正确'); }
function missing(): never { throw new ConsoleError(404, 'NOT_FOUND', '记录不存在'); }
function conflict(): never { throw new ConsoleError(409, 'CONFLICT', '数据已变更，请刷新后重试'); }
function identifier(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 255 || /[\x00-\x1f]/.test(value)) return invalid();
  return value;
}
function parseInput(value: unknown): { expectedVersion: number; reason: string; rawReason: string } {
  const body = objectBody(value);
  if (Object.keys(body).length !== 2 || !('expectedVersion' in body) || !('reason' in body)) return invalid();
  if (typeof body.expectedVersion !== 'number' || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0 || typeof body.reason !== 'string') return invalid();
  const reason = body.reason.trim();
  if ([...reason].length < 3 || [...reason].length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(reason)) return invalid();
  return { expectedVersion: body.expectedVersion, reason, rawReason: body.reason };
}
function validateCommand(command: CommandContext): void {
  identifier(command.userId);
  if (typeof command.requestId !== 'string' || !command.requestId || command.requestId.length > 255 ||
    typeof command.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(command.idempotencyKey)) return invalid();
}
function required(value: unknown, column: string): string {
  if (value === null || value === undefined) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史记录缺少必要字段，无法完整读取');
  return textColumn(value, column);
}
function toOrder(row: Record<string, unknown>): ConsoleOrder {
  const status = row.status;
  if (status !== 'PENDING' && status !== 'PAID' && status !== 'CLOSED' && status !== 'REFUNDED')
    throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史订单状态无效，无法完整读取');
  return { id: textColumn(row.id, 'orders.id'), userId: required(row.user_id, 'orders.user_id'),
    userEmail: required(row.user_email, 'orders.user_email'), productId: required(row.product_id, 'orders.product_id'),
    productName: required(row.product_name, 'orders.product_name'), amountFen: numberColumn(row.amount_fen, 'orders.amount_fen'),
    durationDays: numberColumn(row.duration_days, 'orders.duration_days'), status,
    createdAt: isoInstant(row.created_at, 'orders.created_at'), version: wireVersion(row.version, 'orders.version'),
    refundRequested: booleanColumn(row.refund_requested, 'orders.refund_requested') };
}
async function readOrder(db: PgDriver, id: string, lock = false): Promise<ConsoleOrder | null> {
  const result = await db.query(query(`SELECT o.id,o.user_id,a.email AS user_email,o.product_id,o.product_name,
    o.amount_fen,o.duration_days,o.status,o.created_at,o.version,o.refund_requested
    FROM purchase_orders o LEFT JOIN accounts a ON a.id=o.user_id WHERE o.id=$1${lock ? ' FOR UPDATE OF o' : ''}`, [id]));
  return result.rows[0] ? toOrder(result.rows[0]) : null;
}
function snapshot(order: ConsoleOrder): object {
  return { status: order.status, refundRequested: order.refundRequested, version: order.version };
}

/** Console commands and the existing business order service share one durable refund intent. */
export function createConsoleRefunds(options: { driver: PgTransactionalDriver; orders: PersistentOrderRuntime; now?: () => Date }) {
  const { driver, orders } = options;
  const now = options.now ?? (() => new Date());

  async function complete(db: PgDriver, order: ConsoleOrder, command: CommandContext, hash: string): Promise<void> {
    const updated = await db.query(query(`UPDATE admin_commands SET response_json=$3::jsonb
      WHERE actor_id=$1 AND idempotency_key=$2 AND request_hash=$4 RETURNING actor_id`,
      [command.userId, command.idempotencyKey, JSON.stringify(order), hash]));
    if (!updated.rows.length) return conflict();
  }

  return {
    async requestRefund(id: string, value: unknown, command: CommandContext): Promise<ConsoleOrder> {
      identifier(id);
      validateCommand(command);
      const input = parseInput(value);
      const hash = createHash('sha256').update(JSON.stringify(['POST /orders/refund', id, input.expectedVersion, input.rawReason])).digest('hex');
      // Discover the owner for lock ordering. The row is read again under the order
      // lock, and ownership is checked before using it.
      const lookup = await driver.query(query('SELECT user_id FROM purchase_orders WHERE id=$1', [id]));
      const ownerId = lookup.rows[0] ? required(lookup.rows[0].user_id, 'orders.user_id') : null;
      const principal: Principal = { userId: command.userId, role: 'ADMIN' };
      const decision = await driver.withTransaction(async db => {
        let actor: Record<string, unknown> | undefined;
        // Console membership commands use the same deterministic account order.
        const accounts = [...new Set([command.userId, ...(ownerId ? [ownerId] : [])])].sort();
        for (const account of accounts) {
          const locked = await db.query(query('SELECT id,role,status FROM accounts WHERE id=$1 FOR UPDATE', [account]));
          if (account === command.userId) actor = locked.rows[0];
        }
        if (!actor || actor.role !== 'ADMIN' || actor.status !== 'ACTIVE') throw new ConsoleError(403, 'FORBIDDEN', '管理员身份已失效');
        const before = await readOrder(db, id, true);
        if (!before || ownerId === null) return missing();
        if (before.userId !== ownerId) return conflict();
        const existing = await db.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',
          [command.userId, command.idempotencyKey]));
        const prior = existing.rows[0];
        if (prior) {
          if (prior.request_hash !== hash) return conflict();
          if (prior.response_json !== null) return { result: before, dispatch: false };
          if (before.status === 'REFUNDED' && before.refundRequested) {
            await complete(db, before, command, hash);
            return { result: before, dispatch: false };
          }
          if (before.status !== 'PAID' || !before.refundRequested) return conflict();
          return { result: before, dispatch: true };
        }
        if (before.version !== input.expectedVersion) return conflict();
        if (before.version >= Number.MAX_SAFE_INTEGER) throw new ConsoleError(503, 'INCOMPLETE_DATA', '当前版本无法安全递增');
        if (before.status !== 'PAID') throw apiErrors.orderNotRefundable();
        const saved = await orders.prepareRefundIntent(db, principal, id, ownerId, input.expectedVersion);
        const after = { ...before, refundRequested: saved.refundRequested, version: saved.version };
        const at = now().toISOString();
        await db.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
          VALUES($1,$2,$3,$4)`, [command.userId, command.idempotencyKey, hash, at]));
        await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb)`, [randomUUID(), at, command.userId,
          before.refundRequested ? 'REFUND_RETRIED' : 'ORDER_REFUND_REQUESTED', id, input.reason, command.requestId,
          JSON.stringify(snapshot(before)), JSON.stringify({ ...snapshot(after), idempotencyKey: command.idempotencyKey, requestHash: hash })]));
        return { result: after, dispatch: true };
      });
      if (!decision.dispatch) return decision.result;

      try {
        await orders.service.refundOrder(principal, id);
      } catch (error) {
        // A callback may have confirmed the committed intent between preparation
        // and the service's next order lock. Treat that specific race as success.
        if (!(error instanceof ApiError) || error.code !== 'ORDER_NOT_REFUNDABLE') throw error;
        const current = await readOrder(driver, id);
        if (!current || current.status !== 'REFUNDED' || !current.refundRequested) throw error;
      }
      return driver.withTransaction(async db => {
        const current = await readOrder(db, id, true);
        if (!current) return missing();
        await complete(db, current, command, hash);
        return current;
      });
    },
  };
}
