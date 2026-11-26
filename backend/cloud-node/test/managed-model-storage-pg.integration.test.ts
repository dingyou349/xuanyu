import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { assertModelPolicyStorage } from '../src/ai/managedModelPolicy.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const before=process.env.HOROSA_POLICY_BEFORE_PG_URL, after=process.env.HOROSA_MODEL_POLICY_TEST_PG_URL;
for(const url of [before,after])if(url){const target=new URL(url);if(!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||!/^\/horosa_test_[a-z0-9_]+$/.test(target.pathname))throw new Error('Dedicated local synthetic databases are required');}
const suite=before&&after?describe:describe.skip;
suite('model policy startup storage check',()=>{
  const oldPool=new pg.Pool({connectionString:before}),newPool=new pg.Pool({connectionString:after});
  afterAll(async()=>{await oldPool.end();await newPool.end();});
  it('rejects an unmigrated database and accepts a complete initialized policy store',async()=>{
    await expect(assertModelPolicyStorage(createNodePgDriver(oldPool))).rejects.toMatchObject({status:503});
    await expect(assertModelPolicyStorage(createNodePgDriver(newPool))).resolves.toBeUndefined();
  });
});
