import { ApiError, apiErrors } from '../errors.js';
import { booleanColumn, numberColumn, query, textColumn, textColumnOrNull, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { validateProductRule } from './commerce.js';

const unavailable=()=>new ApiError(503,'AI_MODEL_CATALOG_UNAVAILABLE','模型目录暂不可用');
const text=(value:unknown)=>textColumn(value,'model text');
const integer=(value:unknown)=>{const result=numberColumn(value,'model integer');if(!Number.isSafeInteger(result)||result<0)throw unavailable();return result;};
const parse=(value:unknown):unknown=>{try{return typeof value==='string'?JSON.parse(value):value;}catch{throw unavailable();}};
const safe=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=255&&value.trim()===value&&!/[\x00-\x1f\x7f]/.test(value);

export function createAiUserModels(options:{driver:PgTransactionalDriver}) {
  return { async list(owner:string,input:Record<string,unknown>) {
    if(!safe(owner)||!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!['after','limit'].includes(key)))throw apiErrors.invalidInput();
    const after=input.after===undefined?'':input.after;
    if(typeof after!=='string'||after.length>255||(after!==''&&!safe(after)))throw apiErrors.invalidInput();
    const limit=input.limit===undefined?50:typeof input.limit==='string'&&/^\d+$/.test(input.limit)?Number(input.limit):input.limit;
    if(typeof limit!=='number'||!Number.isSafeInteger(limit)||limit<1||limit>100)throw apiErrors.invalidInput();
    try {
      return await options.driver.withTransaction(async tx=>{
        await tx.query(query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'));
        const settings=(await tx.query(query(`SELECT s.enabled,s.paused,s.free_model_ids,s.free_daily_limit,s.default_model_id,a.status,
          (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day
          FROM ai_commerce_state s JOIN accounts a ON a.id=$1 WHERE s.singleton=true`,[owner]))).rows[0];
        if(!settings||settings.status!=='ACTIVE'||!booleanColumn(settings.enabled,'enabled'))throw unavailable();
        const paused=booleanColumn(settings.paused,'paused');
        const allowed=parse(settings.free_model_ids);
        if(!Array.isArray(allowed)||allowed.some(x=>!safe(x))||new Set(allowed).size!==allowed.length)throw unavailable();
        const freeLimit=integer(settings.free_daily_limit),day=text(settings.day);
        const usedRow=(await tx.query(query('SELECT request_count FROM ai_chat_daily_usage WHERE quota_day=$1::date AND owner_id=$2',[day,owner]))).rows[0];
        const freeUsed=usedRow?integer(usedRow.request_count):0;
        const rows=(await tx.query(query(`SELECT b.id,COALESCE(os.product_type,gs.product_type) AS type,COALESCE(os.rule_json,gs.rule_json) AS rule,
          bucket.daily_units,bucket.reserved_units,bucket.settled_units
          FROM ai_benefits b LEFT JOIN ai_order_snapshots os ON os.order_id=b.order_id
          LEFT JOIN ai_grant_snapshots gs ON gs.grant_id=b.grant_id
          LEFT JOIN entitlements e ON e.id=b.entitlement_id LEFT JOIN admin_membership_grants g ON g.id=b.grant_id
          LEFT JOIN purchase_orders o ON o.id=b.order_id
          LEFT JOIN ai_benefit_daily_buckets bucket ON bucket.benefit_id=b.id AND bucket.quota_day=$2::date
          WHERE b.user_id=$1 AND COALESCE(e.revoked,g.revoked)=false AND COALESCE(e.starts_at,g.starts_at)<=clock_timestamp()
            AND COALESCE(e.expires_at,g.expires_at)>clock_timestamp() AND (b.order_id IS NULL OR o.status='PAID') ORDER BY b.id`,[owner,day]))).rows;
        const benefits=rows.map(row=>{
          const rule=validateProductRule(row.type,parse(row.rule));if(!rule)throw unavailable();
          const reserved=row.daily_units==null?0:integer(row.reserved_units),settled=row.daily_units==null?0:integer(row.settled_units);
          if(row.daily_units!=null&&integer(row.daily_units)!==rule.dailyUnits||reserved+settled>rule.dailyUnits)throw unavailable();
          return {id:text(row.id),rule,remaining:rule.dailyUnits-reserved-settled};
        });
        const models=new Set<string>(allowed as string[]);
        for(const benefit of benefits)for(const id of Object.keys(benefit.rule.modelUnits))models.add(id);
        if(models.size>10000)throw unavailable();
        // Page the authorized IDs, including entitlements whose model or route
        // is no longer available. Availability controls new use, not ownership.
        const found=(await tx.query(query(`SELECT authorized.model_id,v.display_name,v.description,v.supports_chat,v.supports_analysis,v.max_output_tokens,
          COALESCE(v.enabled,false) AND EXISTS (
            SELECT 1 FROM ai_route_mappings m JOIN admin_ai_provider_connections c ON c.id=m.connection_id
            JOIN admin_ai_providers p ON p.id=c.provider_id
            JOIN LATERAL (SELECT s.models,s.fetched_at,s.expires_at FROM admin_ai_provider_snapshots s
              WHERE s.connection_id=c.id ORDER BY s.fetched_at DESC,s.id DESC LIMIT 1) s ON true
            WHERE m.route_id=r.id AND m.enabled AND p.deleted_at IS NULL AND s.fetched_at<=clock_timestamp()
              AND s.expires_at>clock_timestamp() AND s.models @> jsonb_build_array(m.upstream_model_id)) AS available
          FROM jsonb_array_elements_text($2::jsonb) AS authorized(model_id)
          LEFT JOIN ai_model_heads h ON h.model_id=authorized.model_id
          LEFT JOIN ai_route_versions r ON r.id=h.route_id AND r.model_id=authorized.model_id
          LEFT JOIN ai_platform_model_versions v ON v.model_id=r.model_id AND v.version=r.model_version
          WHERE authorized.model_id>$1
          ORDER BY authorized.model_id LIMIT $3`,[after,JSON.stringify([...models]),limit+1]))).rows;
        const page=found.slice(0,limit);
        const items=page.map(row=>{
          const id=text(row.model_id);
          return {id,displayName:row.display_name==null?id:text(row.display_name),description:textColumnOrNull(row.description,'description'),
            available:!paused&&booleanColumn(row.available,'available'),
            supportsChat:row.supports_chat==null?null:booleanColumn(row.supports_chat,'chat'),
            supportsAnalysis:row.supports_analysis==null?null:booleanColumn(row.supports_analysis,'analysis'),
            maxOutputTokens:row.max_output_tokens==null?null:integer(row.max_output_tokens),
            isDefault:settings.default_model_id===id,freeAllowed:(allowed as string[]).includes(id),freeDailyLimit:freeLimit,freeUsed,
            freeRemaining:Math.max(0,freeLimit-freeUsed),benefits:benefits.filter(b=>Object.hasOwn(b.rule.modelUnits,id))
              .map(b=>({benefitId:b.id,unitsRequired:b.rule.modelUnits[id]!,remainingUnits:b.remaining}))};
        });
        return {items,nextCursor:found.length>limit?text(page.at(-1)!.model_id):null};
      });
    } catch(error) {if(error instanceof ApiError)throw error;throw unavailable();}
  } };
}
