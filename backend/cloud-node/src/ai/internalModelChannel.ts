import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { parseLegacyGatewayPreview, type LegacyGatewayPreview } from './gatewayActivation.js';
import { sanitizeProviderModelDetails, validServerModel, type ProviderModelDetails } from './modelCatalog.js';
import { parseProviderChatProbe, type ProviderChatProbeResult } from './providerChatStream.js';

type RefreshResult={configured:boolean;snapshotId?:string};
const PATH='/internal/model-catalog/refresh';
const VERIFY_PATH='/internal/model-catalog/verify';
const PROVIDER_TEST_PATH='/internal/provider-catalog/test';
const PROVIDER_VERIFY_PATH='/internal/provider-catalog/verify';
const PROVIDER_PROBE_PATH='/internal/provider-catalog/test-model';
const PROVIDER_ADOPT_PATH='/internal/provider-registry/adopt';
const LEGACY_PREVIEW_PATH='/internal/gateway/legacy-preview';
const snapshotPattern=/^[-a-f0-9]{36}$/i;
type ProviderResult={connectionId:string;snapshotId:string};
export type ProviderCatalogTestResult = ProviderResult & { modelDetails?: ProviderModelDetails[] };
export type ProviderModelTest = (connectionId: string, snapshotId: string, model: string) => Promise<ProviderChatProbeResult>;
const MODEL_DETAILS_HEADER = 'x-ai-model-details';
const MODEL_HEADER = 'x-ai-model';
const MAX_DETAIL_RESPONSE_BYTES = 1024 * 1024;
const failed=()=>new Error('Trusted AI service channel is unavailable');
function validateSecret(secret:string):void {if(Buffer.byteLength(secret)<32)throw new Error('Internal AI channel credential is not configured');}
function signature(secret:string,kind:'request'|'response',nonce:string,payload=''):string {
  return createHmac('sha256',secret).update(`horosa-ai-internal-v1\0${kind}\0${nonce}\0${payload}`).digest('hex');
}
function matches(actual:unknown,expected:string):boolean {
  if(typeof actual!=='string'||!/^[a-f0-9]{64}$/.test(actual))return false;
  return timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expected,'hex'));
}
function providerSignature(secret:string,kind:'request'|'response',path:string,nonce:string,connectionId:string,snapshotId:string,payload=''):string {
  return createHmac('sha256',secret).update('horosa-ai-provider-internal-v2\0')
    .update(JSON.stringify([kind,'POST',path,nonce,connectionId,snapshotId,payload])).digest('hex');
}

function readModelHeader(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 640 || !/^[A-Za-z0-9_-]+$/.test(value)) return;
  const model = Buffer.from(value, 'base64url').toString('utf8');
  if (validServerModel(model) && Buffer.from(model).toString('base64url') === value) return model;
}

/** Separate loopback-only listener: the browser cannot provide a target or a credential. */
export function createInternalModelServer(options:{secret:string;refresh:()=>Promise<RefreshResult>;verify?:(snapshotId:string)=>Promise<RefreshResult>;
  candidateTest?:(connectionId:string,includeModelDetails:boolean)=>Promise<ProviderCatalogTestResult>;candidateVerify?:(connectionId:string,snapshotId:string)=>Promise<ProviderResult>;
  candidateProbe?:ProviderModelTest;
  adopt?:(expectedPolicyVersion:number)=>Promise<{enabled:true;connectionId:string;alreadyEnabled:boolean}>;
  legacyPreview?:()=>Promise<LegacyGatewayPreview>}) {
  validateSecret(options.secret);
  const seen=new Map<string,number>();
  return createServer((request,response)=>{
    response.setHeader('cache-control','no-store');
    if(request.url===LEGACY_PREVIEW_PATH) {
      const nonce=request.headers['x-ai-nonce'];
      if(request.method!=='POST'||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||
        !matches(request.headers['x-ai-auth'],providerSignature(options.secret,'request',LEGACY_PREVIEW_PATH,nonce,'',''))||
        (request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')||request.headers['transfer-encoding']) {
        request.resume();response.writeHead(403).end();return;
      }
      const now=Date.now();for(const [key,expires] of seen)if(expires<=now)seen.delete(key);
      if(seen.has(nonce)||seen.size>=4096){request.resume();response.writeHead(403).end();return;}
      seen.set(nonce,now+60_000);request.resume();
      if(!options.legacyPreview){response.writeHead(503).end();return;}
      void options.legacyPreview().then(value=>{
        const payload=JSON.stringify(parseLegacyGatewayPreview(value));
        if(Buffer.byteLength(payload)>1024*1024)throw failed();
        response.setHeader('content-type','application/json');
        response.setHeader('x-ai-auth',providerSignature(options.secret,'response',LEGACY_PREVIEW_PATH,nonce,'','',payload));
        response.writeHead(200).end(payload);
      }).catch(()=>response.writeHead(503).end());return;
    }
    if(request.url===PROVIDER_ADOPT_PATH) {
      const nonce=request.headers['x-ai-nonce'],version=request.headers['x-ai-policy-version'];
      if(request.method!=='POST'||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||typeof version!=='string'||!/^(0|[1-9]\d{0,15})$/.test(version)||!Number.isSafeInteger(Number(version))||
        !matches(request.headers['x-ai-auth'],providerSignature(options.secret,'request',PROVIDER_ADOPT_PATH,nonce,version,''))||
        (request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')||request.headers['transfer-encoding']) {
        request.resume();response.writeHead(403).end();return;
      }
      const now=Date.now();for(const [key,expires] of seen)if(expires<=now)seen.delete(key);
      if(seen.has(nonce)||seen.size>=4096){request.resume();response.writeHead(403).end();return;}seen.set(nonce,now+60_000);request.resume();
      if(!options.adopt){response.writeHead(503).end();return;}
      void options.adopt(Number(version)).then(result=>{
        if(result.enabled!==true||!snapshotPattern.test(result.connectionId)||typeof result.alreadyEnabled!=='boolean')throw failed();
        const payload=JSON.stringify(result);response.setHeader('content-type','application/json');
        response.setHeader('x-ai-auth',providerSignature(options.secret,'response',PROVIDER_ADOPT_PATH,nonce,version,'',payload));response.writeHead(200).end(payload);
      }).catch(()=>response.writeHead(503).end());return;
    }
    if(request.url===PROVIDER_TEST_PATH || request.url===PROVIDER_VERIFY_PATH || request.url===PROVIDER_PROBE_PATH) {
      const path=request.url, nonce=request.headers['x-ai-nonce'], connection=request.headers['x-ai-connection'], snapshot=request.headers['x-ai-snapshot'];
      const verifying=path===PROVIDER_VERIFY_PATH, probing=path===PROVIDER_PROBE_PATH;
      const needsSnapshot=verifying||probing;
      const modelHeader=request.headers[MODEL_HEADER], model=probing ? readModelHeader(modelHeader) : undefined;
      if(request.method!=='POST'||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||typeof connection!=='string'||!snapshotPattern.test(connection)||
        (needsSnapshot ? typeof snapshot!=='string'||!snapshotPattern.test(snapshot) : snapshot!==undefined)||
        (probing ? !model : modelHeader!==undefined)||
        !matches(request.headers['x-ai-auth'],providerSignature(options.secret,'request',path,nonce,connection,needsSnapshot ? snapshot as string : '',probing ? modelHeader as string : ''))||
        (request.headers['content-length']!==undefined && request.headers['content-length']!=='0')||request.headers['transfer-encoding']) {
        request.resume();response.writeHead(403).end();return;
      }
      const now=Date.now();for(const [key,expires] of seen)if(expires<=now)seen.delete(key);
      if(seen.has(nonce)||seen.size>=4096){request.resume();response.writeHead(403).end();return;}
      seen.set(nonce,now+60_000);
      request.resume();
      const respond = (payload:string) => {
        response.setHeader('content-type','application/json');
        response.setHeader('x-ai-auth',providerSignature(options.secret,'response',path,nonce,connection,needsSnapshot ? snapshot as string : '',payload));
        response.writeHead(200).end(payload);
      };
      if(probing) {
        if(!options.candidateProbe) { response.writeHead(503).end(); return; }
        void Promise.resolve().then(()=>options.candidateProbe!(connection,snapshot as string,model!))
          .then(result=>respond(JSON.stringify(parseProviderChatProbe(result)))).catch(()=>response.writeHead(503).end());
        return;
      }
      if(verifying ? !options.candidateVerify : !options.candidateTest){response.writeHead(503).end();return;}
      const includeModelDetails=!verifying && matches(request.headers[MODEL_DETAILS_HEADER],
        providerSignature(options.secret,'request',path,nonce,connection,'',MODEL_DETAILS_HEADER));
      void Promise.resolve().then(():Promise<ProviderCatalogTestResult>=>verifying ? options.candidateVerify!(connection,snapshot as string) : options.candidateTest!(connection,includeModelDetails)).then(result=>{
        if(result.connectionId!==connection || !snapshotPattern.test(result.snapshotId) || (verifying && result.snapshotId!==snapshot))throw failed();
        const identity={connectionId:result.connectionId,snapshotId:result.snapshotId};
        const modelDetails=includeModelDetails ? sanitizeProviderModelDetails(result.modelDetails) : [];
        let payload=JSON.stringify(modelDetails.length ? {...identity,modelDetails} : identity);
        if(Buffer.byteLength(payload)>MAX_DETAIL_RESPONSE_BYTES)payload=JSON.stringify(identity);
        respond(payload);
      }).catch(()=>response.writeHead(503).end());
      return;
    }
    const nonce=request.headers['x-ai-nonce'], snapshot=request.headers['x-ai-snapshot'];
    const verifying=request.url===VERIFY_PATH;
    if(request.method!=='POST'||(request.url!==PATH && !verifying)||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||
      (verifying ? typeof snapshot!=='string'||!snapshotPattern.test(snapshot) : snapshot!==undefined)||
      !matches(request.headers['x-ai-auth'],signature(options.secret,'request',nonce,verifying ? snapshot as string : ''))||
      (request.headers['content-length']!==undefined && request.headers['content-length']!=='0')||request.headers['transfer-encoding']) {
      request.resume();response.writeHead(403).end();return;
    }
    request.resume();
    if(verifying && !options.verify){response.writeHead(503).end();return;}
    void Promise.resolve().then(()=>verifying ? options.verify!(snapshot as string) : options.refresh()).then(result=>{
      const payload=JSON.stringify(result);
      response.setHeader('content-type','application/json');
      response.setHeader('x-ai-auth',signature(options.secret,'response',nonce,payload));
      response.writeHead(200).end(payload);
    },()=>response.writeHead(503).end());
  });
}

export function createInternalLegacyPreview(options:{origin:string;secret:string;fetch?:typeof fetch}):()=>Promise<LegacyGatewayPreview> {
  validateSecret(options.secret);
  let origin:URL;try{origin=new URL(options.origin);}catch{throw failed();}
  if(origin.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(origin.hostname)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||!origin.port)throw failed();
  return async()=>{
    // Storage/schema fencing runs before and after the bounded provider probe.
    const nonce=randomBytes(16).toString('hex'),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30_000);
    try {
      const response=await (options.fetch??fetch)(new URL(LEGACY_PREVIEW_PATH,origin).href,{method:'POST',redirect:'manual',signal:controller.signal,
        headers:{'x-ai-nonce':nonce,'x-ai-auth':providerSignature(options.secret,'request',LEGACY_PREVIEW_PATH,nonce,'','')}});
      if(!response.ok||!response.body)throw failed();
      const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
      try {while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>1024*1024)throw failed();chunks.push(part.value);}}
      finally {await reader.cancel().catch(()=>undefined);reader.releaseLock();}
      const payload=Buffer.concat(chunks.map(value=>Buffer.from(value))).toString('utf8');
      if(!matches(response.headers.get('x-ai-auth'),providerSignature(options.secret,'response',LEGACY_PREVIEW_PATH,nonce,'','',payload)))throw failed();
      return parseLegacyGatewayPreview(JSON.parse(payload));
    } catch {throw failed();} finally {clearTimeout(timer);controller.abort();}
  };
}

/** Mutual request/response authentication also detects a different local listener. */
function createInternalModelRequest(options:{origin:string;secret:string;fetch?:typeof fetch}):(snapshotId?:string)=>Promise<RefreshResult> {
  validateSecret(options.secret);
  let origin:URL;try{origin=new URL(options.origin);}catch{throw failed();}
  if(origin.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(origin.hostname)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||!origin.port)throw failed();
  const fetchImpl=options.fetch??fetch;
  return async(snapshotId?:string)=>{
    if(snapshotId!==undefined && !snapshotPattern.test(snapshotId))throw failed();
    const url=new URL(snapshotId===undefined ? PATH : VERIFY_PATH,origin).href;
    const nonce=randomBytes(16).toString('hex'), controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10_000);
    try {
      const response=await fetchImpl(url,{method:'POST',redirect:'manual',signal:controller.signal,headers:{'x-ai-nonce':nonce,'x-ai-auth':signature(options.secret,'request',nonce,snapshotId??''),...(snapshotId ? {'x-ai-snapshot':snapshotId} : {})}});
      if(!response.ok||!response.body)throw failed();
      const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
      try {while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096)throw failed();chunks.push(part.value);}}
      finally {await reader.cancel().catch(()=>undefined);reader.releaseLock();}
      const payload=Buffer.concat(chunks.map(value=>Buffer.from(value))).toString('utf8');
      if(!matches(response.headers.get('x-ai-auth'),signature(options.secret,'response',nonce,payload)))throw failed();
      const value:unknown=JSON.parse(payload);
      if(!value||typeof value!=='object'||Array.isArray(value))throw failed();
      const record=value as Record<string,unknown>;
      if(Object.keys(record).some(key=>!['configured','snapshotId'].includes(key))||typeof record.configured!=='boolean'||
        (record.configured && (typeof record.snapshotId!=='string'||!record.snapshotId||record.snapshotId.length>80))||
        (!record.configured && record.snapshotId!==undefined) || (snapshotId!==undefined && record.configured && record.snapshotId!==snapshotId))throw failed();
      return record.configured ? {configured:true,snapshotId:record.snapshotId as string} : {configured:false};
    } catch {throw failed();} finally {clearTimeout(timer);controller.abort();}
  };
}
export function createInternalModelRefresh(options:{origin:string;secret:string;fetch?:typeof fetch}):()=>Promise<RefreshResult> {
  const request=createInternalModelRequest(options);return ()=>request();
}
export function createInternalModelVerify(options:{origin:string;secret:string;fetch?:typeof fetch}):(snapshotId:string)=>Promise<RefreshResult> {
  const request=createInternalModelRequest(options);return snapshotId=>request(snapshotId);
}

type InternalProviderOptions = {origin:string;secret:string;fetch?:typeof fetch};

function createInternalProviderTransport(options:InternalProviderOptions) {
  validateSecret(options.secret);
  let origin:URL;try{origin=new URL(options.origin);}catch{throw failed();}
  if(origin.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(origin.hostname)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||!origin.port)throw failed();
  const fetchImpl=options.fetch??fetch;
  return async(path:string,connectionId:string,snapshotId?:string,modelHeader?:string):Promise<unknown>=>{
    if(!snapshotPattern.test(connectionId)||(snapshotId!==undefined&&!snapshotPattern.test(snapshotId)))throw failed();
    const nonce=randomBytes(16).toString('hex'), controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),modelHeader ? 20_000 : 10_000);
    try {
      const response=await fetchImpl(new URL(path,origin).href,{method:'POST',redirect:'manual',signal:controller.signal,
        headers:{'x-ai-nonce':nonce,'x-ai-connection':connectionId,'x-ai-auth':providerSignature(options.secret,'request',path,nonce,connectionId,snapshotId??'',modelHeader??''),
          ...(modelHeader ? {[MODEL_HEADER]:modelHeader} : {}),
          ...(snapshotId ? {'x-ai-snapshot':snapshotId} : {
            [MODEL_DETAILS_HEADER]:providerSignature(options.secret,'request',path,nonce,connectionId,'',MODEL_DETAILS_HEADER),
          })}});
      if(!response.ok||!response.body)throw failed();
      const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
      const limit=snapshotId ? 4096 : MAX_DETAIL_RESPONSE_BYTES;
      try {while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>limit)throw failed();chunks.push(part.value);}}
      finally {await reader.cancel().catch(()=>undefined);reader.releaseLock();}
      const payload=Buffer.concat(chunks.map(value=>Buffer.from(value))).toString('utf8');
      if(!matches(response.headers.get('x-ai-auth'),providerSignature(options.secret,'response',path,nonce,connectionId,snapshotId??'',payload)))throw failed();
      return JSON.parse(payload) as unknown;
    } catch {throw failed();} finally {clearTimeout(timer);controller.abort();}
  };
}

function createInternalProviderRequest(options:InternalProviderOptions) {
  const transport=createInternalProviderTransport(options);
  return async(connectionId:string,snapshotId?:string):Promise<ProviderCatalogTestResult>=>{
    const value=await transport(snapshotId===undefined ? PROVIDER_TEST_PATH : PROVIDER_VERIFY_PATH,connectionId,snapshotId);
    if(!value||typeof value!=='object'||Array.isArray(value))throw failed();
    const result=value as Record<string,unknown>;
    const fields=snapshotId ? ['connectionId','snapshotId'] : ['connectionId','snapshotId','modelDetails'];
    if(Object.keys(result).some(key=>!fields.includes(key))||result.connectionId!==connectionId||
      typeof result.snapshotId!=='string'||!snapshotPattern.test(result.snapshotId)||(snapshotId!==undefined&&result.snapshotId!==snapshotId))throw failed();
    const modelDetails=sanitizeProviderModelDetails(result.modelDetails);
    return {connectionId,snapshotId:result.snapshotId,...(modelDetails.length ? {modelDetails} : {})};
  };
}

export function createInternalProviderTest(options:InternalProviderOptions):(connectionId:string)=>Promise<ProviderCatalogTestResult> {
  const request=createInternalProviderRequest(options);return connectionId=>request(connectionId);
}
export function createInternalProviderVerify(options:InternalProviderOptions):(connectionId:string,snapshotId:string)=>Promise<ProviderResult> {
  const request=createInternalProviderRequest(options);return (connectionId,snapshotId)=>request(connectionId,snapshotId);
}
export function createInternalProviderChatProbe(options:InternalProviderOptions):ProviderModelTest {
  const transport=createInternalProviderTransport(options);
  return async (connectionId,snapshotId,model)=>{
    if(!validServerModel(model))throw failed();
    return parseProviderChatProbe(await transport(PROVIDER_PROBE_PATH,connectionId,snapshotId,Buffer.from(model).toString('base64url')));
  };
}
export function createInternalProviderAdopt(options:{origin:string;secret:string;fetch?:typeof fetch}):(expectedPolicyVersion:number)=>Promise<{enabled:true;connectionId:string;alreadyEnabled:boolean}> {
  validateSecret(options.secret);let origin:URL;try{origin=new URL(options.origin);}catch{throw failed();}
  if(origin.protocol!=='http:'||!['127.0.0.1','[::1]'].includes(origin.hostname)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||!origin.port)throw failed();
  return async expectedPolicyVersion=>{
    if(!Number.isSafeInteger(expectedPolicyVersion)||expectedPolicyVersion<0)throw failed();
    const version=String(expectedPolicyVersion),nonce=randomBytes(16).toString('hex'),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10_000);
    try {
      const response=await (options.fetch??fetch)(new URL(PROVIDER_ADOPT_PATH,origin).href,{method:'POST',redirect:'manual',signal:controller.signal,
        headers:{'x-ai-nonce':nonce,'x-ai-policy-version':version,'x-ai-auth':providerSignature(options.secret,'request',PROVIDER_ADOPT_PATH,nonce,version,'')}});
      if(!response.ok||!response.body)throw failed();const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
      try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>4096)throw failed();chunks.push(part.value);}}
      finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
      const payload=Buffer.concat(chunks.map(value=>Buffer.from(value))).toString('utf8');
      if(!matches(response.headers.get('x-ai-auth'),providerSignature(options.secret,'response',PROVIDER_ADOPT_PATH,nonce,version,'',payload)))throw failed();
      const result:unknown=JSON.parse(payload);if(!result||typeof result!=='object'||Array.isArray(result))throw failed();const row=result as Record<string,unknown>;
      if(Object.keys(row).some(key=>!['enabled','connectionId','alreadyEnabled'].includes(key))||row.enabled!==true||typeof row.connectionId!=='string'||!snapshotPattern.test(row.connectionId)||typeof row.alreadyEnabled!=='boolean')throw failed();
      return {enabled:true,connectionId:row.connectionId,alreadyEnabled:row.alreadyEnabled};
    }catch{throw failed();}finally{clearTimeout(timer);controller.abort();}
  };
}
