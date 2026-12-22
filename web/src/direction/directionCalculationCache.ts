/** Session-only reuse for derived direction charts. Natal calculations never use this cache. */
import { appQueryClient, queryKeys } from '../platform/queryClient';
import { techniqueProviderFingerprint } from '../techniques/settings';
// One pass through the 33 techniques can include several follow-up chart requests.
const MAX_ENTRIES = 48;
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_PER_CHANNEL = 2;

type Cached = {channel: string; value: unknown; bytes: number};
type Flight = {promise: Promise<unknown>};
const results = new Map<string, Cached>();
const flights = new Map<string, Flight>();
let source: string | null = null;
let generation = 0;
let resultBytes = 0;

function invalidate(): void {
  generation++;
  results.clear();
  flights.clear();
  resultBytes = 0;
  appQueryClient.removeQueries({ queryKey: queryKeys.direction.all });
}

export function setDirectionCalculationCacheSource(calculationId: string | null): void {
  const next = typeof calculationId === 'string' && calculationId.length > 0 ? calculationId : null;
  if (next === source) return;
  source = next;
  invalidate();
}

export function clearDirectionCalculationCacheSource(): void {
  source = null;
  invalidate();
}

// Encode ordinary request values without losing fields such as undefined or -0.
// Values that cannot be represented precisely simply bypass reuse.
function encode(value: unknown, ancestors: Set<object>): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'undefined': return 'undefined';
    case 'boolean': return value ? 'true' : 'false';
    case 'string': return `s${JSON.stringify(value)}`;
    case 'number': return `n${Object.is(value, -0) ? '-0' : String(value)}`;
    case 'object': break;
    default: throw new Error('Unsupported calculation value');
  }
  const object = value as object;
  if (ancestors.has(object) || Object.getOwnPropertySymbols(object).length) throw new Error('Unsupported calculation value');
  const proto = Object.getPrototypeOf(object);
  if (!Array.isArray(object) && proto !== Object.prototype && proto !== null) throw new Error('Unsupported calculation value');
  ancestors.add(object);
  try {
    if (Array.isArray(object)) {
      const keys = Object.keys(object);
      if (keys.some(key => !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= object.length || String(Number(key)) !== key)) {
        throw new Error('Unsupported calculation array');
      }
      const items: string[] = [];
      for (let index = 0; index < object.length; index++) {
        const property = Object.getOwnPropertyDescriptor(object, String(index));
        if (!property) items.push('hole');
        else if ('value' in property) items.push(encode(property.value, ancestors));
        else throw new Error('Unsupported calculation property');
      }
      return `a[${items.join(',')}]`;
    }
    const parts = Object.keys(object).sort().map(key => {
      const property = Object.getOwnPropertyDescriptor(object, key);
      if (!property || !('value' in property)) throw new Error('Unsupported calculation property');
      return `${JSON.stringify(key)}:${encode(property.value, ancestors)}`;
    });
    return `o{${parts.join(',')}}`;
  } finally {
    ancestors.delete(object);
  }
}

function serialize(value: unknown): string | null {
  try { return encode(value, new Set()); } catch { return null; }
}

function clonePlain(value: unknown, copies: Map<object, unknown>): unknown {
  if (value === null || typeof value === 'undefined' || typeof value === 'boolean' ||
      typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value !== 'object') throw new Error('Unsupported calculation value');
  const object = value as object;
  if (copies.has(object)) return copies.get(object);
  const proto = Object.getPrototypeOf(object);
  if (!Array.isArray(object) && proto !== Object.prototype && proto !== null) throw new Error('Unsupported calculation value');
  const copy: object = Array.isArray(object) ? new Array(object.length) : Object.create(proto);
  copies.set(object, copy);
  for (const key of Reflect.ownKeys(object)) {
    if (Array.isArray(object) && key === 'length') continue;
    const property = Object.getOwnPropertyDescriptor(object, key);
    if (!property || !('value' in property)) throw new Error('Unsupported calculation property');
    Object.defineProperty(copy, key, {...property, value: clonePlain(property.value, copies)});
  }
  return copy;
}

function clone<T>(value: T): {ok: true; value: T} | {ok: false} {
  try {
    if (typeof globalThis.structuredClone === 'function') return {ok: true, value: globalThis.structuredClone(value)};
    return {ok: true, value: clonePlain(value, new Map()) as T};
  } catch {
    return {ok: false};
  }
}

function copyForCaller<T>(value: T): T {
  const copied = clone(value);
  return copied.ok ? copied.value : value;
}

function callDirectly<T>(compute: () => Promise<T>): Promise<T> {
  try { return Promise.resolve(compute()); } catch (error) { return Promise.reject(error); }
}

function removeResult(key: string): void {
  const previous = results.get(key);
  if (!previous) return;
  resultBytes -= previous.bytes;
  results.delete(key);
}

function saveResult(key: string, channel: string, value: unknown, ownsFlight: () => boolean): void {
  const copied = clone(value);
  if (!copied.ok) return;
  const serialized = serialize(copied.value);
  if (serialized === null) return;
  // UTF-16 accounting is a conservative approximation of retained string data.
  const bytes = (key.length + serialized.length) * 2;
  if (bytes > MAX_BYTES || !ownsFlight()) return;
  removeResult(key);
  const channelKeys = [...results].filter(([, entry]) => entry.channel === channel).map(([entryKey]) => entryKey);
  while (channelKeys.length >= MAX_PER_CHANNEL) removeResult(channelKeys.shift()!);
  while (results.size >= MAX_ENTRIES || resultBytes + bytes > MAX_BYTES) {
    const oldest = results.keys().next().value;
    if (oldest === undefined) break;
    removeResult(oldest);
  }
  results.set(key, {channel, value: copied.value, bytes});
  resultBytes += bytes;
}

export function loadDirectionCalculation<T>(
  sourceId: string | null | undefined,
  channel: string,
  request: unknown,
  compute: () => Promise<T>,
  options?: {bypass?: boolean; cacheable?: (value: T) => boolean},
): Promise<T> {
  if (typeof sourceId !== 'string' || !sourceId || sourceId !== source) {
    return callDirectly(compute);
  }
  const scope = generation;
  const requestKey = serialize(request);
  if (requestKey === null || source !== sourceId || generation !== scope) {
    return callDirectly(compute);
  }
  const key = `${techniqueProviderFingerprint()}:${JSON.stringify(channel)}:${requestKey}`;
  if (!options?.bypass) {
    const cached = results.get(key);
    if (cached && source === sourceId && generation === scope) {
      const copied = clone(cached.value as T);
      if (copied.ok && source === sourceId && generation === scope && results.get(key) === cached) {
        results.delete(key);
        results.set(key, cached);
        return Promise.resolve(copied.value);
      }
      if (results.get(key) === cached) removeResult(key);
      if (source !== sourceId || generation !== scope) return callDirectly(compute);
    }
    const running = flights.get(key);
    if (running && source === sourceId && generation === scope) {
      return (running.promise as Promise<T>).then(copyForCaller);
    }
  } else {
    removeResult(key);
    flights.delete(key);
  }

  const { promise: shared, resolve: resolveShared, reject: rejectShared } = Promise.withResolvers<T>();
  const flight: Flight = {promise: shared};
  flights.set(key, flight);
  const ownsFlight = () => source === sourceId && generation === scope && flights.get(key) === flight;
  const fail = (error: unknown) => {
    if (ownsFlight()) flights.delete(key);
    rejectShared(error);
  };
  try {
    Promise.resolve(compute()).then(value => {
      if (ownsFlight()) {
        try {
          if ((!options?.cacheable || options.cacheable(value)) && serialize(request) === requestKey) {
            saveResult(key, channel, value, ownsFlight);
          }
        } catch {
          // A validation or serialization failure must not change the native result.
        }
        if (ownsFlight()) flights.delete(key);
      }
      resolveShared(value);
    }, fail);
  } catch (error) {
    fail(error);
  }
  return shared.then(copyForCaller);
}
