import { apiErrors } from '../errors.js';
import { numberColumn, query, textColumn, type PgDriver, type PgParam, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { createAiUsageLedger } from './usageLedger.js';

type Filter = Record<string, unknown>;
const states = new Set(['RESERVED','DISPATCHED','SETTLED','RELEASED','UNKNOWN']);
const text = (value:unknown) => textColumn(value, 'usage text');
const nullable = (value:unknown) => value == null ? null : text(value);
const integer = (value:unknown) => {
  if (value == null) return null;
  const result=numberColumn(value,'usage integer');
  if (!Number.isSafeInteger(result) || result<0) throw apiErrors.aiUnavailable();
  return result;
};
const validText=(value:unknown):value is string=>typeof value==='string' && value.length>0 && value.length<=255 && value.trim()===value && !/[\x00-\x1f\x7f]/.test(value);
const instant=(value:unknown):value is string=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value))return false;
  const date=new Date(value);
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,19)===value.slice(0,19);
};
// All accepted UTC instants have the same whole-second prefix; normalize their
// fractional part to PostgreSQL's six-digit precision before comparing them.
const instantKey=(value:string)=>`${value.slice(0,19)}.${value.slice(19,-1).replace(/^\./,'').padEnd(6,'0')}`;
const format="to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')";

function cursor(value:unknown):[string,string]|null {
  if (value===undefined || value===null || value==='') return null;
  if(typeof value!=='string'||value.length>1024||!/^[A-Za-z0-9_-]+$/.test(value))throw apiErrors.invalidInput();
  try {
    const decoded=JSON.parse(Buffer.from(value,'base64url').toString('utf8')) as unknown;
    if(!Array.isArray(decoded)||decoded.length!==2||!instant(decoded[0])||!validText(decoded[1]))throw apiErrors.invalidInput();
    return [decoded[0],decoded[1]];
  } catch {throw apiErrors.invalidInput();}
}
function filters(value:Filter,owner:string|null) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw apiErrors.invalidInput();
  const allowed=owner===null?['after','limit','userId','modelId','providerId','state','from','to']:['after','limit'];
  if(Object.keys(value).some(key=>!allowed.includes(key)))throw apiErrors.invalidInput();
  const rawLimit=value.limit===undefined?50:typeof value.limit==='string' && /^\d+$/.test(value.limit)?Number(value.limit):value.limit;
  if(typeof rawLimit!=='number'||!Number.isSafeInteger(rawLimit)||rawLimit<1||rawLimit>100)throw apiErrors.invalidInput();
  if(owner!==null&&!validText(owner))throw apiErrors.invalidInput();
  for(const key of ['userId','modelId','providerId']) if(value[key]!==undefined&&!validText(value[key]))throw apiErrors.invalidInput();
  if(value.state!==undefined&&(typeof value.state!=='string'||!states.has(value.state)))throw apiErrors.invalidInput();
  for(const key of ['from','to']) if(value[key]!==undefined&&!instant(value[key]))throw apiErrors.invalidInput();
  if(typeof value.from==='string' && typeof value.to==='string' && instantKey(value.from)>=instantKey(value.to))throw apiErrors.invalidInput();
  const params:PgParam[]=[],clauses:string[]=[];
  const add=(sql:string,param:PgParam)=>{params.push(param);clauses.push(sql.replace('?',`$${params.length}`));};
  if(owner!==null)add('c.user_id=?',owner);
  for(const [key,col] of [['userId','c.user_id'],['modelId','c.model_id'],['providerId','p.id'],['state','c.state']] as const)
    if(typeof value[key]==='string')add(`${col}=?`,value[key] as string);
  if(typeof value.from==='string')add('c.created_at>=?::timestamptz',value.from);
  if(typeof value.to==='string')add('c.created_at<?::timestamptz',value.to);
  return {limit:rawLimit,after:cursor(value.after),params,where:clauses.length?`WHERE ${clauses.join(' AND ')}`:''};
}
const joins=`FROM ai_calls c LEFT JOIN ai_route_mappings m ON m.id=c.mapping_id AND m.route_id=c.route_id
 LEFT JOIN admin_ai_provider_connections pc ON pc.id=m.connection_id LEFT JOIN admin_ai_providers p ON p.id=pc.provider_id
 LEFT JOIN ai_channel_price_versions price ON price.id=c.price_version_id AND price.mapping_id=c.mapping_id`;
const columns=`c.id,c.user_id,c.operation,c.model_id,c.route_id,c.mapping_id,c.benefit_id,c.quota_day::text,c.units,c.state,
 ${format} AS created_at,c.input_tokens,c.output_tokens,c.cached_input_tokens,c.usage_source,c.estimated_cost::text,c.cost_currency,
 c.error_category,p.id AS provider_id,p.name AS provider_name,c.price_version_id,price.source AS price_source`;

function item(row:Record<string,unknown>,admin:boolean) {
  const result={id:text(row.id),operation:text(row.operation),modelId:text(row.model_id),routeId:text(row.route_id),
    providerId:nullable(row.provider_id),providerName:nullable(row.provider_name),benefitId:nullable(row.benefit_id),
    quotaDay:text(row.quota_day),units:integer(row.units),state:text(row.state),createdAt:text(row.created_at),
    inputTokens:integer(row.input_tokens),outputTokens:integer(row.output_tokens),cachedInputTokens:integer(row.cached_input_tokens),
    usageSource:nullable(row.usage_source),estimatedCost:nullable(row.estimated_cost),currency:nullable(row.cost_currency),errorCategory:nullable(row.error_category)};
  if(!admin)return result;
  const priceVersionId=nullable(row.price_version_id),priceSource=nullable(row.price_source);
  if((priceVersionId===null)!==(priceSource===null) ||
    (priceSource!==null&&(priceSource.trim()!==priceSource||[...priceSource].length<1||[...priceSource].length>500||/[\x00-\x1f\x7f]/.test(priceSource))))throw apiErrors.aiUnavailable();
  return {...result,userId:text(row.user_id),mappingId:nullable(row.mapping_id),priceVersionId,priceSource};
}

export function createAiUsageViews(options:{driver:PgTransactionalDriver}) {
  const list=async(tx:PgDriver,filter:Filter,owner:string|null)=>{
    const parsed=filters(filter,owner),params=[...parsed.params],where=parsed.where;
    let pageWhere=where;
    if(parsed.after){params.push(parsed.after[0],parsed.after[1]);pageWhere+=`${where?' AND':'WHERE'} (c.created_at,c.id)<($${params.length-1}::timestamptz,$${params.length})`;}
    params.push(parsed.limit+1);
    const rows=(await tx.query(query(`SELECT ${columns} ${joins} ${pageWhere} ORDER BY c.created_at DESC,c.id DESC LIMIT $${params.length}`,params))).rows;
    const page=rows.slice(0,parsed.limit),last=page.at(-1);
    const nextCursor=rows.length>parsed.limit&&last?Buffer.from(JSON.stringify([text(last.created_at),text(last.id)])).toString('base64url'):null;
    return {items:page.map(row=>item(row,owner===null)),nextCursor,parsed};
  };
  return {
    async user(owner:string,filter:Filter) {
      const {items,nextCursor}=await list(options.driver,filter,owner);return {items,nextCursor};
    },
    async admin(filter:Filter) {
      // A read-only repeatable snapshot keeps rows and aggregate totals aligned.
      return options.driver.withTransaction(async tx=>{
        await tx.query(query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'));
        const {items,nextCursor,parsed}=await list(tx,filter,null);
        const unknown=(await tx.query(query(`SELECT count(*)::text AS count ${joins} ${parsed.where}${parsed.where?' AND':' WHERE'} c.estimated_cost IS NULL`,parsed.params))).rows[0];
        const totals=(await tx.query(query(`SELECT c.cost_currency AS currency,sum(c.estimated_cost)::text AS total,count(*)::text AS calls
          ${joins} ${parsed.where}${parsed.where?' AND':' WHERE'} c.estimated_cost IS NOT NULL
          GROUP BY c.cost_currency ORDER BY c.cost_currency`,parsed.params))).rows;
        return {items,nextCursor,summary:{unknownCalls:integer(unknown?.count),currencies:totals.map(row=>({currency:text(row.currency),estimatedCost:text(row.total),calls:integer(row.calls)}))}};
      });
    },
  };
}

export function createAiUsageAdmin(options:{driver:PgTransactionalDriver;secret:string}) {
  // The console receives a resolution-only facade. These callbacks can never
  // create a reservation or prove an outbound route from administrative input.
  const ledger=createAiUsageLedger({driver:options.driver,secret:options.secret,unclaimedReservationTtlMs:60_000,
    resolveRoute:async()=>{throw apiErrors.aiUnavailable();},validateDispatch:async()=>false});
  return { resolve:async (id:string,body:unknown,ctx:{userId:string;requestId:string;idempotencyKey:string}) => {
    if(!body||typeof body!=='object'||Array.isArray(body))throw apiErrors.invalidInput();
    const value=body as Record<string,unknown>;
    if(Object.keys(value).some(key=>!['decision','reason'].includes(key)) ||
      (value.decision!=='SETTLED'&&value.decision!=='RELEASED') || typeof value.reason!=='string')throw apiErrors.invalidInput();
    return ledger.resolveUnknown({id,actorId:ctx.userId,requestId:ctx.requestId,key:ctx.idempotencyKey,
      decision:value.decision,reason:value.reason});
  } };
}
