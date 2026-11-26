import type { PgDriver } from '../repos/pg/driver.js';
import { booleanColumn, query } from '../repos/pg/driver.js';
import type { createProviderCrypto } from './providerCrypto.js';
import type { LegacyGatewayPreview } from './gatewayActivation.js';

export type CapabilityInput={modelId:string;upstreamModelId:string;supportsChat:boolean;supportsAnalysis:boolean;evidence:string};
export type CapabilityStatus={modelId:string;status:'MISSING'|'UNVERIFIED'|'SUPPORTED'|'UNSUPPORTED';
  supportsChat?:boolean;supportsAnalysis?:boolean;evidence?:string;actorId?:string};
export type SignedCapability={id:string;auditId:string;requestId:string;version:number;previewDigest:string;connectionId:string;snapshotId:string;
  reason:string;model:CapabilityInput};

/** The HMAC makes an INSERT by a database client insufficient to invent evidence. */
export function createCapabilityAuthority(crypto:ReturnType<typeof createProviderCrypto>) {
  async function inspect(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string,version:number) {
    const rows=(await tx.query(query(`SELECT c.*,a.action AS audit_action,a.actor_id AS audit_actor,a.reason AS audit_reason,
      a.request_id AS audit_request,a.after_json AS audit_after FROM ai_legacy_capability_attestations c
      JOIN admin_audit_events a ON a.id=c.audit_id WHERE c.preview_digest=$1
      ORDER BY c.created_at DESC,c.id DESC FOR SHARE OF c,a`,[digest]))).rows;
    const latest=new Map<string,Record<string,unknown>>();
    for(const row of rows)if(!latest.has(String(row.model_id)))latest.set(String(row.model_id),row);
    const authors=[...new Set([...latest.values()].map(row=>String(row.actor_id)))].sort();
    const active=new Set<string>();
    for(const id of authors) {
      const author=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR SHARE',[id]))).rows[0];
      if(author?.role==='ADMIN'&&author.status==='ACTIVE')active.add(id);
    }
    const capabilities:CapabilityStatus[]=legacy.models.map(item=>{
      const row=latest.get(item.modelId);
      if(!row)return {modelId:item.modelId,status:'MISSING'};
      try {
        const supportsChat=booleanColumn(row.supports_chat,'supports_chat'),supportsAnalysis=booleanColumn(row.supports_analysis,'supports_analysis');
        const model:CapabilityInput={modelId:String(row.model_id),upstreamModelId:String(row.upstream_model_id),supportsChat,supportsAnalysis,evidence:String(row.evidence)};
        const signed:SignedCapability={id:String(row.id),auditId:String(row.audit_id),requestId:String(row.request_id),version:Number(row.state_version),
          previewDigest:String(row.preview_digest),connectionId:String(row.connection_id),snapshotId:String(row.snapshot_id),reason:String(row.reason),model};
        const after=typeof row.audit_after==='string'?JSON.parse(row.audit_after):row.audit_after;
        const matching=after&&typeof after==='object'&&!Array.isArray(after)&&after.previewDigest===digest&&after.version===version&&
          after.connectionId===legacy.connectionId&&after.snapshotId===legacy.snapshotId&&Array.isArray(after.models)&&
          after.models.some((candidate:unknown)=>{
            if(!candidate||typeof candidate!=='object'||Array.isArray(candidate))return false;
            const value=candidate as Record<string,unknown>;
            return Object.keys(value).length===5&&value.modelId===model.modelId&&value.upstreamModelId===model.upstreamModelId&&
              value.supportsChat===model.supportsChat&&value.supportsAnalysis===model.supportsAnalysis&&value.evidence===model.evidence;
          });
        if(!active.has(String(row.actor_id))||row.audit_action!=='AI_LEGACY_CAPABILITY_CONFIRMED'||row.audit_actor!==row.actor_id||
          row.audit_reason!==row.reason||row.audit_request!==row.request_id||!matching||signed.version!==version||signed.previewDigest!==digest||
          signed.connectionId!==legacy.connectionId||signed.snapshotId!==legacy.snapshotId||model.upstreamModelId!==item.upstreamModelId||
          model.evidence.length<5||model.evidence.length>1000||
          !crypto.verifyCommand(String(row.actor_id),'AI_LEGACY_CAPABILITY_ATTESTED',signed,{keyId:String(row.signed_key_id),digest:String(row.signature)}))
          return {modelId:item.modelId,status:'UNVERIFIED'};
        return {modelId:item.modelId,status:supportsChat&&supportsAnalysis?'SUPPORTED':'UNSUPPORTED',supportsChat,supportsAnalysis,
          evidence:model.evidence,actorId:String(row.actor_id)};
      } catch {return {modelId:item.modelId,status:'UNVERIFIED'};}
    });
    const time=(await tx.query(query('SELECT clock_timestamp() AS now'))).rows[0];
    const now=new Date(String(time?.now)).toISOString();
    const proof=capabilities.every(item=>item.status==='SUPPORTED'||item.status==='UNSUPPORTED')?{
      previewDigest:digest,connectionId:legacy.connectionId,snapshotId:legacy.snapshotId,observedAt:now,validUntil:legacy.expiresAt,
      models:legacy.models.map(model=>{const item=capabilities.find(value=>value.modelId===model.modelId)!;
        return {modelId:model.modelId,upstreamModelId:model.upstreamModelId,supportsChat:item.supportsChat!,supportsAnalysis:item.supportsAnalysis!};})}:null;
    return {capabilities,proof};
  }
  return {inspect};
}
