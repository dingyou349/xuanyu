import type { AiLease } from './usageLedger.js';

/**
 * This adapter is internal to the AI service. dispatchPrepared must complete a
 * single transaction which revalidates the saved call, route and connection,
 * marks the call dispatched, and returns a private one-shot sender bound to
 * that exact decision. It must not start network I/O inside the transaction.
 * Nothing here is wired to a public route or constitutes an egress fence.
 */
export type PreparedAnalysisDispatch =
  | { readonly maySend: false }
  | { readonly maySend: true; readonly send: (signal: AbortSignal) => Promise<unknown> };

export interface AnalysisExecutionAdapter {
  claimAnalysis(callId:string,jobId:string,owner:string,leaseMs:number):Promise<AiLease>;
  renew(callId:string,owner:string,generation:number,leaseMs:number):Promise<AiLease>;
  dispatchPrepared(callId:string,jobId:string,owner:string,generation:number):Promise<PreparedAnalysisDispatch>;
  markOutputStarted(callId:string,owner:string,generation:number):Promise<unknown>;
  settleAnalysis(callId:string,jobId:string,owner:string,generation:number,output:string):Promise<unknown>;
  failAnalysis(callId:string,jobId:string,owner:string,generation:number,errorCode:'AI_INTERRUPTED'):Promise<unknown>;
  markAnalysisUnknown(callId:string,jobId:string,owner:string,generation:number):Promise<unknown>;
}

export interface AnalysisExecutionInput { readonly callId:string; readonly jobId:string; readonly owner:string }
export type AnalysisExecutionResult = { readonly status:'SETTLED'|'NO_SEND_AUTHORITY'|'STOPPED_BEFORE_SEND'|'NOT_STARTED'|'UNCONFIRMED' };

const safeId=(value:unknown):value is string=>typeof value==='string' && value.length>0 && value.length<=255 &&
  value.trim()===value && !/[\x00-\x1f\x7f]/.test(value);
const sameLease=(lease:AiLease,input:AnalysisExecutionInput,generation?:number)=>lease && lease.callId===input.callId &&
  lease.owner===input.owner && Number.isSafeInteger(lease.generation) && lease.generation>0 &&
  (generation===undefined || lease.generation===generation) && typeof lease.expiresAt==='string' && lease.expiresAt.length>0;

/** Abort waiting even if a faulty transport ignores its signal. A late response
 * is never delivered or settled; the ambiguous reservation stays recoverable. */
function abortable<T>(promise:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise<T>((resolve,reject)=>{
    const onAbort=()=>{ cleanup(); reject(new Error('execution interrupted')); };
    const cleanup=()=>signal.removeEventListener('abort',onAbort);
    signal.addEventListener('abort',onAbort,{once:true});
    promise.then(value=>{cleanup();resolve(value);},error=>{cleanup();reject(error);});
    if(signal.aborted)onAbort();
  });
}

/**
 * A single execution attempt. All durable transitions are delegated to the
 * ledger and the task is never independently updated here. In particular a
 * failed send, lost acknowledgement or stale executor is UNCONFIRMED: it is
 * not permission to release a reservation or send again. Recovery is owned by
 * the durable queue; an operator may only release UNKNOWN with proven egress
 * isolation and no output. Backend adapters must bound their own DB waits.
 */
export function createAnalysisExecution(adapter:AnalysisExecutionAdapter,options:{leaseMs?:number;heartbeatMs?:number}={}) {
  const leaseMs=options.leaseMs??90_000,heartbeatMs=options.heartbeatMs??20_000;
  if(!Number.isSafeInteger(leaseMs)||leaseMs<3000||leaseMs>300_000||
      !Number.isSafeInteger(heartbeatMs)||heartbeatMs<1000||heartbeatMs>=leaseMs/2)throw new Error('Invalid analysis execution timing');
  const active=new Set<string>();
  return { async run(input:AnalysisExecutionInput,signal?:AbortSignal):Promise<AnalysisExecutionResult> {
    if(!input||!safeId(input.callId)||!safeId(input.jobId)||!safeId(input.owner) ||
        !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(input.owner))return {status:'UNCONFIRMED'};
    if(signal?.aborted)return {status:'NOT_STARTED'};
    if(active.has(input.callId))return {status:'NO_SEND_AUTHORITY'};
    active.add(input.callId);
    const controller=new AbortController();
    const forwardAbort=()=>controller.abort();
    signal?.addEventListener('abort',forwardAbort,{once:true});
    if(signal?.aborted)forwardAbort();
    let lease:AiLease|undefined, timer:ReturnType<typeof setInterval>|undefined;
    let renewal:Promise<void>|undefined, stopped=false, lost=false;
    let dispatchStarted=false, authorized=false, sendStarted=false;
    const stopHeartbeat=async()=>{
      stopped=true;
      if(timer)clearInterval(timer);
      if(renewal)await renewal;
    };
    const uncertain=async()=>{
      if(lease)try {await adapter.markAnalysisUnknown(input.callId,input.jobId,input.owner,lease.generation);} catch { /* recovery remains authoritative */ }
      return {status:'UNCONFIRMED'} as const;
    };
    const failBeforeSend=async()=>{
      if(!lease)return {status:'UNCONFIRMED'} as const;
      try {
        await adapter.failAnalysis(input.callId,input.jobId,input.owner,lease.generation,'AI_INTERRUPTED');
        return {status:'STOPPED_BEFORE_SEND'} as const;
      } catch { return {status:'UNCONFIRMED'} as const; }
    };
    try {
      try {lease=await adapter.claimAnalysis(input.callId,input.jobId,input.owner,leaseMs);} catch {return {status:'UNCONFIRMED'};}
      if(!sameLease(lease,input))return {status:'UNCONFIRMED'};
      const generation=lease.generation;
      timer=setInterval(()=>{
        if(stopped||renewal)return;
        const current=Promise.resolve().then(()=>adapter.renew(input.callId,input.owner,generation,leaseMs)).then(next=>{
          if(!sameLease(next,input,generation))throw new Error('lease mismatch');
        }).catch(()=>{lost=true;controller.abort();});
        renewal=current;
        void current.then(()=>{if(renewal===current)renewal=undefined;});
      },heartbeatMs);
      if(controller.signal.aborted)return await failBeforeSend();
      const prepared=await abortable(Promise.resolve().then(()=>{
        if(controller.signal.aborted || lost)throw new Error('execution interrupted');
        dispatchStarted=true;
        return adapter.dispatchPrepared(input.callId,input.jobId,input.owner,generation);
      }),controller.signal);
      if(!prepared || typeof prepared.maySend!=='boolean')return await uncertain();
      if(!prepared.maySend)return {status:'NO_SEND_AUTHORITY'};
      authorized=true;
      if(typeof prepared.send!=='function')return await uncertain();
      if(controller.signal.aborted || lost)return await failBeforeSend();
      const response=await abortable(Promise.resolve().then(()=>{
        if(controller.signal.aborted || lost)throw new Error('execution interrupted');
        sendStarted=true;
        return prepared.send(controller.signal);
      }),controller.signal);
      if(controller.signal.aborted || lost)throw new Error('execution interrupted');
      if(!response || typeof response!=='object' || Array.isArray(response))throw new Error('invalid output');
      const output=(response as Record<string,unknown>).output;
      if(typeof output!=='string'||!output.trim()||output.length>32_000||output.includes('\0'))throw new Error('invalid output');
      // Record the durable marker before any job result becomes visible.
      await adapter.markOutputStarted(input.callId,input.owner,generation);
      if(controller.signal.aborted || lost)throw new Error('execution interrupted');
      await adapter.settleAnalysis(input.callId,input.jobId,input.owner,generation,output);
      return {status:'SETTLED'};
    } catch {
      // After a dispatch attempt the commit acknowledgement may itself have
      // been lost. Only this executor can prove it never called the sender.
      if(!dispatchStarted || (authorized && !sendStarted))return await failBeforeSend();
      return await uncertain();
    } finally {
      await stopHeartbeat();
      signal?.removeEventListener('abort',forwardAbort);
      active.delete(input.callId);
    }
  } };
}
