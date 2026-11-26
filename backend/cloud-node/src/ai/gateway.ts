import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError, apiErrors } from '../errors.js';
import { booleanColumn, numberColumn, query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { validServerModel } from './modelCatalog.js';
import { validateProductRule } from './commerce.js';
import { ConsoleError, objectBody } from '../console/http.js';
import type { CommandContext } from '../console/business.js';
import type { createProviderCrypto } from './providerCrypto.js';
import { normalizeProviderBase } from './providerNetwork.js';
import { lockAiAdmissionSwitch } from './admissionSwitch.js';

type Operation='chat'|'analysis';
interface ConsentRequest {userId:string;model:string;operation:Operation}
interface RouteRequest extends ConsentRequest {consentToken:string}
interface Candidate {mappingId:string;connectionId:string;providerId:string;name:string;priority:number;weight:number}
export interface AiGatewayOptions {
  driver:PgTransactionalDriver;
  /** Server-only key; never expose it to clients or logs. */
  consentSecret:string;
  random?:()=>number;
  /** Trusted AI-service operation: it runs before, never inside, a ledger transaction. */
  refreshCandidate?:(connectionId:string)=>Promise<{connectionId:string;snapshotId:string}>;
}
const unavailable=()=>new ApiError(503,'AI_MODEL_CATALOG_UNAVAILABLE','模型目录或路由暂不可用');
const denied=()=>new ApiError(400,'AI_MODEL_NOT_ALLOWED','所选模型当前不可用');
const consentRequired=()=>new ApiError(409,'AI_SHARE_REQUIRED','提供方或路由已变化，请重新确认数据分享');
const validText=(value:unknown)=>typeof value==='string'&&value.length>0&&value.length<=255&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value);
const check=(input:ConsentRequest)=>{
  if(!input||!validText(input.userId)||!validServerModel(input.model)||!['chat','analysis'].includes(input.operation))throw apiErrors.invalidInput();
};
function signed(secret:string,input:ConsentRequest,routeId:string,providers:string[]):string {
  return createHmac('sha256',secret).update('horosa-ai-sharing-v1\0')
    .update(JSON.stringify([input.userId,input.model,input.operation,routeId,providers])).digest('hex');
}
function matches(actual:unknown,expected:string):boolean {
  return typeof actual==='string' && /^[a-f0-9]{64}$/.test(actual) && timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'));
}
function positive(value:unknown):number {
  const n=Number(value);if(!Number.isSafeInteger(n)||n<=0)throw unavailable();return n;
}

interface PreviewBenefitSource {table:'entitlements'|'admin_membership_grants';id:string;orderId:string|null}

/** Pin trusted names and bound waits, then fence migration before business locks. */
async function previewAdmissionFence(tx:PgDriver):Promise<void> {
  await tx.query(query(`SELECT pg_catalog.set_config('search_path','pg_catalog,public,pg_temp',true),
    pg_catalog.set_config('lock_timeout','3s',true),pg_catalog.set_config('statement_timeout','5s',true)`));
  try {
    const state=await lockAiAdmissionSwitch(tx);
    if(!state||!state.enabled||state.paused)throw unavailable();
  }
  catch {throw unavailable();}
}

/**
 * Only used for the read-only sharing preview. A source grants model access,
 * not a reservation: remaining daily quota is checked again by the ledger.
 * Locks follow the business order, and stay held until this transaction ends.
 */
async function previewAuthorization(tx:PgDriver,input:ConsentRequest):Promise<()=>Promise<boolean>> {
  const isolation=(await tx.query(query('SHOW transaction_isolation'))).rows[0];
  if(!isolation||isolation.transaction_isolation!=='read committed')throw unavailable();
  const settings=(await tx.query(query('SELECT enabled,paused,free_model_ids,free_daily_limit FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows[0];
  if(!settings||!booleanColumn(settings.enabled,'enabled')||booleanColumn(settings.paused,'paused'))throw unavailable();
  const account=(await tx.query(query('SELECT status FROM accounts WHERE id=$1 FOR SHARE',[input.userId]))).rows[0];
  if(!account||account.status!=='ACTIVE')throw denied();

  let freeModels:unknown;
  try {freeModels=typeof settings.free_model_ids==='string'?JSON.parse(settings.free_model_ids):settings.free_model_ids;}
  catch {throw unavailable();}
  const freeLimit=numberColumn(settings.free_daily_limit,'free_daily_limit');
  if(!Number.isSafeInteger(freeLimit)||freeLimit<0||!Array.isArray(freeModels)||freeModels.length>2048||
      freeModels.some(id=>!validServerModel(id))||new Set(freeModels).size!==freeModels.length)throw unavailable();
  // This state row and the account are locked through the final candidate read.
  if(freeLimit>0&&freeModels.includes(input.model))return async()=>true;

  const rows=(await tx.query(query(`SELECT b.product_id,b.order_id,b.entitlement_id,b.grant_id,
    COALESCE(os.product_type,gs.product_type) AS product_type,COALESCE(os.rule_json,gs.rule_json) AS rule_json
    FROM ai_benefits b LEFT JOIN ai_order_snapshots os ON os.order_id=b.order_id
    LEFT JOIN ai_grant_snapshots gs ON gs.grant_id=b.grant_id WHERE b.user_id=$1 ORDER BY b.id`,[input.userId]))).rows;
  const sources:PreviewBenefitSource[]=[],products:string[]=[];
  for(const row of rows) {
    let rule;
    try {
      const raw=typeof row.rule_json==='string'?JSON.parse(row.rule_json):row.rule_json;
      rule=validateProductRule(row.product_type,raw);
    } catch {throw unavailable();}
    if(!rule||!Object.hasOwn(rule.modelUnits,input.model))continue;
    if(!validText(row.product_id))throw unavailable();
    const orderId=row.order_id===null?null:row.order_id;
    const entitlementId=row.entitlement_id===null?null:row.entitlement_id;
    const grantId=row.grant_id===null?null:row.grant_id;
    if(orderId!==null&&validText(orderId)&&validText(entitlementId)&&grantId===null)
      sources.push({table:'entitlements',id:String(entitlementId),orderId:String(orderId)});
    else if(orderId===null&&entitlementId===null&&validText(grantId))
      sources.push({table:'admin_membership_grants',id:String(grantId),orderId:null});
    else throw unavailable();
    products.push(String(row.product_id));
  }
  if(!sources.length)throw denied();
  for(const id of [...new Set(products)].sort())
    if(!(await tx.query(query('SELECT id FROM products WHERE id=$1 FOR SHARE',[id]))).rows.length)throw unavailable();
  const paidOrders=new Map<string,boolean>();
  for(const id of [...new Set(sources.map(source=>source.orderId).filter((id):id is string=>id!==null))].sort()) {
    const row=(await tx.query(query('SELECT status FROM purchase_orders WHERE id=$1 FOR SHARE',[id]))).rows[0];
    if(!row)throw unavailable();paidOrders.set(id,row.status==='PAID');
  }
  sources.sort((a,b)=>{
    const left=`${a.table==='entitlements'?'entitlement':'grant'}:${a.id}`;
    const right=`${b.table==='entitlements'?'entitlement':'grant'}:${b.id}`;
    return left<right?-1:left>right?1:0;
  });
  for(const source of sources) {
    const row=(await tx.query(query(`SELECT revoked,starts_at IS NOT NULL AND expires_at IS NOT NULL AND starts_at<expires_at AS valid
      FROM ${source.table} WHERE id=$1 FOR SHARE`,[source.id]))).rows[0];
    if(!row||!booleanColumn(row.valid,'benefit dates'))throw unavailable();
  }
  return async()=>{
    for(const source of sources) {
      if(source.orderId!==null&&paidOrders.get(source.orderId)!==true)continue;
      const row=(await tx.query(query(`SELECT revoked,starts_at<=clock_timestamp() AND expires_at>clock_timestamp() AS active
        FROM ${source.table} WHERE id=$1`,[source.id]))).rows[0];
      if(!row)throw unavailable();
      if(!booleanColumn(row.revoked,'benefit revoked')&&booleanColumn(row.active,'benefit active'))return true;
    }
    return false;
  };
}

async function previewModelAvailable(tx:PgDriver,input:ConsentRequest):Promise<void> {
  // Do not lock the head before a connection: publication takes those locks in
  // the reverse order. candidates() later locks and rechecks the current head.
  const row=(await tx.query(query(`SELECT 1 FROM ai_model_heads h JOIN ai_route_versions r ON r.id=h.route_id
    JOIN ai_platform_model_versions v ON v.model_id=r.model_id AND v.version=r.model_version
    WHERE h.model_id=$1 AND v.enabled AND CASE WHEN $2='chat' THEN v.supports_chat ELSE v.supports_analysis END`,
    [input.model,input.operation]))).rows[0];
  if(!row)throw denied();
}

/** Candidate reads share the catalog writer's connection-row fence. */
async function candidates(tx:PgDriver,input:ConsentRequest,originalRouteId?:string):Promise<{routeId:string;items:Candidate[]}> {
  check(input);
  const settings=(await tx.query(query('SELECT enabled,paused FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows[0];
  if(!settings||!booleanColumn(settings.enabled,'enabled')||booleanColumn(settings.paused,'paused'))throw unavailable();
  const account=(await tx.query(query('SELECT status FROM accounts WHERE id=$1 FOR SHARE',[input.userId]))).rows[0];
  if(!account||account.status!=='ACTIVE')throw denied();
  const initial=(await tx.query(query('SELECT route_id FROM ai_model_heads WHERE model_id=$1',[input.model]))).rows[0];
  if(!initial||!validText(initial.route_id))throw denied();
  const routeId=String(initial.route_id);
  if(originalRouteId!==undefined&&!validText(originalRouteId))throw denied();
  const inspectedRoute=originalRouteId??routeId;
  // A queued call keeps its original mapping. Lock both route versions before
  // re-reading the current head, including providers no longer in that head.
  const connections=(await tx.query(query('SELECT DISTINCT connection_id FROM ai_route_mappings WHERE route_id IN ($1,$2) AND enabled ORDER BY connection_id',[routeId,inspectedRoute]))).rows;
  for(const row of connections) {
    if(!validText(row.connection_id)||(await tx.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE',[String(row.connection_id)]))).rows.length!==1)throw unavailable();
  }
  const head=(await tx.query(query('SELECT route_id FROM ai_model_heads WHERE model_id=$1 FOR SHARE',[input.model]))).rows[0];
  if(!head||head.route_id!==routeId)throw consentRequired();
  const providerRows=(await tx.query(query(`SELECT DISTINCT c.provider_id FROM ai_route_mappings m
    JOIN admin_ai_provider_connections c ON c.id=m.connection_id WHERE m.route_id IN ($1,$2) AND m.enabled ORDER BY c.provider_id`,[routeId,inspectedRoute]))).rows;
  for(const row of providerRows) {
    if(!validText(row.provider_id)||(await tx.query(query('SELECT id FROM admin_ai_providers WHERE id=$1 FOR SHARE',[String(row.provider_id)]))).rows.length!==1)throw unavailable();
  }
  // A new READ COMMITTED statement after acquiring every connection lock sees
  // any catalog committed by the previous writer; stale IDs never substitute.
  const rows=(await tx.query(query(`SELECT r.id AS route_id,m.id,m.connection_id,c.provider_id,p.name,m.priority,m.weight
    FROM ai_route_versions r
    JOIN ai_platform_model_versions v ON v.model_id=r.model_id AND v.version=r.model_version
    JOIN ai_route_mappings m ON m.route_id=r.id
    JOIN admin_ai_provider_connections c ON c.id=m.connection_id JOIN admin_ai_providers p ON p.id=c.provider_id
    JOIN LATERAL (SELECT s.models,s.fetched_at,s.expires_at FROM admin_ai_provider_snapshots s
      WHERE s.connection_id=c.id ORDER BY s.fetched_at DESC,s.id DESC LIMIT 1) s ON true
    WHERE r.model_id=$1 AND r.id IN ($2,$3) AND v.enabled
      AND CASE WHEN $4='chat' THEN v.supports_chat ELSE v.supports_analysis END
      AND m.enabled AND p.deleted_at IS NULL AND s.fetched_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
      AND s.models @> jsonb_build_array(m.upstream_model_id) ORDER BY r.id,m.id`,[input.model,routeId,inspectedRoute,input.operation]))).rows;
  const items=rows.map(row=>{
    const priority=Number(row.priority),weight=positive(row.weight);
    if(!validText(row.id)||!validText(row.connection_id)||!validText(row.provider_id)||!validText(row.name)||!Number.isSafeInteger(priority))throw unavailable();
    return {routeId:String(row.route_id),mappingId:String(row.id),connectionId:String(row.connection_id),providerId:String(row.provider_id),name:String(row.name),priority,weight};
  });
  if(!items.some(item=>item.routeId===routeId))throw denied();
  const inspected=items.filter(item=>item.routeId===inspectedRoute);
  if(!inspected.length)throw denied();
  return {routeId:inspectedRoute,items:inspected};
}
function providerIds(items:Candidate[]):string[] {return [...new Set(items.map(item=>item.providerId))].sort();}

export function createAiGateway(options:AiGatewayOptions) {
  const {driver,consentSecret}=options;
  if(typeof consentSecret!=='string'||Buffer.byteLength(consentSecret)<32)throw unavailable();
  async function previewConsent(input:ConsentRequest) {
    check(input);
    // Release all business locks before any provider directory refresh. This
    // preflight does not grant a right to sign: refresh races with revocation.
    const stale=await driver.withTransaction(async tx=>{
      await previewAdmissionFence(tx);
      const authorized=await previewAuthorization(tx,input);
      await previewModelAvailable(tx,input);
      if(!await authorized())throw denied();
      if(!options.refreshCandidate)return [];
      // Resolve the stale set under the same trusted search path and completed
      // authorization. All locks are released before any refresh begins.
      return (await tx.query(query(`SELECT DISTINCT m.connection_id FROM ai_model_heads h
        JOIN ai_route_mappings m ON m.route_id=h.route_id AND m.enabled
        JOIN admin_ai_provider_connections c ON c.id=m.connection_id JOIN admin_ai_providers p ON p.id=c.provider_id AND p.deleted_at IS NULL
        LEFT JOIN LATERAL (SELECT s.fetched_at,s.expires_at FROM admin_ai_provider_snapshots s
          WHERE s.connection_id=m.connection_id ORDER BY s.fetched_at DESC,s.id DESC LIMIT 1) s ON true
        WHERE h.model_id=$1 AND (s.fetched_at IS NULL OR s.fetched_at>clock_timestamp() OR s.expires_at<=clock_timestamp())
        ORDER BY m.connection_id`,[input.model]))).rows;
    });
    if(options.refreshCandidate) {
      for(const row of stale) {
        if(!validText(row.connection_id))throw unavailable();
        try {
          const refreshed=await options.refreshCandidate(String(row.connection_id));
          if(refreshed.connectionId!==row.connection_id||!validText(refreshed.snapshotId))throw unavailable();
        } catch {
          // Failure makes this connection ineligible unless another real writer
          // committed a fresh snapshot. Other explicitly mapped connections remain
          // usable; the transaction below signs only the actual fresh set.
        }
      }
    }
    return driver.withTransaction(async tx=>{
      await previewAdmissionFence(tx);
      const authorized=await previewAuthorization(tx,input);
      if(!await authorized())throw denied();
      const {routeId,items}=await candidates(tx,input),ids=providerIds(items);
      // Natural expiry can occur even while the source rows are locked.
      if(!await authorized())throw denied();
      const names=new Map(items.map(item=>[item.providerId,item.name]));
      return {routeId,providers:ids.map(id=>({id,name:names.get(id)!})),consentToken:signed(consentSecret,input,routeId,ids)};
    });
  }
  async function resolveRoute(tx:PgDriver,input:RouteRequest) {
    const {routeId,items}=await candidates(tx,input),ids=providerIds(items);
    if(!matches(input.consentToken,signed(consentSecret,input,routeId,ids)))throw consentRequired();
    const highest=Math.max(...items.map(item=>item.priority));
    const eligible=items.filter(item=>item.priority===highest);
    const total=eligible.reduce((sum,item)=>sum+item.weight,0),random=(options.random??Math.random)();
    if(!Number.isSafeInteger(total)||!Number.isFinite(random)||random<0||random>=1)throw unavailable();
    let position=random*total;
    const chosen=eligible.find(item=>{position-=item.weight;return position<0;});
    if(!chosen)throw unavailable();
    return {routeId,mappingId:chosen.mappingId,providerIds:ids};
  }
  async function validateDispatch(tx:PgDriver,input:ConsentRequest&{routeId:string;providerIds:string[]}):Promise<boolean> {
    if(!validText(input.routeId)||!Array.isArray(input.providerIds)||!input.providerIds.length||input.providerIds.some(id=>!validText(id)))return false;
    try {
      const original=await candidates(tx,input,input.routeId), approved=new Set(input.providerIds);
      return providerIds(original.items).every(id=>approved.has(id));
    } catch(error) {
      if(error instanceof ApiError && ['AI_MODEL_NOT_ALLOWED','AI_SHARE_REQUIRED','AI_MODEL_CATALOG_UNAVAILABLE'].includes(error.code))return false;
      throw error;
    }
  }
  async function baseline(tx:PgDriver):Promise<{providerId:string;connectionId:string}> {
    const row=(await tx.query(query('SELECT provider_id,connection_id FROM ai_legacy_recipient_baseline WHERE singleton=true FOR SHARE'))).rows[0];
    if(!row||!validText(row.provider_id)||!validText(row.connection_id))throw denied();
    return {providerId:String(row.provider_id),connectionId:String(row.connection_id)};
  }
  async function resolveLegacyRoute(tx:PgDriver,input:ConsentRequest) {
    const original=await baseline(tx),{routeId,items}=await candidates(tx,input);
    const allowed=items.filter(item=>item.providerId===original.providerId&&item.connectionId===original.connectionId);
    if(!allowed.length)throw denied();
    const highest=Math.max(...allowed.map(item=>item.priority));
    const selected=allowed.filter(item=>item.priority===highest).sort((a,b)=>a.mappingId<b.mappingId?-1:a.mappingId>b.mappingId?1:0)[0]!;
    return {routeId,mappingId:selected.mappingId,providerIds:[original.providerId]};
  }
  async function validateLegacyDispatch(tx:PgDriver,input:ConsentRequest&{routeId:string;providerIds:string[]}):Promise<boolean> {
    try {
      const original=await baseline(tx);
      if(input.providerIds.length!==1||input.providerIds[0]!==original.providerId)return false;
      const route=await candidates(tx,input,input.routeId);
      return route.items.some(item=>item.providerId===original.providerId&&item.connectionId===original.connectionId);
    } catch(error) {
      if(error instanceof ApiError && ['AI_MODEL_NOT_ALLOWED','AI_SHARE_REQUIRED','AI_MODEL_CATALOG_UNAVAILABLE'].includes(error.code))return false;
      throw error;
    }
  }
  return {previewConsent,resolveRoute,validateDispatch,resolveLegacyRoute,validateLegacyDispatch};
}
export type AiGateway=ReturnType<typeof createAiGateway>;

type Crypto=ReturnType<typeof createProviderCrypto>;
type VerifyCandidate=(connectionId:string,snapshotId:string)=>Promise<{connectionId:string;snapshotId:string}>;
const adminInvalid=():never=>{throw new ConsoleError(400,'INVALID_INPUT','模型或渠道参数无效');};
const adminConflict=():never=>{throw new ConsoleError(409,'CONFLICT','模型配置或目录已变化，请重新预览');};
const adminUnavailable=()=>new ConsoleError(503,'AI_GATEWAY_UNAVAILABLE','模型配置或可信 AI 服务暂不可用');
function adminText(value:unknown,min:number,max:number):string {
  if(typeof value!=='string'||value.trim()!==value||[...value].length<min||[...value].length>max||/[\x00-\x1f\x7f]/.test(value))return adminInvalid();
  return value;
}
function adminInteger(value:unknown,min:number,max:number):number {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)return adminInvalid();return value;
}
function fields(value:unknown,expected:string[],optional:string[]=[]):Record<string,unknown> {
  const body=objectBody(value);if(Object.keys(body).some(key=>!expected.includes(key)&&!optional.includes(key))||expected.some(key=>!(key in body)))return adminInvalid();return body;
}
function flag(value:unknown):boolean {if(typeof value!=='boolean')return adminInvalid();return value;}
interface MappingInput {connectionId:string;snapshotId:string;upstreamModelId:string;enabled:boolean;priority:number;weight:number;parameters:Record<string,number>;supportsStreamUsage:boolean}
function parseMapping(value:unknown,maxOutput:number):MappingInput {
  const row=fields(value,['connectionId','snapshotId','upstreamModelId','enabled','priority','weight','parameters','supportsStreamUsage']);
  const connectionId=adminText(row.connectionId,1,80),snapshotId=adminText(row.snapshotId,1,80);
  if(!validServerModel(row.upstreamModelId))return adminInvalid();
  const raw=objectBody(row.parameters),parameters:Record<string,number>={};
  if(Object.keys(raw).some(k=>!['maxTokens','trialMaxTokens','temperature','topP'].includes(k)))return adminInvalid();
  for(const [key,value] of Object.entries(raw)) {
    if(key==='maxTokens'||key==='trialMaxTokens')parameters[key]=adminInteger(value,1,key==='maxTokens'?maxOutput:Math.min(maxOutput,1024));
    else {if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>(key==='temperature'?2:1))return adminInvalid();parameters[key]=value;}
  }
  if(parameters.trialMaxTokens!==undefined&&parameters.maxTokens!==undefined&&parameters.trialMaxTokens>parameters.maxTokens)return adminInvalid();
  return {connectionId,snapshotId,upstreamModelId:row.upstreamModelId,enabled:flag(row.enabled),
    priority:adminInteger(row.priority,-2147483648,2147483647),weight:adminInteger(row.weight,1,2147483647),parameters,supportsStreamUsage:flag(row.supportsStreamUsage)};
}
function containsSecret(value:unknown,secret:string):boolean {
  if(typeof value==='string')return value.includes(secret);
  if(Array.isArray(value))return value.some(item=>containsSecret(item,secret));
  return !!value&&typeof value==='object'&&Object.values(value as Record<string,unknown>).some(item=>containsSecret(item,secret));
}
function rate(value:unknown):string|null {
  if(value===null)return null;
  if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,12})?$/.test(value))return adminInvalid();
  return value;
}
function effectiveInstant(value:unknown):string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value))return adminInvalid();
  const date=new Date(value);
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,19)!==value.slice(0,19))return adminInvalid();return value;
}

/** Administrative writes use the shared switch, actor and catalog fences in that order. */
export function createAiGatewayAdmin(options:{driver:PgTransactionalDriver;crypto:Crypto;verifyCandidate?:VerifyCandidate}) {
  const {driver,crypto}=options;
  async function command<T>(operation:string,body:Record<string,unknown>,ctx:CommandContext,preflight:()=>Promise<void>,work:(tx:PgDriver)=>Promise<T>,exclusive=false):Promise<T> {
    if(!ctx||!validText(ctx.userId)||!validText(ctx.requestId)||!/^[-A-Za-z0-9_.:]{1,200}$/.test(ctx.idempotencyKey))return adminInvalid();
    const signature=crypto.signCommand(ctx.userId,operation,body);
    const authorize=async(tx:PgDriver)=>{
      await tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
      const state=await tx.query(query(`SELECT enabled FROM ai_commerce_state WHERE singleton=true FOR ${exclusive?'UPDATE':'SHARE'}`));
      if(state.rows.length!==1)throw adminUnavailable();
      const actor=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[ctx.userId]))).rows[0];
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
    };
    const replay=async(tx:PgDriver):Promise<T|null>=>{
      const row=(await tx.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[ctx.userId,ctx.idempotencyKey]))).rows[0];
      if(!row)return null;
      const match=typeof row.request_hash==='string'?/^gateway-hmac-v1:([A-Za-z0-9_-]{1,80}):([a-f0-9]{64})$/.exec(row.request_hash):null;
      if(!match||row.response_json===null||!crypto.verifyCommand(ctx.userId,operation,body,{keyId:match[1]!,digest:match[2]!}))return adminConflict();
      return (typeof row.response_json==='string'?JSON.parse(row.response_json):row.response_json) as T;
    };
    try {
      const previous=await driver.withTransaction(async tx=>{await authorize(tx);return replay(tx);});
      if(previous!==null)return previous;
      await preflight();
      return await driver.withTransaction(async tx=>{
        await authorize(tx);
        const inserted=await tx.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
          VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,
          [ctx.userId,ctx.idempotencyKey,`gateway-hmac-v1:${signature.keyId}:${signature.digest}`]));
        if(!inserted.rows.length){const old=await replay(tx);if(old===null)return adminConflict();return old;}
        const result=await work(tx);
        await tx.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',
          [ctx.userId,ctx.idempotencyKey,JSON.stringify(result)]));
        return result;
      });
    } catch(error) {if(error instanceof ConsoleError)throw error;if(typeof error==='object'&&error!==null&&'code' in error&&error.code==='23505')return adminConflict();throw adminUnavailable();}
  }
  async function saveModel(value:unknown,ctx:CommandContext) {
    const body=fields(value,['modelId','expectedVersion','displayName','enabled','supportsChat','supportsAnalysis','maxOutputTokens','description','mappings'],['reason']);
    if(!validServerModel(body.modelId))return adminInvalid();
    const modelId=body.modelId,expected=adminInteger(body.expectedVersion,0,Number.MAX_SAFE_INTEGER-1);
    const displayName=adminText(body.displayName,1,120),enabled=flag(body.enabled),chat=flag(body.supportsChat),analysis=flag(body.supportsAnalysis);
    if(!chat&&!analysis)return adminInvalid();
    const maxOutput=adminInteger(body.maxOutputTokens,1,8192),description=adminText(body.description,0,2000);
    const reason=body.reason===undefined?'发布平台模型':adminText(body.reason,3,500);
    if(!Array.isArray(body.mappings)||!body.mappings.length||body.mappings.length>256)return adminInvalid();
    const mappings=body.mappings.map(item=>parseMapping(item,maxOutput));
    if(new Set(mappings.map(item=>`${item.connectionId}\0${item.upstreamModelId}`)).size!==mappings.length)return adminInvalid();
    return command('AI_MODEL_PUBLISHED',body,ctx,async()=>{
      if(!options.verifyCandidate)throw adminUnavailable();
      for(const mapping of mappings) {
        let verified:{connectionId:string;snapshotId:string};
        try{verified=await options.verifyCandidate(mapping.connectionId,mapping.snapshotId);}catch{throw adminUnavailable();}
        if(verified.connectionId!==mapping.connectionId||verified.snapshotId!==mapping.snapshotId)throw adminUnavailable();
      }
    },async tx=>{
      const connectionRows=new Map<string,Record<string,unknown>>();
      for(const id of [...new Set(mappings.map(item=>item.connectionId))].sort()) {
        const row=(await tx.query(query('SELECT * FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE',[id]))).rows[0];
        if(!row)return adminConflict();connectionRows.set(id,row);
      }
      const old=(await tx.query(query('SELECT route_id,version FROM ai_model_heads WHERE model_id=$1 FOR UPDATE',[modelId]))).rows[0];
      if((old?Number(old.version):0)!==expected)return adminConflict();
      const owners=[...new Set([...connectionRows.values()].map(row=>String(row.provider_id)))].sort();
      for(const id of owners) {
        const row=(await tx.query(query('SELECT deleted_at FROM admin_ai_providers WHERE id=$1 FOR SHARE',[id]))).rows[0];
        if(!row||row.deleted_at!==null)return adminConflict();
      }
      for(const [id,row] of connectionRows) {
        const baseUrl=String(row.base_url),providerId=String(row.provider_id);
        if(normalizeProviderBase(baseUrl)!==baseUrl)throw adminUnavailable();
        const key=crypto.open({providerId,connectionId:id,baseUrl},{keyId:String(row.encryption_key_id),nonce:String(row.nonce),ciphertext:String(row.ciphertext),tag:String(row.tag)});
        if(containsSecret(body,key))return adminInvalid();
      }
      const assertSnapshots=async()=>{
        for(const mapping of mappings) {
          const row=(await tx.query(query(`SELECT id,models FROM admin_ai_provider_snapshots WHERE connection_id=$1
            ORDER BY fetched_at DESC,id DESC LIMIT 1`,[mapping.connectionId]))).rows[0];
          if(!row||row.id!==mapping.snapshotId)return adminConflict();
          const live=await tx.query(query(`SELECT 1 FROM admin_ai_provider_snapshots WHERE id=$1 AND connection_id=$2
            AND fetched_at<=clock_timestamp() AND expires_at>clock_timestamp() AND models @> jsonb_build_array($3::text)`,
            [mapping.snapshotId,mapping.connectionId,mapping.upstreamModelId]));
          if(!live.rows.length)return adminConflict();
        }
      };
      await assertSnapshots();
      if(!old)await tx.query(query('INSERT INTO ai_platform_models(id) VALUES($1)',[modelId]));
      const version=expected+1,routeId=randomUUID();
      await tx.query(query(`INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens,description)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[modelId,version,displayName,enabled,chat,analysis,maxOutput,description]));
      await tx.query(query('INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES($1,$2,$3,$3)',[routeId,modelId,version]));
      for(const mapping of mappings)await tx.query(query(`INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight,parameters,supports_stream_usage)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,[randomUUID(),routeId,mapping.connectionId,mapping.upstreamModelId,mapping.enabled,
        mapping.priority,mapping.weight,JSON.stringify(mapping.parameters),mapping.supportsStreamUsage]));
      if(old)await tx.query(query('UPDATE ai_model_heads SET route_id=$2,version=$3 WHERE model_id=$1',[modelId,routeId,version]));
      else await tx.query(query('INSERT INTO ai_model_heads(model_id,route_id,version) VALUES($1,$2,$3)',[modelId,routeId,version]));
      const result={modelId,version,routeId};
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_MODEL_PUBLISHED',$3,$4,$5,$6::jsonb,$7::jsonb)`,
        [randomUUID(),ctx.userId,modelId,reason,ctx.requestId,old?JSON.stringify(old):null,JSON.stringify({ ...result,displayName,enabled,chat,analysis,maxOutput,description,mappings })]));
      await assertSnapshots();
      return result;
    });
  }
  async function savePrice(value:unknown,ctx:CommandContext) {
    const body=fields(value,['mappingId','expectedVersion','effectiveAt','currency','inputPerMillion','outputPerMillion','cachedInputIncluded','source','reason']);
    const mappingId=adminText(body.mappingId,1,80),expected=adminInteger(body.expectedVersion,0,Number.MAX_SAFE_INTEGER-1);
    const effectiveAt=effectiveInstant(body.effectiveAt),currency=adminText(body.currency,3,3);
    if(!/^[A-Z]{3}$/.test(currency))return adminInvalid();
    const inputPerMillion=rate(body.inputPerMillion),outputPerMillion=rate(body.outputPerMillion);
    const cachedInputIncluded=body.cachedInputIncluded===null?null:flag(body.cachedInputIncluded);
    const source=adminText(body.source,1,500),reason=adminText(body.reason,3,500);
    return command('AI_PRICE_PUBLISHED',body,ctx,async()=>{},async tx=>{
      const identity=(await tx.query(query('SELECT connection_id FROM ai_route_mappings WHERE id=$1',[mappingId]))).rows[0];
      if(!identity)return adminConflict();
      const connection=(await tx.query(query('SELECT * FROM admin_ai_provider_connections WHERE id=$1 FOR UPDATE',[String(identity.connection_id)]))).rows[0];
      if(!connection)return adminConflict();
      const provider=(await tx.query(query('SELECT deleted_at FROM admin_ai_providers WHERE id=$1 FOR SHARE',[String(connection.provider_id)]))).rows[0];
      if(!provider||provider.deleted_at!==null)return adminConflict();
      const baseUrl=String(connection.base_url),providerId=String(connection.provider_id),connectionId=String(connection.id);
      if(normalizeProviderBase(baseUrl)!==baseUrl)throw adminUnavailable();
      const key=crypto.open({providerId,connectionId,baseUrl},{keyId:String(connection.encryption_key_id),nonce:String(connection.nonce),ciphertext:String(connection.ciphertext),tag:String(connection.tag)});
      if(containsSecret(body,key))return adminInvalid();
      const prior=(await tx.query(query('SELECT COALESCE(max(version),0) AS version FROM ai_channel_price_versions WHERE mapping_id=$1',[mappingId]))).rows[0];
      if(!prior||Number(prior.version)!==expected)return adminConflict();
      const id=randomUUID(),version=expected+1;
      await tx.query(query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,cached_input_included,source)
        VALUES($1,$2,$3,$4::timestamptz,$5,$6::numeric,$7::numeric,$8,$9)`,
        [id,mappingId,version,effectiveAt,currency,inputPerMillion,outputPerMillion,cachedInputIncluded,source]));
      const result={id,mappingId,version,effectiveAt,currency,inputPerMillion,outputPerMillion,cachedInputIncluded,source};
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_PRICE_PUBLISHED',$3,$4,$5,$6::jsonb)`,
        [randomUUID(),ctx.userId,mappingId,reason,ctx.requestId,JSON.stringify(result)]));
      return result;
    });
  }
  async function changeSettings(value:unknown,ctx:CommandContext) {
    const body=fields(value,['expectedVersion','paused','defaultModelId','freeModelIds','freeDailyLimit','globalDailyLimit','reason']);
    const expected=adminInteger(body.expectedVersion,0,Number.MAX_SAFE_INTEGER-1),paused=flag(body.paused),reason=adminText(body.reason,3,500);
    if(!validServerModel(body.defaultModelId)||!Array.isArray(body.freeModelIds)||body.freeModelIds.length>2048||
      body.freeModelIds.some(id=>!validServerModel(id))||new Set(body.freeModelIds).size!==body.freeModelIds.length)return adminInvalid();
    const defaultModelId=body.defaultModelId,freeModelIds=[...body.freeModelIds].sort() as string[];
    const freeDailyLimit=adminInteger(body.freeDailyLimit,0,1_000_000),globalDailyLimit=adminInteger(body.globalDailyLimit,0,1_000_000);
    return command('AI_GATEWAY_SETTINGS_CHANGED',body,ctx,async()=>{},async tx=>{
      const state=(await tx.query(query('SELECT enabled,paused,version,default_model_id,free_model_ids,free_daily_limit,global_daily_limit FROM ai_commerce_state WHERE singleton=true'))).rows[0];
      if(!state||!booleanColumn(state.enabled,'enabled'))throw adminUnavailable();
      if(Number(state.version)!==expected)return adminConflict();
      for(const id of [...new Set([defaultModelId,...freeModelIds])].sort()) {
        const configured=(await tx.query(query(`SELECT 1 FROM ai_model_heads h JOIN ai_route_versions r ON r.id=h.route_id
          JOIN ai_platform_model_versions v ON v.model_id=r.model_id AND v.version=r.model_version
          WHERE h.model_id=$1 AND v.enabled AND EXISTS(SELECT 1 FROM ai_route_mappings m WHERE m.route_id=h.route_id AND m.enabled)`,[id]))).rows[0];
        if(!configured)return adminConflict();
      }
      const result={version:expected+1,paused,defaultModelId,freeModelIds,freeDailyLimit,globalDailyLimit};
      await tx.query(query(`UPDATE ai_commerce_state SET version=$1,paused=$2,default_model_id=$3,free_model_ids=$4::jsonb,
        free_daily_limit=$5,global_daily_limit=$6,updated_at=clock_timestamp() WHERE singleton=true`,
        [result.version,paused,defaultModelId,JSON.stringify(freeModelIds),freeDailyLimit,globalDailyLimit]));
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_GATEWAY_SETTINGS_CHANGED','platform-ai',$3,$4,$5::jsonb,$6::jsonb)`,
        [randomUUID(),ctx.userId,reason,ctx.requestId,JSON.stringify(state),JSON.stringify(result)]));
      return result;
    },true);
  }
  async function listModels(after?:unknown) {
    if(after!==undefined&&!validServerModel(after))return adminInvalid();
    const rows=(await driver.query(query(`SELECT h.model_id,h.version,h.route_id,v.display_name,v.enabled,v.supports_chat,v.supports_analysis,
      v.max_output_tokens,v.description FROM ai_model_heads h JOIN ai_route_versions r ON r.id=h.route_id
      JOIN ai_platform_model_versions v ON v.model_id=r.model_id AND v.version=r.model_version
      WHERE ($1::text IS NULL OR h.model_id>$1) ORDER BY h.model_id LIMIT 101`,[after??null]))).rows;
    const selected=rows.slice(0,100),routes=selected.map(row=>String(row.route_id));
    const mappings=routes.length?(await driver.query(query(`SELECT m.route_id,m.id,m.connection_id,c.provider_id,m.upstream_model_id,m.enabled,
      m.priority,m.weight,m.parameters,m.supports_stream_usage FROM ai_route_mappings m
      JOIN admin_ai_provider_connections c ON c.id=m.connection_id
      WHERE m.route_id IN (${routes.map((_,i)=>`$${i+1}`).join(',')}) ORDER BY m.route_id,m.id`,routes))).rows:[];
    return {items:selected.map(row=>({modelId:String(row.model_id),version:Number(row.version),routeId:String(row.route_id),
      displayName:String(row.display_name),enabled:booleanColumn(row.enabled,'model.enabled'),supportsChat:booleanColumn(row.supports_chat,'supports_chat'),
      supportsAnalysis:booleanColumn(row.supports_analysis,'supports_analysis'),maxOutputTokens:Number(row.max_output_tokens),description:String(row.description),
      mappings:mappings.filter(mapping=>mapping.route_id===row.route_id).map(mapping=>({id:String(mapping.id),connectionId:String(mapping.connection_id),
        providerId:String(mapping.provider_id),upstreamModelId:String(mapping.upstream_model_id),enabled:booleanColumn(mapping.enabled,'mapping.enabled'),
        priority:Number(mapping.priority),weight:Number(mapping.weight),parameters:typeof mapping.parameters==='string'?JSON.parse(mapping.parameters):mapping.parameters,
        supportsStreamUsage:booleanColumn(mapping.supports_stream_usage,'supports_stream_usage')}))})),
      nextCursor:rows.length>100?String(selected[selected.length-1]!.model_id):null};
  }
  async function listPrices(after?:unknown) {
    if(after!==undefined&&(typeof after!=='string'||!validText(after)||after.length>80))return adminInvalid();
    const rows=(await driver.query(query(`SELECT id,mapping_id,version,effective_at::text,currency,input_per_million::text,output_per_million::text,
      cached_input_included,source FROM ai_channel_price_versions WHERE ($1::text IS NULL OR id>$1) ORDER BY id LIMIT 501`,[after??null]))).rows;
    return {items:rows.slice(0,500).map(row=>({id:String(row.id),mappingId:String(row.mapping_id),version:Number(row.version),
      effectiveAt:String(row.effective_at),currency:String(row.currency),inputPerMillion:row.input_per_million===null?null:String(row.input_per_million),
      outputPerMillion:row.output_per_million===null?null:String(row.output_per_million),
      cachedInputIncluded:row.cached_input_included===null?null:booleanColumn(row.cached_input_included,'cached_input_included'),source:String(row.source)})),
      nextCursor:rows.length>500?String(rows[499]!.id):null};
  }
  async function getSettings() {
    const row=(await driver.query(query('SELECT enabled,version,paused,default_model_id,free_model_ids,free_daily_limit,global_daily_limit FROM ai_commerce_state WHERE singleton=true'))).rows[0];
    if(!row)throw adminUnavailable();
    const freeModelIds=typeof row.free_model_ids==='string'?JSON.parse(row.free_model_ids):row.free_model_ids;
    if(!Array.isArray(freeModelIds)||freeModelIds.some(id=>!validServerModel(id)))throw adminUnavailable();
    return {enabled:booleanColumn(row.enabled,'enabled'),version:Number(row.version),paused:booleanColumn(row.paused,'paused'),
      defaultModelId:row.default_model_id===null?null:String(row.default_model_id),freeModelIds,freeDailyLimit:Number(row.free_daily_limit),globalDailyLimit:Number(row.global_daily_limit)};
  }
  return {saveModel,savePrice,changeSettings,listModels,listPrices,getSettings};
}
export type AiGatewayAdmin=ReturnType<typeof createAiGatewayAdmin>;
