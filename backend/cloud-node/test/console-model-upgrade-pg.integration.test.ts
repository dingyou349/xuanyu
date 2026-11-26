import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase } from '../src/console/cli.js';

const url=process.env.HOROSA_CLI_UPGRADE_PG_URL;
if(url){const target=new URL(url);if(!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||!/^\/horosa_test_cli_upgrade_[a-z0-9_]+$/.test(target.pathname))throw new Error('A disposable local upgrade test database is required');}
const suite=url?describe:describe.skip;
suite('upgrade from the prior console product migration',()=>{
  const pool=new pg.Pool({connectionString:url});
  afterAll(async()=>pool.end());
  it('adds the legacy policy without changing existing products or order snapshots',async()=>{
    await migrateConsoleDatabase({pool,allowBootstrap:true});
    const product=randomUUID(),order=randomUUID();
    await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,now(),'原套餐','历史',100,30,true)",[product]);
    await pool.query("INSERT INTO purchase_orders(id,created_at,product_id,product_name,amount_fen,duration_days,status,refund_requested,version) VALUES($1,now(),$2,'下单时名称',100,30,'PENDING',false,0)",[order,product]);
    // Recreate precisely the schema/ledger state before the additive model migration.
    await pool.query('DROP TABLE admin_ai_model_snapshot,admin_ai_model_lease,admin_ai_model_policy');
    await pool.query("DELETE FROM admin_schema_migrations WHERE name='console/003_model_policy.sql'");
    expect((await migrateConsoleDatabase({pool,allowBootstrap:false})).applied).toContain('console/003_model_policy.sql');
    expect((await pool.query('SELECT mode,version,allowed_models,default_model FROM admin_ai_model_policy')).rows[0]).toMatchObject({mode:'legacy',version:'0',allowed_models:[],default_model:null});
    expect((await pool.query('SELECT product_name,amount_fen,duration_days,status FROM purchase_orders WHERE id=$1',[order])).rows[0]).toEqual({product_name:'下单时名称',amount_fen:100,duration_days:30,status:'PENDING'});
    expect((await pool.query('SELECT name,amount_fen,duration_days FROM products WHERE id=$1',[product])).rows[0]).toEqual({name:'原套餐',amount_fen:100,duration_days:30});
    expect((await migrateConsoleDatabase({pool,allowBootstrap:false})).applied).toHaveLength(0);
  });
});
