import { createHmac, randomUUID } from 'node:crypto';
import { ApiError } from '../errors.js';
import { query, type PgTransactionalDriver } from '../repos/pg/driver.js';
import type { AiConfig } from './config.js';
import { validServerModel, type ModelCatalog } from './modelCatalog.js';

const unavailable = () => new ApiError(503, 'AI_MODEL_CATALOG_UNAVAILABLE', '平台模型策略或目录暂不可用，请稍后重试');
const denied = () => new ApiError(400, 'AI_MODEL_NOT_ALLOWED', '所选模型当前不可用，请刷新模型列表');
const paused = () => new ApiError(503, 'AI_UNAVAILABLE', '平台模型当前已暂停');
const EARLY_MS=45_000, MAX_WAIT_MS=10_000, DEBOUNCE_MS=5_000;
const pause = (ms:number) => new Promise<void>(resolve=>setTimeout(resolve,ms));

type Mode = 'legacy'|'managed'|'paused';
interface State {
  mode:Mode; version:number; allowed:string[]; defaultModel:string|null; identity:string|null;
  snapshot:{revision:string; identity:string; label:string; models:string[]; fetched:number; expires:number}|null;
  now:number;
}
function models(value:unknown):string[] {
  let parsed:unknown=value;
  try { if (typeof value==='string') parsed=JSON.parse(value); } catch { throw unavailable(); }
  if (!Array.isArray(parsed) || parsed.length>2048 || parsed.some(v=>!validServerModel(v)) || new Set(parsed).size!==parsed.length) throw unavailable();
  return parsed as string[];
}
function time(value:unknown):number {
  const n=Date.parse(String(value)); if (!Number.isFinite(n)) throw unavailable(); return n;
}
function identityFor(config:AiConfig, secret:string|undefined):string {
  if (!secret || Buffer.byteLength(secret)<32) throw unavailable();
  return createHmac('sha256',secret).update('horosa-managed-ai-provider-v1\0').update(JSON.stringify([config.endpoint,config.label,config.apiKey,config.tokenField])).digest('hex');
}
async function state(driver:PgTransactionalDriver):Promise<State> {
  try {
    const result=await driver.query(query(`SELECT p.mode,p.version,p.allowed_models,p.default_model,p.config_identity,
      s.revision,s.config_identity AS snapshot_identity,s.provider_label,s.models,s.fetched_at,s.expires_at,clock_timestamp() AS db_now
      FROM admin_ai_model_policy p LEFT JOIN admin_ai_model_snapshot s ON s.singleton=p.singleton WHERE p.singleton=true`));
    const row=result.rows[0]; if (!row || !['legacy','managed','paused'].includes(String(row.mode))) throw unavailable();
    const version=Number(row.version); if (!Number.isSafeInteger(version)||version<0) throw unavailable();
    const mode=row.mode as Mode, allowed=models(row.allowed_models);
    const defaultModel=row.default_model===null ? null : String(row.default_model);
    const identity=row.config_identity===null ? null : String(row.config_identity);
    if (mode!=='legacy' && (!identity || !defaultModel || !allowed.includes(defaultModel))) throw unavailable();
    const snapshot=row.revision===null || row.revision===undefined ? null : {
      revision:String(row.revision), identity:String(row.snapshot_identity), label:String(row.provider_label), models:models(row.models),
      fetched:time(row.fetched_at), expires:time(row.expires_at),
    };
    return {mode,version,allowed,defaultModel,identity,snapshot,now:time(row.db_now)};
  } catch (error) { if (error instanceof ApiError) throw error; throw unavailable(); }
}

/** Refuse to start a persistent AI service against an incomplete policy migration. */
export async function assertModelPolicyStorage(driver:PgTransactionalDriver):Promise<void> {
  await state(driver);
  try {
    const lease=await driver.query(query('SELECT singleton,lease_id,lease_until,last_attempt_at FROM admin_ai_model_lease WHERE singleton=true'));
    if(lease.rows.length!==1)throw unavailable();
  } catch(error) {if(error instanceof ApiError)throw error;throw unavailable();}
}

/** One instance of the actual AI service. No credential or identity is returned to a caller. */
export function createManagedModelPolicy(options:{driver:PgTransactionalDriver;configuration:()=>AiConfig|null;catalog:ModelCatalog;secret?:string;
  /** Optional observation only; production callers do not install a hook. */
  onBackgroundRefresh?:(work:Promise<{configured:boolean;snapshotId?:string}>)=>unknown}) {
  const {driver,catalog}=options;
  let pending:Promise<{configured:boolean;snapshotId?:string}>|undefined;

  async function refresh(settings:{allowRotation?:boolean}={}):Promise<{configured:boolean;snapshotId?:string}> {
    const work=pending ?? refreshOnce(settings.allowRotation===true); pending=work;
    try {
      const result=await work;
      // A caller can join work that started before a credential rotation. Recheck
      // the actual service configuration and committed snapshot for every caller.
      const config=options.configuration();
      if (!result.configured) { if (config) throw unavailable(); return result; }
      if (!config || !result.snapshotId) throw unavailable();
      const current=await state(driver), snap=current.snapshot, after=options.configuration();
      if (!after || !snap || snap.revision!==result.snapshotId || snap.identity!==identityFor(config,options.secret) || snap.identity!==identityFor(after,options.secret) || snap.expires<=current.now) throw unavailable();
      return result;
    } catch (error) { if (error instanceof ApiError) throw error; throw unavailable(); }
    finally { if (pending===work) pending=undefined; }
  }

  async function refreshOnce(allowRotation:boolean):Promise<{configured:boolean;snapshotId?:string}> {
    let config:AiConfig|null;
    try { config=options.configuration(); } catch { throw unavailable(); }
    if (!config) return {configured:false};
    const identity=identityFor(config,options.secret);
    const deadline=Date.now()+MAX_WAIT_MS;
    const lease=randomUUID();
    let owner=false;
    try {
      while (Date.now()<deadline) {
        const current=await state(driver);
        if (current.mode!=='legacy' && current.identity!==identity && !allowRotation) throw unavailable();
        const snap=current.snapshot;
        if (!allowRotation && current.mode!=='legacy' && snap && snap.identity!==current.identity) throw unavailable();
        if (snap && snap.identity===identity && snap.expires>current.now && current.now-snap.fetched<DEBOUNCE_MS) return {configured:true,snapshotId:snap.revision};
        const result=await driver.query(query(`UPDATE admin_ai_model_lease SET lease_id=$1,lease_until=clock_timestamp()+interval '10 seconds',last_attempt_at=clock_timestamp()
          WHERE singleton=true AND (lease_until IS NULL OR lease_until<=clock_timestamp())
            AND (last_attempt_at IS NULL OR last_attempt_at<=clock_timestamp()-interval '5 seconds') RETURNING lease_id`,[lease]));
        if (result.rows.length) {owner=true;break;}
        // Another process may have just completed a successful refresh.
        const check=await driver.query(query('SELECT lease_until,last_attempt_at,clock_timestamp() AS db_now FROM admin_ai_model_lease WHERE singleton=true'));
        const row=check.rows[0]; if (!row) throw unavailable();
        const held=row.lease_until!==null && time(row.lease_until)>time(row.db_now);
        if (!held) {
          if (snap && snap.identity===identity && snap.expires>current.now) return {configured:true,snapshotId:snap.revision};
          throw unavailable();
        }
        await pause(Math.min(120,Math.max(1,deadline-Date.now())));
      }
      if (!owner) throw unavailable();
      let timer:ReturnType<typeof setTimeout>|undefined;
      let fetched:string[];
      try {
        fetched=await Promise.race([catalog.list(config,true),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(unavailable()),Math.max(1,deadline-Date.now()));})]);
      } finally { if (timer) clearTimeout(timer); }
      const ids=[...new Set(fetched.filter(id=>validServerModel(id) && !id.includes(config!.apiKey) && !id.includes(identity) && (!options.secret || !id.includes(options.secret))))];
      if (ids.length>2048) throw unavailable();
      const label=config.label.includes(config.apiKey) || (options.secret && config.label.includes(options.secret)) ? '服务端提供方' : config.label;
      const revision=randomUUID();
      await driver.withTransaction(async db=>{
        const policy=await db.query(query('SELECT mode,config_identity FROM admin_ai_model_policy WHERE singleton=true FOR SHARE'));
        const p=policy.rows[0]; if (!p || (p.mode!=='legacy' && p.config_identity!==identity && !allowRotation)) throw unavailable();
        const lock=await db.query(query('SELECT lease_id FROM admin_ai_model_lease WHERE singleton=true AND lease_id=$1 AND lease_until>clock_timestamp() FOR UPDATE',[lease]));
        if (!lock.rows.length) throw unavailable();
        await db.query(query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
          VALUES(true,$1,$2,$3,$4::jsonb,clock_timestamp(),clock_timestamp()+interval '60 seconds')
          ON CONFLICT(singleton) DO UPDATE SET revision=EXCLUDED.revision,config_identity=EXCLUDED.config_identity,provider_label=EXCLUDED.provider_label,
            models=EXCLUDED.models,fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at`,[revision,identity,label,JSON.stringify(ids)]));
      });
      return {configured:true,snapshotId:revision};
    } catch (error) { if (error instanceof ApiError) throw error; throw unavailable(); }
    finally { if (owner) await driver.query(query('UPDATE admin_ai_model_lease SET lease_id=NULL,lease_until=NULL WHERE singleton=true AND lease_id=$1',[lease])).catch(()=>undefined); }
  }

  async function resolve(config:AiConfig, request:{model?:string}):Promise<{mode:'legacy'|'managed';config:AiConfig;models:string[]}> {
    let current=await state(driver);
    if (current.mode==='legacy') return {mode:'legacy',config,models:[]};
    if (current.mode==='paused') throw paused();
    const identity=identityFor(config,options.secret);
    if (current.identity!==identity) throw unavailable();
    let snap=current.snapshot;
    if (snap && snap.identity!==identity) throw unavailable();
    if (!snap || snap.expires<=current.now) {
      await refresh(); current=await state(driver);
      if (current.mode==='legacy') return {mode:'legacy',config,models:[]};
      if (current.mode==='paused') throw paused();
      if (current.identity!==identity) throw unavailable();
      snap=current.snapshot;
    } else if (current.now-snap.fetched>=EARLY_MS) {
      const work=refresh();
      // Observation must never alter refresh, request or error semantics.
      try {
        const observation=options.onBackgroundRefresh?.(work);
        if(observation!==undefined)void Promise.resolve(observation).catch(()=>undefined);
      } catch {/* Observation is non-authoritative. */}
      void work.catch(()=>undefined);
    }
    if (!snap || snap.identity!==identity || snap.expires<=current.now) throw unavailable();
    const visible=current.allowed.filter(id=>snap!.models.includes(id));
    const model=request.model ?? current.defaultModel;
    if (!model || !visible.includes(model)) {
      if (request.model) throw denied();
      throw unavailable();
    }
    const label=config.label.includes(config.apiKey) || (options.secret && config.label.includes(options.secret)) ? '服务端提供方' : config.label;
    return {mode:'managed',config:{...config,model,label},models:visible};
  }
  async function verify(snapshotId:string):Promise<{configured:boolean;snapshotId?:string}> {
    try {
      const config=options.configuration();
      if(!config)return {configured:false};
      const current=await state(driver), snap=current.snapshot;
      const after=options.configuration();
      if(!after || !snap || snap.revision!==snapshotId || snap.identity!==identityFor(config,options.secret) || snap.identity!==identityFor(after,options.secret) || snap.expires<=current.now)throw unavailable();
      return {configured:true,snapshotId:snap.revision};
    } catch(error) {if(error instanceof ApiError)throw error;throw unavailable();}
  }
  return {resolve,refresh,verify};
}
export type ManagedModelPolicy = ReturnType<typeof createManagedModelPolicy>;
