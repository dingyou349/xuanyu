// @ts-nocheck —— vendored 自仓库根 pc-contract/（其 tsconfig 未开 noUncheckedIndexedAccess）；
// 行为等价性由 backend/cloud-node/test/pc-api.test.ts 与 charts 的 pc-v1 用例覆盖。
import type { EncodedPcValue, PcDateAdapter, PcDateSnapshot } from './types.js';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 32;
const MAX_NODES = 100000;
const DATE_KEYS = ['zone', 'ad', 'year', 'month', 'date', 'hour', 'minute', 'second', 'jdn'];
const RESERVED = new Set(['__proto__', 'prototype', 'constructor']);
function invalid(reason: string): never { throw new Error(`Invalid PC context: ${reason}`); }
function utf8(text: string): number { return new TextEncoder().encode(text).length; }

// Inspect descriptors before reading values: validation never executes accessors.
function entries(value: unknown): [string, unknown][] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid('expected object');
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) invalid('unsupported prototype');
  if (Object.getOwnPropertySymbols(value).length) invalid('symbol key');
  return Object.entries(Object.getOwnPropertyDescriptors(value)).map(([key, descriptor]) => {
    if (!('value' in descriptor) || !descriptor.enumerable) invalid('accessor or hidden key');
    return [key, descriptor.value];
  });
}
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  const rows = entries(value);
  if (rows.length !== keys.length || rows.some(([key]) => !keys.includes(key))) invalid('tag key set');
  return Object.fromEntries(rows);
}
function dense(value: unknown): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) invalid('expected dense array');
  if (Object.getOwnPropertySymbols(value).length) invalid('symbol array key');
  const descriptors: Record<string, PropertyDescriptor> = Object.getOwnPropertyDescriptors(value);
  if (!('value' in descriptors.length) || descriptors.length.value > MAX_NODES) invalid('array size');
  if (Object.keys(descriptors).length !== value.length + 1) invalid('sparse or extended array');
  const result: unknown[] = [];
  for (let index = 0; index < value.length; index++) {
    const descriptor = descriptors[String(index)];
    if (!descriptor || !('value' in descriptor) || !descriptor.enumerable) invalid('array accessor or hole');
    result.push(descriptor.value);
  }
  return result;
}

export function validatePcDateSnapshot(value: unknown): asserts value is PcDateSnapshot {
  const date = exact(value, DATE_KEYS);
  if (typeof date.zone !== 'string' || !/^[+-]\d{2}:[0-5]\d$/.test(date.zone)) invalid('date zone');
  if (date.ad !== -1 && date.ad !== 1) invalid('date ad');
  for (const [key, min, max] of [
    ['year', 1, 99999], ['month', 1, 12], ['date', 1, 31],
    ['hour', 0, 23], ['minute', 0, 59], ['second', 0, 59],
  ] as const) {
    const number = date[key];
    if (typeof number !== 'number' || !Number.isInteger(number) || number < min || number > max) invalid(`date ${key}`);
  }
  if (typeof date.jdn !== 'number' || !Number.isFinite(date.jdn)) invalid('cached jdn');
}

export function encodePcContext(value: unknown, dates?: PcDateAdapter): EncodedPcValue {
  const active = new Set<object>();
  let nodes = 0;
  function encode(input: unknown, depth: number): EncodedPcValue {
    if (depth > MAX_DEPTH || ++nodes > MAX_NODES) invalid('depth or node limit');
    if (input === undefined) return { t: 'undefined' };
    if (input === null) return { t: 'null' };
    if (typeof input === 'boolean') return { t: 'boolean', v: input };
    if (typeof input === 'string') return { t: 'string', v: input };
    if (typeof input === 'number') {
      if (!Number.isFinite(input)) invalid('nonfinite number');
      return { t: 'number', v: input };
    }
    if (typeof input !== 'object') invalid('unsupported value');
    if (active.has(input)) invalid('cycle');
    if (Object.getOwnPropertySymbols(input).length) invalid('symbol key');
    for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(input))) {
      if (!('value' in descriptor)) invalid('accessor');
    }
    if (dates?.is(input)) {
      const snapshot = dates.snapshot(input);
      validatePcDateSnapshot(snapshot);
      return { t: 'date', v: { ...snapshot } };
    }
    active.add(input);
    try {
      if (Array.isArray(input)) return { t: 'array', v: dense(input).map(item => encode(item, depth + 1)) };
      return { t: 'object', v: entries(input).map(([key, item]) => {
        if (RESERVED.has(key)) invalid(`reserved key ${key}`);
        return [key, encode(item, depth + 1)];
      }) };
    } finally { active.delete(input); }
  }
  const encoded = encode(value, 0);
  if (utf8(JSON.stringify(encoded)) > MAX_BYTES) invalid('exceeds 2 MiB');
  return encoded;
}

// Internal shared validator: count logical values across separate restore roots,
// without charging the JSON tag/tuple scaffolding as restored values or depth.
export function validateEncodedPcContexts(values: readonly unknown[]): void {
  const active = new Set<object>();
  let nodes = 0;
  function check(input: unknown, depth: number): void {
    if (depth > MAX_DEPTH || ++nodes > MAX_NODES) invalid('depth or node limit');
    const rows = entries(input);
    const tag = rows.find(([key]) => key === 't')?.[1];
    const data = exact(input, tag === 'null' || tag === 'undefined' ? ['t'] : ['t', 'v']);
    if (active.has(input as object)) invalid('cycle');
    active.add(input as object);
    try {
      switch (tag) {
        case 'undefined': case 'null': return;
        case 'boolean': if (typeof data.v !== 'boolean') invalid('boolean tag'); return;
        case 'number': if (typeof data.v !== 'number' || !Number.isFinite(data.v)) invalid('number tag'); return;
        case 'string': if (typeof data.v !== 'string') invalid('string tag'); return;
        case 'date': validatePcDateSnapshot(data.v); return;
        case 'array': dense(data.v).forEach(item => check(item, depth + 1)); return;
        case 'object': {
          const keys = new Set<string>();
          for (const pair of dense(data.v)) {
            const tuple = dense(pair);
            const key = tuple[0];
            if (tuple.length !== 2 || typeof key !== 'string' || RESERVED.has(key) || keys.has(key)) invalid('object entry key');
            keys.add(key); check(tuple[1], depth + 1);
          }
          return;
        }
        default: invalid('unknown tag');
      }
    } finally { active.delete(input as object); }
  }
  for (const value of values) {
    check(value, 0);
    if (utf8(JSON.stringify(value)) > MAX_BYTES) invalid('exceeds 2 MiB');
  }
}

export function validateEncodedPcContext(value: unknown): asserts value is EncodedPcValue {
  validateEncodedPcContexts([value]);
}

export function decodePcContext(value: EncodedPcValue, dates?: PcDateAdapter): unknown {
  // Complete validation precedes any adapter invocation or object construction.
  validateEncodedPcContext(value);
  function decode(input: EncodedPcValue): unknown {
    switch (input.t) {
      case 'undefined': return undefined;
      case 'null': return null;
      case 'boolean': case 'number': case 'string': return input.v;
      case 'date':
        if (!dates) invalid('date adapter required');
        return dates.restore({ ...input.v });
      case 'array': return input.v.map(decode);
      case 'object': {
        const output: Record<string, unknown> = {};
        for (const [key, entry] of input.v) Object.defineProperty(output, key, {
          value: decode(entry), enumerable: true, writable: true, configurable: true,
        });
        return output;
      }
    }
  }
  return decode(value);
}
