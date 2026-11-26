import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createAiUserModels } from '../src/ai/userModels.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit isolated PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' ||
    url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_requests2' || url.search || url.hash)
  throw new Error('Unsafe user model fixture address');
const pool = new pg.Pool({ connectionString: address, max: 4 });
const catalog = createAiUserModels({ driver: createNodePgDriver(pool) });

describe('user model catalog with historical entitlements', () => {
  beforeAll(async () => {
    const identity = await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{ db: 'horosa_test_ai_requests2', role: 'horosa_test', port: 5432 }]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    await pool.query((await readFile(new URL('../migrations/ai/202611100001_chat_quota.sql', import.meta.url), 'utf8')).split('-- Down Migration')[0]!);
    await pool.query(`
      INSERT INTO accounts(id,email,role,status) VALUES ('user','user@example.test','USER','ACTIVE'),('other','other@example.test','USER','ACTIVE');
      INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES ('product','Synthetic plan',100,30,true);
      INSERT INTO purchase_orders(id,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version)
        VALUES ('order','user','product','Synthetic plan',100,30,'PAID',false,0);
      INSERT INTO entitlements(id,order_id,user_id,product_id,starts_at,expires_at,revoked)
        VALUES ('entitlement','order','user','product',now()-interval '1 day',now()+interval '1 day',false);
      INSERT INTO ai_platform_models(id) VALUES ('live'),('down'),('headless'),('stale'),('constructor'),('toString'),('__proto__'),('hidden');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
        SELECT id,1,'Display '||id,id<>'down',true,true,100 FROM ai_platform_models WHERE id<>'headless';
      INSERT INTO ai_route_versions(id,model_id,model_version,version)
        SELECT 'route-'||id,id,1,1 FROM ai_platform_models WHERE id<>'headless';
      INSERT INTO ai_model_heads(model_id,route_id) SELECT id,'route-'||id FROM ai_platform_models WHERE id<>'headless';
      INSERT INTO admin_ai_providers(id,name) VALUES ('provider','Synthetic provider');
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
        VALUES ('live-connection','provider',1,'Live','https://fixture.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture'),
               ('stale-connection','provider',2,'Stale','https://fixture.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture');
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        SELECT 'mapping-'||id,'route-'||id,CASE WHEN id='stale' THEN 'stale-connection' ELSE 'live-connection' END,'upstream',true,1,1
        FROM ai_platform_models WHERE id NOT IN ('headless','down');
      INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
        VALUES ('live-catalog','live-connection','["upstream"]',now()-interval '1 minute',now()+interval '1 day'),
               ('stale-catalog','stale-connection','["upstream"]',now()-interval '2 days',now()-interval '1 day');
      INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json)
        VALUES ('product',1,'AI_ONLY','{"dailyUnits":5,"modelUnits":{"live":1,"down":2,"headless":3,"stale":4,"__proto__":5}}');
      INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json)
        SELECT 'order','user','product',1,'AI_ONLY','Synthetic plan',100,30,rule_json FROM ai_product_rule_versions WHERE product_id='product';
      INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id) VALUES ('benefit','user','product','entitlement','order');
      UPDATE ai_commerce_state SET enabled=true,paused=false,default_model_id='live',free_daily_limit=10,
        free_model_ids='["live","constructor","toString","__proto__"]';
    `);
  }, 30_000);
  afterAll(async () => { await pool.end(); });

  it('paginates every authorized model, preserves unavailable benefits, and excludes other users’ private models', async () => {
    const items: Array<Awaited<ReturnType<typeof catalog.list>>['items'][number]> = [];
    let after: string | null = null;
    do {
      const page = await catalog.list('user', { limit: 2, ...(after ? { after } : {}) });
      expect(page.items.length).toBeGreaterThan(0);
      if (page.nextCursor) expect(page.nextCursor).toBe(page.items.at(-1)?.id);
      items.push(...page.items);
      after = page.nextCursor;
    } while (after);
    expect(new Set(items.map(item => item.id)).size).toBe(7);
    expect(items.map(item => item.id).sort()).toEqual(['__proto__','constructor','down','headless','live','stale','toString'].sort());
    expect(items.find(item => item.id === 'live')).toMatchObject({available:true,displayName:'Display live',benefits:[{benefitId:'benefit',unitsRequired:1}]});
    expect(items.find(item => item.id === 'down')).toMatchObject({available:false,displayName:'Display down',benefits:[{benefitId:'benefit',unitsRequired:2}]});
    expect(items.find(item => item.id === 'stale')).toMatchObject({available:false,displayName:'Display stale',benefits:[{benefitId:'benefit',unitsRequired:4}]});
    expect(items.find(item => item.id === 'headless')).toMatchObject({available:false,displayName:'headless',supportsChat:null,supportsAnalysis:null,maxOutputTokens:null,benefits:[{benefitId:'benefit',unitsRequired:3}]});
    expect(items.find(item => item.id === '__proto__')).toMatchObject({available:true,benefits:[{benefitId:'benefit',unitsRequired:5}]});
    expect(items.find(item => item.id === 'constructor')?.benefits).toEqual([]);
    expect(items.find(item => item.id === 'toString')?.benefits).toEqual([]);
    const other = await catalog.list('other', { limit: 100 });
    expect(other.items.map(item => item.id).sort()).toEqual(['__proto__','constructor','live','toString'].sort());
    expect(other.items.every(item => item.benefits.length === 0)).toBe(true);
  });

  it('retains the purchased model snapshot while a global pause prevents new use', async () => {
    await pool.query('UPDATE ai_commerce_state SET paused=true');
    try {
      const page = await catalog.list('user', { limit: 100 });
      expect(page.items).toHaveLength(7);
      expect(page.items.every(item => item.available === false)).toBe(true);
      expect(page.items.find(item => item.id === 'live')).toMatchObject({benefits:[{benefitId:'benefit',unitsRequired:1}]});
    } finally { await pool.query('UPDATE ai_commerce_state SET paused=false'); }
  });
});
