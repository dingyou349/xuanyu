import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createInternalModelServer, createInternalModelRefresh, createInternalModelVerify, createInternalProviderTest, createInternalProviderVerify, createInternalProviderAdopt } from '../src/ai/internalModelChannel.js';
import * as modelChannel from '../src/ai/internalModelChannel.js';

const shared=['synthetic','internal','channel','secret','only','for','tests'].join('-');
const listen = (server:ReturnType<typeof createServer>) => new Promise<number>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve((server.address() as {port:number}).port));});
const close = (server:ReturnType<typeof createServer>) => new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));

describe('internal actual-service catalogue channel',()=>{
  it('authenticates an exact model probe and rejects a modified model before invoking the AI service',async()=>{
    const id='7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca', snapshot='7a668ce7-4b91-42cd-9fa6-65c52d0ec4cb';
    const calls:string[][]=[];
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:true}),candidateProbe:async (connectionId, snapshotId, model)=>{
      calls.push([connectionId,snapshotId,model]);
      return {status:'ok',upstreamStatus:200,elapsedMs:26,extra:'must not cross the boundary'};
    }});
    const port=await listen(server);
    const origin=`http://127.0.0.1:${port}`;
    try {
      const probe=modelChannel.createInternalProviderChatProbe({origin,secret:shared});
      expect(await probe(id,snapshot,'中文组/model:test')).toEqual({status:'ok',upstreamStatus:200,elapsedMs:26});
      const tamper:typeof fetch=(input,init)=>{
        const headers=new Headers(init?.headers);
        headers.set('x-ai-model',Buffer.from('different-model').toString('base64url'));
        return fetch(input,{...init,headers});
      };
      await expect(modelChannel.createInternalProviderChatProbe({origin,secret:shared,fetch:tamper})(id,snapshot,'中文组/model:test')).rejects.toThrow();
      expect(calls).toEqual([[id,snapshot,'中文组/model:test']]);
    } finally { await close(server); }
  });
  it('mutually authenticates a fixed loopback endpoint and rejects anonymous refresh',async()=>{
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:true,snapshotId:'fixture-snapshot'})});
    const port=await listen(server);
    try {
      const anonymous=await fetch(`http://127.0.0.1:${port}/internal/model-catalog/refresh`,{method:'POST'});
      expect(anonymous.status).toBe(403);
      const refresh=createInternalModelRefresh({origin:`http://127.0.0.1:${port}`,secret:shared});
      expect(await refresh()).toEqual({configured:true,snapshotId:'fixture-snapshot'});
      const bad=createInternalModelRefresh({origin:`http://127.0.0.1:${port}`,secret:`${shared}-wrong`});
      await expect(bad()).rejects.toThrow();
    } finally {await close(server);}
  });
  it('rejects untrusted origins and spoofed responses',async()=>{
    expect(()=>createInternalModelRefresh({origin:'https://example.test',secret:shared})).toThrow();
    const server=createServer((_request,response)=>{response.writeHead(200,{'content-type':'application/json'});response.end('{"configured":true,"snapshotId":"fake"}');});
    const port=await listen(server);
    try {await expect(createInternalModelRefresh({origin:`http://127.0.0.1:${port}`,secret:shared})()).rejects.toThrow();}
    finally {await close(server);}
  });
  it('authenticates the exact snapshot to verify and rejects a different requested revision',async()=>{
    const revision='7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca';
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:false}),verify:async id=>{
      if(id!==revision)throw new Error('not verified');return {configured:true,snapshotId:id};
    }});
    const port=await listen(server);
    try {
      const verify=createInternalModelVerify({origin:`http://127.0.0.1:${port}`,secret:shared});
      expect(await verify(revision)).toEqual({configured:true,snapshotId:revision});
      await expect(verify('7a668ce7-4b91-42cd-9fa6-65c52d0ec4cb')).rejects.toThrow();
      const anonymous=await fetch(`http://127.0.0.1:${port}/internal/model-catalog/verify`,{method:'POST',headers:{'x-ai-snapshot':revision}});
      expect(anonymous.status).toBe(403);
    } finally {await close(server);}
  });
  it('binds candidate connection, snapshot, endpoint and response to the authenticated actual service',async()=>{
    const connection='7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca', snapshot='7a668ce7-4b91-42cd-9fa6-65c52d0ec4cb';
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:false}),
      candidateTest:async id=>({connectionId:id,snapshotId:snapshot}),
      candidateVerify:async (id,revision)=>{if(id!==connection||revision!==snapshot)throw new Error('not verified');return {connectionId:id,snapshotId:revision};}});
    const port=await listen(server);
    try {
      const origin=`http://127.0.0.1:${port}`;
      const test=createInternalProviderTest({origin,secret:shared});
      const verify=createInternalProviderVerify({origin,secret:shared});
      expect(await test(connection)).toEqual({connectionId:connection,snapshotId:snapshot});
      expect(await verify(connection,snapshot)).toEqual({connectionId:connection,snapshotId:snapshot});
      await expect(verify('7a668ce7-4b91-42cd-9fa6-65c52d0ec4cc',snapshot)).rejects.toThrow();
      await expect(createInternalProviderTest({origin,secret:`${shared}-wrong`})(connection)).rejects.toThrow();
      const anonymous=await fetch(`${origin}/internal/provider-catalog/test`,{method:'POST',headers:{'x-ai-connection':connection}});
      expect(anonymous.status).toBe(403);
    } finally {await close(server);}
  });
  it('negotiates metadata on the authenticated test response and remains compatible with ID-only callers', async () => {
    const connectionId = '7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca', snapshotId = '7a668ce7-4b91-42cd-9fa6-65c52d0ec4cb';
    const modelDetails = [{ id: 'model-a', name: 'Model A', maxOutputTokens: 640, type: 'chat' as const }];
    const requested: boolean[] = [];
    const server = createInternalModelServer({ secret: shared, refresh: async () => ({ configured: false }),
      candidateTest: async (id, requestDetails) => {
        requested.push(requestDetails);
        return { connectionId: id, snapshotId, modelDetails };
      }, candidateVerify: async id => ({ connectionId: id, snapshotId }) });
    const port = await listen(server);
    const origin = `http://127.0.0.1:${port}`;
    try {
      expect(await createInternalProviderTest({ origin, secret: shared })(connectionId)).toEqual({ connectionId, snapshotId, modelDetails });
      const legacyRequest: typeof fetch = (url, init) => {
        const headers = new Headers(init?.headers);
        headers.delete('x-ai-model-details');
        return fetch(url, { ...init, headers });
      };
      expect(await createInternalProviderTest({ origin, secret: shared, fetch: legacyRequest })(connectionId)).toEqual({ connectionId, snapshotId });
      expect(await createInternalProviderVerify({ origin, secret: shared })(connectionId, snapshotId)).toEqual({ connectionId, snapshotId });
      expect(requested).toEqual([true, false]);
    } finally { await close(server); }
  });

  it('rejects a modified candidate target and replayed nonce',async()=>{
    const connection='7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca', snapshot='7a668ce7-4b91-42cd-9fa6-65c52d0ec4cb';
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:false}),candidateTest:async id=>({connectionId:id,snapshotId:snapshot})});
    const port=await listen(server);
    try {
      const origin=`http://127.0.0.1:${port}`;
      let captured: {url:string;init:RequestInit}|undefined;
      const capture:typeof fetch=async (input,init)=>{captured={url:String(input),init:init!};return await fetch(input,init);};
      await createInternalProviderTest({origin,secret:shared,fetch:capture})(connection);
      expect(captured).toBeDefined();
      const {signal: _signal,...replayInit}=captured!.init;
      const replay=await fetch(captured!.url,replayInit);
      expect(replay.status).toBe(403);
      const tampered:typeof fetch=async (input,init)=>{
        const headers=new Headers(init?.headers);headers.set('x-ai-connection','7a668ce7-4b91-42cd-9fa6-65c52d0ec4cc');
        return await fetch(input,{...init,headers});
      };
      await expect(createInternalProviderTest({origin,secret:shared,fetch:tampered})(connection)).rejects.toThrow();
    } finally {await close(server);}
  });
  it('authenticates a maintenance handover and binds its expected policy version',async()=>{
    const connection='7a668ce7-4b91-42cd-9fa6-65c52d0ec4ca';
    const versions:number[]=[];
    const server=createInternalModelServer({secret:shared,refresh:async()=>({configured:false}),adopt:async version=>{versions.push(version);return {enabled:true,connectionId:connection,alreadyEnabled:false};}});
    const port=await listen(server);
    try {
      const origin=`http://127.0.0.1:${port}`;
      const adopt=createInternalProviderAdopt({origin,secret:shared});
      expect(await adopt(7)).toEqual({enabled:true,connectionId:connection,alreadyEnabled:false});
      const tampered:typeof fetch=async (input,init)=>{const headers=new Headers(init?.headers);headers.set('x-ai-policy-version','8');return fetch(input,{...init,headers});};
      await expect(createInternalProviderAdopt({origin,secret:shared,fetch:tampered})(7)).rejects.toThrow();
      expect(versions).toEqual([7]);
    } finally {await close(server);}
  });
});
