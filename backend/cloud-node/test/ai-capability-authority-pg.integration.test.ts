import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase, verifyActivationStorage } from '../src/console/cli.js';
import { readFile } from 'node:fs/promises';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createGatewayActivation, createLegacyGatewayPreview } from '../src/ai/gatewayActivation.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';

const address=process.env.HOROSA_AUTHORITY_TEST_PG_URL;
if(!address)throw new Error('Explicit isolated capability-authority PostgreSQL URL required');
const url=new URL(address);
if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||url.port!=='55435'||url.username!=='horosa_test'||
  url.password||url.pathname!=='/horosa_test_ai_authority'||url.search||url.hash)throw new Error('Unsafe authority fixture address');
const pool=new pg.Pool({connectionString:address,max:12});
const driver=createNodePgDriver(pool);
const crypto=createProviderCrypto({currentEncryptionKeyId:'enc',encryptionKeys:{enc:Buffer.alloc(32,3)},
  currentCommandKeyId:'cmd',commandKeys:{cmd:Buffer.alloc(32,4)}});
const config={endpoint:'https://fixture.invalid/v1/chat/completions',apiKey:'synthetic-authority-secret',label:'Fixture',model:'model-a',timeoutMs:1000,tokenField:'max_tokens' as const};
const actor={userId:'admin',requestId:'request-1',idempotencyKey:'confirm-1'};
async function authorityFixture() {
  await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('admin','admin@example.test','ADMIN','ACTIVE')");
  await pool.query((await readFile(new URL('../migrations/ai/202611100001_chat_quota.sql',import.meta.url),'utf8')).split('-- Down Migration')[0]!);
  const registry=createProviderRegistry({driver,crypto});
  await registry.importLegacy(config);
  const legacyPreview=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['model-a','model-b']},
    limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}});
  return createGatewayActivation({driver,crypto,legacyPreview,verifyStorage:verifyActivationStorage,capabilityConfirmationEnabled:true});
}

describe('legacy capability authority on isolated PostgreSQL',()=>{
  beforeEach(async()=>{
    const identity=(await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port')).rows[0];
    expect(identity).toEqual({db:'horosa_test_ai_authority',role:'horosa_test',port:5432});
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({pool,allowBootstrap:true});
  },30_000);
  afterAll(()=>pool.end());

  it('rejects direct SQL changes to a previously probed connection and snapshot',async()=>{
    await pool.query(`INSERT INTO admin_ai_providers(id,name,revision) VALUES('provider','Fixture',1);
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
      VALUES('connection','provider',1,'Fixture','https://fixture.invalid','max_tokens',1000,'enc','nonce','cipher','tag');
      INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
      VALUES('snapshot','connection','["model"]',clock_timestamp(),clock_timestamp()+interval '1 minute')`);
    await expect(pool.query("UPDATE admin_ai_provider_connections SET base_url='https://other.invalid' WHERE id='connection'")).rejects.toThrow();
    await expect(pool.query("UPDATE admin_ai_provider_connections SET ciphertext='changed' WHERE id='connection'")).rejects.toThrow();
    await expect(pool.query("UPDATE admin_ai_provider_snapshots SET models='[\"other\"]' WHERE id='snapshot'")).rejects.toThrow();
    await expect(pool.query("DELETE FROM admin_ai_provider_snapshots WHERE id='snapshot'")).rejects.toThrow();
    await expect(pool.query("DELETE FROM admin_ai_provider_connections WHERE id='connection'")).rejects.toThrow();
    const replica=await pool.connect();
    try {
      await replica.query('BEGIN');await replica.query("SET LOCAL session_replication_role='replica'");
      await expect(replica.query("UPDATE admin_ai_provider_connections SET base_url='https://replica.invalid' WHERE id='connection'")).rejects.toThrow();
    } finally {await replica.query('ROLLBACK').catch(()=>undefined);replica.release();}
    expect((await pool.query("SELECT base_url,ciphertext FROM admin_ai_provider_connections WHERE id='connection'")).rows[0])
      .toEqual({base_url:'https://fixture.invalid',ciphertext:'cipher'});
  },30_000);

  it('records explicit mixed model capabilities with evidence, deduplicates retries, and blocks activation',async()=>{
    const activation=await authorityFixture();
    const before=await activation.preview();
    expect(before.legacy).not.toBeNull();
    const command={expectedVersion:before.version,previewDigest:before.previewDigest,reason:'Review fixture provider documentation',
      models:[{modelId:'model-a',upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:true,evidence:'Fixture documentation A'},
        {modelId:'model-b',upstreamModelId:'model-b',supportsChat:true,supportsAnalysis:false,evidence:'Fixture documentation B'}]};
    const service=activation as unknown as {confirmCapabilities:(value:unknown,ctx:typeof actor)=>Promise<unknown>};
    expect(typeof service.confirmCapabilities).toBe('function');
    const first=await service.confirmCapabilities(command,actor);
    expect(await service.confirmCapabilities(command,actor)).toEqual(first);
    const status=await activation.preview() as unknown as {status:string;reasons:string[];capabilities:Array<{modelId:string;status:string}>};
    expect(status.status).toBe('BLOCKED');
    expect(status.reasons).toContain('LEGACY_CAPABILITIES_UNSUPPORTED');
    expect(status.capabilities).toEqual(expect.arrayContaining([expect.objectContaining({modelId:'model-a',status:'SUPPORTED'}),expect.objectContaining({modelId:'model-b',status:'UNSUPPORTED'})]));
    const stored=await pool.query("SELECT count(*)::int AS n FROM ai_legacy_capability_attestations");
    expect(stored.rows[0].n).toBe(2);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_LEGACY_CAPABILITY_CONFIRMED'")).rows[0].n).toBe(1);
    await expect(pool.query("UPDATE ai_legacy_capability_attestations SET evidence='fabricated'" )).rejects.toThrow();
    await expect(pool.query("DELETE FROM admin_audit_events WHERE action='AI_LEGACY_CAPABILITY_CONFIRMED'" )).rejects.toThrow();
    await expect(service.confirmCapabilities({...command,reason:'Changed request'},actor)).rejects.toMatchObject({status:409});
    await pool.query("UPDATE accounts SET role='USER' WHERE id='admin'");
    await expect(service.confirmCapabilities(command,actor)).rejects.toMatchObject({status:403});
    const revoked=await activation.preview();
    expect(revoked.capabilities.every(item=>item.status==='UNVERIFIED')).toBe(true);
    expect(revoked.reasons).toContain('LEGACY_CAPABILITIES_UNVERIFIED');
  },60_000);

  it('rejects a stale version, missing evidence and forged database evidence',async()=>{
    const activation=await authorityFixture(),before=await activation.preview();
    const model={modelId:'model-a',upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:true,evidence:'Documentation reference A'};
    const command={expectedVersion:before.version,previewDigest:before.previewDigest,reason:'Document model capability',models:[model]};
    const inactive={providerId:'inactive-provider',connectionId:'inactive-connection',baseUrl:'https://inactive.invalid/v1'};
    const inactiveKey='synthetic-inactive-provider-key';
    const sealed=crypto.seal(inactive,inactiveKey);
    await pool.query("INSERT INTO admin_ai_providers(id,name,revision) VALUES($1,'Inactive fixture',1)",[inactive.providerId]);
    await pool.query(`INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
      VALUES($1,$2,1,'Inactive fixture',$3,'max_tokens',1000,$4,$5,$6,$7)`,
      [inactive.connectionId,inactive.providerId,inactive.baseUrl,sealed.keyId,sealed.nonce,sealed.ciphertext,sealed.tag]);
    await expect(activation.confirmCapabilities({...command,models:[{...model,evidence:''}]},actor)).rejects.toMatchObject({status:400});
    await expect(activation.confirmCapabilities({...command,models:[{...model,evidence:`Accidentally pasted ${config.apiKey}`}]},actor)).rejects.toMatchObject({status:400});
    await expect(activation.confirmCapabilities({...command,reason:`Accidentally pasted ${config.apiKey}`},actor)).rejects.toMatchObject({status:400});
    let credentialSentToDatabase=false;
    const observed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
      query:async q=>{if(JSON.stringify(q.values??[]).includes(config.apiKey))credentialSentToDatabase=true;return tx.query(q);}
    }))};
    const guarded=createGatewayActivation({driver:observed,crypto,verifyStorage:verifyActivationStorage,
      legacyPreview:async()=>before.legacy!,capabilityConfirmationEnabled:true});
    await expect(guarded.confirmCapabilities(command,{...actor,idempotencyKey:`attempt-${config.apiKey}`})).rejects.toMatchObject({status:400});
    expect(credentialSentToDatabase).toBe(false);
    await expect(activation.confirmCapabilities({...command,models:[{...model,evidence:`Accidentally pasted ${inactiveKey}`}]},actor)).rejects.toMatchObject({status:400});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_legacy_capability_attestations')).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_LEGACY_CAPABILITY_CONFIRMED'")).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands')).rows[0].n).toBe(0);
    await pool.query('UPDATE ai_commerce_state SET version=version+1 WHERE singleton=true');
    await expect(activation.confirmCapabilities(command,actor)).rejects.toMatchObject({status:409});
    const current=await activation.preview();
    const fresh={...command,expectedVersion:current.version,previewDigest:current.previewDigest};
    await activation.confirmCapabilities(fresh,actor);
    await pool.query(`INSERT INTO ai_legacy_capability_attestations(id,preview_digest,state_version,connection_id,snapshot_id,model_id,
      upstream_model_id,supports_chat,supports_analysis,evidence,reason,actor_id,request_id,audit_id,signed_key_id,signature,created_at)
      SELECT 'forged',preview_digest,state_version,connection_id,snapshot_id,model_id,upstream_model_id,true,true,'Forged reference',reason,
        actor_id,request_id,audit_id,signed_key_id,repeat('0',64),clock_timestamp()+interval '1 second'
      FROM ai_legacy_capability_attestations LIMIT 1`);
    const result=await activation.preview();
    expect(result.capabilities.find(item=>item.modelId==='model-a')?.status).toBe('UNVERIFIED');
    expect(result.capabilities.find(item=>item.modelId==='model-b')?.status).toBe('MISSING');
    expect(result.reasons).toContain('LEGACY_CAPABILITIES_UNVERIFIED');
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    const unknownCrypto=createProviderCrypto({currentEncryptionKeyId:'unavailable',encryptionKeys:{unavailable:Buffer.alloc(32,5)},
      currentCommandKeyId:'other-cmd',commandKeys:{'other-cmd':Buffer.alloc(32,6)}});
    const unreadable={providerId:'unreadable-provider',connectionId:'unreadable-connection',baseUrl:'https://unreadable.invalid/v1'};
    const unreadableSealed=unknownCrypto.seal(unreadable,'synthetic-unreadable-key');
    await pool.query("INSERT INTO admin_ai_providers(id,name,revision) VALUES($1,'Unreadable fixture',1)",[unreadable.providerId]);
    await pool.query(`INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
      VALUES($1,$2,1,'Unreadable fixture',$3,'max_tokens',1000,$4,$5,$6,$7)`,
      [unreadable.connectionId,unreadable.providerId,unreadable.baseUrl,unreadableSealed.keyId,unreadableSealed.nonce,unreadableSealed.ciphertext,unreadableSealed.tag]);
    await expect(activation.confirmCapabilities(fresh,{...actor,idempotencyKey:'unreadable-key-test'})).rejects.toMatchObject({status:503});
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_LEGACY_CAPABILITY_CONFIRMED'")).rows[0].n).toBe(1);
  },180_000);

  it('fails closed when checking configured credentials cannot acquire its table lock',async()=>{
    const activation=await authorityFixture(),before=await activation.preview();
    const bounded:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
      query:q=>tx.query(q.text.includes("set_config('lock_timeout','10s'")?{...q,text:q.text.replace("'10s'","'250ms'")}:q)
    }))};
    const guarded=createGatewayActivation({driver:bounded,crypto,verifyStorage:verifyActivationStorage,
      legacyPreview:async()=>before.legacy!,capabilityConfirmationEnabled:true});
    const blocker=await pool.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE public.admin_ai_provider_connections IN ROW EXCLUSIVE MODE');
      await expect(guarded.confirmCapabilities({expectedVersion:before.version,previewDigest:before.previewDigest,reason:'Fixture review',models:[{
        modelId:'model-a',upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:true,evidence:'Fixture reference'}]},actor))
        .rejects.toMatchObject({status:503});
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_legacy_capability_attestations')).rows[0].n).toBe(0);
    } finally {await blocker.query('ROLLBACK').catch(()=>undefined);blocker.release();}
  },60_000);

  it('holds identity guards from before the real probe until the preview is built',async()=>{
    await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('admin','admin@example.test','ADMIN','ACTIVE')");
    const registry=createProviderRegistry({driver,crypto});
    const imported=await registry.importLegacy(config);
    await pool.query(`INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
      VALUES('earlier',$1,'["old"]',clock_timestamp()-interval '2 seconds',clock_timestamp()+interval '30 seconds')`,[imported.connectionId]);
    let entered!:()=>void,release!:()=>void;
    const inProbe=new Promise<void>(resolve=>{entered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
    const preview=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>{entered();await gate;return ['model-a'];}},
      limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}});
    const pending=preview();
    await inProbe;
    const client=await pool.connect();
    try {
      const blocked=async(sql:string,values:unknown[]=[])=>{
        await client.query('BEGIN');await client.query("SET LOCAL lock_timeout='250ms'");
        await expect(client.query(sql,values)).rejects.toMatchObject({code:'55P03'});
        await client.query('ROLLBACK');
      };
      await blocked("UPDATE admin_ai_provider_connections SET base_url='https://other.invalid' WHERE id=$1",[imported.connectionId]);
      await blocked("UPDATE admin_ai_provider_connections SET ciphertext='changed' WHERE id=$1",[imported.connectionId]);
      await expect(pool.query("UPDATE admin_ai_provider_snapshots SET models='[\"fake\"]' WHERE id='earlier'")).rejects.toThrow();
      await blocked('ALTER TABLE admin_ai_provider_connections DISABLE TRIGGER ai_authority_connection_immutable');
      await blocked('ALTER TABLE admin_ai_provider_snapshots DISABLE TRIGGER ai_authority_snapshot_immutable');
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();release();}
    const result=await pending;
    expect(result.freeModelIds).toEqual(['model-a']);
    expect(JSON.stringify(result)).not.toContain(config.apiKey);
  },60_000);

  it('rejects a resealed connection changed after the probe even if database guards were restored',async()=>{
    const activation=await authorityFixture(),before=await activation.preview();
    const connectionId=before.legacy!.connectionId;
    const connection=(await pool.query('SELECT provider_id,base_url FROM admin_ai_provider_connections WHERE id=$1',[connectionId])).rows[0];
    const replacement=crypto.seal({providerId:connection.provider_id,connectionId,baseUrl:connection.base_url},'different-synthetic-secret');
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('ALTER TABLE admin_ai_provider_connections DISABLE TRIGGER ai_authority_connection_immutable');
      await client.query('UPDATE admin_ai_provider_connections SET encryption_key_id=$2,nonce=$3,ciphertext=$4,tag=$5 WHERE id=$1',
        [connectionId,replacement.keyId,replacement.nonce,replacement.ciphertext,replacement.tag]);
      await client.query('ALTER TABLE admin_ai_provider_connections ENABLE ALWAYS TRIGGER ai_authority_connection_immutable');
      await client.query('COMMIT');
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
    // Model the authenticated AI-service response already delivered to the
    // console just before the concurrent database write.
    const received=createGatewayActivation({driver,crypto,verifyStorage:verifyActivationStorage,legacyPreview:async()=>before.legacy!,capabilityConfirmationEnabled:true});
    const command={expectedVersion:before.version,previewDigest:before.previewDigest,reason:'Verify fixture evidence',models:[{
      modelId:'model-a',upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:true,evidence:'Fixture documentation A'}]};
    await expect(received.confirmCapabilities(command,actor)).rejects.toMatchObject({status:409});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_legacy_capability_attestations')).rows[0].n).toBe(0);
  },60_000);

  it('rejects an altered directory snapshot after the service returned its preview',async()=>{
    const activation=await authorityFixture(),before=await activation.preview();
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('ALTER TABLE admin_ai_provider_snapshots DISABLE TRIGGER ai_authority_snapshot_immutable');
      await client.query("UPDATE admin_ai_provider_snapshots SET models='[\"model-a\",\"model-b\",\"fake\"]' WHERE id=$1",[before.legacy!.snapshotId]);
      await client.query('ALTER TABLE admin_ai_provider_snapshots ENABLE ALWAYS TRIGGER ai_authority_snapshot_immutable');
      await client.query('COMMIT');
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
    const received=createGatewayActivation({driver,crypto,verifyStorage:verifyActivationStorage,legacyPreview:async()=>before.legacy!,capabilityConfirmationEnabled:true});
    await expect(received.confirmCapabilities({expectedVersion:before.version,previewDigest:before.previewDigest,reason:'Verify fixture evidence',models:[{
      modelId:'model-a',upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:true,evidence:'Fixture documentation A'}]},actor)).rejects.toMatchObject({status:409});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_legacy_capability_attestations')).rows[0].n).toBe(0);
  },60_000);

  it('fences account revocation and evidence mutation until the activation transaction commits',async()=>{
    const first=await authorityFixture(),current=await first.preview(),legacy=current.legacy!;
    const all=legacy.models.map(model=>({modelId:model.modelId,upstreamModelId:model.upstreamModelId,
      supportsChat:true,supportsAnalysis:true,evidence:`Official documentation for ${model.modelId}`}));
    await first.confirmCapabilities({expectedVersion:current.version,previewDigest:current.previewDigest,reason:'Review all fixture capabilities',models:all},actor);
    let checkEntered!:()=>void,release!:()=>void;
    const entered=new Promise<void>(resolve=>{checkEntered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
    let pauseOnce=true,inCommit=false;
    const observed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
      query:async q=>{
        const result=await tx.query(q);
        if(q.text.includes('SELECT enabled,version FROM ai_commerce_state')&&q.text.includes('FOR UPDATE'))inCommit=true;
        if(inCommit&&pauseOnce&&q.text.includes('SELECT role,status FROM accounts')&&q.text.includes('FOR SHARE')) {
          pauseOnce=false;checkEntered();await gate;
        }
        return result;
      }
    }))};
    let readinessCount=0;
    const readiness=async(_tx:PgDriver,digest:string)=>{
      const observedAt=new Date().toISOString(),validUntil=new Date(Date.now()+30_000).toISOString();
      readinessCount++;
      return {authoritative:true,admissionFenced:true,generation:'synthetic-only',observedAt,validUntil,expectedInstanceIds:['fixture'],
        instances:[{id:'fixture',previewDigest:digest,ready:true,observedAt,validUntil}]};
    };
    const activation=createGatewayActivation({driver:observed,crypto,legacyPreview:async()=>legacy,verifyStorage:verifyActivationStorage,readiness});
    const preview=await activation.preview();expect(preview.status).toBe('READY');
    const pending=activation.enable({expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Enable fixture only'},
      {userId:'admin',requestId:'enable',idempotencyKey:'enable-fixture'});
    await entered;
    const contender=await pool.connect();
    try {
      await contender.query('BEGIN');await contender.query("SET LOCAL lock_timeout='250ms'");
      await expect(contender.query("UPDATE accounts SET role='USER' WHERE id='admin'")).rejects.toMatchObject({code:'55P03'});
      await contender.query('ROLLBACK');
      await contender.query('BEGIN');await contender.query("SET LOCAL lock_timeout='250ms'");
      await expect(contender.query("UPDATE ai_legacy_capability_attestations SET supports_analysis=false")).rejects.toMatchObject({code:'55P03'});
      await contender.query('ROLLBACK');
    } finally {await contender.query('ROLLBACK').catch(()=>undefined);contender.release();release();}
    expect((await pending).status).toBe('ENABLED');
    expect(readinessCount).toBeGreaterThanOrEqual(3);
  },120_000);

  it('detects authority migration hash and trigger drift without changing historical data',async()=>{
    const activation=await authorityFixture(),before=await activation.preview();
    const id=before.legacy!.connectionId;
    const original=(await pool.query("SELECT sha256 FROM admin_schema_migrations WHERE name='console/008_ai_capability_authority.sql'")).rows[0].sha256;
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/008_ai_capability_authority.sql'");
    await expect(migrateConsoleDatabase({pool,allowBootstrap:false})).rejects.toThrow(/hash|drift/i);
    expect((await activation.preview()).status).toBe('BLOCKED');
    await pool.query("UPDATE admin_schema_migrations SET sha256=$1 WHERE name='console/008_ai_capability_authority.sql'",[original]);
    await pool.query('ALTER TABLE admin_ai_provider_connections DISABLE TRIGGER ai_authority_connection_immutable');
    try {
      await expect(migrateConsoleDatabase({pool,allowBootstrap:false})).rejects.toThrow(/trigger|incompatible/i);
      const blocked=await activation.preview();
      expect(blocked.status).toBe('BLOCKED');
      expect(blocked.reasons).toContain('LIVE_LEGACY_PREVIEW_UNAVAILABLE');
      expect((await pool.query('SELECT count(*)::int AS n FROM admin_ai_provider_connections WHERE id=$1',[id])).rows[0].n).toBe(1);
    } finally {await pool.query('ALTER TABLE admin_ai_provider_connections ENABLE ALWAYS TRIGGER ai_authority_connection_immutable');}
  },120_000);

  it('requires a real console session for capability confirmation',async()=>{
    const activation=await authorityFixture();
    await pool.query("UPDATE accounts SET password_hash=$1,created_at=now(),display_name='Fixture' WHERE id='admin'",[await hashPassword('Synthetic-Authority-Fixture9',4)]);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-authority-jwt-secret-32-bytes',HOROSA_BCRYPT_COST:'4'}});
    const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199'],gatewayActivation:activation});
    try {
      const url='/api/v2/admin/console/ai/activation/capabilities';
      expect((await app.inject({method:'POST',url,payload:{}})).statusCode).toBe(401);
      const login=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:'admin@example.test',password:'Synthetic-Authority-Fixture9',platform:'native'}});
      expect(login.statusCode).toBe(200);
      const headers={authorization:`Bearer ${login.json().accessToken}`};
      const usageUrl='/api/v2/admin/console/ai/usage';
      expect((await app.inject({method:'GET',url:usageUrl})).statusCode).toBe(401);
      const usage=await app.inject({method:'GET',url:usageUrl,headers});
      expect(usage.statusCode).toBe(200);
      expect(usage.json().items).toEqual([]);
      const resolveUrl='/api/v2/admin/console/ai/usage/fixture-call/resolve';
      expect((await app.inject({method:'POST',url:resolveUrl,payload:{decision:'SETTLED',reason:'Fixture review'}})).statusCode).toBe(401);
      expect((await app.inject({method:'POST',url:resolveUrl,headers:{...headers,'idempotency-key':'missing-secret'},
        payload:{decision:'SETTLED',reason:'Fixture review'}})).statusCode).toBe(503);
      const response=await app.inject({method:'GET',url:'/api/v2/admin/console/ai/activation/preview',headers});
      expect(response.statusCode).toBe(200);
      const current=response.json();
      expect(current.status).toBe('BLOCKED');
      expect(current.capabilities).toEqual(expect.arrayContaining([expect.objectContaining({modelId:'model-a',status:'MISSING'})]));
      // This is the production default: no opt-in means an authenticated HTTP
      // request cannot write capability evidence, even when every input is valid.
      const closed=createGatewayActivation({driver,crypto,verifyStorage:verifyActivationStorage,legacyPreview:async()=>current.legacy});
      const closedApp=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199'],gatewayActivation:closed});
      try {
        const closedResponse=await closedApp.inject({method:'POST',url,headers:{...headers,'idempotency-key':'closed-confirm'},payload:{
          expectedVersion:current.version,previewDigest:current.previewDigest,reason:'Verify fixture documentation',models:[{modelId:'model-a',
            upstreamModelId:'model-a',supportsChat:true,supportsAnalysis:false,evidence:'Fixture capability documentation'}]}});
        expect(closedResponse.statusCode).toBe(503);
        expect(closedResponse.json().code).toBe('AI_CAPABILITY_CONFIRMATION_UNAVAILABLE');
        expect((await pool.query('SELECT count(*)::int AS n FROM ai_legacy_capability_attestations')).rows[0].n).toBe(0);
      } finally {await closedApp.close();}
      const saved=await app.inject({method:'POST',url,headers:{...headers,'idempotency-key':'http-confirm'},payload:{expectedVersion:current.version,
        previewDigest:current.previewDigest,reason:'Verify fixture documentation',models:[{modelId:'model-a',upstreamModelId:'model-a',
          supportsChat:true,supportsAnalysis:false,evidence:'Fixture capability documentation'}]}});
      expect(saved.statusCode).toBe(200);
      expect(saved.json().status).toBe('CONFIRMED');
      expect(saved.body).not.toContain(config.apiKey);
      const forged=await app.inject({method:'POST',url:'/api/v2/admin/console/ai/activation',headers:{...headers,'idempotency-key':'forged-readiness'},
        payload:{expectedVersion:current.version,previewDigest:current.previewDigest,reason:'Fixture activation',readiness:true}});
      expect(forged.statusCode).toBe(400);
      const blocked=await app.inject({method:'POST',url:'/api/v2/admin/console/ai/activation',headers:{...headers,'idempotency-key':'blocked-activation'},
        payload:{expectedVersion:current.version,previewDigest:current.previewDigest,reason:'Fixture activation'}});
      expect(blocked.statusCode).toBe(200);
      expect(blocked.json().status).toBe('BLOCKED');
      expect(blocked.json().reasons).toContain('AUTHORITATIVE_INVENTORY_UNAVAILABLE');
    } finally {await app.close();}
  },60_000);
});
