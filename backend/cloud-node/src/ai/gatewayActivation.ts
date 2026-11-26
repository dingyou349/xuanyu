import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { AiConfig } from './config.js';
import type { ProviderCatalogProbe } from './modelCatalog.js';
import { validServerModel } from './modelCatalog.js';
import type { ProviderRegistry, ProviderModelSettings } from './providerRegistry.js';
import { booleanColumn, query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { ConsoleError, objectBody } from '../console/http.js';
import type { CommandContext } from '../console/business.js';
import type { createProviderCrypto } from './providerCrypto.js';
import { createCapabilityAuthority, type CapabilityInput, type CapabilityStatus, type SignedCapability } from './capabilityAuthority.js';
import { verifyActivationStorage } from '../console/cli.js';

const failed=()=>new ConsoleError(503,'AI_GATEWAY_UNAVAILABLE','可信旧模型预览暂不可用');
const invalid=()=>new ConsoleError(400,'INVALID_INPUT','启用参数无效');
const conflict=()=>new ConsoleError(409,'CONFLICT','配置版本已变化，请重新预览');
const confirmationUnavailable=()=>new ConsoleError(503,'AI_CAPABILITY_CONFIRMATION_UNAVAILABLE','模型能力确认暂不可用');
const models=(value:unknown):string[]=>{
  let data=value;
  try {if(typeof data==='string')data=JSON.parse(data);} catch {throw failed();}
  if(!Array.isArray(data)||data.length>2048||data.some(id=>!validServerModel(id))||new Set(data).size!==data.length)throw failed();
  return [...data].sort();
};
const safeId=(value:unknown):string=>{if(typeof value!=='string'||!value||value.length>255||/[\x00-\x1f\x7f]/.test(value))throw failed();return value;};
type Limits={userDailyLimit:number;globalDailyLimit:number};
type Trial={enabled:false}|{enabled:true;globalTrialLimit:number;identityLimit:number};
export interface LegacyGatewayPreview {
  mode:'legacy'|'managed'|'paused';policyVersion:number;registryGeneration:number;connectionId:string;snapshotId:string;identityDigest:string;policySnapshotId:string|null;fetchedAt:string;expiresAt:string;
  providerName:string;tokenField:string;timeoutMs:number;defaultModelId:string;paused:boolean;freeModelIds:string[];
  models:Array<{modelId:string;upstreamModelId:string;parameters:ProviderModelSettings}>;
  limits:{userDailyLimit:number|null;globalDailyLimit:number|null;quotaEnforced:boolean};trial:Trial;
}

/** This opaque digest is authenticated by the internal channel and the
 * administrator's signed preview; it never includes plaintext credentials. */
function identityDigest(connection:Record<string,unknown>,snapshot:Record<string,unknown>):string {
  const fields=['connection_id','provider_id','revision','display_name','base_url','token_field','timeout_ms','encryption_key_id','nonce','ciphertext','tag'];
  const values=fields.map(key=>{
    const value=connection[key];
    if((typeof value!=='string'&&typeof value!=='number')||String(value).length<1||String(value).length>16384)throw failed();
    return String(value);
  });
  const dates=[snapshot.fetched_at,snapshot.expires_at].map(value=>new Date(String(value)).toISOString());
  return createHash('sha256').update(JSON.stringify(['horosa-legacy-identity-v1',values,String(snapshot.snapshot_id),
    String(snapshot.connection_id),models(snapshot.models),dates])).digest('hex');
}

/** Runs in the serving AI process. Probe and configuration verification never return credentials. */
export function createLegacyGatewayPreview(options:{driver:PgTransactionalDriver;registry:ProviderRegistry;configuration:()=>AiConfig|null;
  catalog:ProviderCatalogProbe;limits:Limits|null;quotaEnforced:boolean;trial:Trial;
  verifyLegacyPolicy?:(snapshotId:string)=>Promise<{configured:boolean;snapshotId?:string}>}) {
  let cached:LegacyGatewayPreview|null=null;
  return async():Promise<LegacyGatewayPreview>=>options.driver.withTransaction(async guardTx=>{
    try {
      // Hold verified immutable guards and migration locks across the real
      // network probe. The directory and connection must be protected before
      // the provider is contacted, not merely after its response arrives.
      await guardTx.query(query("SELECT set_config('lock_timeout','10s',true),set_config('statement_timeout','15s',true)"));
      await guardTx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x5341434f]));
      if(!await migrationsMatch(guardTx)||!await verifyActivationStorage(guardTx,{duringProbe:true}))throw failed();
      const initial=await options.registry.binding();
      if(!initial.connectionId)throw failed();
      if(!initial.enabled) {
        const config=options.configuration();if(!config)throw failed();
        const imported=await options.registry.importLegacy(config);
        if(imported.connectionId!==initial.connectionId)throw failed();
      }
      if(cached&&cached.connectionId===initial.connectionId) {
        let fenced=false,policyFenced=false;
        try {
          await options.registry.verifySnapshot(cached.connectionId,cached.snapshotId);
          const unchanged=await options.driver.withTransaction(tx=>legacyStillCurrent(tx,cached!));
          if(unchanged) {
            await guardTx.query(query('LOCK TABLE public.admin_ai_model_snapshot IN SHARE MODE'));
            policyFenced=true;
            if(!initial.enabled&&cached.mode!=='legacy') {
              const row=(await options.driver.query(query('SELECT revision FROM admin_ai_model_snapshot WHERE singleton=true'))).rows[0];
              if(!options.verifyLegacyPolicy||typeof row?.revision!=='string'||row.revision!==cached.policySnapshotId)throw failed();
              const verified=await options.verifyLegacyPolicy(row.revision);
              if(!verified.configured||verified.snapshotId!==row.revision)throw failed();
            }
            await guardTx.query(query('LOCK TABLE public.admin_ai_provider_snapshots IN SHARE MODE'));
            fenced=true;
            if(!await legacyStillCurrent(guardTx,cached!))throw failed();
            return parseLegacyGatewayPreview(cached);
          }
        } catch {if(fenced||policyFenced)throw failed();/* Failed verification cannot extend or reuse the old snapshot. */}
        cached=null;
      }
      // The registry uses the actual service credential and an uncached, bounded probe.
      const snapshot=await options.registry.testConnection(initial.connectionId,options.catalog);
      // The probe returns its own observed directory. Fence later writes and
      // compare that observation with the stored snapshot before trusting it.
      await guardTx.query(query('LOCK TABLE public.admin_ai_provider_snapshots IN SHARE MODE'));
      const current=await options.registry.binding();
      if(current.connectionId!==initial.connectionId||current.enabled!==initial.enabled||current.generation!==initial.generation)throw failed();
      await guardTx.query(query('LOCK TABLE public.admin_ai_model_snapshot IN SHARE MODE'));
      const row=(await options.driver.query(query(`SELECT r.enabled,r.generation,r.active_connection_id,r.active_snapshot_id,
        p.mode,p.version,p.allowed_models,p.default_model,p.config_identity,c.id AS connection_id,c.provider_id,c.revision,c.display_name,
        c.base_url,c.token_field,c.timeout_ms,c.encryption_key_id,c.nonce,c.ciphertext,c.tag,
        s.id AS snapshot_id,s.models,s.fetched_at,s.expires_at,clock_timestamp() AS db_now,ms.revision AS legacy_snapshot_id,ms.models AS legacy_snapshot_models
        FROM admin_ai_provider_registry r CROSS JOIN admin_ai_model_policy p
        JOIN admin_ai_provider_connections c ON c.id=r.active_connection_id
        JOIN admin_ai_providers owner ON owner.id=c.provider_id AND owner.deleted_at IS NULL
        JOIN admin_ai_provider_snapshots s ON s.id=$1 AND s.connection_id=c.id
        LEFT JOIN admin_ai_model_snapshot ms ON ms.singleton=true
        WHERE r.singleton=true AND p.singleton=true AND s.fetched_at<=clock_timestamp() AND s.expires_at>clock_timestamp()
          AND s.id=(SELECT id FROM admin_ai_provider_snapshots WHERE connection_id=c.id ORDER BY fetched_at DESC,id DESC LIMIT 1)`,[snapshot.snapshotId]))).rows[0];
      if(!row||row.active_connection_id!==initial.connectionId||Number(row.generation)!==initial.generation||
        booleanColumn(row.enabled,'registry.enabled')!==initial.enabled||!['legacy','managed','paused'].includes(String(row.mode)))throw failed();
      const mode=row.mode as LegacyGatewayPreview['mode'], version=Number(row.version);
      if(!Number.isSafeInteger(version)||version<0)throw failed();
      if(initial.enabled && row.active_snapshot_id!==snapshot.snapshotId)throw failed();
      if(initial.enabled && mode!=='legacy' && row.config_identity!==`registry:${initial.connectionId}`)throw failed();
      if(!initial.enabled && mode!=='legacy') {
        if(!options.verifyLegacyPolicy||typeof row.legacy_snapshot_id!=='string')throw failed();
        const verified=await options.verifyLegacyPolicy(row.legacy_snapshot_id);
        if(!verified.configured||verified.snapshotId!==row.legacy_snapshot_id)throw failed();
      }
      const directory=models(row.models), allowed=mode==='legacy'?directory:models(row.allowed_models);
      if(JSON.stringify(directory)!==JSON.stringify(models(snapshot.models))||
        new Date(String(row.fetched_at)).toISOString()!==snapshot.fetchedAt||new Date(String(row.expires_at)).toISOString()!==snapshot.expiresAt)throw failed();
      if(!initial.enabled&&mode!=='legacy'&&!allowed.every(id=>models(row.legacy_snapshot_models).includes(id)))throw failed();
      const config=initial.enabled?null:options.configuration();
      if(!initial.enabled) {
        if(!config||(await options.registry.importLegacy(config)).connectionId!==initial.connectionId)throw failed();
      }
      const defaultModel=mode==='legacy'?(initial.enabled?current.active?.defaultModel:config?.model):row.default_model;
      if(!validServerModel(defaultModel)||!allowed.includes(defaultModel)||!allowed.length||!allowed.every(id=>directory.includes(id)))throw failed();
      if(initial.enabled && mode!=='legacy' && (!current.active||current.active.defaultModel!==defaultModel||
        JSON.stringify([...current.active.allowedModels].sort())!==JSON.stringify(allowed)))throw failed();
      if(!['max_tokens','max_completion_tokens'].includes(String(row.token_field)))throw failed();
      const timeoutMs=Number(row.timeout_ms);if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60_000)throw failed();
      const mapped=allowed.map(modelId=>({modelId,upstreamModelId:modelId,parameters:
        initial.enabled&&mode!=='legacy' ? current.active!.modelSettings[modelId]! : {maxTokens:2048,trialMaxTokens:1024}}));
      if(mapped.some(item=>!item.parameters))throw failed();
      const preview:LegacyGatewayPreview={mode,policyVersion:version,registryGeneration:initial.generation,connectionId:initial.connectionId,
        snapshotId:snapshot.snapshotId,identityDigest:identityDigest(row,row),policySnapshotId:!initial.enabled&&mode!=='legacy'?safeId(row.legacy_snapshot_id):null,
        fetchedAt:snapshot.fetchedAt,expiresAt:snapshot.expiresAt,providerName:safeId(row.display_name),tokenField:String(row.token_field),timeoutMs,defaultModelId:defaultModel,
        paused:mode==='paused',freeModelIds:allowed,models:mapped,
        limits:{userDailyLimit:options.quotaEnforced ? options.limits?.userDailyLimit??null : null,
          globalDailyLimit:options.limits?.globalDailyLimit??null,quotaEnforced:options.quotaEnforced},trial:options.trial};
      if(options.quotaEnforced&&(!options.limits||!Number.isSafeInteger(options.limits.userDailyLimit)||!Number.isSafeInteger(options.limits.globalDailyLimit)))throw failed();
      if(!await legacyStillCurrent(guardTx,preview))throw failed();
      if(config && JSON.stringify(preview).includes(config.apiKey))throw failed();
      cached=preview;
      return preview;
    } catch {throw failed();}
  });
}

/** Validate the authenticated internal result before it reaches the management API. */
export function parseLegacyGatewayPreview(value:unknown):LegacyGatewayPreview {
  const exact=(v:unknown,keys:string[])=>{
    if(!v||typeof v!=='object'||Array.isArray(v))throw failed();
    const r=v as Record<string,unknown>;
    if(Object.keys(r).length!==keys.length||keys.some(k=>!(k in r)))throw failed();return r;
  };
  const integer=(v:unknown,min:number,max:number)=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw failed();return v;};
  const row=exact(value,['mode','policyVersion','registryGeneration','connectionId','snapshotId','identityDigest','policySnapshotId','fetchedAt','expiresAt','providerName','tokenField',
    'timeoutMs','defaultModelId','paused','freeModelIds','models','limits','trial']);
  if(!['legacy','managed','paused'].includes(String(row.mode))||typeof row.paused!=='boolean'||row.paused!==(row.mode==='paused')||
    !['max_tokens','max_completion_tokens'].includes(String(row.tokenField))||typeof row.identityDigest!=='string'||!/^[a-f0-9]{64}$/.test(row.identityDigest))throw failed();
  const fetchedAt=safeId(row.fetchedAt),expiresAt=safeId(row.expiresAt);
  if(!Number.isFinite(Date.parse(fetchedAt))||!Number.isFinite(Date.parse(expiresAt))||Date.parse(fetchedAt)>Date.now()+5000||
    Date.parse(expiresAt)<=Date.now()||Date.parse(expiresAt)-Date.parse(fetchedAt)>60_000)throw failed();
  const freeModelIds=models(row.freeModelIds),defaultModelId=row.defaultModelId;
  if(!validServerModel(defaultModelId)||!freeModelIds.includes(defaultModelId)||!freeModelIds.length||!Array.isArray(row.models)||row.models.length!==freeModelIds.length)throw failed();
  const mapped=row.models.map(value=>{
    const item=exact(value,['modelId','upstreamModelId','parameters']);
    if(!validServerModel(item.modelId)||item.modelId!==item.upstreamModelId)throw failed();
    const params=objectBody(item.parameters);
    if(Object.keys(params).some(k=>!['maxTokens','trialMaxTokens','temperature','topP'].includes(k)))throw failed();
    const maxTokens=integer(params.maxTokens,1,8192),trialMaxTokens=integer(params.trialMaxTokens,1,Math.min(1024,maxTokens));
    const parameters:ProviderModelSettings={maxTokens,trialMaxTokens};
    for(const [key,max] of [['temperature',2],['topP',1]] as const)if(params[key]!==undefined) {
      if(typeof params[key]!=='number'||!Number.isFinite(params[key])||params[key]<0||params[key]>max)throw failed();
      parameters[key]=params[key];
    }
    return {modelId:item.modelId,upstreamModelId:item.modelId,parameters};
  }).sort((a,b)=>a.modelId.localeCompare(b.modelId));
  if(JSON.stringify(mapped.map(item=>item.modelId))!==JSON.stringify([...freeModelIds].sort((a,b)=>a.localeCompare(b))))throw failed();
  const limits=exact(row.limits,['userDailyLimit','globalDailyLimit','quotaEnforced']);
  if(typeof limits.quotaEnforced!=='boolean')throw failed();
  const userDailyLimit=limits.userDailyLimit===null?null:integer(limits.userDailyLimit,1,1_000_000);
  const globalDailyLimit=limits.globalDailyLimit===null?null:integer(limits.globalDailyLimit,1,1_000_000);
  if(limits.quotaEnforced ? userDailyLimit===null||globalDailyLimit===null : userDailyLimit!==null)throw failed();
  if(!row.trial||typeof row.trial!=='object'||Array.isArray(row.trial))throw failed();
  const rawTrial=row.trial as Record<string,unknown>;
  let trial:Trial;
  if(rawTrial.enabled===false){exact(rawTrial,['enabled']);trial={enabled:false};}
  else if(rawTrial.enabled===true){exact(rawTrial,['enabled','globalTrialLimit','identityLimit']);
    trial={enabled:true,globalTrialLimit:integer(rawTrial.globalTrialLimit,1,1_000_000),identityLimit:integer(rawTrial.identityLimit,1,1_000_000)};
    if(globalDailyLimit===null)throw failed();
  } else throw failed();
  return {mode:row.mode as LegacyGatewayPreview['mode'],policyVersion:integer(row.policyVersion,0,Number.MAX_SAFE_INTEGER),
    registryGeneration:integer(row.registryGeneration,0,Number.MAX_SAFE_INTEGER),connectionId:safeId(row.connectionId),snapshotId:safeId(row.snapshotId),
    identityDigest:row.identityDigest,policySnapshotId:row.policySnapshotId===null?null:safeId(row.policySnapshotId),
    fetchedAt,expiresAt,providerName:safeId(row.providerName),tokenField:String(row.tokenField),timeoutMs:integer(row.timeoutMs,1,60_000),
    defaultModelId,paused:row.paused,freeModelIds,models:mapped,limits:{userDailyLimit,globalDailyLimit,quotaEnforced:limits.quotaEnforced},trial};
}

interface Readiness {
  authoritative:boolean;admissionFenced:boolean;generation:string;observedAt:string;validUntil:string;expectedInstanceIds:string[];
  instances:Array<{id:string;previewDigest:string;ready:boolean;observedAt:string;validUntil:string}>;
}
interface CapabilityProof {
  previewDigest:string;connectionId:string;snapshotId:string;observedAt:string;validUntil:string;
  models:Array<{modelId:string;upstreamModelId:string;supportsChat:boolean;supportsAnalysis:boolean}>;
}
interface ActivationOptions {
  driver:PgTransactionalDriver;crypto?:ReturnType<typeof createProviderCrypto>;legacyPreview?:()=>Promise<LegacyGatewayPreview>;
  /** Explicit opt-in for validated deployments. Production remains closed until the write path is verified. */
  capabilityConfirmationEnabled?:boolean;
  /** Trusted source verifies complete schema, including drift, while holding its relevant DB locks through commit. */
  verifyStorage?:(tx:PgDriver)=>Promise<boolean>;
  /** Trusted deployment authority locks inventory and admission fencing through commit. Never sourced from HTTP input. */
  readiness?:(tx:PgDriver,digest:string)=>Promise<Readiness>;
  /** Trusted server-side evidence, bound to this exact preview; its backing state must remain locked through commit. */
  capabilities?:(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>Promise<CapabilityProof>;
}
const migrationNames=['1700000000000_baseline.sql','console/001_console.sql','quality/001_quality.sql','quality/002_commands.sql',
  'ai/202611100002_auth_throttle.sql','console/002_product_version.sql','console/003_model_policy.sql',
  'console/004_ai_providers.sql','console/005_ai_commerce.sql','console/006_ai_gateway.sql','console/007_ai_requests.sql',
  'console/008_ai_capability_authority.sql'];
async function migrationsMatch(tx:PgDriver):Promise<boolean> {
  const exists=(await tx.query(query("SELECT to_regclass('public.admin_schema_migrations') IS NOT NULL AS ok"))).rows[0];
  if(!exists||!booleanColumn(exists.ok,'migration exists'))return false;
  const placeholders=migrationNames.map((_,index)=>`$${index+1}`).join(',');
  const rows=(await tx.query(query(`SELECT name,sha256 FROM admin_schema_migrations WHERE name IN (${placeholders}) ORDER BY name FOR SHARE`,migrationNames))).rows;
  if(rows.length!==migrationNames.length)return false;
  for(const name of migrationNames) {
    const hash=createHash('sha256').update(await readFile(new URL(`../../migrations/${name}`,import.meta.url))).digest('hex');
    if(!rows.some(row=>row.name===name&&row.sha256===hash))return false;
  }
  return true;
}
async function quotaStorageValid(tx:PgDriver):Promise<boolean> {
  const table=(await tx.query(query("SELECT to_regclass('public.ai_chat_daily_usage') IS NOT NULL AS ok"))).rows[0];
  if(!table||!booleanColumn(table.ok,'quota exists'))return false;
  // Catalog reads alone do not lock their target relation. Retain this lock
  // until commit so DDL cannot invalidate the proof after inspection.
  await tx.query(query('LOCK TABLE public.ai_chat_daily_usage IN ACCESS SHARE MODE'));
  const cols=(await tx.query(query(`SELECT a.attname AS name,format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS required,
    pg_get_expr(d.adbin,d.adrelid) AS def FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE a.attrelid='public.ai_chat_daily_usage'::regclass AND a.attnum>0 AND NOT a.attisdropped`))).rows;
  const want=[['quota_day','date'],['owner_id','character varying(255)'],['request_count','integer']];
  if(cols.length!==want.length||want.some(([name,type])=>!cols.some(c=>c.name===name&&c.type===type&&booleanColumn(c.required,'required')&&c.def===null)))return false;
  const constraints=(await tx.query(query(`SELECT contype,pg_get_constraintdef(oid) AS definition,pg_get_expr(conbin,conrelid) AS expression
    FROM pg_constraint WHERE conrelid='public.ai_chat_daily_usage'::regclass AND contype IN ('p','c')`))).rows;
  return constraints.some(c=>c.contype==='p'&&String(c.definition).replace(/\s+/g,' ')==='PRIMARY KEY (quota_day, owner_id)')&&
    constraints.some(c=>c.contype==='c'&&String(c.expression).replace(/[\s()]/g,'')==='request_count>=1');
}
function capabilitiesValid(proof:CapabilityProof,legacy:LegacyGatewayPreview,digest:string,now:number):boolean {
  if(!proof||proof.previewDigest!==digest||proof.connectionId!==legacy.connectionId||proof.snapshotId!==legacy.snapshotId||
    !Array.isArray(proof.models)||proof.models.length!==legacy.models.length)return false;
  const start=Date.parse(proof.observedAt),end=Date.parse(proof.validUntil);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>now+2_000||now-start>30_000||end<=now||end<=start||end-start>60_000)return false;
  const byModel=new Map(proof.models.map(item=>[item?.modelId,item]));
  if(byModel.size!==proof.models.length)return false;
  return legacy.models.every(model=>{
    const item=byModel.get(model.modelId);
    return !!item&&item.upstreamModelId===model.upstreamModelId&&item.supportsChat===true&&item.supportsAnalysis===true;
  });
}
function readinessValid(value:Readiness,digest:string,now:number):boolean {
  const fresh=(observed:string,expires:string)=>{
    const start=Date.parse(observed),end=Date.parse(expires);
    return Number.isFinite(start)&&Number.isFinite(end)&&start<=now+2_000&&now-start<=30_000&&end>now&&end>start&&end-start<=60_000;
  };
  if(!value||value.authoritative!==true||value.admissionFenced!==true||typeof value.generation!=='string'||!value.generation||
    !fresh(value.observedAt,value.validUntil)||!Array.isArray(value.expectedInstanceIds)||
    !value.expectedInstanceIds.length||!Array.isArray(value.instances))return false;
  const ids=value.expectedInstanceIds;
  if(ids.some(id=>typeof id!=='string'||!id||id.length>255)||new Set(ids).size!==ids.length||value.instances.length!==ids.length)return false;
  const actual=value.instances.map(instance=>instance.id);
  return new Set(actual).size===actual.length&&ids.every(id=>actual.includes(id))&&value.instances.every(instance=>
    instance.ready===true&&instance.previewDigest===digest&&fresh(instance.observedAt,instance.validUntil));
}
async function legacyStillCurrent(tx:PgDriver,legacy:LegacyGatewayPreview):Promise<boolean> {
  const registry=(await tx.query(query('SELECT enabled,generation,active_connection_id,active_snapshot_id,active_policy_id FROM admin_ai_provider_registry WHERE singleton=true FOR SHARE'))).rows[0];
  const policy=(await tx.query(query('SELECT mode,version,allowed_models,default_model,config_identity FROM admin_ai_model_policy WHERE singleton=true FOR SHARE'))).rows[0];
  if(!registry||!policy||registry.active_connection_id!==legacy.connectionId||Number(registry.generation)!==legacy.registryGeneration||
    policy.mode!==legacy.mode||Number(policy.version)!==legacy.policyVersion)return false;
  const connection=(await tx.query(query(`SELECT id AS connection_id,provider_id,revision,display_name,base_url,token_field,timeout_ms,
    encryption_key_id,nonce,ciphertext,tag FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE`,[legacy.connectionId]))).rows[0];
  if(!connection||connection.display_name!==legacy.providerName||connection.token_field!==legacy.tokenField||Number(connection.timeout_ms)!==legacy.timeoutMs)return false;
  const owner=(await tx.query(query('SELECT deleted_at FROM admin_ai_providers WHERE id=$1 FOR SHARE',[String(connection.provider_id)]))).rows[0];
  if(!owner||owner.deleted_at!==null)return false;
  const snap=(await tx.query(query(`SELECT id AS snapshot_id,connection_id,models,fetched_at,expires_at FROM admin_ai_provider_snapshots WHERE connection_id=$1 ORDER BY fetched_at DESC,id DESC LIMIT 1 FOR SHARE`,[legacy.connectionId]))).rows[0];
  if(!snap||snap.snapshot_id!==legacy.snapshotId||identityDigest(connection,snap)!==legacy.identityDigest||new Date(String(snap.fetched_at)).toISOString()!==legacy.fetchedAt||
    new Date(String(snap.expires_at)).toISOString()!==legacy.expiresAt||!legacy.freeModelIds.every(id=>models(snap.models).includes(id)))return false;
  const fresh=(await tx.query(query('SELECT 1 FROM admin_ai_provider_snapshots WHERE id=$1 AND fetched_at<=clock_timestamp() AND expires_at>clock_timestamp()',[legacy.snapshotId]))).rows.length===1;
  if(!fresh)return false;
  const enabled=booleanColumn(registry.enabled,'registry enabled');
  if(enabled&&registry.active_snapshot_id!==legacy.snapshotId)return false;
  if(!enabled&&legacy.mode!=='legacy') {
    const old=(await tx.query(query(`SELECT revision,models FROM admin_ai_model_snapshot WHERE singleton=true AND revision=$1 AND config_identity=$2
      AND fetched_at<=clock_timestamp() AND expires_at>clock_timestamp() FOR SHARE`,[legacy.policySnapshotId, String(policy.config_identity)]))).rows[0];
    if(!old||!legacy.freeModelIds.every(id=>models(old.models).includes(id)))return false;
  } else if(legacy.policySnapshotId!==null)return false;
  const draft=(await tx.query(query('SELECT default_model,allowed_models,model_settings FROM admin_ai_provider_policies WHERE id=$1 AND connection_id=$2 FOR SHARE',[String(registry.active_policy_id),legacy.connectionId]))).rows[0];
  if(!draft)return false;
  const defaultId=legacy.mode==='legacy'?draft.default_model:policy.default_model;
  const allowed=legacy.mode==='legacy'?models(snap.models):models(policy.allowed_models);
  if(defaultId!==legacy.defaultModelId||JSON.stringify(allowed)!==JSON.stringify(legacy.freeModelIds))return false;
  let stored:Record<string,unknown>={};
  if(enabled&&legacy.mode!=='legacy')stored=objectBody(typeof draft.model_settings==='string'?JSON.parse(draft.model_settings):draft.model_settings);
  for(const item of legacy.models) {
    const raw=stored[item.modelId]===undefined?{}:objectBody(stored[item.modelId]);
    const max=raw.maxTokens??2048,trial=raw.trialMaxTokens??Math.min(1024,Number(max));
    const expected={maxTokens:max,trialMaxTokens:trial,...(raw.temperature===undefined?{}:{temperature:raw.temperature}),...(raw.topP===undefined?{}:{topP:raw.topP})};
    if(JSON.stringify(expected)!==JSON.stringify(item.parameters))return false;
  }
  return true;
}
/** No production source currently supplies the deployment fencing or full-storage proof. */
export function createGatewayActivation(options:ActivationOptions) {
  const {driver}=options;
  const authority=options.crypto?createCapabilityAuthority(options.crypto):undefined;
  async function inspect(tx:PgDriver,legacy:LegacyGatewayPreview|null,digest:string,version:number) {
    const reasons:string[]=[];
    let capabilityView:CapabilityStatus[]=legacy?legacy.models.map(model=>({modelId:model.modelId,status:'UNVERIFIED'})):[];
    if(!legacy)reasons.push('LIVE_LEGACY_PREVIEW_UNAVAILABLE');
    if(!options.readiness)reasons.push('AUTHORITATIVE_INVENTORY_UNAVAILABLE','LEGACY_ADMISSION_NOT_INTEGRATED');
    if(!options.verifyStorage)reasons.push('MIGRATION_VERIFICATION_UNAVAILABLE');
    if(legacy&&(!legacy.limits.quotaEnforced||legacy.limits.userDailyLimit===null||legacy.limits.globalDailyLimit===null))reasons.push('LEGACY_QUOTA_NOT_ENFORCED');
    const migrationsValid=await migrationsMatch(tx);
    if(!migrationsValid)reasons.push('MIGRATION_HASH_MISMATCH');
    if(!await quotaStorageValid(tx))reasons.push('LEGACY_QUOTA_STORAGE_INVALID');
    const storageValid=options.verifyStorage?await options.verifyStorage(tx):false;
    if(options.verifyStorage&&!storageValid)reasons.push('MIGRATION_SCHEMA_MISMATCH');
    if(legacy&&!await legacyStillCurrent(tx,legacy))reasons.push('LEGACY_CONFIGURATION_CHANGED');
    if(!legacy)reasons.push('LEGACY_CAPABILITIES_UNVERIFIED');
    else {
      let proof:CapabilityProof|null=null;
      try {
        if(authority&&migrationsValid&&storageValid) {
          const result=await authority.inspect(tx,legacy,digest,version);
          capabilityView=result.capabilities;proof=result.proof;
        }
        if(options.capabilities)proof=await options.capabilities(tx,legacy,digest);
      } catch {/* No evidence is not evidence of support. */}
      const nowRow=(await tx.query(query('SELECT clock_timestamp()::text AS now'))).rows[0];
      const now=Date.parse(String(nowRow?.now));
      if(!proof||!Number.isFinite(now)||!capabilitiesValid(proof,legacy,digest,now))reasons.push('LEGACY_CAPABILITIES_UNVERIFIED');
      if(capabilityView.some(item=>item.status==='UNSUPPORTED'))reasons.push('LEGACY_CAPABILITIES_UNSUPPORTED');
    }
    if(options.readiness&&legacy) {
      const readiness=await options.readiness(tx,digest);
      const nowRow=(await tx.query(query('SELECT clock_timestamp()::text AS now'))).rows[0];
      const now=Date.parse(String(nowRow?.now));
      if(!Number.isFinite(now)||!readinessValid(readiness,digest,now))reasons.push('DEPLOYMENT_READINESS_INCOMPLETE');
    }
    return {reasons,capabilities:capabilityView};
  }
  async function preview() {
    let legacy:LegacyGatewayPreview|null=null;
    if(options.legacyPreview)try{legacy=parseLegacyGatewayPreview(await options.legacyPreview());}catch{/* explicitly blocked below */}
    return driver.withTransaction(async tx=>{
      await tx.query(query("SELECT set_config('lock_timeout','10s',true),set_config('statement_timeout','15s',true)"));
      // The migration CLI takes this same lock before touching schema. Acquire
      // it before the switch row to avoid a schema-versus-switch inversion.
      await tx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x5341434f]));
      const state=(await tx.query(query('SELECT enabled,version FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows[0];
      if(!state)throw failed();
      const version=Number(state.version);if(!Number.isSafeInteger(version)||version<0)throw failed();
      const payload={version,legacy},digest=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
      const {reasons,capabilities}=await inspect(tx,legacy,digest,version);
      return {status:reasons.length?'BLOCKED' as const:'READY' as const,reasons,enabled:booleanColumn(state.enabled,'state.enabled'),...payload,
        previewDigest:digest,capabilities,behaviorChange:'启用后旧版异步分析也将计入免费用户和全站每日限额。'};
    });
  }
  async function confirmCapabilities(value:unknown,ctx:CommandContext) {
    // Keep the network-facing write path closed until the validation gate is
    // deliberately enabled by the service assembly. Tests opt in explicitly.
    if(options.capabilityConfirmationEnabled!==true)throw confirmationUnavailable();
    const body=objectBody(value),keys=['expectedVersion','previewDigest','reason','models'];
    const validText=(value:unknown,min:number,max:number):value is string=>typeof value==='string'&&value.trim()===value&&
      [...value].length>=min&&[...value].length<=max&&!/[\x00-\x1f\x7f]/.test(value);
    if(Object.keys(body).some(key=>!keys.includes(key))||keys.some(key=>!(key in body))||
      typeof body.expectedVersion!=='number'||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||
      typeof body.previewDigest!=='string'||!/^[a-f0-9]{64}$/.test(body.previewDigest)||!validText(body.reason,3,500)||
      !Array.isArray(body.models)||!body.models.length||body.models.length>2048||
      !ctx||!ctx.userId||!ctx.requestId||!/^[-A-Za-z0-9_.:]{1,200}$/.test(ctx.idempotencyKey))throw invalid();
    const selected:CapabilityInput[]=body.models.map(raw=>{
      const item=objectBody(raw),names=['modelId','upstreamModelId','supportsChat','supportsAnalysis','evidence'];
      if(Object.keys(item).some(key=>!names.includes(key))||names.some(key=>!(key in item))||
        !validServerModel(item.modelId)||!validServerModel(item.upstreamModelId)||typeof item.supportsChat!=='boolean'||
        typeof item.supportsAnalysis!=='boolean'||!validText(item.evidence,5,1000))throw invalid();
      return {modelId:item.modelId,upstreamModelId:item.upstreamModelId,supportsChat:item.supportsChat,
        supportsAnalysis:item.supportsAnalysis,evidence:item.evidence};
    });
    if(new Set(selected.map(item=>item.modelId)).size!==selected.length)throw invalid();
    const crypto=options.crypto;
    if(!crypto||!authority||!options.verifyStorage)throw failed();
    const textToPersist=[String(body.reason),ctx.requestId,ctx.idempotencyKey,
      ...selected.flatMap(model=>[model.modelId,model.upstreamModelId,model.evidence])];
    const assertNoConfiguredSecrets=async(tx:PgDriver)=>{
      // Fence inserts and changes while checking every configured connection.
      // An unreadable credential makes this check inconclusive, so fail closed.
      try {await tx.query(query('LOCK TABLE public.admin_ai_provider_connections IN SHARE MODE'));}
      catch {throw failed();}
      const connections=(await tx.query(query(`SELECT id,provider_id,base_url,encryption_key_id,nonce,ciphertext,tag
        FROM admin_ai_provider_connections ORDER BY id`))).rows;
      for(const row of connections) {
        let key:string;
        try {
          key=crypto.open({providerId:String(row.provider_id),connectionId:String(row.id),baseUrl:String(row.base_url)},
            {keyId:String(row.encryption_key_id),nonce:String(row.nonce),ciphertext:String(row.ciphertext),tag:String(row.tag)});
        } catch {throw failed();}
        if(!key)throw failed();
        if(textToPersist.some(text=>text.includes(key)))throw invalid();
      }
    };
    const replay=async(tx:PgDriver)=>{
      const old=(await tx.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[ctx.userId,ctx.idempotencyKey]))).rows[0];
      if(!old)return null;
      const match=typeof old.request_hash==='string'?/^gateway-hmac-v1:([A-Za-z0-9_-]{1,80}):([a-f0-9]{64})$/.exec(old.request_hash):null;
      if(!match||old.response_json===null||!crypto.verifyCommand(ctx.userId,'AI_LEGACY_CAPABILITY_CONFIRMED',body,{keyId:match[1]!,digest:match[2]!}))throw conflict();
      return typeof old.response_json==='string'?JSON.parse(old.response_json):old.response_json;
    };
    const prior=await driver.withTransaction(async tx=>{
      await tx.query(query("SELECT set_config('lock_timeout','10s',true),set_config('statement_timeout','15s',true)"));
      const state=(await tx.query(query('SELECT version FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows[0];if(!state)throw failed();
      const actor=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[ctx.userId]))).rows[0];
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
      // Check before sending the caller's idempotency key to PostgreSQL, then
      // recheck after the live preview in the write transaction.
      await assertNoConfiguredSecrets(tx);
      return replay(tx);
    });
    if(prior!==null)return prior;
    const current=await preview();
    if(current.enabled||!current.legacy||current.version!==body.expectedVersion||current.previewDigest!==body.previewDigest||
      !selected.every(item=>current.legacy!.models.some(model=>model.modelId===item.modelId&&model.upstreamModelId===item.upstreamModelId)))throw conflict();
    const legacy=current.legacy,commandSignature=crypto.signCommand(ctx.userId,'AI_LEGACY_CAPABILITY_CONFIRMED',body);
    return driver.withTransaction(async tx=>{
      await tx.query(query("SELECT set_config('lock_timeout','10s',true),set_config('statement_timeout','15s',true)"));
      await tx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x5341434f]));
      const state=(await tx.query(query('SELECT enabled,version FROM ai_commerce_state WHERE singleton=true FOR UPDATE'))).rows[0];
      if(!state)throw failed();
      const actor=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[ctx.userId]))).rows[0];
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
      const existing=await replay(tx);if(existing!==null)return existing;
      if(booleanColumn(state.enabled,'state.enabled')||Number(state.version)!==body.expectedVersion||
        !await migrationsMatch(tx)||!await options.verifyStorage!(tx)||!await legacyStillCurrent(tx,legacy))throw conflict();
      await assertNoConfiguredSecrets(tx);
      const inserted=await tx.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
        VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,
        [ctx.userId,ctx.idempotencyKey,`gateway-hmac-v1:${commandSignature.keyId}:${commandSignature.digest}`]));
      if(!inserted.rows.length)throw conflict();
      const auditId=randomUUID(),after={previewDigest:current.previewDigest,version:current.version,connectionId:legacy.connectionId,
        snapshotId:legacy.snapshotId,models:selected};
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_LEGACY_CAPABILITY_CONFIRMED',$3,$4,$5,$6::jsonb)`,
        [auditId,ctx.userId,legacy.connectionId,String(body.reason),ctx.requestId,JSON.stringify(after)]));
      for(const model of selected) {
        const signed:SignedCapability={id:randomUUID(),auditId,requestId:ctx.requestId,version:current.version,
          previewDigest:current.previewDigest,connectionId:legacy.connectionId,snapshotId:legacy.snapshotId,reason:String(body.reason),model};
        const signature=crypto.signCommand(ctx.userId,'AI_LEGACY_CAPABILITY_ATTESTED',signed);
        await tx.query(query(`INSERT INTO ai_legacy_capability_attestations(id,preview_digest,state_version,connection_id,snapshot_id,model_id,
          upstream_model_id,supports_chat,supports_analysis,evidence,reason,actor_id,request_id,audit_id,signed_key_id,signature)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [signed.id,signed.previewDigest,signed.version,signed.connectionId,signed.snapshotId,model.modelId,model.upstreamModelId,
            model.supportsChat,model.supportsAnalysis,model.evidence,signed.reason,ctx.userId,ctx.requestId,auditId,signature.keyId,signature.digest]));
      }
      const result={status:'CONFIRMED' as const,previewDigest:current.previewDigest,version:current.version,models:selected.map(item=>item.modelId)};
      await tx.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',
        [ctx.userId,ctx.idempotencyKey,JSON.stringify(result)]));
      const checked=await authority.inspect(tx,legacy,current.previewDigest,current.version);
      if(!selected.every(item=>checked.capabilities.some(status=>status.modelId===item.modelId&&
        status.status===(item.supportsChat&&item.supportsAnalysis?'SUPPORTED':'UNSUPPORTED')&&status.actorId===ctx.userId&&
        status.supportsChat===item.supportsChat&&status.supportsAnalysis===item.supportsAnalysis&&status.evidence===item.evidence))||
        !await legacyStillCurrent(tx,legacy))throw conflict();
      return result;
    });
  }
  async function enable(value:unknown,ctx:CommandContext) {
    const body=objectBody(value),keys=['expectedVersion','previewDigest','reason'];
    if(Object.keys(body).some(key=>!keys.includes(key))||keys.some(key=>!(key in body))||
      typeof body.expectedVersion!=='number'||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||
      typeof body.previewDigest!=='string'||!/^[a-f0-9]{64}$/.test(body.previewDigest)||
      typeof body.reason!=='string'||body.reason.trim()!==body.reason||body.reason.length<3||body.reason.length>500||/[\x00-\x1f\x7f]/.test(body.reason)||
      !ctx||!ctx.userId||!ctx.requestId||!/^[-A-Za-z0-9_.:]{1,200}$/.test(ctx.idempotencyKey))throw invalid();
    const crypto=options.crypto;
    const replay=async(tx:PgDriver)=>{
      const old=(await tx.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[ctx.userId,ctx.idempotencyKey]))).rows[0];
      if(!old)return null;
      const match=typeof old.request_hash==='string'?/^gateway-hmac-v1:([A-Za-z0-9_-]{1,80}):([a-f0-9]{64})$/.exec(old.request_hash):null;
      if(!crypto||!match||old.response_json===null||!crypto.verifyCommand(ctx.userId,'AI_GATEWAY_ACTIVATED',body,{keyId:match[1]!,digest:match[2]!}))throw conflict();
      return typeof old.response_json==='string'?JSON.parse(old.response_json):old.response_json;
    };
    const getPrior=()=>driver.withTransaction(async tx=>{
      const state=(await tx.query(query('SELECT enabled,version FROM ai_commerce_state WHERE singleton=true FOR SHARE'))).rows[0];if(!state)throw failed();
      const actor=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[ctx.userId]))).rows[0];
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
      return replay(tx);
    });
    const prior=await getPrior();
    if(prior!==null)return prior;
    const current=await preview();
    if(current.status==='BLOCKED'||!crypto||current.version!==body.expectedVersion||current.previewDigest!==body.previewDigest||!current.legacy) {
      const committed=await getPrior();if(committed!==null)return committed;
      if(current.status==='BLOCKED'||!crypto)return {...current,status:'BLOCKED' as const,
        reasons:!crypto?[...current.reasons,'ACTIVATION_CRYPTO_UNAVAILABLE']:current.reasons};
      throw conflict();
    }
    const legacy=current.legacy,signature=crypto.signCommand(ctx.userId,'AI_GATEWAY_ACTIVATED',body);
    return driver.withTransaction(async tx=>{
      await tx.query(query("SELECT set_config('lock_timeout','10s',true),set_config('statement_timeout','15s',true)"));
      await tx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x5341434f]));
      const state=(await tx.query(query('SELECT enabled,version FROM ai_commerce_state WHERE singleton=true FOR UPDATE'))).rows[0];
      if(!state)throw failed();
      const actor=(await tx.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE',[ctx.userId]))).rows[0];
      if(!actor||actor.role!=='ADMIN'||actor.status!=='ACTIVE')throw new ConsoleError(403,'FORBIDDEN','管理员身份已失效');
      const old=await replay(tx);if(old!==null)return old;
      if(booleanColumn(state.enabled,'state.enabled')||Number(state.version)!==body.expectedVersion)throw conflict();
      const inserted=await tx.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
        VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,
        [ctx.userId,ctx.idempotencyKey,`gateway-hmac-v1:${signature.keyId}:${signature.digest}`]));
      if(!inserted.rows.length)throw conflict();
      const resultCheck=await inspect(tx,legacy,String(body.previewDigest),Number(body.expectedVersion));
      if(resultCheck.reasons.length)throw conflict();
      for(const item of legacy.models) {
        const exists=await tx.query(query('SELECT id FROM ai_platform_models WHERE id=$1',[item.modelId]));
        if(exists.rows.length)throw conflict();
        const routeId=randomUUID();
        await tx.query(query('INSERT INTO ai_platform_models(id) VALUES($1)',[item.modelId]));
        await tx.query(query(`INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens,description)
          VALUES($1,1,$1,true,true,true,$2,'迁移自旧服务')`,[item.modelId,item.parameters.maxTokens]));
        await tx.query(query('INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES($1,$2,1,1)',[routeId,item.modelId]));
        await tx.query(query(`INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight,parameters,supports_stream_usage)
          VALUES($1,$2,$3,$4,true,0,1,$5::jsonb,false)`,[randomUUID(),routeId,legacy.connectionId,item.upstreamModelId,JSON.stringify(item.parameters)]));
        await tx.query(query('INSERT INTO ai_model_heads(model_id,route_id,version) VALUES($1,$2,1)',[item.modelId,routeId]));
      }
      const result={status:'ENABLED' as const,enabled:true,version:Number(body.expectedVersion)+1,defaultModelId:legacy.defaultModelId,
        freeModelIds:legacy.freeModelIds,freeDailyLimit:legacy.limits.userDailyLimit!,globalDailyLimit:legacy.limits.globalDailyLimit!,paused:legacy.paused};
      const baseline=await tx.query(query(`INSERT INTO ai_legacy_recipient_baseline(provider_id,connection_id,activation_version,preview_digest)
        SELECT provider_id,id,$2,$3 FROM admin_ai_provider_connections WHERE id=$1 RETURNING provider_id`,
        [legacy.connectionId,result.version,String(body.previewDigest)]));
      if(baseline.rows.length!==1)throw conflict();
      await tx.query(query(`UPDATE ai_commerce_state SET enabled=true,version=$1,default_model_id=$2,free_model_ids=$3::jsonb,
        free_daily_limit=$4,global_daily_limit=$5,paused=$6,updated_at=clock_timestamp() WHERE singleton=true`,
        [result.version,result.defaultModelId,JSON.stringify(result.freeModelIds),result.freeDailyLimit,result.globalDailyLimit,result.paused]));
      await tx.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_GATEWAY_ACTIVATED','platform-ai',$3,$4,$5::jsonb,$6::jsonb)`,
        [randomUUID(),ctx.userId,String(body.reason),ctx.requestId,JSON.stringify({enabled:false,version:body.expectedVersion}),JSON.stringify(result)]));
      await tx.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',[ctx.userId,ctx.idempotencyKey,JSON.stringify(result)]));
      // Proofs and expiry must survive the complete write set, not just its start.
      if((await inspect(tx,legacy,String(body.previewDigest),Number(body.expectedVersion))).reasons.length)throw conflict();
      return result;
    });
  }
  return {preview,enable,confirmCapabilities};
}
export type GatewayActivation=ReturnType<typeof createGatewayActivation>;
