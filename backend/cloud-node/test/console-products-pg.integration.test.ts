import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { createConsoleBusiness } from '../src/console/business.js';
import { createPersistentOrderRuntime } from '../src/orders/persistent.js';
import { createHeaderPrincipalResolver } from '../src/auth/principal.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';

const url = process.env.HOROSA_TEST_PG_URL;
const suite = url ? describe : describe.skip;
const at = new Date('2026-11-12T06:00:00.000Z');

suite('audited product administration with PostgreSQL', () => {
  const pool = new pg.Pool({ connectionString: url, user: process.env.HOROSA_TEST_PG_USER, password: process.env.HOROSA_TEST_PG_PASSWORD, max: 10 });
  const driver = createNodePgDriver(pool);
  const admin = createConsoleBusiness({driver, now:()=>at});
  const orders = createPersistentOrderRuntime({driver,resolvePrincipal:createHeaderPrincipalResolver(),now:()=>at}).service;
  const accounts:string[] = [], products:string[] = [];
  const command = (userId:string) => ({userId,requestId:randomUUID(),idempotencyKey:randomUUID()});
  const fixture = async () => {
    const actor=randomUUID(), user=randomUUID(); accounts.push(actor,user);
    await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,$3,$4,'fixture','管理员','ADMIN','ACTIVE'),($2,$3,$5,'fixture','用户','USER','ACTIVE')",[actor,user,at,`${actor}@example.test`,`${user}@example.test`]);
    return {actor,user};
  };
  const body = {name:'测试套餐',description:'合成配置',amountFen:9900,durationDays:30,enabled:true,reason:'配置套餐'};
  const create = async (actor:string) => { const product=await admin.createProduct(body,command(actor)); products.push(product.id); return product; };
  afterAll(async()=>{
    for(const id of accounts){
      await pool.query('DELETE FROM admin_commands WHERE actor_id=$1',[id]);
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1',[id]);
      await pool.query('DELETE FROM admin_membership_grants WHERE user_id=$1 OR actor_id=$1',[id]);
      await pool.query('DELETE FROM purchase_orders WHERE user_id=$1',[id]);
      await pool.query('DELETE FROM accounts WHERE id=$1',[id]);
    }
    for(const id of products) await pool.query('DELETE FROM products WHERE id=$1',[id]);
    await pool.end();
  });

  it('creates and edits with immutable name, replay, conflicts and an audit', async()=>{
    const {actor}=await fixture(), key=command(actor);
    const original=await admin.createProduct(body,key); products.push(original.id);
    expect(await admin.createProduct(body,key)).toEqual(original);
    await expect(admin.createProduct({...body,amountFen:2},key)).rejects.toMatchObject({status:409});
    const update={description:'更新描述',amountFen:12001,durationDays:31,enabled:false,expectedVersion:0,reason:'调整套餐'};
    const changed=await admin.updateProduct(original.id,update,command(actor));
    expect(changed).toMatchObject({id:original.id,name:body.name,description:'更新描述',amountFen:12001,durationDays:31,enabled:false,version:1});
    await expect(admin.updateProduct(original.id,{...update,name:'改名',expectedVersion:1},command(actor))).rejects.toMatchObject({status:400});
    await expect(admin.updateProduct(original.id,update,command(actor))).rejects.toMatchObject({status:409});
    // Both writes use the same injected timestamp; UUID ordering must not imply chronology.
    await pool.query("UPDATE admin_audit_events SET id=CASE action WHEN 'PRODUCT_CREATED' THEN 'ffffffff-ffff-4fff-8fff-ffffffffffff' ELSE '00000000-0000-4000-8000-000000000000' END WHERE target_id=$1",[original.id]);
    expect((await admin.listProducts()).find(p=>p.id===original.id)).toMatchObject({version:1,lastChange:{action:'PRODUCT_UPDATED'}});
    const audits=await pool.query('SELECT action,before_json,after_json FROM admin_audit_events WHERE target_id=$1 ORDER BY action',[original.id]);
    expect(audits.rows.map(row=>row.action)).toEqual(['PRODUCT_CREATED','PRODUCT_UPDATED']);
    expect(audits.rows[1].before_json.amountFen).toBe(9900);
    expect(audits.rows[1].after_json.amountFen).toBe(12001);
  });

  it('rejects malformed values and an inactive or non-admin actor', async()=>{
    const {actor,user}=await fixture();
    for(const invalid of [{...body,name:''},{...body,description:'x'.repeat(2001)},{...body,amountFen:0},{...body,amountFen:1.1},{...body,amountFen:1000001},{...body,durationDays:0},{...body,durationDays:3661},{...body,enabled:'true'},{...body,reason:'短'}])
      await expect(admin.createProduct(invalid,command(actor))).rejects.toMatchObject({status:400});
    await expect(admin.createProduct(body,command(user))).rejects.toMatchObject({status:403});
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1",[actor]);
    await expect(admin.createProduct(body,command(actor))).rejects.toMatchObject({status:403});
  });

  it('rolls back product and idempotency record if audit insertion fails', async()=>{
    const {actor}=await fixture(), key=command(actor);
    const before=(await pool.query('SELECT count(*)::int AS n FROM products WHERE name=$1',[body.name])).rows[0].n;
    const broken:PgTransactionalDriver={query:s=>driver.query(s),withTransaction<T>(work:(tx:PgDriver)=>Promise<T>){return driver.withTransaction(tx=>work({query:s=>s.text.startsWith('INSERT INTO admin_audit_events') ? Promise.reject(new Error('synthetic audit failure')) : tx.query(s)}));}};
    const failing=createConsoleBusiness({driver:broken,now:()=>at});
    await expect(failing.createProduct(body,key)).rejects.toThrow('synthetic audit failure');
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands WHERE actor_id=$1',[actor])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM products WHERE name=$1',[body.name])).rows[0].n).toBe(before);
    const result=await admin.createProduct(body,key); products.push(result.id);
  });

  it('keeps pending order snapshots and disallows new order or grants after disabling', async()=>{
    const {actor,user}=await fixture(), product=await create(actor);
    const pending=await orders.create({userId:user,role:'USER'},{productId:product.id});
    await admin.updateProduct(product.id,{description:'新描述',amountFen:500,durationDays:2,enabled:false,expectedVersion:0,reason:'停止销售'},command(actor));
    expect(await orders.getOrder({userId:user,role:'USER'},pending.id)).toMatchObject({productName:body.name,amountFen:9900,status:'PENDING'});
    expect((await pool.query('SELECT amount_fen,duration_days FROM purchase_orders WHERE id=$1',[pending.id])).rows[0]).toEqual({amount_fen:9900,duration_days:30});
    expect((await orders.listProducts()).some(p=>p.id===product.id)).toBe(false);
    await expect(orders.create({userId:user,role:'USER'},{productId:product.id})).rejects.toMatchObject({status:404});
    await expect(admin.createMembership({userId:user,productId:product.id,durationDays:30,mode:'EXTEND',expectedVersion:0,reason:'测试授予'},command(actor))).rejects.toMatchObject({status:400});
  });

  it('serializes a product disable against an order that already holds the product lock', async()=>{
    const {actor,user}=await fixture(), product=await create(actor);
    let release!:()=>void, reached!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;}), locked=new Promise<void>(resolve=>{reached=resolve;});
    const held:PgTransactionalDriver={query:s=>driver.query(s),withTransaction<T>(work:(tx:PgDriver)=>Promise<T>){return driver.withTransaction(tx=>work({async query(s){const result=await tx.query(s);if(s.text.includes('FROM products') && s.text.includes('FOR SHARE')){reached();await gate;}return result;}}));}};
    const ordering=createPersistentOrderRuntime({driver:held,resolvePrincipal:createHeaderPrincipalResolver(),now:()=>at}).service;
    const first=ordering.create({userId:user,role:'USER'},{productId:product.id});
    await locked;
    const update=admin.updateProduct(product.id,{description:'停用',amountFen:500,durationDays:2,enabled:false,expectedVersion:0,reason:'并发停用'},command(actor));
    try {
      expect(await Promise.race([update.then(()=> 'finished'),new Promise<string>(resolve=>setTimeout(()=>resolve('waiting'),100))])).toBe('waiting');
    } finally { release(); }
    const [order] = await Promise.all([first,update]);
    expect((await pool.query('SELECT amount_fen,duration_days FROM purchase_orders WHERE id=$1',[order.id])).rows[0]).toEqual({amount_fen:9900,duration_days:30});
    await expect(orders.create({userId:user,role:'USER'},{productId:product.id})).rejects.toMatchObject({status:404});
  });

  it('waits for a committed disable before allowing an order or a manual grant', async()=>{
    const {actor,user}=await fixture(), product=await create(actor);
    let release!:()=>void, reached!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;}), updated=new Promise<void>(resolve=>{reached=resolve;});
    const held:PgTransactionalDriver={query:s=>driver.query(s),withTransaction<T>(work:(tx:PgDriver)=>Promise<T>){return driver.withTransaction(tx=>work({async query(s){const result=await tx.query(s);if(s.text.startsWith('UPDATE products SET')){reached();await gate;}return result;}}));}};
    const editing=createConsoleBusiness({driver:held,now:()=>at});
    const change=editing.updateProduct(product.id,{description:'停用',amountFen:500,durationDays:2,enabled:false,expectedVersion:0,reason:'并发停用'},command(actor));
    await updated;
    const order=orders.create({userId:user,role:'USER'},{productId:product.id});
    const grant=admin.createMembership({userId:user,productId:product.id,durationDays:30,mode:'EXTEND',expectedVersion:0,reason:'并发授予'},command(actor));
    const outcomes=Promise.allSettled([order,grant]);
    try {
      expect(await Promise.race([outcomes.then(()=> 'finished'),new Promise<string>(resolve=>setTimeout(()=>resolve('waiting'),100))])).toBe('waiting');
    } finally { release(); }
    await change;
    const results=await outcomes;
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({status:'rejected',reason:{status:404}});
    expect(results[1]).toMatchObject({status:'rejected',reason:{status:400}});
  });
});
