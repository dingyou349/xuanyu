import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import type { AiConfig } from '../src/ai/config.js';
import { createAiGateway, createAiGatewayAdmin } from '../src/ai/gateway.js';
import { migrateConsoleDatabase, verifyActivationStorage } from '../src/console/cli.js';
import { createAiUsageLedger } from '../src/ai/usageLedger.js';
import { createModelPolicyAdmin } from '../src/console/modelPolicyAdmin.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createLegacyGatewayPreview, createGatewayActivation, type LegacyGatewayPreview } from '../src/ai/gatewayActivation.js';
import { createInternalLegacyPreview, createInternalModelServer } from '../src/ai/internalModelChannel.js';

const address=process.env.HOROSA_GATEWAY_TEST_PG_URL;
if (!address) throw new Error('Explicit isolated gateway PostgreSQL URL required');
const url=new URL(address);
const fixtureDatabase=url.pathname.slice(1);
if (url.protocol!=='postgresql:' || url.hostname!=='127.0.0.1' || url.port!=='55435' ||
    url.username!=='horosa_test' || url.password || !['horosa_test_ai_gateway','horosa_test_ai_authority_gateway'].includes(fixtureDatabase) || url.search || url.hash)
  throw new Error('Unsafe gateway fixture address');
const pool=new pg.Pool({connectionString:address,max:12});
const driver=createNodePgDriver(pool);
const crypto=createProviderCrypto({currentEncryptionKeyId:'fixture-enc',encryptionKeys:{'fixture-enc':Buffer.alloc(32,7)},
  currentCommandKeyId:'fixture-cmd',commandKeys:{'fixture-cmd':Buffer.alloc(32,8)}});
const config:AiConfig={endpoint:'https://fixture.invalid/v1/chat/completions',apiKey:'synthetic-provider-credential',
  label:'Synthetic provider',model:'fixture-model',timeoutMs:1000,tokenField:'max_tokens'};

async function reset():Promise<void> {
  const identity=(await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port')).rows[0];
  expect(identity).toEqual({db:fixtureDatabase,role:'horosa_test',port:5432});
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  for (const name of ['1700000000000_baseline.sql','console/001_console.sql','console/002_product_version.sql',
    'console/003_model_policy.sql','console/004_ai_providers.sql','console/005_ai_commerce.sql','ai/202611100001_chat_quota.sql']) {
    await pool.query((await readFile(new URL(`../migrations/${name}`,import.meta.url),'utf8')).split('-- Down Migration')[0]!);
  }
  await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('admin','admin@example.test','ADMIN','ACTIVE')");
}

function observedDriver(pauseRegistry:boolean):{wrapped:PgTransactionalDriver;entered:Promise<void>;release:()=>void} {
  let enter!:()=>void,release!:()=>void;
  const entered=new Promise<void>(resolve=>{enter=resolve;}), gate=new Promise<void>(resolve=>{release=resolve;});
  let paused=false;
  const wrapped:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
    query:async q=>{
      const result=await tx.query(q);
      if(pauseRegistry && !paused && q.text.includes('SELECT enabled,active_connection_id,active_policy_id FROM admin_ai_provider_registry') && q.text.includes('FOR UPDATE')) {
        paused=true;enter();await gate;
      }
      return result;
    }
  }))};
  return {wrapped,entered,release};
}
function shadowPreviewDriver():PgTransactionalDriver {
  const shadow=async(tx:PgDriver)=>{await tx.query({text:'SET LOCAL search_path TO consent_shadow,public,pg_catalog,pg_temp'});};
  return {
    query:q=>driver.withTransaction(async tx=>{await shadow(tx);return tx.query(q);}),
    withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(async tx=>{await shadow(tx);return work(tx);})
  };
}
async function waitForRegistryWait():Promise<void> {
  for(let i=0;i<150;i++) {
    const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
      AND wait_event_type='Lock' AND query LIKE '%admin_ai_provider_registry%FOR UPDATE%'`)).rows[0];
    if(row.n>0)return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Expected a real registry lock wait');
}
async function seedRoutes():Promise<void> {
  // Exercise previews against the real registered installation, including the
  // authority migration and its append-only provider records.
  await migrateConsoleDatabase({pool,allowBootstrap:false});
  await pool.query(`INSERT INTO accounts(id,email,role,status) VALUES('user','user@example.test','USER','ACTIVE');
    UPDATE ai_commerce_state SET enabled=true,free_model_ids='["model"]';
    INSERT INTO ai_platform_models(id) VALUES('model');
    INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
      VALUES('model',1,'Model',true,true,true,512);
    INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route-1','model',1,1);
    INSERT INTO ai_model_heads(model_id,route_id,version) VALUES('model','route-1',1);
    INSERT INTO admin_ai_providers(id,name,revision) VALUES('provider-a','Provider A',1),('provider-b','Provider B',1),('provider-c','Provider C',1)`);
  for(const suffix of ['a','b','c']) {
    const providerId=`provider-${suffix}`,connectionId=`connection-${suffix}`,baseUrl=`https://fixture-${suffix}.invalid`;
    const sealed=crypto.seal({providerId,connectionId,baseUrl},'synthetic-provider-credential');
    await pool.query(`INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
      VALUES($1,$2,1,$3,$4,'max_tokens',1000,$5,$6,$7,$8)`,
      [connectionId,providerId,`Provider ${suffix.toUpperCase()}`,baseUrl,sealed.keyId,sealed.nonce,sealed.ciphertext,sealed.tag]);
  }
  await pool.query(`
    INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at) VALUES
      ('snapshot-a','connection-a','["upstream-a"]',now()-interval '1 second',now()+interval '1 hour'),
      ('snapshot-b','connection-b','["upstream-b"]',now()-interval '1 second',now()+interval '1 hour'),
      ('snapshot-c','connection-c','["upstream-c"]',now()-interval '2 minutes',now()-interval '1 minute');
    INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight) VALUES
      ('mapping-a','route-1','connection-a','upstream-a',true,10,1),
      ('mapping-b','route-1','connection-b','upstream-b',true,10,3),
      ('mapping-c','route-1','connection-c','upstream-c',true,99,1)`);
}

async function appendFixtureSnapshot(suffix:'a'|'b'|'c',kind:'fresh'|'expired'|'other'):Promise<void> {
  // Each replacement is later than the fixture seed. An expired replacement
  // has a short, already elapsed lifetime and still satisfies expires>fetched.
  await pool.query(`INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
    VALUES($1,$2,$3::jsonb,clock_timestamp()-interval '10 milliseconds',
      CASE WHEN $4 THEN clock_timestamp()-interval '1 millisecond' ELSE clock_timestamp()+interval '1 hour' END)`,
    [`snapshot-${suffix}-${kind}`,`connection-${suffix}`,JSON.stringify(kind==='other'?['other-model']:[`upstream-${suffix}`]),kind==='expired']);
}

async function seedConsentPaidBenefit():Promise<void> {
  await pool.query(`UPDATE ai_commerce_state SET free_model_ids='[]';
    INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES('consent-product','Synthetic plan',100,30,true);
    INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json)
      VALUES('consent-product',1,'AI_ONLY','{"dailyUnits":3,"modelUnits":{"model":1}}');
    INSERT INTO purchase_orders(id,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version)
      VALUES('consent-order','user','consent-product','Synthetic plan',100,30,'PAID',false,0);
    INSERT INTO entitlements(id,order_id,user_id,product_id,starts_at,expires_at,revoked)
      VALUES('consent-entitlement','consent-order','user','consent-product',now()-interval '1 day',now()+interval '1 day',false);
    INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json)
      VALUES('consent-order','user','consent-product',1,'AI_ONLY','Synthetic plan',100,30,'{"dailyUnits":3,"modelUnits":{"model":1}}');
    INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id)
      VALUES('consent-benefit','user','consent-product','consent-entitlement','consent-order')`);
}

async function publishConsentFixtureModel(version:number,enabled:boolean,supportsChat:boolean,supportsAnalysis:boolean):Promise<void> {
  const route=`consent-route-${version}`;
  await pool.query(`INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
      VALUES('model',$1,'Synthetic model',$2,$3,$4,512)`,[version,enabled,supportsChat,supportsAnalysis]);
  await pool.query("INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES($1,'model',$2,$2)",[route,version]);
  await pool.query(`INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
      SELECT id || '-' || $1::text,$2,connection_id,upstream_model_id,enabled,priority,weight FROM ai_route_mappings WHERE route_id='route-1'`,[version,route]);
  await pool.query("UPDATE ai_model_heads SET route_id=$1,version=$2 WHERE model_id='model'",[route,version]);
}

async function waitForConsentAccountLock():Promise<void> {
  for(let i=0;i<150;i++) {
    const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
      AND wait_event_type='Lock' AND query LIKE '%FROM accounts WHERE id=%FOR SHARE%'`)).rows[0];
    if(row.n>0)return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Expected a real account lock wait in consent preview');
}

async function expectConsentError(work:()=>Promise<unknown>,code:string):Promise<void> {
  let found:unknown;
  try { await work(); } catch(error) { found=error; }
  // Do not include a successful preview or its signed token in test output.
  const actual=found && typeof found==='object' && 'code' in found ? (found as {code:unknown}).code : null;
  expect(actual).toBe(code);
}

const syntheticCapabilities=async(_tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({
  previewDigest:digest,connectionId:legacy.connectionId,snapshotId:legacy.snapshotId,
  observedAt:new Date().toISOString(),validUntil:new Date(Date.now()+30_000).toISOString(),
  models:legacy.models.map(item=>({modelId:item.modelId,upstreamModelId:item.upstreamModelId,supportsChat:true,supportsAnalysis:true}))
});
const syntheticReadiness=async(_tx:PgDriver,digest:string)=>{
  const observedAt=new Date().toISOString(),validUntil=new Date(Date.now()+30_000).toISOString();
  return {authoritative:true,admissionFenced:true,generation:'synthetic-inventory',observedAt,validUntil,expectedInstanceIds:['one','two'],
    instances:['one','two'].map(id=>({id,previewDigest:digest,ready:true,observedAt,validUntil}))};
};
async function syntheticLegacy() {
  const registry=createProviderRegistry({driver,crypto});
  await registry.importLegacy(config);
  return createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model','second-model']},
    limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}})();
}
async function publishRouteWithoutC() {
  const admin=createAiGatewayAdmin({driver,crypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
  return admin.saveModel({modelId:'model',expectedVersion:1,displayName:'Model v2',enabled:true,supportsChat:true,supportsAnalysis:true,
    maxOutputTokens:512,description:'Fixture',mappings:[{connectionId:'connection-a',snapshotId:'snapshot-a',upstreamModelId:'upstream-a',
      enabled:true,priority:10,weight:1,parameters:{maxTokens:256},supportsStreamUsage:false}],reason:'Publish synthetic route'},
    {userId:'admin',requestId:'round-1',idempotencyKey:'route-v2'});
}
async function queuedCall(key:string) {
  await seedRoutes();
  const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
  const ledger=createAiUsageLedger({driver,secret:'synthetic-ledger-key-for-tests-only-32-bytes',unclaimedReservationTtlMs:60_000,
    resolveRoute:(tx,input)=>gateway.resolveRoute(tx,input),validateDispatch:(tx,input)=>gateway.validateDispatch(tx,input)});
  const consent=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
  const call=await ledger.reserve({userId:'user',model:'model',operation:'chat',key,requestDigest:'a'.repeat(64),consentToken:consent.consentToken});
  return {ledger,call,lease:await ledger.claim(call.id,'worker',30_000)};
}
function fastLockDriver(failedStatements:string[]=[]):PgTransactionalDriver {
  return {query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
    query:async q=>{
      try {return await (q.text.includes("set_config('lock_timeout','10s'")
        ?tx.query({text:"SELECT set_config('lock_timeout','300ms',true),set_config('statement_timeout','5s',true)"})
        :tx.query(q));
      } catch(error) {failedStatements.push(q.text);throw error;}
    }
  }))};
}
async function rawLockTimeout(sql:string):Promise<string|undefined> {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout='100ms'");
    try {await client.query(sql);return 'not-blocked';} catch(error) {return (error as {code?:string}).code;}
  } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
}

describe('AI gateway on isolated PostgreSQL',()=>{
  beforeEach(reset,30_000);
  afterAll(()=>pool.end());

  it('blocks activation when the durable request migration hash drifts',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,
      verifyStorage:async()=>true,readiness:syntheticReadiness,capabilities:syntheticCapabilities});
    expect((await activation.preview()).status).toBe('READY');
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/007_ai_requests.sql'");
    const result=await activation.preview();
    expect(result.status).toBe('BLOCKED');
    expect(result.reasons).toContain('MIGRATION_HASH_MISMATCH');
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
  },30_000);

  it('requires a console session to read the current product AI rule',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    await pool.query("INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES('fixture-product','Fixture',100,30,true)");
    const password='Synthetic-Console-Fixture9';
    await pool.query("UPDATE accounts SET password_hash=$1,created_at=now(),display_name='Fixture' WHERE id='admin'",[await hashPassword(password,4)]);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-jwt-secret-at-least-32-bytes',HOROSA_BCRYPT_COST:'4'}});
    const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199']});
    try {
      const url='/api/v2/admin/console/products/fixture-product/ai-rule';
      expect((await app.inject({method:'GET',url})).statusCode).toBe(401);
      const login=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:'admin@example.test',password,platform:'native'}});
      expect(login.statusCode).toBe(200);
      const response=await app.inject({method:'GET',url,headers:{authorization:`Bearer ${login.json().accessToken}`}});
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({productType:'MEMBERSHIP',ruleVersion:null,aiRule:null});
    } finally {await app.close();}
  },30_000);

  it('requires a console session to list typed benefits',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const password='Synthetic-Console-Fixture9';
    await pool.query("UPDATE accounts SET password_hash=$1,created_at=now(),display_name='Fixture' WHERE id='admin'",[await hashPassword(password,4)]);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-jwt-secret-at-least-32-bytes',HOROSA_BCRYPT_COST:'4'}});
    const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199']});
    try {
      const url='/api/v2/admin/console/benefits';
      expect((await app.inject({method:'GET',url})).statusCode).toBe(401);
      const login=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:'admin@example.test',password,platform:'native'}});
      expect(login.statusCode).toBe(200);
      const response=await app.inject({method:'GET',url,headers:{authorization:`Bearer ${login.json().accessToken}`}});
      expect(response.statusCode).toBe(200);
      expect(response.json().items).toEqual([]);
    } finally {await app.close();}
  },30_000);

  it('keeps legacy routing pinned to the activated recipient when another provider is added',async()=>{
    await seedRoutes();
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    await pool.query("INSERT INTO ai_legacy_recipient_baseline(provider_id,connection_id,activation_version,preview_digest) VALUES('provider-a','connection-a',1,repeat('a',64))");
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0.9});
    const legacy=gateway as typeof gateway & {
      resolveLegacyRoute(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis'}):Promise<{routeId:string;mappingId:string;providerIds:string[]}>;
      validateLegacyDispatch(tx:PgDriver,input:{userId:string;model:string;operation:'chat'|'analysis';routeId:string;providerIds:string[]}):Promise<boolean>;
    };
    expect(legacy.resolveLegacyRoute).toBeTypeOf('function');
    for(const operation of ['chat','analysis'] as const) {
      const input={userId:'user',model:'model',operation};
      const route=await driver.withTransaction(tx=>legacy.resolveLegacyRoute(tx,input));
      expect(route).toEqual({routeId:'route-1',mappingId:'mapping-a',providerIds:['provider-a']});
      expect(await driver.withTransaction(tx=>legacy.validateLegacyDispatch(tx,{...input,routeId:route.routeId,providerIds:route.providerIds}))).toBe(true);
    }
    await pool.query("UPDATE admin_ai_providers SET deleted_at=now() WHERE id='provider-a'");
    await expect(driver.withTransaction(tx=>legacy.resolveLegacyRoute(tx,{userId:'user',model:'model',operation:'chat'}))).rejects.toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
  },30_000);

  it('serializes concurrent legacy import and adoption without a PostgreSQL deadlock',async()=>{
    const importer=observedDriver(true), adopter=observedDriver(false);
    const importService=createProviderRegistry({driver:importer.wrapped,crypto});
    const adoptService=createProviderRegistry({driver:adopter.wrapped,crypto});
    const importing=importService.importLegacy(config);
    await importer.entered;
    const adopting=adoptService.adoptImported(config,0);
    try { await waitForRegistryWait(); } finally { importer.release(); }
    const releasedAt=Date.now();
    const [importResult,adoptResult]=await Promise.allSettled([importing,adopting]);
    expect(Date.now()-releasedAt).toBeLessThan(5000);
    expect(importResult.status).toBe('fulfilled');
    expect(adoptResult.status).toBe('fulfilled');
    if(importResult.status!=='fulfilled' || adoptResult.status!=='fulfilled')throw new Error('Legacy handover failed');
    const imported=importResult.value,adopted=adoptResult.value;
    expect(imported.imported).toBe(true);
    expect(adopted).toMatchObject({enabled:true,connectionId:imported.connectionId,alreadyEnabled:false});
    expect((await pool.query('SELECT enabled FROM admin_ai_provider_registry')).rows[0].enabled).toBe(true);
  },30_000);

  it('selects only fresh explicitly mapped candidates using priority and deterministic weights',async()=>{
    await seedRoutes();
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0.9});
    expect(gateway.previewConsent).toBeTypeOf('function');
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(preview.providers).toEqual([{id:'provider-a',name:'Provider A'},{id:'provider-b',name:'Provider B'}]);
    expect(preview.routeId).toBe('route-1');
    const choice=await driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken}));
    expect(choice).toMatchObject({routeId:'route-1',mappingId:'mapping-b',providerIds:['provider-a','provider-b']});
    const first=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
    expect(await driver.withTransaction(tx=>first.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken})))
      .toMatchObject({mappingId:'mapping-a'});
  });

  it.each([
    {damage:'missing 008 registration',sql:"DELETE FROM admin_schema_migrations WHERE name='console/008_ai_capability_authority.sql'"},
    {damage:'drifted 008 hash',sql:"UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/008_ai_capability_authority.sql'"},
    {damage:'missing authority table',sql:'DROP TABLE ai_legacy_capability_attestations'},
    {damage:'disabled snapshot guard',sql:'ALTER TABLE admin_ai_provider_snapshots DISABLE TRIGGER ai_authority_snapshot_immutable'},
    {damage:'disabled connection guard',sql:'ALTER TABLE admin_ai_provider_connections DISABLE TRIGGER ai_authority_connection_immutable'},
  ])('consent authority: $damage blocks before any directory refresh',async({sql})=>{
    await seedRoutes();
    await pool.query(sql);
    let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),'AI_MODEL_CATALOG_UNAVAILABLE');
    expect(refreshes).toBe(0);
  },30_000);

  it.each([
    {damage:'lost 008 registration',sql:"DELETE FROM admin_schema_migrations WHERE name='console/008_ai_capability_authority.sql'"},
    {damage:'disabled snapshot guard',sql:'ALTER TABLE admin_ai_provider_snapshots DISABLE TRIGGER ai_authority_snapshot_immutable'},
  ])('consent authority: $damage during refresh blocks the result before signing',async({sql})=>{
    await seedRoutes();let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{
        refreshes++;
        await pool.query(sql);
        return {connectionId,snapshotId:'synthetic-refresh'};
      }});
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),'AI_MODEL_CATALOG_UNAVAILABLE');
    expect(refreshes).toBe(1);
  },30_000);

  it('consent authority: fences migrations before business and connection locks in both short transactions',async()=>{
    await seedRoutes();
    const traces:string[][]=[];
    const observed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>
      driver.withTransaction(tx=>{
        const trace:string[]=[];traces.push(trace);
        return work({query:q=>{trace.push(q.text);return tx.query(q);}});
      })};
    let refreshes=0;
    const gateway=createAiGateway({driver:observed,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    const result=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(result.providers.map(item=>item.id)).toEqual(['provider-a','provider-b']);
    expect(refreshes).toBe(1);
    expect(traces).toHaveLength(2);
    for(const [index,trace] of traces.entries()) {
      const advisory=trace.findIndex(text=>text.includes('pg_advisory_xact_lock_shared'));
      const migration=trace.findIndex(text=>/FROM\s+(?:public\.)?admin_schema_migrations\b/i.test(text)&&text.includes('FOR SHARE'));
      const state=trace.findIndex(text=>/FROM\s+(?:public\.)?ai_commerce_state\b/i.test(text)&&text.includes('FOR SHARE'));
      const account=trace.findIndex(text=>/FROM\s+(?:public\.)?accounts\s+WHERE\s+id=/i.test(text)&&text.includes('FOR SHARE'));
      expect(advisory).toBeGreaterThanOrEqual(0);
      expect(migration).toBeGreaterThan(advisory);
      expect(state).toBeGreaterThan(migration);
      expect(account).toBeGreaterThan(state);
      if(index===1) {
        const connection=trace.findIndex(text=>/FROM\s+(?:public\.)?admin_ai_provider_connections\s+WHERE\s+id=/i.test(text)&&text.includes('FOR SHARE'));
        expect(connection).toBeGreaterThan(account);
      }
    }
  },30_000);

  it.each([
    {damage:'disabled real switch',sql:'UPDATE public.ai_commerce_state SET enabled=false',code:'AI_MODEL_CATALOG_UNAVAILABLE'},
    {damage:'no real model access',sql:"UPDATE public.ai_commerce_state SET free_model_ids='[]'",code:'AI_MODEL_NOT_ALLOWED'},
  ])('consent shadow: $damage cannot be replaced by a permissive shadow state',async({sql,code})=>{
    await seedRoutes();
    await pool.query(`CREATE SCHEMA consent_shadow;
      CREATE TABLE consent_shadow.ai_commerce_state AS SELECT * FROM public.ai_commerce_state;
      CREATE FUNCTION consent_shadow.set_config(text,text,boolean) RETURNS text LANGUAGE sql AS $$ SELECT ''::text $$`);
    try {
      await pool.query(sql);
      let refreshes=0;
      const gateway=createAiGateway({driver:shadowPreviewDriver(),consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
        refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
      await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),code);
      expect(refreshes).toBe(0);
    } finally {await pool.query('DROP SCHEMA consent_shadow CASCADE');}
  },30_000);

  it('consent shadow: an empty shadow directory cannot cause refresh or hide real candidates',async()=>{
    await seedRoutes();await appendFixtureSnapshot('c','fresh');
    await pool.query(`CREATE SCHEMA consent_shadow;
      CREATE TABLE consent_shadow.admin_ai_provider_snapshots AS SELECT * FROM public.admin_ai_provider_snapshots WHERE false;
      CREATE FUNCTION consent_shadow.set_config(text,text,boolean) RETURNS text LANGUAGE sql AS $$ SELECT ''::text $$`);
    try {
      let refreshes=0;
      const gateway=createAiGateway({driver:shadowPreviewDriver(),consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
        refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
      const result=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
      expect(result.providers.map(item=>item.id)).toEqual(['provider-a','provider-b','provider-c']);
      expect(refreshes).toBe(0);
    } finally {await pool.query('DROP SCHEMA consent_shadow CASCADE');}
  },30_000);

  it('consent authorization: checks a free model and active account before any stale-catalog refresh',async()=>{
    await seedRoutes();
    let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    const preview=()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[]'");
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=0");
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
    for(const invalid of ['["model",4]','["model","model"]']) {
      await pool.query('UPDATE ai_commerce_state SET free_model_ids=$1::jsonb,free_daily_limit=10',[invalid]);
      await expectConsentError(preview,'AI_MODEL_CATALOG_UNAVAILABLE');
      expect(refreshes).toBe(0);
    }
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]'");
    await pool.query("UPDATE ai_commerce_state SET free_daily_limit=10; UPDATE accounts SET status='DISABLED' WHERE id='user'");
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
    await pool.query("UPDATE accounts SET status='ACTIVE' WHERE id='user'");
    expect((await preview()).providers.map(item=>item.id)).toEqual(['provider-a','provider-b']);
    expect(refreshes).toBe(1);
  });

  it('consent authorization: does not refresh a disabled or operation-incompatible model',async()=>{
    await seedRoutes();let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    const preview=(operation:'chat'|'analysis')=>gateway.previewConsent({userId:'user',model:'model',operation});
    await publishConsentFixtureModel(2,false,true,true);
    await expectConsentError(()=>preview('chat'),'AI_MODEL_NOT_ALLOWED');
    await publishConsentFixtureModel(3,true,true,false);
    await expectConsentError(()=>preview('analysis'),'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
    expect((await preview('chat')).routeId).toBe('consent-route-3');
    expect(refreshes).toBe(1);
  });

  it('consent authorization: accepts only a current owned paid entitlement with a matching immutable AI rule',async()=>{
    await seedRoutes();await seedConsentPaidBenefit();
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=0; INSERT INTO accounts(id,email,role,status) VALUES('other','other@example.test','USER','ACTIVE')");
    let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    const preview=(userId='user')=>gateway.previewConsent({userId,model:'model',operation:'analysis'});
    await expectConsentError(()=>preview('other'),'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
    expect((await preview()).providers.map(item=>item.id)).toEqual(['provider-a','provider-b']);
    expect(refreshes).toBe(1);
    for(const change of [
      "UPDATE entitlements SET revoked=true WHERE id='consent-entitlement'",
      "UPDATE entitlements SET revoked=false,starts_at=now()+interval '1 hour',expires_at=now()+interval '2 hours' WHERE id='consent-entitlement'",
      "UPDATE entitlements SET starts_at=now()-interval '2 hours',expires_at=now()-interval '1 hour' WHERE id='consent-entitlement'",
      "UPDATE entitlements SET starts_at=now()-interval '1 hour',expires_at=now()+interval '1 hour' WHERE id='consent-entitlement'; UPDATE purchase_orders SET status='REFUNDED' WHERE id='consent-order'",
    ]) {
      await pool.query(change);
      await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
      expect(refreshes).toBe(1);
    }
  });

  it('consent authorization: uses a current AI grant snapshot and rejects it after revocation',async()=>{
    await seedRoutes();await seedConsentPaidBenefit();
    await pool.query(`UPDATE entitlements SET revoked=true WHERE id='consent-entitlement';
      INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,reason,actor_id)
        VALUES('consent-grant',now(),'user','consent-product',now()-interval '1 day',now()+interval '1 day',false,'Synthetic','admin');
      INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json)
        VALUES('consent-grant','user','consent-product',1,'AI_ONLY','Synthetic plan',30,'{"dailyUnits":3,"modelUnits":{"model":1}}');
      INSERT INTO ai_benefits(id,user_id,product_id,grant_id) VALUES('consent-grant-benefit','user','consent-product','consent-grant')`);
    let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    const preview=()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect((await preview()).providers).toHaveLength(2);expect(refreshes).toBe(1);
    await pool.query("UPDATE admin_membership_grants SET revoked=true WHERE id='consent-grant'");
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');expect(refreshes).toBe(1);
  });

  it('consent authorization: does not infer model authorization from a different rule or legacy grant',async()=>{
    await seedRoutes();
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='[]';
      INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES('other-product','Synthetic plan',100,30,true);
      INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json)
        VALUES('other-product',1,'AI_ONLY','{"dailyUnits":3,"modelUnits":{"other-model":1}}');
      INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,reason,actor_id)
        VALUES('other-grant',now(),'user','other-product',now()-interval '1 day',now()+interval '1 day',false,'Synthetic','admin'),
              ('legacy-grant',now(),'user','other-product',now()-interval '1 day',now()+interval '1 day',false,'Synthetic','admin');
      INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json)
        VALUES('other-grant','user','other-product',1,'AI_ONLY','Synthetic plan',30,'{"dailyUnits":3,"modelUnits":{"other-model":1}}');
      INSERT INTO ai_benefits(id,user_id,product_id,grant_id) VALUES('other-benefit','user','other-product','other-grant')`);
    let refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{refreshes++;return {connectionId,snapshotId:'synthetic-refresh'};}});
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(0);
  });

  it('consent authorization: rechecks free, paid and account status after refresh before revealing recipients',async()=>{
    await seedRoutes();await seedConsentPaidBenefit();
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]'; UPDATE entitlements SET revoked=true WHERE id='consent-entitlement'");
    let revoke:'free'|'paid'|'account'='free',refreshes=0;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{
        refreshes++;
        if(revoke==='free')await pool.query("UPDATE ai_commerce_state SET free_model_ids='[]'");
        else if(revoke==='paid')await pool.query("UPDATE entitlements SET revoked=true WHERE id='consent-entitlement'");
        else await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='user'");
        return {connectionId,snapshotId:'synthetic-refresh'};
      }});
    const preview=()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    await pool.query("UPDATE entitlements SET revoked=false WHERE id='consent-entitlement'");
    revoke='paid';
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]'");
    revoke='account';
    await expectConsentError(preview,'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(3);
  });

  it('consent authorization: rechecks model availability after refresh and before signing',async()=>{
    await seedRoutes();let refreshes=0,downgrade=false;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{
        refreshes++;
        if(downgrade)await publishConsentFixtureModel(4,true,true,false);
        else await publishConsentFixtureModel(2,false,true,true);
        return {connectionId,snapshotId:'synthetic-refresh'};
      }});
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),'AI_MODEL_NOT_ALLOWED');
    await publishConsentFixtureModel(3,true,true,true);downgrade=true;
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'analysis'}),'AI_MODEL_NOT_ALLOWED');
    expect(refreshes).toBe(2);
  });

  it('consent authorization: waits for a concurrent revocation and revalidates after the lock is acquired',async()=>{
    await seedRoutes();await seedConsentPaidBenefit();
    const blocker=await pool.connect();let transactionOpen=false;
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',
      refreshCandidate:async connectionId=>{
        await blocker.query('BEGIN');transactionOpen=true;
        await blocker.query("SELECT id FROM accounts WHERE id='user' FOR UPDATE");
        await blocker.query("UPDATE entitlements SET revoked=true WHERE id='consent-entitlement'");
        return {connectionId,snapshotId:'synthetic-refresh'};
      }});
    const outcome=gateway.previewConsent({userId:'user',model:'model',operation:'chat'}).then(()=>({resolved:true}),error=>({error}));
    try {
      await waitForConsentAccountLock();
      await blocker.query('COMMIT');transactionOpen=false;
      const result=await outcome;
      expect(result).toHaveProperty('error');
      expect((result as {error:unknown}).error).toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
    } finally {
      if(transactionOpen)await blocker.query('ROLLBACK');
      blocker.release();
      await outcome;
    }
  },30_000);

  it('consent authorization: does not sign a paid preview if the source expires while candidate locks are held',async()=>{
    await seedRoutes();await seedConsentPaidBenefit();
    await pool.query("UPDATE entitlements SET expires_at=clock_timestamp()+interval '5 seconds' WHERE id='consent-entitlement'");
    let paused=false;
    const observed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({
      query:async q=>{
        const result=await tx.query(q);
        if(!paused&&q.text.includes('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE')) {
          paused=true;await new Promise(resolve=>setTimeout(resolve,5500));
        }
        return result;
      }
    }))};
    const gateway=createAiGateway({driver:observed,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes'});
    await expectConsentError(()=>gateway.previewConsent({userId:'user',model:'model',operation:'chat'}),'AI_MODEL_NOT_ALLOWED');
    expect(paused).toBe(true);
  },30_000);

  it('rejects reused or forged consent when owner, operation, route, or candidate set changes',async()=>{
    await seedRoutes();
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    await expect(driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'another',model:'model',operation:'chat',consentToken:preview.consentToken}))).rejects.toThrow();
    await expect(driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'analysis',consentToken:preview.consentToken}))).rejects.toThrow();
    await expect(driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken+'x'}))).rejects.toThrow();
    await appendFixtureSnapshot('c','fresh');
    await expect(driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken}))).rejects.toThrow();
  });

  it('does not substitute a different upstream model after a directory refresh',async()=>{
    await seedRoutes();
    await appendFixtureSnapshot('a','other');
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(preview.providers).toEqual([{id:'provider-b',name:'Provider B'}]);
    expect(await driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken})))
      .toMatchObject({mappingId:'mapping-b'});
    await pool.query("UPDATE ai_commerce_state SET paused=true WHERE singleton=true");
    await expect(gateway.previewConsent({userId:'user',model:'model',operation:'chat'})).rejects.toThrow();
  });

  it('registers additive default-model and call-consent storage without enabling the switch',async()=>{
    const migration=await migrateConsoleDatabase({pool,allowBootstrap:false});
    expect(migration.applied).toContain('console/006_ai_gateway.sql');
    const columns=(await pool.query(`SELECT table_name,column_name FROM information_schema.columns
      WHERE table_schema='public' AND (table_name,column_name) IN (('ai_commerce_state','default_model_id'),('ai_calls','consent_provider_ids'))
      ORDER BY table_name,column_name`)).rows;
    expect(columns).toEqual([{table_name:'ai_calls',column_name:'consent_provider_ids'},
      {table_name:'ai_commerce_state',column_name:'default_model_id'}]);
    expect((await pool.query('SELECT enabled,default_model_id FROM ai_commerce_state')).rows[0]).toEqual({enabled:false,default_model_id:null});
  },30_000);

  it('rejects migration hash and nullable-column drift without changing existing rows',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/006_ai_gateway.sql'");
    await expect(migrateConsoleDatabase({pool,allowBootstrap:false})).rejects.toThrow(/hash drift/i);
    expect((await pool.query('SELECT enabled,default_model_id FROM ai_commerce_state')).rows[0]).toEqual({enabled:false,default_model_id:null});
    const cryptoHash=await import('node:crypto');
    const sql=await readFile(new URL('../migrations/console/006_ai_gateway.sql',import.meta.url));
    await pool.query("UPDATE admin_schema_migrations SET sha256=$1 WHERE name='console/006_ai_gateway.sql'",[cryptoHash.createHash('sha256').update(sql).digest('hex')]);
    await pool.query("ALTER TABLE ai_calls ALTER COLUMN consent_provider_ids SET DEFAULT '[]'::jsonb");
    await expect(migrateConsoleDatabase({pool,allowBootstrap:false})).rejects.toThrow(/incompatible existing column/i);
    expect((await pool.query('SELECT enabled,default_model_id FROM ai_commerce_state')).rows[0]).toEqual({enabled:false,default_model_id:null});
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_schema_migrations WHERE name='console/006_ai_gateway.sql'")).rows[0].n).toBe(1);
  },30_000);

  it('rolls back migration registration when an unregistered partial gateway column already exists',async()=>{
    await pool.query('ALTER TABLE ai_commerce_state ADD COLUMN default_model_id text');
    await expect(migrateConsoleDatabase({pool,allowBootstrap:false})).rejects.toThrow(/incompatible existing/i);
    const ledger=(await pool.query("SELECT to_regclass('public.admin_schema_migrations') AS name")).rows[0].name;
    expect(ledger).toBeNull();
    expect((await pool.query('SELECT enabled,default_model_id FROM ai_commerce_state')).rows[0]).toEqual({enabled:false,default_model_id:null});
  },30_000);

  it('rechecks the approved provider set inside admission and releases when a stale candidate recovers before dispatch',async()=>{
    await seedRoutes();
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
    const ledger=createAiUsageLedger({driver,secret:'synthetic-ledger-key-for-tests-only-32-bytes',unclaimedReservationTtlMs:60_000,
      resolveRoute:(tx,input)=>gateway.resolveRoute(tx,input),validateDispatch:(tx,input)=>gateway.validateDispatch(tx,input)});
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    const input={userId:'user',model:'model',operation:'chat' as const,key:'new-call',requestDigest:'a'.repeat(64),consentToken:preview.consentToken};
    const call=await ledger.reserve(input);
    expect((await pool.query('SELECT consent_provider_ids FROM ai_calls WHERE id=$1',[call.id])).rows[0].consent_provider_ids).toEqual(['provider-a','provider-b']);
    await appendFixtureSnapshot('c','fresh');
    const lease=await ledger.claim(call.id,'worker',30_000);
    expect(await ledger.dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_chat_daily_usage')).rows[0].n).toBe(0);
  });

  it('refuses deletion of a provider referenced by an enabled current mapping',async()=>{
    await seedRoutes();
    const registry=createProviderRegistry({driver,crypto});
    await expect(registry.remove('provider-a',{expectedRevision:1,reason:'synthetic deletion check'},
      {userId:'admin',requestId:'request',idempotencyKey:'delete-provider'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query("SELECT deleted_at FROM admin_ai_providers WHERE id='provider-a'")).rows[0].deleted_at).toBeNull();
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_PROVIDER_DELETED'")).rows[0].n).toBe(0);
  });

  it('publishes immutable model and explicit mapping versions with conflict checks and one audited command',async()=>{
    await seedRoutes();
    expect(createAiGatewayAdmin).toBeTypeOf('function');
    const admin=createAiGatewayAdmin({driver,crypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
    const body={modelId:'platform-new',expectedVersion:0,displayName:'Configured model',enabled:true,supportsChat:true,supportsAnalysis:true,
      maxOutputTokens:512,description:'Fixture',mappings:[{connectionId:'connection-a',snapshotId:'snapshot-a',upstreamModelId:'upstream-a',
        enabled:true,priority:3,weight:2,parameters:{maxTokens:256},supportsStreamUsage:false}],reason:'Create synthetic mapping'};
    const command={userId:'admin',requestId:'fixture-request',idempotencyKey:'publish-model'};
    const first=await admin.saveModel(body,command);
    expect(first).toMatchObject({modelId:'platform-new',version:1});
    expect(await admin.saveModel(body,command)).toEqual(first);
    await expect(admin.saveModel({...body,displayName:'Different'},command)).rejects.toMatchObject({code:'CONFLICT'});
    const second=await admin.saveModel({...body,expectedVersion:1,displayName:'Version two'},
      {...command,idempotencyKey:'publish-model-2'});
    expect(second.version).toBe(2);
    expect(second.routeId).not.toBe(first.routeId);
    expect((await pool.query("SELECT version,display_name FROM ai_platform_model_versions WHERE model_id='platform-new' ORDER BY version")).rows)
      .toEqual([{version:'1',display_name:'Configured model'},{version:'2',display_name:'Version two'}]);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_MODEL_PUBLISHED'")).rows[0].n).toBe(2);
  });

  it('rejects old model-policy changes once commerce controls are enabled',async()=>{
    await seedRoutes();
    await pool.query("UPDATE admin_ai_model_policy SET mode='managed',version=1,allowed_models='[\"upstream-a\"]',default_model='upstream-a',config_identity='fixture'");
    const old=createModelPolicyAdmin({driver});
    await expect(old.change({mode:'paused',expectedVersion:1,reason:'Pause old policy'},
      {userId:'admin',requestId:'request',idempotencyKey:'legacy-pause'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT mode,version FROM admin_ai_model_policy')).rows[0]).toEqual({mode:'managed',version:'1'});
    expect((await pool.query('SELECT paused FROM ai_commerce_state')).rows[0].paused).toBe(false);
  });

  it('records immutable price versions without inventing missing rates or cache rules',async()=>{
    await seedRoutes();
    const admin=createAiGatewayAdmin({driver,crypto});
    expect(admin.savePrice).toBeTypeOf('function');
    const body={mappingId:'mapping-a',expectedVersion:0,effectiveAt:'2026-01-01T00:00:00.000000Z',currency:'USD',
      inputPerMillion:null,outputPerMillion:'2.5',cachedInputIncluded:null,source:'Synthetic price schedule',reason:'Record source'};
    const ctx={userId:'admin',requestId:'request',idempotencyKey:'price-one'};
    const first=await admin.savePrice(body,ctx);
    expect(first).toMatchObject({mappingId:'mapping-a',version:1});
    expect(await admin.savePrice(body,ctx)).toEqual(first);
    const second=await admin.savePrice({...body,expectedVersion:1,effectiveAt:'2027-01-01T00:00:00.000000Z',inputPerMillion:'1.25',cachedInputIncluded:true},
      {...ctx,idempotencyKey:'price-two'});
    expect(second.version).toBe(2);
    expect((await pool.query("SELECT version,input_per_million,output_per_million,cached_input_included FROM ai_channel_price_versions WHERE mapping_id='mapping-a' ORDER BY version")).rows)
      .toEqual([{version:'1',input_per_million:null,output_per_million:'2.500000000000',cached_input_included:null},
        {version:'2',input_per_million:'1.250000000000',output_per_million:'2.500000000000',cached_input_included:true}]);
    await expect(admin.savePrice({...body,expectedVersion:0},{...ctx,idempotencyKey:'price-stale'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_PRICE_PUBLISHED'")).rows[0].n).toBe(2);
  });

  it('refreshes an expired mapping through the trusted uncached provider probe outside the authorization transaction',async()=>{
    await seedRoutes();
    const registry=createProviderRegistry({driver,crypto});
    let inTransaction=false,probes=0;
    const observed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>
      driver.withTransaction(async tx=>{inTransaction=true;try{return await work(tx);}finally{inTransaction=false;}})};
    const gateway=createAiGateway({driver:observed,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0,
      refreshCandidate:async connectionId=>{
        expect(inTransaction).toBe(false);
        const result=await registry.testConnection(connectionId,{probe:async config=>{probes++;expect(config.apiKey).toBe('synthetic-provider-credential');return ['other-model'];}});
        return {connectionId,snapshotId:result.snapshotId};
      }});
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(probes).toBe(1);
    expect(preview.providers).toEqual([{id:'provider-a',name:'Provider A'},{id:'provider-b',name:'Provider B'}]);
    expect((await pool.query("SELECT models FROM admin_ai_provider_snapshots WHERE connection_id='connection-c' ORDER BY fetched_at DESC LIMIT 1")).rows[0].models).toEqual(['other-model']);
    expect(await driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken})))
      .toMatchObject({mappingId:'mapping-a'});
  });

  it('keeps other fresh explicit candidates when one stale connection cannot refresh',async()=>{
    await seedRoutes();
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0,
      refreshCandidate:async connectionId=>{expect(connectionId).toBe('connection-c');throw new Error('Synthetic directory outage');}});
    const preview=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(preview.providers).toEqual([{id:'provider-a',name:'Provider A'},{id:'provider-b',name:'Provider B'}]);
    expect(await driver.withTransaction(tx=>gateway.resolveRoute(tx,{userId:'user',model:'model',operation:'chat',consentToken:preview.consentToken})))
      .toMatchObject({routeId:'route-1',mappingId:'mapping-a',providerIds:['provider-a','provider-b']});
    await appendFixtureSnapshot('a','expired');
    await appendFixtureSnapshot('b','expired');
    const failed=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',refreshCandidate:async()=>{throw new Error('Synthetic outage');}});
    await expect(failed.previewConsent({userId:'user',model:'model',operation:'chat'})).rejects.toThrow();
  });

  it('exposes audited gateway model writes through the authenticated console listener',async()=>{
    await seedRoutes();
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const password='Synthetic-Console-Fixture9';
    await pool.query("UPDATE accounts SET password_hash=$1,created_at=now(),display_name='Fixture' WHERE id=$2",[await hashPassword(password,4),'admin']);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-jwt-secret-at-least-32-bytes',HOROSA_BCRYPT_COST:'4'}});
    const gatewayAdmin=createAiGatewayAdmin({driver,crypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
    const gatewayActivation=createGatewayActivation({driver});
    const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199'],gatewayAdmin,gatewayActivation});
    try {
      const url='/api/v2/admin/console/ai/models';
      expect((await app.inject({method:'POST',url,payload:{}})).statusCode).toBe(401);
      const login=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:'admin@example.test',password,platform:'native'}});
      expect(login.statusCode).toBe(200);
      const headers={authorization:`Bearer ${login.json().accessToken}`,'idempotency-key':'http-publish'};
      const saved=await app.inject({method:'POST',url,headers,payload:{modelId:'http-model',expectedVersion:0,displayName:'HTTP model',enabled:true,
        supportsChat:true,supportsAnalysis:false,maxOutputTokens:512,description:'Fixture',mappings:[{connectionId:'connection-a',snapshotId:'snapshot-a',
          upstreamModelId:'upstream-a',enabled:true,priority:1,weight:1,parameters:{},supportsStreamUsage:false}],reason:'HTTP synthetic check'}});
      expect(saved.statusCode).toBe(200);
      expect(saved.json()).toMatchObject({modelId:'http-model',version:1});
      expect(saved.body).not.toContain('synthetic-provider-credential');
      const listing=await app.inject({method:'GET',url,headers});
      expect(listing.statusCode).toBe(200);
      expect(listing.json().items.find((item:{modelId:string})=>item.modelId==='http-model'))
        .toMatchObject({displayName:'HTTP model',mappings:[{connectionId:'connection-a',providerId:'provider-a',upstreamModelId:'upstream-a'}]});
      expect(listing.body).not.toContain('synthetic-provider-credential');
      const price=await app.inject({method:'POST',url:'/api/v2/admin/console/ai/prices',headers:{...headers,'idempotency-key':'http-price'},
        payload:{mappingId:'mapping-a',expectedVersion:0,effectiveAt:'2026-01-01T00:00:00Z',currency:'USD',inputPerMillion:null,
          outputPerMillion:'2.5',cachedInputIncluded:null,source:'Synthetic schedule',reason:'HTTP price fixture'}});
      expect(price.statusCode).toBe(200);
      const prices=await app.inject({method:'GET',url:'/api/v2/admin/console/ai/prices',headers});
      expect(prices.statusCode).toBe(200);
      expect(prices.json().items).toContainEqual(expect.objectContaining({mappingId:'mapping-a',currency:'USD',inputPerMillion:null}));
      const settings=await app.inject({method:'POST',url:'/api/v2/admin/console/ai/settings',
        headers:{...headers,'idempotency-key':'http-settings'},payload:{expectedVersion:0,paused:true,defaultModelId:'model',
          freeModelIds:['model'],freeDailyLimit:7,globalDailyLimit:91,reason:'HTTP synthetic pause'}});
      expect(settings.statusCode).toBe(200);
      const settingsRead=await app.inject({method:'GET',url:'/api/v2/admin/console/ai/settings',headers});
      expect(settingsRead.statusCode).toBe(200);
      expect(settingsRead.json()).toMatchObject({enabled:true,paused:true,defaultModelId:'model',freeDailyLimit:7,globalDailyLimit:91});
      await pool.query('UPDATE ai_commerce_state SET enabled=false');
      const previewUrl='/api/v2/admin/console/ai/activation/preview',enableUrl='/api/v2/admin/console/ai/activation';
      expect((await app.inject({method:'GET',url:previewUrl})).statusCode).toBe(401);
      const preview=await app.inject({method:'GET',url:previewUrl,headers});
      expect(preview.statusCode).toBe(200);
      expect(preview.json()).toMatchObject({status:'BLOCKED',enabled:false});
      expect(preview.json().reasons).toContain('LEGACY_CAPABILITIES_UNVERIFIED');
      const enable={expectedVersion:1,previewDigest:preview.json().previewDigest,reason:'Enable synthetic fixture'};
      const bad=await app.inject({method:'POST',url:enableUrl,headers:{...headers,'idempotency-key':'http-bad'},payload:{...enable,allInstancesReady:true}});
      expect(bad.statusCode).toBe(400);
      const badCapabilities=await app.inject({method:'POST',url:enableUrl,headers:{...headers,'idempotency-key':'http-bad-capability'},
        payload:{...enable,capabilities:{supportsChat:true,supportsAnalysis:true}}});
      expect(badCapabilities.statusCode).toBe(400);
      const blocked=await app.inject({method:'POST',url:enableUrl,headers:{...headers,'idempotency-key':'http-enable'},payload:enable});
      expect(blocked.statusCode).toBe(200);
      expect(blocked.json()).toMatchObject({status:'BLOCKED',enabled:false});
      expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    } finally {await app.close();}
  },30_000);

  it('changes pause, default and limits with the shared version lock and audit',async()=>{
    await seedRoutes();
    const admin=createAiGatewayAdmin({driver,crypto});
    expect(admin.changeSettings).toBeTypeOf('function');
    const body={expectedVersion:0,paused:true,defaultModelId:'model',freeModelIds:['model'],freeDailyLimit:7,globalDailyLimit:91,reason:'Synthetic pause'};
    const command={userId:'admin',requestId:'request',idempotencyKey:'settings'};
    const result=await admin.changeSettings(body,command);
    expect(result).toMatchObject({version:1,paused:true,defaultModelId:'model',freeDailyLimit:7,globalDailyLimit:91});
    expect(await admin.changeSettings(body,command)).toEqual(result);
    await expect(admin.changeSettings({...body,paused:false},{...command,idempotencyKey:'stale-settings'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_GATEWAY_SETTINGS_CHANGED'")).rows[0].n).toBe(1);
  });

  it('previews the actual configured directory, default, request parameters and environment quotas',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    const imported=await registry.importLegacy(config);
    let probes=0;
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,
      catalog:{probe:async actual=>{probes++;expect(actual.apiKey).toBe('synthetic-provider-credential');return ['fixture-model','second-model'];}},
      limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:true,globalTrialLimit:11,identityLimit:5}});
    const preview=await source();
    expect(preview).toMatchObject({connectionId:imported.connectionId,mode:'legacy',defaultModelId:'fixture-model',paused:false,
      freeModelIds:['fixture-model','second-model'],limits:{userDailyLimit:17,globalDailyLimit:83,quotaEnforced:true},
      trial:{enabled:true,globalTrialLimit:11,identityLimit:5}});
    expect(preview.models).toEqual([
      {modelId:'fixture-model',upstreamModelId:'fixture-model',parameters:{maxTokens:2048,trialMaxTokens:1024}},
      {modelId:'second-model',upstreamModelId:'second-model',parameters:{maxTokens:2048,trialMaxTokens:1024}},
    ]);
    expect(JSON.stringify(preview)).not.toContain('synthetic-provider-credential');
    expect(await source()).toEqual(preview);
    expect(probes).toBe(1);
  },30_000);

  it('transports the live preview through an authenticated loopback service, never a browser assertion',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    await registry.importLegacy(config);
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,
      catalog:{probe:async()=>['fixture-model']},limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}});
    const secret='synthetic-internal-channel-secret-32-bytes';
    const server=createInternalModelServer({secret,refresh:async()=>({configured:false}),legacyPreview:source});
    await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve());});
    try {
      const address=server.address();if(!address||typeof address==='string')throw new Error('No fixture port');
      const origin=`http://127.0.0.1:${address.port}`;
      const result=await createInternalLegacyPreview({origin,secret})();
      expect(result).toMatchObject({mode:'legacy',defaultModelId:'fixture-model',limits:{userDailyLimit:17,globalDailyLimit:83}});
      expect(JSON.stringify(result)).not.toContain('synthetic-provider-credential');
      await expect(createInternalLegacyPreview({origin,secret:'wrong-synthetic-channel-secret-32-bytes'})()).rejects.toThrow();
    } finally {await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
  },30_000);

  it('previews the active managed provider settings, real default and paused state',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
    const {connectionId}=await registry.importLegacy(config);
    await registry.adoptImported(config,0);
    const catalog={probe:async()=>['fixture-model','second-model']};
    const snap=await registry.testConnection(connectionId,catalog);
    const policy=await registry.savePolicy({connectionId,snapshotId:snap.snapshotId,expectedRevision:1,
      allowedModels:['fixture-model','second-model'],defaultModel:'second-model',
      modelSettings:{'fixture-model':{maxTokens:1000,trialMaxTokens:700},
        'second-model':{maxTokens:600,trialMaxTokens:400,temperature:0.25,topP:0.9}},reason:'Configure fixture'},
      {userId:'admin',requestId:'request',idempotencyKey:'policy'});
    await registry.activate({connectionId,policyId:policy.policyId,snapshotId:snap.snapshotId,expectedGeneration:1,expectedPolicyVersion:1,reason:'Activate fixture'},
      {userId:'admin',requestId:'request',idempotencyKey:'activate'});
    await createModelPolicyAdmin({driver}).change({mode:'paused',expectedVersion:2,reason:'Pause fixture'},
      {userId:'admin',requestId:'request',idempotencyKey:'pause'});
    await pool.query("UPDATE admin_ai_provider_leases SET last_attempt_at=now()-interval '10 seconds' WHERE connection_id=$1",[connectionId]);
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog,
      limits:{userDailyLimit:9,globalDailyLimit:47},quotaEnforced:true,trial:{enabled:false}});
    const preview=await source();
    expect(preview).toMatchObject({mode:'paused',paused:true,defaultModelId:'second-model',limits:{userDailyLimit:9,globalDailyLimit:47}});
    expect(preview.models.find(model=>model.modelId==='second-model')?.parameters)
      .toEqual({maxTokens:600,trialMaxTokens:400,temperature:0.25,topP:0.9});
  },30_000);

  it('uses the registry draft default in legacy mode even if an old managed default remains',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    const {connectionId}=await registry.importLegacy(config);
    await registry.adoptImported(config,0);
    await pool.query("UPDATE admin_ai_model_policy SET default_model='second-model' WHERE singleton=true");
    const live=await registry.resolve({});
    expect(live?.config.model).toBe('fixture-model');
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model','second-model']},
      limits:{userDailyLimit:9,globalDailyLimit:47},quotaEnforced:true,trial:{enabled:false}});
    const preview=await source();
    expect(preview.defaultModelId).toBe(live?.config.model);
    expect(preview.connectionId).toBe(connectionId);
  },30_000);

  it('refuses to widen an unadopted managed policy beyond its actual live legacy snapshot',async()=>{
    const registry=createProviderRegistry({driver,crypto});
    await registry.importLegacy(config);
    const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await pool.query(`UPDATE admin_ai_model_policy SET mode='managed',version=1,allowed_models='["fixture-model","second-model"]',
      default_model='fixture-model',config_identity='legacy-fixture'`);
    await pool.query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,$1,'legacy-fixture','Synthetic provider','["fixture-model"]',now()-interval '1 second',now()+interval '30 seconds')`,[id]);
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model','second-model']},
      limits:{userDailyLimit:9,globalDailyLimit:47},quotaEnforced:true,trial:{enabled:false},verifyLegacyPolicy:async snapshotId=>({configured:true,snapshotId})});
    await expect(source()).rejects.toMatchObject({code:'AI_GATEWAY_UNAVAILABLE'});
  },30_000);

  it('skips the startup-only legacy import after the commerce switch is enabled',async()=>{
    const registry=createProviderRegistry({driver,crypto});
    const first=await registry.importLegacy(config);
    await pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
    const ignoredConfig={...config,endpoint:'not-a-url'};
    await expect(registry.importLegacy(ignoredConfig,{skipIfCommerceEnabled:true})).resolves.toEqual({imported:false,connectionId:first.connectionId});
    await expect(registry.importLegacy(config)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT active_connection_id FROM admin_ai_provider_registry WHERE singleton=true')).rows[0].active_connection_id).toBe(first.connectionId);
  });

  it('waits for a concurrent switch before deciding whether startup may import',async()=>{
    const registry=createProviderRegistry({driver,crypto});
    const first=await registry.importLegacy(config);
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
      const startup=registry.importLegacy(config,{skipIfCommerceEnabled:true});
      let waited=false;
      for(let i=0;i<150;i++) {
        const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND query LIKE '%SELECT enabled FROM ai_commerce_state%FOR SHARE%'`)).rows[0];
        if(row.n>0){waited=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waited).toBe(true);
      await client.query('COMMIT');
      await expect(startup).resolves.toEqual({imported:false,connectionId:first.connectionId});
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
  },30_000);

  it('explicitly blocks activation without authoritative inventory and integrated old admissions',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const activation=createGatewayActivation({driver});
    const preview=await activation.preview();
    expect(preview.status).toBe('BLOCKED');
    expect(preview.reasons).toEqual(expect.arrayContaining(['LIVE_LEGACY_PREVIEW_UNAVAILABLE','AUTHORITATIVE_INVENTORY_UNAVAILABLE','LEGACY_ADMISSION_NOT_INTEGRATED','LEGACY_CAPABILITIES_UNVERIFIED']));
    const result=await activation.enable({expectedVersion:0,previewDigest:'a'.repeat(64),reason:'Enable synthetic fixture'},
      {userId:'admin',requestId:'request',idempotencyKey:'enable'});
    expect(result.status).toBe('BLOCKED');
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    await expect(activation.enable({expectedVersion:0,previewDigest:'a'.repeat(64),reason:'Enable synthetic fixture',allInstancesReady:true},
      {userId:'admin',requestId:'request',idempotencyKey:'enable2'})).rejects.toMatchObject({code:'INVALID_INPUT'});
  },30_000);

  it('activates the confirmed legacy mapping atomically only with fenced synthetic two-instance readiness',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    const imported=await registry.importLegacy(config);
    const readLegacy=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model','second-model']},
      limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}});
    const live=await readLegacy();
    const storage=verifyActivationStorage;
    await pool.query("CREATE TABLE fixture_instance_inventory(id text PRIMARY KEY,ready boolean NOT NULL); INSERT INTO fixture_instance_inventory VALUES('fixture-instance-0',true),('fixture-instance-1',true)");
    const readiness=async(tx:PgDriver,digest:string)=>{
      const rows=(await tx.query({text:'SELECT id,ready FROM fixture_instance_inventory ORDER BY id FOR SHARE'})).rows;
      const observedAt=new Date().toISOString(),validUntil=new Date(Date.now()+30_000).toISOString();
      return {authoritative:true,admissionFenced:true,generation:'fixture-generation',observedAt,validUntil,expectedInstanceIds:['fixture-instance-0','fixture-instance-1'],
        instances:rows.map(row=>({id:String(row.id),previewDigest:digest,ready:row.ready===true,observedAt,validUntil}))};
    };
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:storage,readiness,capabilities:syntheticCapabilities});
    const preview=await activation.preview();
    expect(preview).toMatchObject({status:'READY',legacy:{connectionId:imported.connectionId,defaultModelId:'fixture-model'}});
    const body={expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Activate synthetic fixture'};
    const ctx={userId:'admin',requestId:'request',idempotencyKey:'activation-ready'};
    await expect(activation.enable({...body,previewDigest:'a'.repeat(64)},{...ctx,idempotencyKey:'stale-confirmation'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    const [result,concurrent]=await Promise.all([activation.enable(body,ctx),activation.enable(body,ctx)]);
    expect(concurrent).toEqual(result);
    expect(result).toMatchObject({status:'ENABLED',enabled:true,version:1,defaultModelId:'fixture-model',freeModelIds:['fixture-model','second-model'],
      freeDailyLimit:17,globalDailyLimit:83,paused:false});
    expect(await activation.enable(body,ctx)).toEqual(result);
    const state=(await pool.query('SELECT enabled,paused,default_model_id,free_model_ids,free_daily_limit,global_daily_limit FROM ai_commerce_state')).rows[0];
    expect(state).toEqual({enabled:true,paused:false,default_model_id:'fixture-model',free_model_ids:['fixture-model','second-model'],free_daily_limit:17,global_daily_limit:83});
    const routes=(await pool.query(`SELECT h.model_id,m.connection_id,m.upstream_model_id,m.parameters FROM ai_model_heads h
      JOIN ai_route_mappings m ON m.route_id=h.route_id ORDER BY h.model_id`)).rows;
    expect(routes).toEqual(['fixture-model','second-model'].map(model=>({model_id:model,connection_id:imported.connectionId,
      upstream_model_id:model,parameters:{maxTokens:2048,trialMaxTokens:1024}})));
    const providerId=(await pool.query('SELECT provider_id FROM admin_ai_provider_connections WHERE id=$1',[imported.connectionId])).rows[0].provider_id;
    expect((await pool.query(`SELECT b.connection_id,b.provider_id,b.activation_version::int,b.preview_digest
      FROM ai_legacy_recipient_baseline b JOIN admin_ai_provider_connections c ON c.id=b.connection_id AND c.provider_id=b.provider_id`)).rows)
      .toEqual([{connection_id:imported.connectionId,provider_id:providerId,activation_version:1,preview_digest:preview.previewDigest}]);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_GATEWAY_ACTIVATED'")).rows[0].n).toBe(1);
  },30_000);

  it('blocks incomplete inventory, absent quota storage and stale confirmation without changing any mapping',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    await registry.importLegacy(config);
    const live=await createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model']},
      limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}})();
    const readiness=async(_tx:PgDriver,digest:string)=>({authoritative:true,admissionFenced:true,generation:'fixture-generation',expectedInstanceIds:['fixture-instance','missing-instance'],
      observedAt:new Date().toISOString(),validUntil:new Date(Date.now()+30_000).toISOString(),instances:[{id:'fixture-instance',previewDigest:digest,ready:true,
        observedAt:new Date().toISOString(),validUntil:new Date(Date.now()+30_000).toISOString()}]});
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,readiness,capabilities:syntheticCapabilities});
    const first=await activation.preview();
    expect(first.status).toBe('BLOCKED');
    await pool.query('DROP TABLE ai_chat_daily_usage');
    const result=await activation.enable({expectedVersion:0,previewDigest:first.previewDigest,reason:'Synthetic safety check'},
      {userId:'admin',requestId:'request',idempotencyKey:'no-quota'});
    expect(result.status).toBe('BLOCKED');
    expect(result.reasons).toEqual(expect.arrayContaining(['DEPLOYMENT_READINESS_INCOMPLETE','LEGACY_QUOTA_STORAGE_INVALID']));
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_model_heads')).rows[0].n).toBe(0);
  },60_000);

  it('rolls back every mapping, audit and command if deployment readiness changes before commit',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const registry=createProviderRegistry({driver,crypto});
    await registry.importLegacy(config);
    const source=createLegacyGatewayPreview({driver,registry,configuration:()=>config,catalog:{probe:async()=>['fixture-model']},
      limits:{userDailyLimit:17,globalDailyLimit:83},quotaEnforced:true,trial:{enabled:false}});
    const live=await source();
    let calls=0;
    const readiness=async(_tx:PgDriver,digest:string)=>{
      calls++;
      const observedAt=new Date().toISOString(),expiry=new Date(Date.now()+30_000).toISOString();
      return {authoritative:true,admissionFenced:true,generation:'fixture-generation',observedAt,validUntil:expiry,expectedInstanceIds:['instance-a','instance-b'],
        instances:['instance-a','instance-b'].map((id,i)=>({id,previewDigest:digest,ready:!(calls>=4&&i===1),observedAt,validUntil:expiry}))};
    };
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,readiness,capabilities:syntheticCapabilities});
    const preview=await activation.preview();
    expect(preview.status).toBe('READY');
    await expect(activation.enable({expectedVersion:0,previewDigest:preview.previewDigest,reason:'Atomicity fixture'},
      {userId:'admin',requestId:'request',idempotencyKey:'readiness-expired'})).rejects.toMatchObject({code:'CONFLICT'});
    expect(calls).toBe(4);
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    for(const table of ['ai_platform_models','ai_model_heads','ai_route_mappings'])expect((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_commands WHERE idempotency_key='readiness-expired'")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_GATEWAY_ACTIVATED'")).rows[0].n).toBe(0);
  },30_000);

  it('round 1: rechecks the saved route when a removed stale provider recovers',async()=>{
    await seedRoutes();
    const gateway=createAiGateway({driver,consentSecret:'synthetic-consent-key-for-tests-only-32-bytes',random:()=>0});
    const ledger=createAiUsageLedger({driver,secret:'synthetic-ledger-key-for-tests-only-32-bytes',unclaimedReservationTtlMs:60_000,
      resolveRoute:(tx,input)=>gateway.resolveRoute(tx,input),validateDispatch:(tx,input)=>gateway.validateDispatch(tx,input)});
    const consent=await gateway.previewConsent({userId:'user',model:'model',operation:'chat'});
    expect(consent.providers.map(item=>item.id)).toEqual(['provider-a','provider-b']);
    const call=await ledger.reserve({userId:'user',model:'model',operation:'chat',key:'round1-original',requestDigest:'a'.repeat(64),consentToken:consent.consentToken});
    expect((await pool.query('SELECT route_id,mapping_id FROM ai_calls WHERE id=$1',[call.id])).rows[0])
      .toEqual({route_id:'route-1',mapping_id:'mapping-a'});
    await publishRouteWithoutC();
    await createProviderRegistry({driver,crypto}).testConnection('connection-c',{probe:async()=>['upstream-c']});
    const lease=await ledger.claim(call.id,'worker',30_000);
    expect(await ledger.dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_chat_daily_usage')).rows[0].n).toBe(0);
  },30_000);

  it('round 1: returns mappings from the immutable version read before concurrent publish',async()=>{
    await seedRoutes();
    let entered!:()=>void,release!:()=>void;
    const atHead=new Promise<void>(resolve=>{entered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
    const observed:PgTransactionalDriver={withTransaction:work=>driver.withTransaction(work),query:async q=>{
      const result=await driver.query(q);
      if(q.text.includes('SELECT h.model_id,h.version,h.route_id')){entered();await gate;}
      return result;
    }};
    const listed=createAiGatewayAdmin({driver:observed,crypto}).listModels();
    await atHead;
    try {await publishRouteWithoutC();} finally {release();}
    const page=await listed;
    const old=page.items.find(item=>item.modelId==='model');
    expect(old).toMatchObject({modelId:'model',version:1,routeId:'route-1'});
    expect(old?.mappings.map(mapping=>mapping.id)).toEqual(['mapping-a','mapping-b','mapping-c']);
    expect(JSON.stringify(page)).not.toContain('synthetic-provider-credential');
    const price=await createAiGatewayAdmin({driver,crypto}).savePrice({mappingId:old!.mappings[0]!.id,expectedVersion:0,
      effectiveAt:'2026-01-01T00:00:00.000000Z',currency:'USD',inputPerMillion:null,outputPerMillion:'1',cachedInputIncluded:null,
      source:'Synthetic source',reason:'Price listed mapping'},{userId:'admin',requestId:'round-1',idempotencyKey:'old-route-price'});
    expect(price.mappingId).toBe('mapping-a');
    expect((await pool.query('SELECT route_id FROM ai_route_mappings WHERE id=$1',[price.mappingId])).rows[0].route_id).toBe('route-1');
  },30_000);

  it('round 1: blocks unverified, mixed, stale or misbound model capabilities',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    const base={driver,crypto,legacyPreview:async()=>live,verifyStorage:async()=>true,readiness:syntheticReadiness};
    const proofs=[undefined,
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),
        models:legacy.models.map((item,index)=>({modelId:item.modelId,upstreamModelId:item.upstreamModelId,supportsChat:true,supportsAnalysis:index===0}))}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),snapshotId:'wrong-snapshot'}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),connectionId:'wrong-connection'}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),previewDigest:'a'.repeat(64)}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),
        models:(await syntheticCapabilities(tx,legacy,digest)).models.slice(0,1)}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),
        models:legacy.models.map(item=>({modelId:item.modelId,upstreamModelId:'wrong-upstream',supportsChat:true,supportsAnalysis:true}))}),
      async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),validUntil:'2000-01-01T00:00:00.000Z'})];
    for(const capabilities of proofs) {
      const activation=createGatewayActivation({...base,capabilities});
      const preview=await activation.preview();
      expect(preview.status).toBe('BLOCKED');
      expect(preview.reasons).toContain('LEGACY_CAPABILITIES_UNVERIFIED');
    }
    const unverified=createGatewayActivation(base);
    const preview=await unverified.preview();
    const result=await unverified.enable({expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Synthetic blocked test'},
      {userId:'admin',requestId:'round-1',idempotencyKey:'no-capability-proof'});
    expect(result).toMatchObject({status:'BLOCKED'});
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_model_heads')).rows[0].n).toBe(0);
  },30_000);

  it('round 1: rejects a capability proof expiring before its observation',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    const capabilities=async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>({...await syntheticCapabilities(tx,legacy,digest),
      observedAt:new Date(Date.now()+1900).toISOString(),validUntil:new Date(Date.now()+1200).toISOString()});
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:async()=>true,
      readiness:syntheticReadiness,capabilities});
    const preview=await activation.preview();
    expect(preview.status).toBe('BLOCKED');
    expect(preview.reasons).toContain('LEGACY_CAPABILITIES_UNVERIFIED');
  },30_000);

  it('round 1: rejects readiness expiring before its observation',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    const readiness=async(tx:PgDriver,digest:string)=>{
      const ready=await syntheticReadiness(tx,digest);
      const observedAt=new Date(Date.now()+1900).toISOString(),validUntil=new Date(Date.now()+1200).toISOString();
      return {...ready,observedAt,validUntil,instances:ready.instances.map(item=>({...item,observedAt,validUntil}))};
    };
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:async()=>true,
      readiness,capabilities:syntheticCapabilities});
    const preview=await activation.preview();
    expect(preview.status).toBe('BLOCKED');
    expect(preview.reasons).toContain('DEPLOYMENT_READINESS_INCOMPLETE');
  },30_000);

  it('round 1: holds quota DDL and migration row proof locks through activation commit',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    let calls=0,entered!:()=>void,release!:()=>void;
    const atFinal=new Promise<void>(resolve=>{entered=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
    const readiness=async(tx:PgDriver,digest:string)=>{
      const result=await syntheticReadiness(tx,digest);
      if(++calls===4){entered();await gate;}
      return result;
    };
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,
      readiness,capabilities:syntheticCapabilities});
    const preview=await activation.preview();
    expect(preview.status).toBe('READY');
    const enabling=activation.enable({expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Lock synthetic proofs'},
      {userId:'admin',requestId:'round-1',idempotencyKey:'lock-proof'});
    await atFinal;
    const attempt=async(sql:string)=>{
      const client=await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout='200ms'");
        try {await client.query(sql);return 'not-blocked';} catch(error) {return (error as {code?:string}).code;}
      } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
    };
    let attempts:(string|undefined)[]=[];
    try {attempts=await Promise.all([
      attempt('ALTER TABLE public.ai_chat_daily_usage ADD COLUMN fixture_drift integer'),
      attempt("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/006_ai_gateway.sql'"),
      attempt("DELETE FROM admin_schema_migrations WHERE name='console/005_ai_commerce.sql'")]);
    } finally {release();}
    const result=await enabling;
    expect(result).toMatchObject({status:'ENABLED'});
    expect(attempts).toEqual(['55P03','55P03','55P03']);
  },30_000);

  it('round 1: retains queued mapping after a new head and a smaller approved set',async()=>{
    const {ledger,call,lease}=await queuedCall('round1-smaller');
    await publishRouteWithoutC();
    await appendFixtureSnapshot('b','expired');
    expect(await ledger.dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'DISPATCHED',maySend:true});
    expect((await pool.query('SELECT route_id,mapping_id FROM ai_calls WHERE id=$1',[call.id])).rows[0])
      .toEqual({route_id:'route-1',mapping_id:'mapping-a'});
  },30_000);

  it.each(['model-disabled','mapping-disabled','mapping-removed','paused'] as const)(
    'round 1: prevents queued dispatch after current %s',async variant=>{
      const {ledger,call,lease}=await queuedCall(`round1-${variant}`);
      if(variant==='paused')await pool.query('UPDATE ai_commerce_state SET paused=true WHERE singleton=true');
      else {
        const admin=createAiGatewayAdmin({driver,crypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
        const a={connectionId:'connection-a',snapshotId:'snapshot-a',upstreamModelId:'upstream-a',
          enabled:variant!=='mapping-disabled',priority:10,weight:1,parameters:{maxTokens:256},supportsStreamUsage:false};
        const b={connectionId:'connection-b',snapshotId:'snapshot-b',upstreamModelId:'upstream-b',
          enabled:true,priority:10,weight:1,parameters:{maxTokens:256},supportsStreamUsage:false};
        await admin.saveModel({modelId:'model',expectedVersion:1,displayName:'Model v2',enabled:variant!=='model-disabled',
          supportsChat:true,supportsAnalysis:true,maxOutputTokens:512,description:'Fixture',
          mappings:variant==='mapping-removed'?[b]:[a,b],reason:'Update synthetic model'},
          {userId:'admin',requestId:'round-1',idempotencyKey:`publish-${variant}`});
      }
      expect(await ledger.dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_chat_daily_usage')).rows[0].n).toBe(0);
    },30_000);

  it('round 1: waits on a removed original connection before validating a recovered directory',async()=>{
    const {ledger,call,lease}=await queuedCall('round1-original-lock');
    await publishRouteWithoutC();
    const client=await pool.connect();
    let pending:Promise<Awaited<ReturnType<typeof ledger.dispatch>>>|undefined;
    try {
      await client.query('BEGIN');
      await client.query("SELECT id FROM admin_ai_provider_connections WHERE id='connection-c' FOR UPDATE");
      pending=ledger.dispatch(call.id,lease.owner,lease.generation);
      let waited=false;
      for(let i=0;i<150;i++) {
        const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND query LIKE '%SELECT id FROM admin_ai_provider_connections%FOR SHARE%'`)).rows[0];
        if(row.n>0){waited=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waited).toBe(true);
      await client.query(`INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
        VALUES('snapshot-c-new','connection-c','["upstream-c"]',now()-interval '1 second',now()+interval '1 minute')`);
      await client.query('COMMIT');
      expect(await pending).toMatchObject({state:'RELEASED',maySend:false});
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();if(pending)await pending.catch(()=>undefined);}
  },30_000);

  it('round 1: keeps list cursor order and original route mappings across pages',async()=>{
    await seedRoutes();
    await pool.query(`INSERT INTO ai_platform_models(id) SELECT 'model-'||lpad(n::text,3,'0') FROM generate_series(1,101) n;
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
        SELECT 'model-'||lpad(n::text,3,'0'),1,'Model',true,true,true,512 FROM generate_series(1,101) n;
      INSERT INTO ai_route_versions(id,model_id,model_version,version)
        SELECT 'route-page-'||n,'model-'||lpad(n::text,3,'0'),1,1 FROM generate_series(1,101) n;
      INSERT INTO ai_model_heads(model_id,route_id,version)
        SELECT 'model-'||lpad(n::text,3,'0'),'route-page-'||n,1 FROM generate_series(1,101) n;
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        SELECT 'mapping-page-'||n,'route-page-'||n,'connection-a','upstream-a',true,0,1 FROM generate_series(1,101) n`);
    const admin=createAiGatewayAdmin({driver,crypto});
    const first=await admin.listModels();
    expect(first.items).toHaveLength(100);
    expect(first.nextCursor).toBe(first.items[99]!.modelId);
    const second=await admin.listModels(first.nextCursor);
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    const expected=(await pool.query('SELECT model_id FROM ai_model_heads ORDER BY model_id')).rows.map(row=>row.model_id);
    expect([...first.items,...second.items].map(item=>item.modelId)).toEqual(expected);
    for(const item of [...first.items,...second.items]) {
      const ids=(await pool.query('SELECT id FROM ai_route_mappings WHERE route_id=$1 ORDER BY id',[item.routeId])).rows.map(row=>row.id);
      expect(item.mappings.map(mapping=>mapping.id)).toEqual(ids);
    }
    expect(JSON.stringify([first,second])).not.toContain('synthetic-provider-credential');
  },30_000);

  it('round 1: rolls back all writes when capability proof changes during activation',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy();
    let calls=0;
    const capabilities=async(tx:PgDriver,legacy:LegacyGatewayPreview,digest:string)=>{
      const proof=await syntheticCapabilities(tx,legacy,digest);
      if(++calls>=4)proof.models[0]!.supportsAnalysis=false;
      return proof;
    };
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,
      readiness:syntheticReadiness,capabilities});
    const preview=await activation.preview();
    expect(preview.status).toBe('READY');
    await expect(activation.enable({expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Synthetic capability loss'},
      {userId:'admin',requestId:'round-1',idempotencyKey:'lost-capability'})).rejects.toMatchObject({code:'CONFLICT'});
    expect(calls).toBe(4);
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    for(const table of ['ai_platform_models','ai_model_heads','ai_route_mappings'])
      expect((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_commands WHERE idempotency_key='lost-capability'")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_GATEWAY_ACTIVATED'")).rows[0].n).toBe(0);
  },30_000);

  it('round 1: times out and rolls back when quota DDL wins before final proof locks',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy(),client=await pool.connect();
    const failedStatements:string[]=[],fast=fastLockDriver(failedStatements);
    let rawCode:string|undefined;
    let transactions=0;
    const observed:PgTransactionalDriver={query:q=>fast.query(q),withTransaction:async<T>(work:(tx:PgDriver)=>Promise<T>)=>{
      if(++transactions===4) {
        await client.query('BEGIN');
        await client.query('ALTER TABLE public.ai_chat_daily_usage ADD COLUMN fixture_uncommitted integer');
        rawCode=await rawLockTimeout('LOCK TABLE public.ai_chat_daily_usage IN ACCESS SHARE MODE');
      }
      return fast.withTransaction(work);
    }};
    const activation=createGatewayActivation({driver:observed,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,
      readiness:syntheticReadiness,capabilities:syntheticCapabilities});
    try {
      const preview=await activation.preview();
      expect(preview.status).toBe('READY');
      const started=Date.now();
      await expect(activation.enable({expectedVersion:preview.version,previewDigest:preview.previewDigest,reason:'Synthetic DDL race'},
        {userId:'admin',requestId:'round-1',idempotencyKey:'ddl-timeout'})).rejects.toThrow('PostgreSQL operation failed');
      expect(Date.now()-started).toBeGreaterThanOrEqual(200);
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
    expect(rawCode).toBe('55P03');
    expect(failedStatements).toContain('LOCK TABLE public.ai_chat_daily_usage IN ACCESS SHARE MODE');
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_model_heads')).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_commands WHERE idempotency_key='ddl-timeout'")).rows[0].n).toBe(0);
  },30_000);

  it('round 1: times out safely behind a migration hash writer',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy(),client=await pool.connect();
    const failedStatements:string[]=[];
    const activation=createGatewayActivation({driver:fastLockDriver(failedStatements),crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,
      readiness:syntheticReadiness,capabilities:syntheticCapabilities});
    try {
      await client.query('BEGIN');
      await client.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/006_ai_gateway.sql'");
      expect(await rawLockTimeout("SELECT name FROM admin_schema_migrations WHERE name='console/006_ai_gateway.sql' FOR SHARE")).toBe('55P03');
      const started=Date.now();
      await expect(activation.preview()).rejects.toThrow('PostgreSQL operation failed');
      expect(Date.now()-started).toBeGreaterThanOrEqual(200);
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();}
    expect(failedStatements.some(statement=>statement.includes('FROM admin_schema_migrations WHERE name IN')&&statement.includes('FOR SHARE'))).toBe(true);
    expect((await pool.query('SELECT enabled FROM ai_commerce_state')).rows[0].enabled).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_model_heads')).rows[0].n).toBe(0);
  },30_000);

  it('round 1: serializes a real migration and preview before taking the switch row',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:false});
    const live=await syntheticLegacy(),client=await pool.connect();
    const activation=createGatewayActivation({driver,crypto,legacyPreview:async()=>live,verifyStorage:verifyActivationStorage,
      readiness:syntheticReadiness,capabilities:syntheticCapabilities});
    let pending:ReturnType<typeof activation.preview>|undefined;
    let migration:ReturnType<typeof migrateConsoleDatabase>|undefined;
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x5341434f]);
      migration=migrateConsoleDatabase({pool,allowBootstrap:false});
      void migration.catch(()=>undefined);
      let migrationWaited=false;
      for(let i=0;i<150;i++) {
        const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND query LIKE '%pg_advisory_xact_lock%'`)).rows[0];
        if(row.n>=1){migrationWaited=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(migrationWaited).toBe(true);
      pending=activation.preview();
      void pending.catch(()=>undefined);
      let waited=false;
      for(let i=0;i<150;i++) {
        const row=(await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
          AND wait_event_type='Lock' AND query LIKE '%pg_advisory_xact_lock%'`)).rows[0];
        if(row.n>=2){waited=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waited).toBe(true);
      const other=await pool.connect();
      try {
        await other.query('BEGIN');
        await other.query("SET LOCAL lock_timeout='300ms'");
        await other.query('SELECT enabled FROM ai_commerce_state WHERE singleton=true FOR UPDATE');
      } finally {await other.query('ROLLBACK').catch(()=>undefined);other.release();}
      await client.query('COMMIT');
      expect(await migration).toMatchObject({applied:[]});
      expect(await pending).toMatchObject({status:'READY'});
    } finally {await client.query('ROLLBACK').catch(()=>undefined);client.release();if(pending)await pending.catch(()=>undefined);if(migration)await migration.catch(()=>undefined);}
  },60_000);
});
