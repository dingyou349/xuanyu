import { createHmac, randomUUID } from 'node:crypto';
import { ApiError, apiErrors } from '../errors.js';
import { booleanColumn, numberColumn, query, textColumn, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { selectAiPool, type AiBenefitPool } from './entitlementSelection.js';
import { ensureCurrentQuotaDay,retryQuotaDayTransaction } from './quotaDay.js';

export type AiCallState = 'RESERVED' | 'DISPATCHED' | 'SETTLED' | 'RELEASED' | 'UNKNOWN';
export interface AiReservation { readonly id:string; readonly userId:string; readonly model:string; readonly poolId:string|null; readonly quotaDay:string; readonly units:number; readonly state:AiCallState }
/** Internal admission result: downstream durable work must never be recreated for a replay. */
export interface AiReserveResult extends AiReservation { readonly replayed:boolean }
export interface AiLease { readonly callId:string; readonly owner:string; readonly generation:number; readonly expiresAt:string }
export type AiAnalysisFailureCode = 'AI_UNAVAILABLE'|'AI_PROVIDER_ERROR'|'AI_TIMEOUT'|'AI_INTERRUPTED'|'AI_INVALID_RESPONSE';
/** Only maySend=true grants a one-time right to initiate network I/O. */
export interface AiDispatchResult extends AiReservation { readonly maySend:boolean }
/** requestDigest is a SHA-256 digest made by the trusted server over validated canonical input. Never bind this type directly to an HTTP body. */
export type AiReserveInput = { userId:string; model:string; operation:'chat'|'analysis'; key:string; requestDigest:string; consentToken:string };
export type AiLegacyReserveInput = Omit<AiReserveInput,'consentToken'>;
export interface AiUsageLedger {
  reserve(input:AiReserveInput):Promise<AiReserveResult>;
  reserveLegacy(input:AiLegacyReserveInput):Promise<AiReserveResult>;
  /** The owner of the outer transaction must finalize a newly created result
   * using ensureCurrentQuotaDay immediately before return and retry only after
   * confirmed rollback, as in retryQuotaDayTransaction. */
  reserveInTransaction(tx:PgDriver,input:AiReserveInput):Promise<AiReserveResult>;
  reserveLegacyInTransaction(tx:PgDriver,input:AiLegacyReserveInput):Promise<AiReserveResult>;
  claim(id:string,owner:string,leaseMs:number):Promise<AiLease>;
  claimAnalysis(id:string,jobId:string,owner:string,leaseMs:number):Promise<AiLease>;
  renew(id:string,owner:string,generation:number,leaseMs:number):Promise<AiLease>;
  /** Only a true maySend from the first transition authorizes one upstream request. */
  dispatch(id:string,owner:string,generation:number):Promise<AiDispatchResult>;
  /** Persist before writing any output; a subsequent crash is ambiguous. */
  markOutputStarted(id:string,owner:string,generation:number):Promise<AiReservation>;
  /** Requires a prior output-start marker and confirmed real output by the trusted executor. */
  settle(id:string,owner:string,generation:number):Promise<AiReservation>;
  settleAnalysis(id:string,jobId:string,owner:string,generation:number,output:string):Promise<AiReservation>;
  /** Trusted executor only: prove no output and no outstanding/future send is possible.
   * Merely seeing no output, a lease expiry, or a database lock is not such proof. */
  failAnalysis(id:string,jobId:string,owner:string,generation:number,errorCode:AiAnalysisFailureCode):Promise<AiReservation>;
  /** Ambiguous dispatched work is never automatically refunded or replayed. */
  markAnalysisUnknown(id:string,jobId:string,owner:string,generation:number):Promise<AiReservation>;
  /** After dispatch, use only when the trusted caller has proved failure with no output; timeout alone is not proof. */
  release(id:string,owner:string,generation:number):Promise<AiReservation>;
  markUnknown(id:string,owner:string,generation:number):Promise<AiReservation>;
  cancelUnsent(id:string,userId:string):Promise<AiReservation>;
  /** Recovery locks the ledger first, then invalidates any linked durable task in the same transaction. */
  recoverExpired(id:string):Promise<AiReservation>;
  recoverExpiredInTransaction(tx:PgDriver,id:string):Promise<AiReservation>;
  resolveUnknown(input:{id:string;actorId:string;requestId:string;key:string;reason:string;decision:'SETTLED'|'RELEASED'}):Promise<AiReservation>;
}
export interface AiRouteChoice { readonly routeId:string; readonly mappingId:string; readonly providerIds:string[] }
export interface AiUsageLedgerOptions {
  readonly driver:PgTransactionalDriver;
  /** Stable secret provided by secure server configuration, at least 32 UTF-8 bytes. */
  readonly secret:string;
  /** Queue owner supplies a policy in [1 second, 24 hours], coordinated with durable task state. */
  readonly unclaimedReservationTtlMs:number;
  /** Trusted server-side selector; it must not consume client-supplied route IDs or perform network I/O while the transaction is open. */
  readonly resolveRoute:(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis';consentToken:string})=>Promise<AiRouteChoice>;
  /** Trusted gateway checks the current candidate set under the same connection and route locks. */
  readonly validateDispatch:(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis';routeId:string;providerIds:string[]})=>Promise<boolean>;
  /** Internal only: prove the activation-time recipient baseline without inventing client consent. */
  readonly resolveLegacyRoute?:(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis'})=>Promise<AiRouteChoice>;
  /** Revalidate that same baseline under the dispatch locks; absence fails closed. */
  readonly validateLegacyDispatch?:(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis';routeId:string;providerIds:string[]})=>Promise<boolean>;
}
const unavailable=()=>new ApiError(503,'AI_NOT_CONFIGURED','AI 服务配置不完整');
const limited=()=>new ApiError(429,'AI_DAILY_QUOTA_EXCEEDED','今日模型调用额度已达上限');
const denied=()=>new ApiError(400,'AI_MODEL_NOT_ALLOWED','所选模型当前不可用');
const forbidden=()=>new ApiError(403,'FORBIDDEN','管理员身份已失效');
const disabled=()=>new ApiError(403,'AI_OWNER_DISABLED','账号不可用');
const nonempty=(s:unknown,max=255):s is string=>typeof s==='string' && s.length>0 && s.length<=max && s.trim()===s;
const validKey=(s:unknown):s is string=>typeof s==='string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(s);
const safeInteger=(value:unknown,min=0):number=>{const n=numberColumn(value,'AI ledger integer');if(!Number.isSafeInteger(n)||n<min)throw unavailable();return n;};
const string=(v:unknown)=>textColumn(v,'AI ledger text');
const maybeString=(v:unknown):string|null=>v===null||v===undefined?null:string(v);
const readJson=(v:unknown):unknown=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{throw unavailable();}};
const timeouts=(tx:PgDriver)=>tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
async function requireReadCommitted(tx:PgDriver):Promise<void> {
  const row=(await tx.query(query('SHOW transaction_isolation'))).rows[0];
  if(!row||row.transaction_isolation!=='read committed')throw unavailable();
}
const isoSql=(col:string)=>`to_char(${col} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
interface State { enabled:boolean; paused:boolean; freeModels:string[]; freeLimit:number; globalLimit:number }
async function state(tx:PgDriver):Promise<State> {
  const rows=(await tx.query(query('SELECT enabled,paused,free_model_ids,free_daily_limit,global_daily_limit FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows;
  if(rows.length!==1)throw unavailable();
  const row=rows[0]!, value=readJson(row.free_model_ids);
  if(!Array.isArray(value)||value.length>2048||value.some(x=>!nonempty(x))||new Set(value).size!==value.length)throw unavailable();
  return {enabled:booleanColumn(row.enabled,'enabled'),paused:booleanColumn(row.paused,'paused'),freeModels:value as string[],freeLimit:safeInteger(row.free_daily_limit),globalLimit:safeInteger(row.global_daily_limit)};
}
function reservation(row:Record<string,unknown>):AiReservation {
  const status=string(row.state);
  if(!['RESERVED','DISPATCHED','SETTLED','RELEASED','UNKNOWN'].includes(status))throw unavailable();
  return {id:string(row.id),userId:string(row.user_id),model:string(row.model_id),poolId:maybeString(row.benefit_id),quotaDay:string(row.quota_day),units:safeInteger(row.units,1),state:status as AiCallState};
}
const CALL_COLUMNS='id,user_id,model_id,operation,idempotency_key,request_digest,route_id,mapping_id,price_version_id,benefit_id,consent_provider_ids,admission_mode,quota_day::text AS quota_day,units,state,global_counted,free_counted,lease_owner,lease_generation,lease_until,dispatched_at,output_started_at';
async function getCall(tx:PgDriver,id:string,lock=false):Promise<Record<string,unknown>> {
  const row=(await tx.query(query(`SELECT ${CALL_COLUMNS} FROM ai_calls WHERE id=$1${lock?' FOR UPDATE':''}`,[id]))).rows[0];
  if(!row)throw apiErrors.notFound(); return row;
}
async function accounts(tx:PgDriver,ids:string[]):Promise<Map<string,Record<string,unknown>>> {
  const result=new Map<string,Record<string,unknown>>();
  for(const id of [...new Set(ids)].sort()) {
    const row=(await tx.query(query('SELECT id,role,status FROM accounts WHERE id=$1 FOR UPDATE',[id]))).rows[0];
    if(row)result.set(id,row);
  }
  return result;
}
async function globalRow(tx:PgDriver,day:string,create:boolean):Promise<{count:number;inserted:boolean}|null> {
  let inserted=false;
  if(create) inserted=(await tx.query(query("INSERT INTO ai_chat_daily_usage(quota_day,owner_id,request_count) VALUES($1::date,'',1) ON CONFLICT DO NOTHING RETURNING request_count",[day]))).rows.length===1;
  const row=(await tx.query(query("SELECT request_count FROM ai_chat_daily_usage WHERE quota_day=$1::date AND owner_id='' FOR UPDATE",[day]))).rows[0];
  return row?{count:safeInteger(row.request_count,1),inserted}:null;
}
/** The CHECK forbids a zero count, so the last own increment is removed by DELETE. */
async function decrement(tx:PgDriver,day:string,owner:string):Promise<void> {
  const row=(await tx.query(query('SELECT request_count FROM ai_chat_daily_usage WHERE quota_day=$1::date AND owner_id=$2 FOR UPDATE',[day,owner]))).rows[0];
  if(!row)throw unavailable();
  const count=safeInteger(row.request_count,1);
  const result=count===1
    ?await tx.query(query('DELETE FROM ai_chat_daily_usage WHERE quota_day=$1::date AND owner_id=$2 AND request_count=1 RETURNING request_count',[day,owner]))
    :await tx.query(query('UPDATE ai_chat_daily_usage SET request_count=request_count-1 WHERE quota_day=$1::date AND owner_id=$2 AND request_count>1 RETURNING request_count',[day,owner]));
  if(result.rows.length!==1)throw unavailable();
}
async function event(tx:PgDriver,id:string,status:AiCallState,actor:string,reason:string|null=null):Promise<void> {
  await tx.query(query(`INSERT INTO ai_call_events(id,call_id,sequence,state,actor_id,reason)
    SELECT $1,$2,COALESCE(MAX(sequence),0)+1,$3,$4,$5 FROM ai_call_events WHERE call_id=$2`,[randomUUID(),id,status,actor,reason]));
}
/** Lock products, orders, original entitlements/grants, then their daily buckets in stable order. */
async function benefits(tx:PgDriver,userId:string,day:string):Promise<AiBenefitPool[]> {
  const associations=(await tx.query(query(`SELECT b.id,b.product_id,b.order_id,b.entitlement_id,b.grant_id,
    COALESCE(os.rule_json,gs.rule_json) AS rule_json
    FROM ai_benefits b LEFT JOIN ai_order_snapshots os ON os.order_id=b.order_id
    LEFT JOIN ai_grant_snapshots gs ON gs.grant_id=b.grant_id WHERE b.user_id=$1 ORDER BY b.id`,[userId]))).rows;
  for(const id of [...new Set(associations.map(r=>string(r.product_id)))].sort())
    if(!(await tx.query(query('SELECT id FROM products WHERE id=$1 FOR UPDATE',[id]))).rows.length)throw unavailable();
  for(const id of [...new Set(associations.map(r=>maybeString(r.order_id)).filter((x):x is string=>x!==null))].sort())
    if(!(await tx.query(query('SELECT id FROM purchase_orders WHERE id=$1 FOR UPDATE',[id]))).rows.length)throw unavailable();
  const sources=new Map<string,Record<string,unknown>>();
  const sourceOrder=[...associations].sort((left,right)=> {
    const a=`${left.entitlement_id===null?'grant':'entitlement'}:${left.entitlement_id??left.grant_id}`;
    const b=`${right.entitlement_id===null?'grant':'entitlement'}:${right.entitlement_id??right.grant_id}`;
    return a<b?-1:a>b?1:0;
  });
  for(const a of sourceOrder) {
    const eid=maybeString(a.entitlement_id),gid=maybeString(a.grant_id);
    if((eid===null)===(gid===null))throw unavailable();
    const table=eid?'entitlements':'admin_membership_grants', id=eid??gid!;
    const row=(await tx.query(query(`SELECT ${isoSql('starts_at')} AS starts,${isoSql('expires_at')} AS expires,revoked,
      starts_at IS NOT NULL AND expires_at IS NOT NULL AND starts_at<expires_at AS valid
      FROM ${table} WHERE id=$1 FOR UPDATE`,[id]))).rows[0];
    if(!row)throw unavailable(); sources.set(string(a.id),row);
  }
  const buckets=new Map<string,Record<string,unknown>>();
  for(const a of associations) {
    const row=(await tx.query(query('SELECT daily_units,reserved_units,settled_units FROM ai_benefit_daily_buckets WHERE benefit_id=$1 AND quota_day=$2::date FOR UPDATE',[string(a.id),day]))).rows[0];
    if(row)buckets.set(string(a.id),row);
  }
  const result:AiBenefitPool[]=[];
  for(const a of associations) {
    if(a.rule_json===null||a.rule_json===undefined)continue;
    const id=string(a.id), source=sources.get(id)!;
    if(!booleanColumn(source.valid,'benefit dates'))throw unavailable();
    if(booleanColumn(source.revoked,'benefit revoked'))continue;
    if(a.order_id!==null) {
      const order=(await tx.query(query('SELECT status FROM purchase_orders WHERE id=$1',[string(a.order_id)]))).rows[0];
      if(!order||order.status!=='PAID')continue;
    }
    const rule=readJson(a.rule_json) as AiBenefitPool['rule'];
    if(!rule||typeof rule!=='object')throw unavailable();
    const daily=safeInteger(rule.dailyUnits,1),bucket=buckets.get(id);
    if(bucket && safeInteger(bucket.daily_units,1)!==daily)throw unavailable();
    const used=bucket?safeInteger(bucket.reserved_units)+safeInteger(bucket.settled_units):0;
    if(!Number.isSafeInteger(used)||used>daily)throw unavailable();
    result.push({id,startsAt:string(source.starts),expiresAt:string(source.expires),remainingUnits:daily-used,rule});
  }
  return result;
}
async function lockBenefit(tx:PgDriver,id:string,day:string,requireBucket=true):Promise<Record<string,unknown>> {
  const a=(await tx.query(query('SELECT product_id,order_id,entitlement_id,grant_id FROM ai_benefits WHERE id=$1',[id]))).rows[0];
  if(!a)throw unavailable();
  if(!(await tx.query(query('SELECT id FROM products WHERE id=$1 FOR UPDATE',[string(a.product_id)]))).rows.length)throw unavailable();
  if(a.order_id!==null && !(await tx.query(query('SELECT id FROM purchase_orders WHERE id=$1 FOR UPDATE',[string(a.order_id)]))).rows.length)throw unavailable();
  const eid=maybeString(a.entitlement_id),gid=maybeString(a.grant_id);
  if((eid===null)===(gid===null))throw unavailable();
  const table=eid?'entitlements':'admin_membership_grants';
  const source=(await tx.query(query(`SELECT revoked,starts_at IS NOT NULL AND expires_at IS NOT NULL AND starts_at<expires_at AS valid,
      starts_at<=clock_timestamp() AND expires_at>clock_timestamp() AS active FROM ${table} WHERE id=$1 FOR UPDATE`,[eid??gid!]))).rows[0];
  if(!source||!booleanColumn(source.valid,'benefit dates'))throw unavailable();
  if(!(await tx.query(query('SELECT benefit_id FROM ai_benefit_daily_buckets WHERE benefit_id=$1 AND quota_day=$2::date FOR UPDATE',[id,day]))).rows.length&&requireBucket)throw unavailable();
  let orderActive=true;
  if(a.order_id!==null) orderActive=(await tx.query(query('SELECT status FROM purchase_orders WHERE id=$1',[string(a.order_id)]))).rows[0]?.status==='PAID';
  return {...source,orderActive};
}
async function routeValid(tx:PgDriver,model:string,operation:'chat'|'analysis',routeId:string,mappingId:string,dispatch=false):Promise<boolean> {
  // Snapshot writers serialize on this immutable connection row. Lock first,
  // then read the head/provider/latest snapshot in a new READ COMMITTED
  // statement so a committed refresh cannot be hidden by an old snapshot.
  const identity=(await tx.query(query('SELECT connection_id FROM ai_route_mappings WHERE id=$1 AND route_id=$2',[mappingId,routeId]))).rows[0];
  if(!identity)return false;
  const connection=await tx.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE',[string(identity.connection_id)]));
  if(!connection.rows.length)return false;
  const row=(await tx.query(query(`SELECT m.id FROM ai_model_heads h
    JOIN ai_route_versions current_route ON current_route.id=h.route_id
    JOIN ai_platform_model_versions v ON v.model_id=current_route.model_id AND v.version=current_route.model_version
    JOIN ai_route_versions original_route ON original_route.id=$3 AND original_route.model_id=h.model_id
    JOIN ai_route_mappings m ON m.id=$4 AND m.route_id=original_route.id
    JOIN admin_ai_provider_connections c ON c.id=m.connection_id
    JOIN admin_ai_providers p ON p.id=c.provider_id
    WHERE h.model_id=$1 AND v.enabled AND CASE WHEN $2='chat' THEN v.supports_chat ELSE v.supports_analysis END
      AND m.enabled AND p.deleted_at IS NULL AND ($5::boolean OR h.route_id=original_route.id)
      AND EXISTS (SELECT 1 FROM ai_route_mappings live WHERE live.route_id=h.route_id AND live.enabled AND live.connection_id=m.connection_id AND live.upstream_model_id=m.upstream_model_id)
      AND EXISTS (SELECT 1 FROM LATERAL (SELECT s.models,s.fetched_at,s.expires_at FROM admin_ai_provider_snapshots s WHERE s.connection_id=m.connection_id ORDER BY s.fetched_at DESC,s.id DESC LIMIT 1) s
        WHERE s.fetched_at<=clock_timestamp() AND s.expires_at>clock_timestamp() AND s.models @> jsonb_build_array(m.upstream_model_id)) FOR SHARE OF h,p`,[model,operation,routeId,mappingId,dispatch]))).rows[0];
  return !!row;
}
async function legacyBaselineValid(tx:PgDriver,routeId:string,mappingId:string,providers:string[]):Promise<boolean> {
  const rows=(await tx.query(query(`SELECT b.provider_id FROM ai_legacy_recipient_baseline b
    JOIN admin_ai_provider_connections c ON c.id=b.connection_id AND c.provider_id=b.provider_id
    JOIN ai_route_mappings m ON m.connection_id=c.id AND m.route_id=$1 AND m.id=$2
    WHERE b.singleton=true FOR SHARE OF b,c`,[routeId,mappingId]))).rows;
  return rows.length===1 && providers.length===1 && providers[0]===rows[0]?.provider_id;
}
function validateInput(input:AiReserveInput|AiLegacyReserveInput,legacy:boolean):void {
  if(!input||!nonempty(input.userId)||!nonempty(input.model)||!validKey(input.key)||!['chat','analysis'].includes(input.operation)||typeof input.requestDigest!=='string'||!/^[a-f0-9]{64}$/.test(input.requestDigest)||
      (!legacy&&!nonempty((input as AiReserveInput).consentToken,512)))throw apiErrors.invalidInput();
}
function approvedProviders(value:unknown):string[] {
  const ids=readJson(value);
  if(!Array.isArray(ids)||!ids.length||ids.length>2048||ids.some(id=>!nonempty(id))||new Set(ids).size!==ids.length||ids.some((id,index)=>index>0&&ids[index-1]>=id))throw unavailable();
  return ids as string[];
}
function validateLease(id:string,owner:string,generation?:number,ms?:number):void {
  if(!nonempty(id)||!validKey(owner)||(generation!==undefined&&(!Number.isSafeInteger(generation)||generation<1))||(ms!==undefined&&(!Number.isSafeInteger(ms)||ms<1||ms>300_000)))throw apiErrors.invalidInput();
}
export function createAiUsageLedger(options:AiUsageLedgerOptions):AiUsageLedger {
  const {driver,secret,resolveRoute,validateDispatch,resolveLegacyRoute,validateLegacyDispatch,unclaimedReservationTtlMs}=options;
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32||typeof resolveRoute!=='function'||typeof validateDispatch!=='function'||
      !Number.isSafeInteger(unclaimedReservationTtlMs)||unclaimedReservationTtlMs<1000||unclaimedReservationTtlMs>86_400_000)throw unavailable();
  async function reserveWork(tx:PgDriver,input:AiReserveInput|AiLegacyReserveInput,legacy:boolean):Promise<AiReserveResult> {
    validateInput(input,legacy); await timeouts(tx);
    const settings=await state(tx);
    const initialClock=(await tx.query(query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day"))).rows[0]!;
    let day=string(initialClock.day),global=await globalRow(tx,day,true);if(!global)throw unavailable();
    // The global row can be locked across midnight. Move the still-uncommitted
    // provisional increment to the actual Shanghai day before taking account locks.
    for(let rollover=0;rollover<2;rollover++) {
      const current=(await tx.query(query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day"))).rows[0];
      if(!current)throw unavailable();
      const actual=string(current.day);if(actual===day)break;
      if(actual<day)throw unavailable(); // Never take daily locks in reverse order after a clock rollback.
      if(global.inserted)await decrement(tx,day,'');
      day=actual;global=await globalRow(tx,day,true);if(!global)throw unavailable();
      if(rollover===1)throw unavailable();
    }
    const account=(await accounts(tx,[input.userId])).get(input.userId);
    if(!account||account.status!=='ACTIVE')throw disabled();
    const digest=createHmac('sha256',secret).update('horosa-ai-call-v1\0').update(JSON.stringify(
      legacy?[input.userId,input.operation,input.model,input.requestDigest,'legacy-free-only']:[input.userId,input.operation,input.model,input.requestDigest])).digest('hex');
    const prior=(await tx.query(query(`SELECT ${CALL_COLUMNS} FROM ai_calls WHERE user_id=$1 AND operation=$2 AND idempotency_key=$3`,[input.userId,input.operation,input.key]))).rows[0];
    if(prior) {
      if(global.inserted)await decrement(tx,day,'');
      if(prior.request_digest!==digest)throw apiErrors.conflict();
      return {...reservation(prior),replayed:true};
    }
    if(!settings.enabled||settings.paused)throw unavailable();
    if(settings.globalLimit===0 || (!global.inserted&&global.count>=settings.globalLimit))throw limited();
    const userRow=(await tx.query(query('SELECT request_count FROM ai_chat_daily_usage WHERE quota_day=$1::date AND owner_id=$2 FOR UPDATE',[day,input.userId]))).rows[0];
    const used=userRow?safeInteger(userRow.request_count,1):0;
    const pools=legacy?[]:await benefits(tx,input.userId,day);
    const route=legacy
      ? await resolveLegacyRoute?.(tx,{userId:input.userId,model:input.model,operation:input.operation})
      : await resolveRoute(tx,{userId:input.userId,model:input.model,operation:input.operation,consentToken:(input as AiReserveInput).consentToken});
    if(!route||!nonempty(route.routeId)||!nonempty(route.mappingId)||!await routeValid(tx,input.model,input.operation,route.routeId,route.mappingId))throw denied();
    const providers=approvedProviders(route.providerIds);
    const selected=(await tx.query(query(`SELECT c.provider_id FROM ai_route_mappings m JOIN admin_ai_provider_connections c ON c.id=m.connection_id
      WHERE m.id=$1 AND m.route_id=$2`,[route.mappingId,route.routeId]))).rows[0];
    if(!selected||!providers.includes(string(selected.provider_id)))throw denied();
    if(legacy&&!await legacyBaselineValid(tx,route.routeId,route.mappingId,providers))throw denied();
    const price=(await tx.query(query('SELECT id FROM ai_channel_price_versions WHERE mapping_id=$1 AND effective_at<=clock_timestamp() ORDER BY effective_at DESC,id DESC LIMIT 1',[route.mappingId]))).rows[0];
    const at=(await tx.query(query(`SELECT ${isoSql('clock_timestamp()')} AS now`))).rows[0];if(!at)throw unavailable();
    let choice=selectAiPool({now:string(at.now),model:input.model,freeAllowed:settings.freeModels.includes(input.model),freeRemaining:Math.max(0,settings.freeLimit-used),pools});
    if(!choice)throw limited();
    // Avoid debiting a paid source that expired during the remaining admission
    // work. Already-acquired source locks serialize this check with revocation.
    if(choice.kind==='benefit') {
      const checked=await lockBenefit(tx,choice.poolId,day,false);
      if(booleanColumn(checked.revoked,'revoked')||!booleanColumn(checked.active,'active')||checked.orderActive!==true) {
        const after=(await tx.query(query(`SELECT ${isoSql('clock_timestamp()')} AS now`))).rows[0];if(!after)throw unavailable();
        choice=selectAiPool({now:string(after.now),model:input.model,freeAllowed:settings.freeModels.includes(input.model),freeRemaining:Math.max(0,settings.freeLimit-used),pools});
        if(!choice)throw limited();
        if(choice.kind==='benefit') {
          const next=await lockBenefit(tx,choice.poolId,day,false);
          if(booleanColumn(next.revoked,'revoked')||!booleanColumn(next.active,'active')||next.orderActive!==true)throw limited();
        }
      }
    }
    if(!global.inserted) await tx.query(query("UPDATE ai_chat_daily_usage SET request_count=request_count+1 WHERE quota_day=$1::date AND owner_id=''",[day]));
    if(choice.kind==='free') {
      await tx.query(query(`INSERT INTO ai_chat_daily_usage(quota_day,owner_id,request_count) VALUES($1::date,$2,1)
        ON CONFLICT(quota_day,owner_id) DO UPDATE SET request_count=ai_chat_daily_usage.request_count+1`,[day,input.userId]));
    } else {
      const pool=pools.find(p=>p.id===choice.poolId);if(!pool)throw unavailable();
      const row=await tx.query(query(`INSERT INTO ai_benefit_daily_buckets(benefit_id,quota_day,daily_units,reserved_units,settled_units)
        VALUES($1,$2::date,$3,$4,0) ON CONFLICT(benefit_id,quota_day) DO UPDATE SET reserved_units=ai_benefit_daily_buckets.reserved_units+$4
        WHERE ai_benefit_daily_buckets.daily_units=$3 AND ai_benefit_daily_buckets.daily_units-ai_benefit_daily_buckets.settled_units-ai_benefit_daily_buckets.reserved_units >= $4 RETURNING benefit_id`,[choice.poolId,day,pool.rule.dailyUnits,choice.units]));
      if(row.rows.length!==1)throw limited();
    }
    const id=randomUUID(),poolId=choice.kind==='benefit'?choice.poolId:null;
    const mode=legacy?(input.operation==='chat'?'V1_CHAT':'V1_ANALYSIS'):'V2';
    const saved=(await tx.query(query(`INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,mapping_id,price_version_id,benefit_id,quota_day,units,state,global_counted,free_counted,consent_provider_ids,admission_mode)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::date,$12,'RESERVED',true,$13,$14::jsonb,$15) RETURNING ${CALL_COLUMNS}`,
      [id,input.userId,input.operation,input.key,digest,input.model,route.routeId,route.mappingId,price?string(price.id):null,poolId,day,choice.units,choice.kind==='free',JSON.stringify(providers),mode]))).rows[0];
    if(!saved)throw unavailable();await event(tx,id,'RESERVED','system');return {...reservation(saved),replayed:false};
  }
  async function protectedReserve(tx:PgDriver,input:AiReserveInput|AiLegacyReserveInput,legacy:boolean):Promise<AiReserveResult> {
    // The caller may catch our error and still commit its own work. Undo every
    // reservation side effect, including SQL errors, before returning failure.
    await requireReadCommitted(tx);
    const savepoint=`ai_reserve_${randomUUID().replace(/-/g,'')}`;
    await tx.query(query(`SAVEPOINT ${savepoint}`));
    try {
      const result=await reserveWork(tx,input,legacy);
      await tx.query(query(`RELEASE SAVEPOINT ${savepoint}`));
      return result;
    } catch(error) {
      await tx.query(query(`ROLLBACK TO SAVEPOINT ${savepoint}`));
      await tx.query(query(`RELEASE SAVEPOINT ${savepoint}`));
      throw error;
    }
  }
  const reserveInTransaction=(tx:PgDriver,input:AiReserveInput)=>protectedReserve(tx,input,false);
  const reserveLegacyInTransaction=(tx:PgDriver,input:AiLegacyReserveInput)=>protectedReserve(tx,input,true);
  async function locked(tx:PgDriver,id:string,extraAccounts:string[]=[]):Promise<{call:Record<string,unknown>;settings:State;account:Record<string,unknown>|undefined;all:Map<string,Record<string,unknown>>;source:Record<string,unknown>|null}> {
    await requireReadCommitted(tx);
    await timeouts(tx);
    // Identity and bucket references never change. Reading them before locking is
    // only to determine the prescribed lock order; state is re-read after locks.
    const initial=await getCall(tx,id),settings=await state(tx),day=string(initial.quota_day);
    const global=await globalRow(tx,day,false);
    const all=await accounts(tx,[string(initial.user_id),...extraAccounts]);
    const source=initial.benefit_id===null?null:await lockBenefit(tx,string(initial.benefit_id),day);
    const call=await getCall(tx,id,true);
    if(booleanColumn(call.global_counted,'global counted')&&!global)throw unavailable();
    return {call,settings,account:all.get(string(call.user_id)),all,source};
  }
  async function leaseCheck(tx:PgDriver,id:string,owner:string,generation:number):Promise<void> {
    const row=(await tx.query(query('SELECT 1 FROM ai_calls WHERE id=$1 AND lease_owner=$2 AND lease_generation=$3 AND lease_until>clock_timestamp()', [id,owner,generation]))).rows[0];
    if(!row)throw apiErrors.conflict();
  }
  async function complete(tx:PgDriver,call:Record<string,unknown>,decision:'SETTLED'|'RELEASED',actor:string,reason:string|null=null,invalidate=false):Promise<AiReservation> {
    const id=string(call.id),day=string(call.quota_day),userId=string(call.user_id),benefit=maybeString(call.benefit_id),units=safeInteger(call.units,1);
    if(benefit) {
      const change=decision==='SETTLED'?'reserved_units=reserved_units-$3,settled_units=settled_units+$3':'reserved_units=reserved_units-$3';
      const updated=await tx.query(query(`UPDATE ai_benefit_daily_buckets SET ${change} WHERE benefit_id=$1 AND quota_day=$2::date AND reserved_units >= $3 RETURNING benefit_id`,[benefit,day,units]));
      if(updated.rows.length!==1)throw unavailable();
    }
    let globalCounted=booleanColumn(call.global_counted,'global counted'),freeCounted=booleanColumn(call.free_counted,'free counted');
    if(decision==='RELEASED' && call.admission_mode!=='V1_CHAT') {
      if(freeCounted){await decrement(tx,day,userId);freeCounted=false;}
      if(globalCounted && call.dispatched_at===null){await decrement(tx,day,'');globalCounted=false;}
    }
    const saved=(await tx.query(query(`UPDATE ai_calls SET state=$2,global_counted=$3,free_counted=$4,finalized_at=clock_timestamp(),updated_at=clock_timestamp(),
      lease_generation=lease_generation+CASE WHEN $5 THEN 1 ELSE 0 END,
      lease_owner=CASE WHEN $5 THEN NULL ELSE lease_owner END,lease_until=CASE WHEN $5 THEN NULL ELSE lease_until END
      WHERE id=$1 RETURNING ${CALL_COLUMNS}`,[id,decision,globalCounted,freeCounted,invalidate]))).rows[0];
    if(!saved)throw unavailable();await event(tx,id,decision,actor,reason);return reservation(saved);
  }
  async function operation(id:string,owner:string,generation:number,action:'dispatch'|'output'|'settle'|'release'|'unknown'):Promise<AiReservation|AiDispatchResult> {
    validateLease(id,owner,generation);
    return driver.withTransaction(async tx=>{
      const {call,settings,account,source}=await locked(tx,id);
      const status=string(call.state);
      if(action==='dispatch' && status==='RELEASED' && call.lease_owner===owner && safeInteger(call.lease_generation,1)===generation) {
        const final=(await tx.query(query('SELECT actor_id,reason FROM ai_call_events WHERE call_id=$1 AND state=$2 ORDER BY sequence DESC LIMIT 1',[id,'RELEASED']))).rows[0];
        if(final?.actor_id==='system'&&final.reason==='dispatch_not_available')return {...reservation(call),maySend:false};
      }
      const target=action==='settle'?'SETTLED':action==='release'?'RELEASED':null;
      if(target!==null && status===target) {
        // Replays do not mutate state and do not require the original lease to
        // remain live, but must belong to the same completing executor.
        if(call.lease_owner!==owner||safeInteger(call.lease_generation,1)!==generation)throw apiErrors.conflict();
        const final=(await tx.query(query('SELECT actor_id FROM ai_call_events WHERE call_id=$1 AND state=$2 ORDER BY sequence DESC LIMIT 1',[id,target]))).rows[0];
        if(!final||final.actor_id!==owner)throw apiErrors.conflict();
        return reservation(call);
      }
      const task=(await tx.query(query('SELECT status,generation FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(task && (task.status!=='RUNNING'||safeInteger(task.generation)!==generation))throw apiErrors.conflict();
      // A task result must be finalized atomically with the ledger, not through
      // the generic chat transitions which cannot persist the job outcome.
      if(task && ['settle','release','unknown'].includes(action))throw apiErrors.conflict();
      await leaseCheck(tx,id,owner,generation);
      if(action==='dispatch') {
        if(status==='DISPATCHED')return {...reservation(call),maySend:false};
        if(status!=='RESERVED')throw apiErrors.conflict();
        const consentContext={userId:string(call.user_id),model:string(call.model_id),operation:string(call.operation) as 'chat'|'analysis',
          routeId:string(call.route_id),providerIds:approvedProviders(call.consent_provider_ids)};
        const validateCurrent=()=>call.admission_mode==='V2'
          ? validateDispatch(tx,consentContext)
          : (async()=>await legacyBaselineValid(tx,consentContext.routeId,string(call.mapping_id),consentContext.providerIds) &&
              await (validateLegacyDispatch?.(tx,consentContext) ?? Promise.resolve(false)))();
        const consentOk=account?.status==='ACTIVE'&&!settings.paused&&settings.enabled&&await validateCurrent();
        const routeOk=consentOk&&await routeValid(tx,string(call.model_id),string(call.operation) as 'chat'|'analysis',string(call.route_id),string(call.mapping_id),true);
        // The route lock can wait; the lease and entitlement may expire in that
        // interval even though the rows themselves remain locked.
        await leaseCheck(tx,id,owner,generation);
        const refreshed=source===null?null:await lockBenefit(tx,string(call.benefit_id),string(call.quota_day));
        const sourceOk=refreshed===null||(!booleanColumn(refreshed.revoked,'revoked')&&booleanColumn(refreshed.active,'active')&&refreshed.orderActive===true);
        if(!account||account.status!=='ACTIVE'||settings.paused||!sourceOk||!routeOk) {
          // A durable analysis must finish with its unsent reservation in this
          // same transaction; otherwise a released call leaves a RUNNING job.
          if(task) {
            const failed=await tx.query(query(`UPDATE ai_analysis_tasks SET status='FAILED',error_code='AI_DISPATCH_UNAVAILABLE',
              updated_at=clock_timestamp(),finished_at=clock_timestamp()
              WHERE call_id=$1 AND status='RUNNING' AND generation=$2 RETURNING id`,[id,generation]));
            if(failed.rows.length!==1)throw apiErrors.conflict();
          }
          const released=await complete(tx,call,'RELEASED','system','dispatch_not_available');
          await leaseCheck(tx,id,owner,generation);
          return {...released,maySend:false};
        }
        const saved=(await tx.query(query(`UPDATE ai_calls SET state='DISPATCHED',dispatched_at=clock_timestamp(),updated_at=clock_timestamp()
          WHERE id=$1 AND state='RESERVED' AND lease_owner=$2 AND lease_generation=$3 AND lease_until>clock_timestamp()
          AND EXISTS(SELECT 1 FROM accounts WHERE id=user_id AND status='ACTIVE')
          AND (benefit_id IS NULL OR EXISTS(SELECT 1 FROM ai_benefits b
            LEFT JOIN entitlements e ON e.id=b.entitlement_id LEFT JOIN admin_membership_grants g ON g.id=b.grant_id
            LEFT JOIN purchase_orders o ON o.id=b.order_id WHERE b.id=benefit_id
              AND COALESCE(e.revoked,g.revoked)=false AND COALESCE(e.starts_at,g.starts_at)<=clock_timestamp()
              AND COALESCE(e.expires_at,g.expires_at)>clock_timestamp() AND (b.order_id IS NULL OR o.status='PAID')))
          RETURNING ${CALL_COLUMNS}`,[id,owner,generation]))).rows[0];
        if(!saved)throw apiErrors.conflict();await event(tx,id,'DISPATCHED',owner);
        // Event storage may block after the state update; never commit a stale worker's decision.
        await leaseCheck(tx,id,owner,generation);
        if(source!==null) {
          const finalSource=await lockBenefit(tx,string(call.benefit_id),string(call.quota_day));
          if(booleanColumn(finalSource.revoked,'revoked')||!booleanColumn(finalSource.active,'active')||finalSource.orderActive!==true)throw apiErrors.conflict();
        }
        if(!await routeValid(tx,string(call.model_id),string(call.operation) as 'chat'|'analysis',string(call.route_id),string(call.mapping_id),true))throw apiErrors.conflict();
        if(!await validateCurrent())throw apiErrors.conflict();
        await leaseCheck(tx,id,owner,generation);
        return {...reservation(saved),maySend:true};
      }
      if(action==='output') {
        if(status!=='DISPATCHED')throw apiErrors.conflict();
        if(call.output_started_at!==null)return reservation(call);
        const saved=(await tx.query(query(`UPDATE ai_calls SET output_started_at=clock_timestamp(),updated_at=clock_timestamp()
          WHERE id=$1 AND state='DISPATCHED' AND output_started_at IS NULL RETURNING ${CALL_COLUMNS}`,[id]))).rows[0];
        if(!saved)throw apiErrors.conflict();await event(tx,id,'DISPATCHED',owner,'output_started');await leaseCheck(tx,id,owner,generation);return reservation(saved);
      }
      if(action==='unknown') {
        if(status==='UNKNOWN')return reservation(call);
        if(status!=='DISPATCHED')throw apiErrors.conflict();
        const saved=(await tx.query(query(`UPDATE ai_calls SET state='UNKNOWN',updated_at=clock_timestamp() WHERE id=$1 AND state='DISPATCHED' RETURNING ${CALL_COLUMNS}`,[id]))).rows[0];
        if(!saved)throw apiErrors.conflict();await event(tx,id,'UNKNOWN',owner);await leaseCheck(tx,id,owner,generation);return reservation(saved);
      }
      const terminal=action==='settle'?'SETTLED':'RELEASED';
      if(action==='settle' && (status!=='DISPATCHED'||call.output_started_at===null))throw apiErrors.conflict();
      if(action==='release' && !(status==='RESERVED'||(status==='DISPATCHED'&&call.output_started_at===null)))throw apiErrors.conflict();
      const completed=await complete(tx,call,terminal,owner);
      await leaseCheck(tx,id,owner,generation);
      return completed;
    });
  }
  async function lease(id:string,owner:string,ms:number,generation?:number):Promise<AiLease> {
    validateLease(id,owner,generation,ms);
    return driver.withTransaction(async tx=>{
      await locked(tx,id);
      // A durable task must be claimed together with its generation. A plain
      // chat lease must never bypass that task's ownership and recovery guard.
      const task=(await tx.query(query('SELECT id,status,generation FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(task && (generation===undefined || task.status!=='RUNNING' || safeInteger(task.generation)!==generation))throw apiErrors.conflict();
      const isRenew=generation!==undefined;
      const predicate=isRenew?"state IN ('RESERVED','DISPATCHED') AND lease_owner=$2 AND lease_generation=$4 AND lease_until>clock_timestamp()":"state='RESERVED' AND (lease_until IS NULL OR lease_until<=clock_timestamp())";
      const updated=(await tx.query(query(`UPDATE ai_calls SET lease_owner=$2,lease_until=clock_timestamp()+($3::integer*interval '1 millisecond'),
        lease_generation=lease_generation+${isRenew?'0':'1'},updated_at=clock_timestamp() WHERE id=$1 AND ${predicate}
        RETURNING id,lease_owner,lease_generation,${isoSql('lease_until')} AS expires`,isRenew?[id,owner,ms,generation!]:[id,owner,ms]))).rows[0];
      if(!updated)throw apiErrors.conflict();
      return {callId:string(updated.id),owner:string(updated.lease_owner),generation:safeInteger(updated.lease_generation,1),expiresAt:string(updated.expires)};
    });
  }
  async function claimAnalysis(id:string,jobId:string,owner:string,ms:number):Promise<AiLease> {
    validateLease(id,owner,undefined,ms);
    if(!nonempty(jobId))throw apiErrors.invalidInput();
    return driver.withTransaction(async tx=>{
      const {call}=await locked(tx,id);
      // The per-day counter lock is not shared across quota days. Serialize
      // claims globally before locking a task, so concurrent instances cannot
      // both consume the final execution slot across midnight.
      await tx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x4152554e]));
      const task=(await tx.query(query('SELECT id,status,generation FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(!task||task.id!==jobId||!['QUEUED','RUNNING'].includes(string(task.status))||
          safeInteger(task.generation)!==safeInteger(call.lease_generation))throw apiErrors.conflict();
      if(task.status==='QUEUED') {
        // UNKNOWN may still own a paused sender even after accounting is
        // settled. Reclaiming this same unsent RUNNING task uses its old slot.
        const slots=(await tx.query(query("SELECT count(*)::int AS occupied FROM ai_analysis_tasks WHERE status IN ('RUNNING','UNKNOWN')"))).rows[0];
        if(!slots)throw unavailable();
        if(safeInteger(slots.occupied)>=2)throw apiErrors.aiThrottled();
      }
      const updated=(await tx.query(query(`UPDATE ai_calls SET lease_owner=$2,lease_until=clock_timestamp()+($3::integer*interval '1 millisecond'),
        lease_generation=lease_generation+1,updated_at=clock_timestamp()
        WHERE id=$1 AND state='RESERVED' AND (lease_until IS NULL OR lease_until<=clock_timestamp())
        AND lease_generation<9007199254740991 RETURNING id,lease_owner,lease_generation,${isoSql('lease_until')} AS expires`,[id,owner,ms]))).rows[0];
      if(!updated)throw apiErrors.conflict();
      const newGeneration=safeInteger(updated.lease_generation,1);
      const changed=await tx.query(query(`UPDATE ai_analysis_tasks SET status='RUNNING',generation=$2,
        started_at=COALESCE(started_at,clock_timestamp()),updated_at=clock_timestamp()
        WHERE id=$1 AND generation=$3 RETURNING id`,[jobId,newGeneration,safeInteger(task.generation)]));
      if(changed.rows.length!==1)throw apiErrors.conflict();
      return {callId:string(updated.id),owner:string(updated.lease_owner),generation:newGeneration,expiresAt:string(updated.expires)};
    });
  }
  async function settleAnalysis(id:string,jobId:string,owner:string,generation:number,output:string):Promise<AiReservation> {
    validateLease(id,owner,generation);
    if(!nonempty(jobId)||typeof output!=='string'||output.length===0||output.length>32000)throw apiErrors.invalidInput();
    return driver.withTransaction(async tx=>{
      const {call}=await locked(tx,id);
      const task=(await tx.query(query('SELECT id,status,generation,output FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(!task||task.id!==jobId||safeInteger(task.generation)!==generation||call.lease_owner!==owner||
          safeInteger(call.lease_generation,1)!==generation)throw apiErrors.conflict();
      if(call.state==='SETTLED'&&task.status==='SUCCEEDED'&&task.output===output)return reservation(call);
      if(call.state!=='DISPATCHED'||call.output_started_at===null||task.status!=='RUNNING')throw apiErrors.conflict();
      await leaseCheck(tx,id,owner,generation);
      const changed=await tx.query(query(`UPDATE ai_analysis_tasks SET status='SUCCEEDED',output=$2,error_code=NULL,
        updated_at=clock_timestamp(),finished_at=clock_timestamp() WHERE id=$1 AND status='RUNNING' AND generation=$3 RETURNING id`,[jobId,output,generation]));
      if(changed.rows.length!==1)throw apiErrors.conflict();
      const result=await complete(tx,call,'SETTLED',owner);
      await leaseCheck(tx,id,owner,generation);
      return result;
    });
  }
  async function analysisOutcome(id:string,jobId:string,owner:string,generation:number,outcome:
    {kind:'failed';errorCode:AiAnalysisFailureCode}|{kind:'unknown'}):Promise<AiReservation> {
    validateLease(id,owner,generation);
    if(!nonempty(jobId)||!outcome||!['failed','unknown'].includes(outcome.kind)||
      (outcome.kind==='failed'&&!['AI_UNAVAILABLE','AI_PROVIDER_ERROR','AI_TIMEOUT','AI_INTERRUPTED','AI_INVALID_RESPONSE'].includes(outcome.errorCode)))
      throw apiErrors.invalidInput();
    return driver.withTransaction(async tx=>{
      // The established ledger locks precede the durable task lock in every path.
      const {call}=await locked(tx,id);
      const task=(await tx.query(query('SELECT id,status,generation,error_code FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(!task||task.id!==jobId||safeInteger(task.generation)!==generation||call.lease_owner!==owner||
        safeInteger(call.lease_generation,1)!==generation)throw apiErrors.conflict();
      const target=outcome.kind==='failed'?'RELEASED':'UNKNOWN';
      const reason=outcome.kind==='failed'?'analysis_failed_no_output':'analysis_outcome_unknown';
      if(call.state===target) {
        const final=(await tx.query(query('SELECT actor_id,reason FROM ai_call_events WHERE call_id=$1 AND state=$2 ORDER BY sequence DESC LIMIT 1',[id,target]))).rows[0];
        if(final?.actor_id!==owner||final.reason!==reason||
          (outcome.kind==='failed'&&(task.status!=='FAILED'||task.error_code!==outcome.errorCode))||
          (outcome.kind==='unknown'&&(task.status!=='UNKNOWN'||task.error_code!=='AI_OUTCOME_UNKNOWN')))throw apiErrors.conflict();
        return reservation(call);
      }
      await leaseCheck(tx,id,owner,generation);
      if(task.status!=='RUNNING'||(outcome.kind==='failed'
        ? !(call.state==='RESERVED'||(call.state==='DISPATCHED'&&call.output_started_at===null))
        : call.state!=='DISPATCHED'))throw apiErrors.conflict();
      const updated=await tx.query(query(`UPDATE ai_analysis_tasks SET status=$2,error_code=$3,
        updated_at=clock_timestamp(),finished_at=clock_timestamp()
        WHERE id=$1 AND status='RUNNING' AND generation=$4 RETURNING id`,
        [jobId,outcome.kind==='failed'?'FAILED':'UNKNOWN',outcome.kind==='failed'?outcome.errorCode:'AI_OUTCOME_UNKNOWN',generation]));
      if(updated.rows.length!==1)throw apiErrors.conflict();
      if(outcome.kind==='failed') {
        // This is internal-only: the executor must prove no output and that no
        // outstanding send capability can later be exercised before using it.
        const result=await complete(tx,call,'RELEASED',owner,reason);
        await leaseCheck(tx,id,owner,generation);
        return result;
      }
      const saved=(await tx.query(query(`UPDATE ai_calls SET state='UNKNOWN',updated_at=clock_timestamp()
        WHERE id=$1 AND state='DISPATCHED' RETURNING ${CALL_COLUMNS}`,[id]))).rows[0];
      if(!saved)throw apiErrors.conflict();
      await event(tx,id,'UNKNOWN',owner,reason);
      await leaseCheck(tx,id,owner,generation);
      return reservation(saved);
    });
  }
  async function cancelUnsent(id:string,userId:string):Promise<AiReservation> {
    if(!nonempty(id)||!nonempty(userId))throw apiErrors.invalidInput();
    return driver.withTransaction(async tx=>{
      const {call}=await locked(tx,id);
      if(call.user_id!==userId)throw apiErrors.notFound();
      if(call.state==='RELEASED'&&call.dispatched_at===null)return reservation(call);
      if(call.state!=='RESERVED')throw apiErrors.conflict();
      const task=(await tx.query(query('SELECT id,status FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
      if(task) {
        if(!['QUEUED','RUNNING'].includes(string(task.status)))throw apiErrors.conflict();
        const changed=await tx.query(query(`UPDATE ai_analysis_tasks SET status='CANCELLED',generation=generation+1,
          error_code=NULL,updated_at=clock_timestamp(),finished_at=clock_timestamp()
          WHERE id=$1 AND generation<9007199254740991 RETURNING id`,[string(task.id)]));
        if(changed.rows.length!==1)throw apiErrors.conflict();
      }
      return complete(tx,call,'RELEASED',userId,'cancelled',true);
    });
  }
  async function recoverExpiredInTransaction(tx:PgDriver,id:string):Promise<AiReservation> {
    if(!nonempty(id))throw apiErrors.invalidInput();
    const {call}=await locked(tx,id);
    if(call.state==='RELEASED'||call.state==='SETTLED'||call.state==='UNKNOWN')return reservation(call);
    const expired=(await tx.query(query(`SELECT 1 FROM ai_calls WHERE id=$1 AND
      ((lease_until IS NOT NULL AND lease_until<=clock_timestamp()) OR
       (state='RESERVED' AND lease_until IS NULL AND lease_generation=0 AND dispatched_at IS NULL AND
        created_at<=clock_timestamp()-($2::integer*interval '1 millisecond')))`,[id,unclaimedReservationTtlMs]))).rows.length===1;
    if(!expired)throw apiErrors.conflict();
    // The call is already locked in the shared switch -> counter -> account ->
    // source -> call order. Only now may recovery lock a linked task.
    const task=(await tx.query(query('SELECT id,status,generation FROM ai_analysis_tasks WHERE call_id=$1 FOR UPDATE',[id]))).rows[0];
    if(task) {
      // A corrupt QUEUED + DISPATCHED combination must not create an UNKNOWN
      // execution slot outside the global claim lock. Generation disagreement
      // also means the task cannot safely be attributed to this lease.
      if(!['QUEUED','RUNNING'].includes(string(task.status))||
        (call.state==='DISPATCHED'&&task.status!=='RUNNING')||
        safeInteger(task.generation)!==safeInteger(call.lease_generation))throw apiErrors.conflict();
      const changed=await tx.query(query(`UPDATE ai_analysis_tasks SET status=$2,generation=generation+1,
        error_code=$3,updated_at=clock_timestamp(),finished_at=clock_timestamp()
        WHERE id=$1 AND generation<9007199254740991 RETURNING id`,
        [string(task.id),call.state==='RESERVED'?'FAILED':'UNKNOWN',call.state==='RESERVED'?'AI_RESERVATION_EXPIRED':'AI_OUTCOME_UNKNOWN']));
      if(changed.rows.length!==1)throw apiErrors.conflict();
    }
    if(call.state==='RESERVED')return complete(tx,call,'RELEASED','system','expired_unsent',true);
    if(call.state!=='DISPATCHED')throw apiErrors.conflict();
    const saved=(await tx.query(query(`UPDATE ai_calls SET state='UNKNOWN',lease_generation=lease_generation+1,lease_owner=NULL,lease_until=NULL,updated_at=clock_timestamp()
      WHERE id=$1 AND state='DISPATCHED' RETURNING ${CALL_COLUMNS}`,[id]))).rows[0];
    if(!saved)throw apiErrors.conflict();await event(tx,id,'UNKNOWN','system','expired_after_dispatch');return reservation(saved);
  }
  async function resolveUnknown(input:Parameters<AiUsageLedger['resolveUnknown']>[0]):Promise<AiReservation> {
    if(!input||!nonempty(input.id)||!nonempty(input.actorId)||!nonempty(input.requestId)||!validKey(input.key)||!nonempty(input.reason,500)||input.reason.length<3||!['SETTLED','RELEASED'].includes(input.decision))throw apiErrors.invalidInput();
    const hash=createHmac('sha256',secret).update('horosa-ai-resolution-v1\0').update(JSON.stringify([input.actorId,input.id,input.reason,input.decision])).digest('hex');
    return driver.withTransaction(async tx=>{
      const {call,all}=await locked(tx,input.id,[input.actorId]),actor=all.get(input.actorId);
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw forbidden();
      // A paused prior dispatcher can still resume a committed send right. Until
      // an enforceable outbound fence exists, release could make that send free.
      if(input.decision==='RELEASED')throw apiErrors.conflict();
      const inserted=await tx.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
        VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,[input.actorId,input.key,hash]));
      if(!inserted.rows.length) {
        const prior=(await tx.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[input.actorId,input.key]))).rows[0];
        if(!prior||prior.request_hash!==hash||prior.response_json===null)throw apiErrors.conflict();
        return readJson(prior.response_json) as AiReservation;
      }
      if(call.state!=='UNKNOWN')throw apiErrors.conflict();
      const result=await complete(tx,call,input.decision,input.actorId,input.reason,true);
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_CALL_UNKNOWN_RESOLVED',$3,$4,$5,$6::jsonb,$7::jsonb)`,[randomUUID(),input.actorId,input.id,input.reason,input.requestId,JSON.stringify({state:'UNKNOWN'}),JSON.stringify({state:input.decision})]));
      await tx.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',[input.actorId,input.key,JSON.stringify(result)]));
      return result;
    });
  }
  return {reserve:input=>retryQuotaDayTransaction(driver,async tx=>{const result=await reserveInTransaction(tx,input);await ensureCurrentQuotaDay(tx,result);return result;}),reserveInTransaction,
    reserveLegacy:input=>retryQuotaDayTransaction(driver,async tx=>{const result=await reserveLegacyInTransaction(tx,input);await ensureCurrentQuotaDay(tx,result);return result;}),reserveLegacyInTransaction,
    claim:(id,owner,ms)=>lease(id,owner,ms),claimAnalysis,renew:(id,owner,generation,ms)=>lease(id,owner,ms,generation),
    dispatch:(id,owner,generation)=>operation(id,owner,generation,'dispatch') as Promise<AiDispatchResult>,
    markOutputStarted:(id,owner,generation)=>operation(id,owner,generation,'output'),
    settle:(id,owner,generation)=>operation(id,owner,generation,'settle'),settleAnalysis,
    failAnalysis:(id,jobId,owner,generation,errorCode)=>analysisOutcome(id,jobId,owner,generation,{kind:'failed',errorCode}),
    markAnalysisUnknown:(id,jobId,owner,generation)=>analysisOutcome(id,jobId,owner,generation,{kind:'unknown'}),
    release:(id,owner,generation)=>operation(id,owner,generation,'release'),
    markUnknown:(id,owner,generation)=>operation(id,owner,generation,'unknown'),cancelUnsent,
    recoverExpired:id=>driver.withTransaction(tx=>recoverExpiredInTransaction(tx,id)),recoverExpiredInTransaction,resolveUnknown};
}
