import { createHash, randomUUID } from 'node:crypto';
import { validServerModel } from '../ai/modelCatalog.js';
import { query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { ConsoleError, objectBody } from './http.js';
import type { CommandContext } from './business.js';
import { commerceEnabled } from '../ai/commerce.js';

const invalid=():never=>{throw new ConsoleError(400,'INVALID_INPUT','模型策略参数无效');};
const conflict=():never=>{throw new ConsoleError(409,'CONFLICT','模型策略或目录已变化，请刷新并重新预览');};
const unavailable=()=>new ConsoleError(503,'MODEL_POLICY_UNAVAILABLE','模型策略或可信目录暂未就绪');
const array=(value:unknown):string[]=>{
  let v=value; try { if(typeof v==='string')v=JSON.parse(v); } catch { throw unavailable(); }
  if(!Array.isArray(v)||v.length>2048||v.some(x=>!validServerModel(x))||new Set(v).size!==v.length)throw unavailable();
  return v as string[];
};
const iso=(value:unknown)=>{const d=new Date(String(value));if(!Number.isFinite(d.getTime()))throw unavailable();return d.toISOString();};
function integer(value:unknown):number {if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)return invalid();return value;}
function reason(value:unknown):string {
  if(typeof value!=='string')return invalid(); const trimmed=value.trim();
  if([...trimmed].length<3||[...trimmed].length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(trimmed))return invalid(); return trimmed;
}
function stable(value:unknown):string {
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return `[${value.map(stable).join(',')}]`;
  const r=value as Record<string,unknown>;return `{${Object.keys(r).sort().map(k=>`${JSON.stringify(k)}:${stable(r[k])}`).join(',')}}`;
}
function commandValid(command:CommandContext):void {
  if(!command.userId||command.userId.length>255||!command.requestId||command.requestId.length>255||!/^[-A-Za-z0-9_.:]{1,200}$/.test(command.idempotencyKey))return invalid();
}

export interface ModelPolicyView {
  mode:'legacy'|'managed'|'paused';version:number;allowedModels:string[];defaultModel:string|null;
  snapshot:{id:string;providerLabel:string;models:string[];fetchedAt:string;expiresAt:string;fresh:boolean}|null;
  defaultAvailable:boolean|null; configured?:boolean;
}
async function view(db:PgDriver):Promise<ModelPolicyView> {
  const result=await db.query(query(`SELECT p.mode,p.version,p.allowed_models,p.default_model,
    s.revision,s.provider_label,s.models,s.fetched_at,s.expires_at,(s.expires_at>clock_timestamp()) AS fresh
    FROM admin_ai_model_policy p LEFT JOIN admin_ai_model_snapshot s ON s.singleton=p.singleton WHERE p.singleton=true`));
  const row=result.rows[0];if(!row||!['legacy','managed','paused'].includes(String(row.mode)))throw unavailable();
  const version=Number(row.version);if(!Number.isSafeInteger(version)||version<0)throw unavailable();
  const allowedModels=array(row.allowed_models), defaultModel=row.default_model===null?null:String(row.default_model);
  const snapshot=row.revision===null||row.revision===undefined?null:{id:String(row.revision),providerLabel:String(row.provider_label),models:array(row.models),
    fetchedAt:iso(row.fetched_at),expiresAt:iso(row.expires_at),fresh:row.fresh===true||row.fresh==='t'};
  return {mode:row.mode as ModelPolicyView['mode'],version,allowedModels,defaultModel,snapshot,
    defaultAvailable:defaultModel && snapshot?.fresh ? snapshot.models.includes(defaultModel) : null};
}

export function createModelPolicyAdmin(options:{driver:PgTransactionalDriver;refresh?:()=>Promise<{configured:boolean;snapshotId?:string}>;verify?:(snapshotId:string)=>Promise<{configured:boolean;snapshotId?:string}>}) {
  const {driver}=options;
  async function get():Promise<ModelPolicyView> {try{return await view(driver);}catch(error){if(error instanceof ConsoleError)throw error;throw unavailable();}}
  async function refresh():Promise<ModelPolicyView> {
    if(!options.refresh)throw unavailable();
    let result:{configured:boolean;snapshotId?:string};try{result=await options.refresh();}catch{throw unavailable();}
    const current=await get();
    if(!result.configured)return {...current,configured:false,snapshot:null,defaultAvailable:null};
    if(!result.snapshotId||current.snapshot?.id!==result.snapshotId)throw unavailable();
    return {...current,configured:true};
  }
  async function change(value:unknown,command:CommandContext):Promise<ModelPolicyView> {
    commandValid(command);const body=objectBody(value), mode=body.mode;
    const allowedFields=mode==='paused'?['mode','expectedVersion','reason']:['mode','allowedModels','defaultModel','snapshotId','expectedVersion','reason'];
    if((mode!=='paused'&&mode!=='managed')||Object.keys(body).some(k=>!allowedFields.includes(k))||allowedFields.some(k=>k!=='reason'&&!(k in body)))return invalid();
    const expected=integer(body.expectedVersion), why=body.reason===undefined?(mode==='paused'?'暂停平台模型':'更新平台模型策略'):reason(body.reason);
    let chosen:string[]=[], def:string|null=null, snapshotId:string|null=null;
    if(mode==='managed') {
      if(!Array.isArray(body.allowedModels)||body.allowedModels.length<1||body.allowedModels.length>2048||body.allowedModels.some(v=>!validServerModel(v))||new Set(body.allowedModels).size!==body.allowedModels.length||!validServerModel(body.defaultModel)||!body.allowedModels.includes(body.defaultModel)||
        typeof body.snapshotId!=='string'||!/^[-a-f0-9]{36}$/i.test(body.snapshotId))return invalid();
      chosen=body.allowedModels as string[];def=body.defaultModel;snapshotId=body.snapshotId;
    }
    const hash=createHash('sha256').update(stable({operation:'MODEL_POLICY',body})).digest('hex');
    try {
      return await driver.withTransaction(async db=>{
        // Serialize with activation before taking the actor or legacy policy lock.
        if(await commerceEnabled(db,true))return conflict();
        const actor=await db.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[command.userId]));
        if(!actor.rows[0]||actor.rows[0].role!=='ADMIN'||actor.rows[0].status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
        const inserted=await db.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at) VALUES($1,$2,$3,clock_timestamp())
          ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,[command.userId,command.idempotencyKey,hash]));
        if(!inserted.rows.length){const old=await db.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[command.userId,command.idempotencyKey]));
          const row=old.rows[0];if(!row||row.request_hash!==hash||row.response_json===null)return conflict();
          return (typeof row.response_json==='string'?JSON.parse(row.response_json):row.response_json) as ModelPolicyView;}
        if(mode==='managed') {
          if(!options.verify || !snapshotId)throw unavailable();
          let verified:{configured:boolean;snapshotId?:string};
          try {verified=await options.verify(snapshotId);} catch {throw unavailable();}
          if(!verified.configured || verified.snapshotId!==snapshotId)throw unavailable();
        }
        const locked=await db.query(query('SELECT mode,version,allowed_models,default_model FROM admin_ai_model_policy WHERE singleton=true FOR UPDATE'));
        const current=locked.rows[0];if(!current)throw unavailable();
        const version=Number(current.version);if(!Number.isSafeInteger(version)||version<0||version>=Number.MAX_SAFE_INTEGER)throw unavailable();
        if(version!==expected)return conflict();
        const before={mode:current.mode,version,allowedModels:array(current.allowed_models),defaultModel:current.default_model};
        if(mode==='paused') {
          if(current.mode==='legacy')return invalid();
          await db.query(query("UPDATE admin_ai_model_policy SET mode='paused',version=version+1 WHERE singleton=true AND version=$1",[expected]));
        } else {
          const snap=await db.query(query('SELECT revision,config_identity,models FROM admin_ai_model_snapshot WHERE singleton=true AND expires_at>clock_timestamp() FOR SHARE'));
          const row=snap.rows[0];if(!row||row.revision!==snapshotId)return conflict();
          const available=array(row.models);if(!chosen.every(id=>available.includes(id)))return invalid();
          await db.query(query("UPDATE admin_ai_model_policy SET mode='managed',version=version+1,allowed_models=$2::jsonb,default_model=$3,config_identity=$4 WHERE singleton=true AND version=$1",
            [expected,JSON.stringify(chosen),def,String(row.config_identity)]));
        }
        const after=await view(db);
        const safeAfter={mode:after.mode,version:after.version,allowedModels:after.allowedModels,defaultModel:after.defaultModel};
        await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
          VALUES($1,clock_timestamp(),$2,'MODEL_POLICY_CHANGED','platform-ai',$3,$4,$5::jsonb,$6::jsonb)`,[randomUUID(),command.userId,why,command.requestId,JSON.stringify(before),JSON.stringify(safeAfter)]));
        await db.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',[command.userId,command.idempotencyKey,JSON.stringify(after)]));
        return after;
      });
    } catch(error){if(error instanceof ConsoleError)throw error;throw unavailable();}
  }
  return {get,refresh,change};
}
