import { invokeUniversalBackendRpc } from "./tauriBridge";

interface NativeTableEnvelope {
  ResultCode?: number | string | null;
  message?: string;
  Result?: unknown;
  result?: unknown;
}

/** Share validated data, never allow a superseded native response to replace it. */
export function createNativeTableCache<Request, Result>(
  endpoint: string,
  keyOf: (request: Request) => string,
  validate: (value: unknown, request: Request) => Result,
) {
  const cache = new Map<string, { request: Request; result: Result }>();
  const inflight = new Map<string, Promise<{ request: Request; result: Result }>>();
  function load(request: Request, force = false): Promise<{ request: Request; result: Result }> {
    const key = keyOf(request);
    if (!force) {
      const ready = cache.get(key);
      if (ready) return Promise.resolve(ready);
      const running = inflight.get(key);
      if (running) return running;
    } else {
      cache.delete(key);
    }
    const task = Promise.resolve()
      .then(() => invokeUniversalBackendRpc<NativeTableEnvelope | null>(endpoint, request))
      .then((response) => {
        if (response?.ResultCode != null && Number(response.ResultCode) !== 0) {
          throw Error(response?.message || "本机计算失败");
        }
        const result = validate(response?.Result ?? response?.result ?? response, request);
        const entry = { request, result };
        if (inflight.get(key) === task) {
          cache.delete(key);
          cache.set(key, entry);
          while (cache.size > 16) cache.delete(cache.keys().next().value!);
        }
        return entry;
      })
      .finally(() => {
        if (inflight.get(key) === task) inflight.delete(key);
      });
    inflight.set(key, task);
    return task;
  }
  return {
    load,
    clear: () => {
      cache.clear();
      inflight.clear();
    },
    get: (request: Request) => cache.get(keyOf(request)),
  };
}
