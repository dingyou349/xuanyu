import type { Pool } from 'pg';
import { describe,expect,it } from 'vitest';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { ensureCurrentQuotaDay,retryQuotaDayTransaction } from '../src/ai/quotaDay.js';

function fakePool(options:{rollbackFails?:boolean;commitFails?:boolean;alwaysOld?:boolean}={}) {
  const events:string[]=[];
  let attempts=0;
  const client={
    async query(statement:{text:string}) {
      const sql=statement.text;
      if(sql.startsWith('BEGIN')) {attempts++;events.push('BEGIN');}
      else if(sql==='ROLLBACK') {
        events.push('ROLLBACK');
        if(options.rollbackFails)throw new Error('synthetic private database error');
      } else if(sql==='COMMIT') {
        events.push('COMMIT');
        if(options.commitFails)throw new Error('synthetic private commit error');
      }
      else if(sql.includes('AS quota_day')) {
        events.push('CHECK');
        const sameDay=!options.alwaysOld&&attempts!==1;
        return {rows:[{quota_day:sameDay?'2026-11-12':'2026-11-13',finalized:sameDay}],rowCount:1};
      } else throw new Error('Unexpected synthetic SQL');
      return {rows:[],rowCount:0};
    },
    release(discard:boolean) {events.push(discard?'DISCARD':'RELEASE');},
  };
  return {pool:{connect:async()=>client} as unknown as Pool,events,attempts:()=>attempts};
}

describe('quota day transaction retry',()=>{
  it('sanitizes and discards a failed rollback rather than returning the original error',async()=>{
    const fixture=fakePool({rollbackFails:true}),driver=createNodePgDriver(fixture.pool);
    const original=new Error('synthetic private callback error');
    const failure=await driver.withTransaction(async()=>{throw original;}).catch(error=>error);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBe(original);
    expect(String(failure)).not.toContain('synthetic private');
    expect(fixture.events).toEqual(['BEGIN','ROLLBACK','DISCARD']);
  });
  it('retries the same work only after a confirmed rollback and preserves a replay',async()=>{
    const fixture=fakePool(),driver=createNodePgDriver(fixture.pool);
    const result=await retryQuotaDayTransaction(driver,async tx=>{
      const reservation={id:'synthetic-call',quotaDay:'2026-11-12',replayed:false};
      await ensureCurrentQuotaDay(tx,reservation);
      return reservation;
    });
    expect(result).toEqual({id:'synthetic-call',quotaDay:'2026-11-12',replayed:false});
    expect(fixture.events).toEqual(['BEGIN','CHECK','ROLLBACK','RELEASE','BEGIN','CHECK','COMMIT','RELEASE']);
    const replay=fakePool({alwaysOld:true}),replayDriver=createNodePgDriver(replay.pool);
    expect(await retryQuotaDayTransaction(replayDriver,async tx=>{
      const reservation={id:'synthetic-call',quotaDay:'2026-11-12',replayed:true};
      await ensureCurrentQuotaDay(tx,reservation);
      return reservation;
    })).toMatchObject({replayed:true});
    expect(replay.events).toEqual(['BEGIN','COMMIT','RELEASE']);
  });
  it('never retries when the rollback fails and never leaks database details',async()=>{
    const fixture=fakePool({rollbackFails:true}),driver=createNodePgDriver(fixture.pool);
    const failure=await retryQuotaDayTransaction(driver,async tx=>{
      await ensureCurrentQuotaDay(tx,{id:'synthetic-call',quotaDay:'2026-11-12',replayed:false});
    }).catch(error=>error);
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).not.toContain('synthetic private');
    expect(fixture.attempts()).toBe(1);
    expect(fixture.events).toEqual(['BEGIN','CHECK','ROLLBACK','DISCARD']);
  });
  it('bounds retries and never retries an unrelated failure',async()=>{
    const fixture=fakePool({alwaysOld:true}),driver=createNodePgDriver(fixture.pool);
    const failure=await retryQuotaDayTransaction(driver,async tx=>{
      await ensureCurrentQuotaDay(tx,{id:'synthetic-call',quotaDay:'2026-11-12',replayed:false});
    }).catch(error=>error);
    expect(failure).toMatchObject({code:'AI_NOT_CONFIGURED'});
    expect(fixture.attempts()).toBe(3);
    expect(fixture.events.filter(event=>event==='ROLLBACK')).toHaveLength(3);
    expect(fixture.events).not.toContain('COMMIT');
    const ordinary=fakePool(),ordinaryDriver=createNodePgDriver(ordinary.pool),original=new Error('ordinary');
    expect(await retryQuotaDayTransaction(ordinaryDriver,async()=>{throw original;}).catch(error=>error)).toBe(original);
    expect(ordinary.attempts()).toBe(1);
    expect(ordinary.events).toEqual(['BEGIN','ROLLBACK','RELEASE']);
  });
  it('does not retry an uncertain COMMIT and sanitizes its driver error',async()=>{
    const fixture=fakePool({commitFails:true}),driver=createNodePgDriver(fixture.pool);
    const failure=await retryQuotaDayTransaction(driver,async()=>true).catch(error=>error);
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).not.toContain('synthetic private');
    expect(fixture.attempts()).toBe(1);
    expect(fixture.events).toEqual(['BEGIN','COMMIT','ROLLBACK','RELEASE']);
  });
});
