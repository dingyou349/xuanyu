import { ApiError, PublicTransportError } from '../api';
import { validatePcOperation, validatePcOperationResult } from '../../../pc-contract/validate';
import type { PcOperationRequest, PcOperationResult } from '../../../pc-contract/types';
import type { PcFailure } from '../../../pc-contract/messages';

const clone = <T>(value:T):T => JSON.parse(JSON.stringify(value));
const sorted = (value:unknown):string => value && typeof value === 'object'
  ? Array.isArray(value) ? '[' + value.map(sorted).join(',') + ']'
    : '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + sorted((value as Record<string, unknown>)[key])).join(',') + '}'
  : JSON.stringify(value);
const cancelled = () => Object.assign(Error('此次计算已取消'), {name:'AbortError', failure:'cancelled' as PcFailure});
const timeout = () => Object.assign(Error('请求超时，请检查网络后重试'), {failure:'timeout' as PcFailure});

/** Finite, owned equivalent of the former parent-side operation boundary. */
export function createDirectPcOperations(operation:(request:PcOperationRequest, signal?:AbortSignal)=>Promise<PcOperationResult>) {
  let disposed = false;
  const active = new Set<{cancel():void}>();
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const pending of [...active]) pending.cancel();
  }
  async function execute(input:PcOperationRequest, signal?:AbortSignal):Promise<PcOperationResult> {
    validatePcOperation(input);
    if (disposed || signal?.aborted) throw cancelled();
    if (active.size >= 8) throw Object.assign(Error('同时计算过多，请稍后重试'), {failure:'unexpected' as PcFailure});
    const request = clone(input), controller = new AbortController();
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error?:Error, result?:PcOperationResult) => {
        if (settled) return false;
        settled = true; clearTimeout(timer); signal?.removeEventListener('abort', onAbort); active.delete(pending);
        if (error) reject(error); else resolve(clone(result!));
        return true;
      };
      const onAbort = () => { if (finish(cancelled())) controller.abort(); };
      const pending = {cancel:onAbort};
      const timer = setTimeout(() => { if (finish(timeout())) controller.abort(); }, 45000);
      active.add(pending); signal?.addEventListener('abort', onAbort, {once:true});
      let work:Promise<PcOperationResult>;
      try { work = operation(clone(request), controller.signal); } catch (error) { work = Promise.reject(error); }
      Promise.resolve(work).then(value => {
        if (settled) return;
        validatePcOperationResult(value);
        if (value.operation !== request.operation || sorted(value.input) !== sorted(request.params))
          throw Error('PC 服务返回了不匹配的计算输入，请重试');
        finish(undefined, value);
      }).catch(error => {
        if (settled) return;
        const failure:PcFailure = error instanceof PublicTransportError ? error.failure : error instanceof ApiError ? 'upstream' : 'unexpected';
        const message = error instanceof Error && Array.from(error.message).length <= 2000 ? error.message : 'PC 计算失败，请重试';
        finish(Object.assign(Error(message), {failure}));
      });
    });
  }
  return Object.freeze({execute, dispose});
}
