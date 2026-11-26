// Deliberately excluded from the normal test suite; invoked by the task-owned
// fixture config only. This listener is for an isolated synthetic database.
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { it } from 'vitest';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createConsoleServer } from '../src/console/server.js';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { createAiGatewayAdmin } from '../src/ai/gateway.js';

it('holds the isolated native-admin listener until stopped', async () => {
  const address=process.env.HOROSA_NATIVE_FIXTURE_PG_URL, password=process.env.HOROSA_NATIVE_FIXTURE_PASSWORD;
  if (!address || !password || password.length<12) throw new Error('Explicit fixture configuration required');
  const u=new URL(address);
  if(u.protocol!=='postgresql:' || u.hostname!=='127.0.0.1' || u.port!=='55435' || u.username!=='horosa_test' || u.password || u.pathname!=='/horosa_test_ai_admin_native' || u.search || u.hash) throw new Error('Unsafe fixture database');
  const pool=new pg.Pool({connectionString:address,max:8});
  const identity=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];
  if(identity.db!=='horosa_test_ai_admin_native'||identity.role!=='horosa_test') throw new Error('Unsafe fixture identity');
  await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  for(const name of ['1700000000000_baseline.sql','console/001_console.sql','console/002_product_version.sql','console/003_model_policy.sql','console/004_ai_providers.sql','console/005_ai_commerce.sql','console/006_ai_gateway.sql','console/007_ai_requests.sql','ai/202611100002_auth_throttle.sql']) {
    await pool.query((await readFile(new URL(`../migrations/${name}`,import.meta.url),'utf8')).split('-- Down Migration')[0]!);
  }
  await pool.query("INSERT INTO accounts(id,created_at,email,display_name,role,status,password_hash) VALUES('fixture-admin',now(),'native-admin@example.test','合成管理员','ADMIN','ACTIVE',$1),('fixture-user',now(),'native-user@example.test','合成用户','USER','ACTIVE',NULL)",[await hashPassword(password,4)]);
  await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES('fixture-plan',now(),'合成 AI 套餐','测试用途',100,30,true)");
  const crypto=createProviderCrypto({currentEncryptionKeyId:'fixture',encryptionKeys:{fixture:Buffer.alloc(32,11)},currentCommandKeyId:'fixture',commandKeys:{fixture:Buffer.alloc(32,12)}});
  const sealed=crypto.seal({providerId:'fixture-provider',connectionId:'fixture-connection',baseUrl:'https://fixture.invalid/v1'},'fixture-provider-key');
  await pool.query("INSERT INTO admin_ai_providers(id,name,revision) VALUES('fixture-provider','合成渠道',1)");
  await pool.query("INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag) VALUES('fixture-connection','fixture-provider',1,'合成渠道','https://fixture.invalid/v1','max_tokens',30000,$1,$2,$3,$4)",[sealed.keyId,sealed.nonce,sealed.ciphertext,sealed.tag]);
  await pool.query("INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at) VALUES('fixture-snapshot','fixture-connection','[\"fixture-model\"]',now(),now()+interval '1 hour')");
  await pool.query("INSERT INTO ai_platform_models(id) VALUES('fixture-model'); INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens) VALUES('fixture-model',1,'合成模型',true,true,true,1024); INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('fixture-route','fixture-model',1,1); INSERT INTO ai_model_heads(model_id,route_id,version) VALUES('fixture-model','fixture-route',1); INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight,parameters) VALUES('fixture-mapping','fixture-route','fixture-connection','fixture-model',true,1,1,'{\"maxTokens\":512}')");
  await pool.query("UPDATE ai_commerce_state SET enabled=true,version=1,default_model_id='fixture-model',free_model_ids='[\"fixture-model\"]',free_daily_limit=10,global_daily_limit=100 WHERE singleton=true");
  await pool.query("INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES('fixture-plan',1,'AI_ONLY','{\"dailyUnits\":20,\"modelUnits\":{\"fixture-model\":2}}'); INSERT INTO ai_product_rules(product_id,rule_version) VALUES('fixture-plan',1)");
  const driver=createNodePgDriver(pool), auth=createPersistentAuthRuntime({driver,env:{HOROSA_BCRYPT_COST:'4'}});
  const verifyCandidate=async(connectionId:string,snapshotId:string)=>({connectionId,snapshotId});
  const providerRegistry=createProviderRegistry({driver,crypto,verifyCandidate});
  const gatewayAdmin=createAiGatewayAdmin({driver,crypto,verifyCandidate});
  const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199'],providerRegistry,gatewayAdmin});
  await app.listen({host:'127.0.0.1',port:8183});
  console.info('Synthetic native-admin listener ready on 127.0.0.1:8183, database horosa_test_ai_admin_native');
  try { await new Promise<void>(resolve=>{process.once('SIGINT',resolve);process.once('SIGTERM',resolve);}); }
  finally { await app.close(); await pool.end(); }
}, 2_400_000);
