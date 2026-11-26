import { createHmac, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { unauthorized, type Principal, type PrincipalResolver } from '../auth/principal.js';
import { ApiError, apiErrors } from '../errors.js';
import { isoInstant } from '../memberships/resolver.js';
import type { PersistentOrderService } from '../orders/persistent.js';
import { bodyObject, onlyFields, productView, textField, view } from '../orders/service.js';
import { createPgOrderStores } from '../repos/pg/orders.js';
import { booleanColumn, numberColumn, query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';

export type ProductType = 'MEMBERSHIP' | 'AI_ONLY';
export interface AiProductRule { dailyUnits: number; modelUnits: Record<string, number> }
export interface ProductRuleSnapshot { productType: ProductType; ruleVersion: number | null; aiRule: AiProductRule | null }
const legacy: ProductRuleSnapshot = { productType: 'MEMBERSHIP', ruleVersion: null, aiRule: null };

export function validateProductRule(type: unknown, value: unknown): AiProductRule | null {
  if (type !== 'MEMBERSHIP' && type !== 'AI_ONLY') throw apiErrors.invalidInput();
  if (value === null && type === 'MEMBERSHIP') return null;
  const rule = bodyObject(value);
  onlyFields(rule, ['dailyUnits', 'modelUnits']);
  const daily = rule.dailyUnits;
  if (typeof daily !== 'number' || !Number.isSafeInteger(daily) || daily < 1) throw apiErrors.invalidInput();
  const units = bodyObject(rule.modelUnits);
  if (!Object.keys(units).length) throw apiErrors.invalidInput();
  for (const [id, cost] of Object.entries(units)) {
    if (!id.trim() || id.length > 255 || /[\x00-\x1f]/.test(id) || typeof cost !== 'number' || !Number.isSafeInteger(cost) || cost < 1 || cost > daily) throw apiErrors.invalidInput();
  }
  return { dailyUnits: daily, modelUnits: Object.fromEntries(Object.entries(units).sort(([a], [b]) => a.localeCompare(b))) as Record<string, number> };
}

export async function commerceInstalled(db: PgDriver): Promise<boolean> {
  return booleanColumn((await db.query(query("SELECT to_regclass('public.ai_commerce_state') IS NOT NULL AS installed"))).rows[0]?.installed, "commerce.installed");
}
export async function commerceEnabled(db: PgDriver, lock = false): Promise<boolean> {
  if (!await commerceInstalled(db)) return false;
  const row = (await db.query(query(`SELECT enabled FROM ai_commerce_state WHERE singleton=true${lock ? ' FOR SHARE' : ''}`))).rows[0];
  if (!row) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐状态缺失，暂不可用');
  return booleanColumn(row.enabled, 'ai_commerce_state.enabled');
}
/** A disabled admission switch must not hide accepted orders or their benefits. */
async function requireAvailable(db: PgDriver, lock = false): Promise<boolean> {
  if (!await commerceInstalled(db)) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐存储尚未安装');
  return commerceEnabled(db, lock);
}
async function requireEnabled(db: PgDriver, lock = false): Promise<void> {
  if (!await commerceEnabled(db, lock)) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐服务尚未启用');
}
export async function currentProductRule(db: PgDriver, productId: string): Promise<ProductRuleSnapshot> {
  if (!await commerceInstalled(db)) return { ...legacy };
  await commerceEnabled(db); // Installed but corrupted state must not be treated as explicit disablement.
  // Read head and immutable publication history in one statement/snapshot. A product
  // is legacy only when it has never had a published rule, not when its head is lost.
  const row = (await db.query(query(`SELECT h.rule_version,v.product_type,v.version,v.rule_json,history.latest_version
    FROM (SELECT MAX(version) AS latest_version FROM ai_product_rule_versions WHERE product_id=$1) history
    LEFT JOIN ai_product_rules h ON h.product_id=$1
    LEFT JOIN ai_product_rule_versions v ON v.product_id=h.product_id AND v.version=h.rule_version`, [productId]))).rows[0];
  if (row?.latest_version == null && row?.rule_version == null) return { ...legacy };
  if (!row || row.version == null || row.rule_version !== row.latest_version || row.version !== row.latest_version)
    throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐规则版本不完整，暂不可用');
  return snapshotView(row);
}
function snapshotView(row: Record<string, unknown>): ProductRuleSnapshot {
  const productType = row.product_type as ProductType;
  return { productType, ruleVersion: row.version == null ? null : numberColumn(row.version, 'rule.version'),
    aiRule: validateProductRule(productType, typeof row.rule_json === 'string' ? JSON.parse(row.rule_json) : row.rule_json ?? null) };
}
export async function orderRule(db: PgDriver, id: string): Promise<ProductRuleSnapshot> {
  if (!await commerceInstalled(db)) return { ...legacy };
  const row = (await db.query(query('SELECT product_type,rule_version AS version,rule_json FROM ai_order_snapshots WHERE order_id=$1', [id]))).rows[0];
  return row ? snapshotView(row) : { ...legacy };
}
/** Caller holds account and product locks; source rows, snapshot and audit share its transaction. */
export async function snapshotOrder(db: PgDriver, id: string, snapshot: ProductRuleSnapshot): Promise<void> {
  await db.query(query(`INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json)
    SELECT id,user_id,product_id,$2,$3,product_name,amount_fen,duration_days,$4::jsonb FROM purchase_orders WHERE id=$1`,
    [id,snapshot.ruleVersion,snapshot.productType,snapshot.aiRule === null ? null : JSON.stringify(snapshot.aiRule)]));
}
export async function snapshotGrant(db: PgDriver, id: string, productId: string, durationDays: number): Promise<void> {
  const rule = await currentProductRule(db, productId);
  if (!await commerceEnabled(db)) {
    if (rule.productType === 'AI_ONLY') throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐服务尚未启用');
    return;
  }
  await db.query(query(`INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json)
    SELECT g.id,g.user_id,g.product_id,$2,$3,p.name,$4,$5::jsonb FROM admin_membership_grants g JOIN products p ON p.id=g.product_id WHERE g.id=$1`,
    [id,rule.ruleVersion,rule.productType,durationDays,rule.aiRule === null ? null : JSON.stringify(rule.aiRule)]));
  if (rule.aiRule) await db.query(query(`INSERT INTO ai_benefits(id,user_id,product_id,grant_id)
    SELECT $2,user_id,product_id,grant_id FROM ai_grant_snapshots WHERE grant_id=$1`, [id,randomUUID()]));
}
/** Payment confirmation uses only the original snapshot, even after rules change or commerce is paused. */
export async function attachOrderBenefit(db: PgDriver, orderId: string): Promise<void> {
  if (!await commerceInstalled(db)) return;
  await db.query(query(`INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id)
    SELECT $2,e.user_id,e.product_id,e.id,e.order_id FROM entitlements e
    JOIN ai_order_snapshots s ON s.order_id=e.order_id WHERE e.order_id=$1 AND s.rule_json IS NOT NULL
    ON CONFLICT(order_id) DO NOTHING`, [orderId,randomUUID()]));
}

export function createAiCommerce(options: { driver: PgTransactionalDriver; orders: PersistentOrderService; secret?: string; now?: () => Date }) {
  const { driver, orders } = options;
  const stores = createPgOrderStores(driver);
  const now = options.now ?? (() => new Date());
  async function own(principal: Principal, id: string, db: PgDriver = driver) {
    const order = await createPgOrderStores(db).orders.findById(id);
    if (!order || order.userId !== principal.userId) throw apiErrors.notFound();
    return { ...view(order), durationDays: order.durationDays, ...(await orderRule(db, id)) };
  }
  const service = {
    async listProducts() {
      await requireEnabled(driver);
      return Promise.all((await stores.products.listEnabled()).map(async product => ({ ...productView(product), ...(await currentProductRule(driver, product.id)) })));
    },
    async create(principal: Principal, value: unknown) {
      const body = bodyObject(value); onlyFields(body, ['productId','idempotencyKey']);
      const productId = textField(body, 'productId', 36, 36), key = textField(body, 'idempotencyKey', 1, 200);
      if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(key)) throw apiErrors.invalidInput();
      const secret = options.secret;
      if (!secret || Buffer.byteLength(secret) < 32) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐服务安全配置未完成');
      const digest = createHmac('sha256', secret).update(JSON.stringify({ operation: 'create-order', userId: principal.userId, productId })).digest('hex');
      return driver.withTransaction(async db => {
        const enabled = await requireAvailable(db, true);
        const account = (await db.query(query('SELECT status FROM accounts WHERE id=$1 FOR UPDATE', [principal.userId]))).rows[0];
        if (!account || account.status !== 'ACTIVE') throw unauthorized();
        const command = (await db.query(query("SELECT request_digest,order_id FROM ai_order_commands WHERE user_id=$1 AND operation='create-order' AND idempotency_key=$2", [principal.userId,key]))).rows[0];
        if (command) {
          if (command.request_digest !== digest) throw apiErrors.conflict();
          return own(principal, String(command.order_id), db);
        }
        if (!enabled) throw new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 套餐服务尚未启用');
        await db.query(query('SELECT id FROM products WHERE id=$1 FOR SHARE', [productId]));
        const repository = createPgOrderStores(db), product = await repository.products.findById(productId);
        if (!product || !product.enabled) throw apiErrors.notFound();
        const snapshot = await currentProductRule(db, productId);
        const order = await repository.orders.insert({userId:principal.userId,productId,productName:product.name,amountFen:product.amountFen,durationDays:product.durationDays,status:'PENDING',provider:null,transactionId:null,refundRequested:false});
        await snapshotOrder(db,order.id,snapshot);
        await db.query(query("INSERT INTO ai_order_commands(user_id,operation,idempotency_key,request_digest,product_id,order_id) VALUES($1,'create-order',$2,$3,$4,$5)", [principal.userId,key,digest,productId,order.id]));
        await repository.audits.append(principal.userId,'ORDER_CREATED',order.id);
        return {...view(order),durationDays:order.durationDays,...snapshot};
      });
    },
    async listOrders(principal: Principal) {
      await requireAvailable(driver);
      return Promise.all((await stores.orders.listByUser(principal.userId)).map(order => own(principal, order.id)));
    },
    async getOrder(principal: Principal, id: string) { await requireAvailable(driver); return own(principal,id); },
    async payOrder(principal: Principal, id: string, body: unknown, address: string) {
      await requireAvailable(driver); await own(principal,id); return orders.payOrder(principal,id,body,address);
    },
    async syncOrder(principal: Principal, id: string) {
      await requireAvailable(driver); await own(principal,id); await orders.syncOrder(principal,id); return own(principal,id);
    },
    async listBenefits(principal: Principal) {
      await requireAvailable(driver);
      const result = await driver.query(query(`SELECT b.id,b.product_id,b.order_id,b.grant_id,
        COALESCE(s.product_type,g.product_type) AS product_type,COALESCE(s.product_name,g.product_name) AS product_name,
        COALESCE(s.rule_version,g.rule_version) AS version,COALESCE(s.rule_json,g.rule_json) AS rule_json,
        COALESCE(e.starts_at,m.starts_at)::text AS starts_at,COALESCE(e.expires_at,m.expires_at)::text AS expires_at,
        CASE WHEN COALESCE(e.starts_at,m.starts_at) IS NULL OR COALESCE(e.expires_at,m.expires_at) IS NULL
          OR COALESCE(e.expires_at,m.expires_at)<=COALESCE(e.starts_at,m.starts_at) THEN 'UNKNOWN'
          WHEN COALESCE(e.revoked,m.revoked) THEN 'REVOKED' WHEN COALESCE(e.starts_at,m.starts_at)>$2::timestamptz THEN 'SCHEDULED'
          WHEN COALESCE(e.expires_at,m.expires_at)<=$2::timestamptz THEN 'EXPIRED' ELSE 'ACTIVE' END AS status
        FROM ai_benefits b LEFT JOIN ai_order_snapshots s ON s.order_id=b.order_id
        LEFT JOIN ai_grant_snapshots g ON g.grant_id=b.grant_id LEFT JOIN entitlements e ON e.id=b.entitlement_id
        LEFT JOIN admin_membership_grants m ON m.id=b.grant_id WHERE b.user_id=$1 ORDER BY b.created_at,b.id`, [principal.userId,now().toISOString()]));
      if (result.rows.some(row => row.status === 'UNKNOWN')) throw apiErrors.membershipDataIncomplete();
      return result.rows.map(row=>({id:String(row.id),productId:String(row.product_id),productName:String(row.product_name),
        source:row.order_id ? 'PURCHASE' : 'MANUAL',orderId:row.order_id,grantId:row.grant_id,
        ...snapshotView(row),startsAt:isoInstant(row.starts_at,'benefit.starts_at'),expiresAt:isoInstant(row.expires_at,'benefit.expires_at'),status:String(row.status)}));
    },
  };
  return service;
}
export type AiCommerce = ReturnType<typeof createAiCommerce>;

/** Body-carried idempotencyKey keeps the frozen v1 CORS header contract unchanged. */
export function registerAiCommerceRoutes(app: FastifyInstance, service: AiCommerce, resolve: PrincipalResolver): void {
  const id = (request: {params: unknown}) => String((request.params as {id: string}).id);
  app.get('/api/v2/products',async request=>{await resolve(request);return service.listProducts();});
  app.post('/api/v2/orders',async request=>service.create(await resolve(request),request.body));
  app.get('/api/v2/orders',async request=>service.listOrders(await resolve(request)));
  app.get('/api/v2/orders/:id',async request=>service.getOrder(await resolve(request),id(request)));
  app.post('/api/v2/orders/:id/pay',async request=>service.payOrder(await resolve(request),id(request),request.body,request.ip));
  app.post('/api/v2/orders/:id/sync',async request=>service.syncOrder(await resolve(request),id(request)));
  app.get('/api/v2/me/ai-benefits',async request=>service.listBenefits(await resolve(request)));
}
