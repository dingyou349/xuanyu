import { ensureScriptConverter, scriptQueryVariants } from '../locale/scriptMode';
import { resolveAssetUrl } from '../utils/assetPath';
import { encodedToolContentLength, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';
import type { CelebrityToolCall } from './celebritySchema';

const isCelebrity = (call: ReadOnlyToolCall): call is CelebrityToolCall =>
  call.name === 'search_celebrities' || call.name === 'list_celebrity_categories' || call.name === 'get_celebrity';
const stopped = () => { const error = Error('名人资料查询已停止。'); error.name = 'AbortError'; return error; };

export interface CelebrityReader {
  read(calls: ReadOnlyToolCall[], signal?: AbortSignal): Promise<ReadOnlyToolData[]>;
  close(): void;
}

/** A dialog owns one lazy worker and releases its database on close or cancellation. */
export function createCelebrityReader(): CelebrityReader {
  let worker: Worker | null = null;
  let cancel: (() => void) | null = null;
  let closed = false, sequence = 0;
  const closeWorker = () => { worker?.terminate(); worker = null; };
  return {
    close() { closed = true; if (cancel) cancel(); closeWorker(); },
    async read(calls, signal) {
      const wanted = calls.filter(isCelebrity);
      if (!wanted.length) return [];
      if (closed || signal?.aborted) throw stopped();
      const needsVariants = wanted.some(call => call.name !== 'get_celebrity' && (!!call.args.query ||
        (call.name === 'search_celebrities' && !!call.args.category)));
      if (needsVariants) await ensureScriptConverter();
      if (closed || signal?.aborted) throw stopped();
      if (cancel) throw Error('名人资料查询仍在运行。');
      const variants = (value?: string) => value ? [...new Set([value, ...scriptQueryVariants(value, { anyScript: true })])] : [];
      const messages = wanted.map(call => ({
        name: call.name, args: call.args,
        variants: variants(call.name === 'get_celebrity' ? undefined : call.args.query),
        ...(call.name === 'search_celebrities' && call.args.category ? { categoryVariants: variants(call.args.category) } : {}),
      }));
      if (!worker) worker = new Worker(resolveAssetUrl('astrodata/ai-celebrity-worker.js'));
      const current = worker, id = ++sequence;
      return new Promise<ReadOnlyToolData[]>((resolve, reject) => {
        let settled = false;
        const finish = (error?: Error, result?: ReadOnlyToolData[]) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', stop);
          current.onmessage = null; current.onerror = null; current.onmessageerror = null;
          cancel = null;
          if (error) reject(error); else resolve(result || []);
        };
        const stop = () => { closeWorker(); finish(stopped()); };
        cancel = stop;
        signal?.addEventListener('abort', stop, { once: true });
        current.onerror = () => { closeWorker(); finish(Error('名人库工作线程无法运行。')); };
        current.onmessageerror = () => { closeWorker(); finish(Error('名人库返回的数据无效。')); };
        current.onmessage = event => {
          if (!event.data || event.data.id !== id) return;
          if (typeof event.data.error === 'string') { finish(Error('名人库查询失败：' + event.data.error.slice(0, 200))); return; }
          const result: unknown = event.data.results;
          if (!Array.isArray(result) || result.length !== wanted.length || result.some((item, i) =>
            !item || item.tool !== wanted[i].name || typeof item.label !== 'string' || typeof item.content !== 'string' ||
            encodedToolContentLength(item.content) > 8000)) {
            closeWorker(); finish(Error('名人库返回的数据无效。')); return;
          }
          finish(undefined, result);
        };
        if (signal?.aborted || closed) { stop(); return; }
        try { current.postMessage({ id, calls: messages }); }
        catch { closeWorker(); finish(Error('名人库查询无法启动。')); }
      });
    },
  };
}
