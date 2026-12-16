/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { decodePcContext, encodePcContext, validateEncodedPcContext } from "../../pc-contract/codec";
import complete from "../../pc-contract/fixtures/complete-natal.json";
import fixture from "../../pc-contract/fixtures/complete-natal.json";
import { validatePcHostInit } from "../../pc-contract/messages";
import { validatePcChart, type EncodedPcValue, type PcChart } from "../src/pc/contract";
import { fromCloud, toCloudSave } from "../src/archive/cloudDto";
import { type SavedCalculation } from "../src/types";

describe("pc-codec", () => {
describe('neutral PC context codec', () => {
  it('preserves own undefined, null, array ordering and cached source dates', () => {
    const snapshot = { zone: '-04:30', ad: -1 as const, year: 1, month: 1, date: 1, hour: 12, minute: 34, second: 56, jdn: 1721058.2117592592 };
    let restores = 0;
    const sourceDate = Object.create(null);
    const adapter = {
      is: (value: unknown) => value === sourceDate,
      snapshot: () => snapshot,
      restore: (data: typeof snapshot) => { restores++; return { ...data, sourceDate: true }; },
    };
    const encoded = encodePcContext({ date: sourceDate, optional: undefined, empty: null, array: [false, -1.25, '', undefined] }, adapter);
    const restored = decodePcContext(JSON.parse(JSON.stringify(encoded)), adapter) as any;
    expect(restores).toBe(1);
    expect(restored.date).toEqual({ ...snapshot, sourceDate: true });
    expect(Object.hasOwn(restored, 'optional')).toBe(true);
    expect(restored.optional).toBeUndefined();
    expect(restored.empty).toBeNull();
    expect(restored.array).toEqual([false, -1.25, '', undefined]);
  });
  it.each([
    { t: 'object', v: [['__proto__', { t: 'null' }]] },
    { t: 'object', v: [['same', { t: 'null' }], ['same', { t: 'null' }]] },
    { t: 'date', v: { zone: '+08:00' } }, { t: 'number', v: Infinity },
    { t: 'undefined', v: null }, { t: 'null', extra: true }, { t: 'string', v: 1 },
    { t: 'object', v: [['x', { t: 'null' }, 'extra']] }, { t: 'array', v: [null] },
  ])('rejects malformed tags before date construction: %j', value => {
    let restores = 0;
    const adapter = { is: () => false, snapshot: () => { throw Error('unused'); }, restore: () => { restores++; return {}; } };
    expect(() => decodePcContext(value as any, adapter)).toThrow();
    expect(restores).toBe(0);
  });
  it('validates the entire tree before constructing any source date', () => {
    let restores = 0;
    const value: any = { t: 'array', v: [
      { t: 'date', v: { zone: '+08:00', ad: 1, year: 2000, month: 1, date: 1, hour: 12, minute: 0, second: 0, jdn: 0 } },
      { t: 'object', v: [['prototype', { t: 'null' }]] },
    ] };
    expect(() => decodePcContext(value, { is: () => false, snapshot: () => { throw Error('unused'); }, restore: () => { restores++; return {}; } })).toThrow();
    expect(restores).toBe(0);
  });
  it('rejects cycles, symbols, accessors, boxed values, foreign dates and sparse arrays', () => {
    let reads = 0;
    const getter = Object.defineProperty({}, 'x', { enumerable: true, get() { reads++; return 1; } });
    const cycle: any = {}; cycle.self = cycle;
    for (const value of [getter, cycle, { [Symbol('x')]: 1 }, new Number(1), new Date(), [1, , 2], { constructor: 1 }])
      expect(() => encodePcContext(value)).toThrow();
    expect(reads).toBe(0);
  });
  it('needs an explicit adapter to decode a date and never guesses constructor names', () => {
    expect(() => encodePcContext(Object.create({ constructor: { name: 'DateTime' } }))).toThrow();
    expect(() => decodePcContext({ t: 'date', v: { zone: '+08:00', ad: 1, year: 2000, month: 1, date: 1, hour: 12, minute: 0, second: 0, jdn: 0 } })).toThrow();
  });
  it('bounds depth, nodes and UTF-8 aggregate rather than truncating', () => {
    let deep: any = null;
    for (let index = 0; index < 33; index++) deep = [deep];
    expect(() => encodePcContext(deep)).toThrow();
    expect(() => encodePcContext(Array(100001).fill(null))).toThrow();
    expect(() => encodePcContext('界'.repeat(700000))).toThrow();
    expect(() => validateEncodedPcContext({ t: 'string', v: '界'.repeat(700000) })).toThrow();
  });
});
});

describe("pc-direct-contract", () => {
it('accepts only the documented direct-host initial states', () => {
  for (const value of [
    {mode:'new'},
    {mode:'restore', chart:complete},
    {mode:'legacy-input', record:{name:'旧档案', params:{date:'2000-01-01'}}},
  ]) expect(() => validatePcHostInit(value)).not.toThrow();
  for (const value of [
    {mode:'new', token:'secret'},
    {mode:'restore', chart:{...complete, token:'secret'}},
    {mode:'legacy-input', record:{url:() => 'https://example.invalid'}},
    {mode:'unknown'},
  ]) expect(() => validatePcHostInit(value)).toThrow();
});

it('rejects accessors, cycles and oversized legacy records before use', () => {
  let reads = 0;
  const accessor = Object.defineProperty({mode:'legacy-input'}, 'record', {
    enumerable:true, get() { reads++; return {}; },
  });
  const cyclic:Record<string, unknown> = {}; cyclic.self = cyclic;
  for (const value of [accessor, {mode:'legacy-input', record:cyclic},
    {mode:'legacy-input', record:{name:'x'.repeat(512 * 1024)}}]) {
    expect(() => validatePcHostInit(value)).toThrow();
  }
  expect(reads).toBe(0);
});
});

describe("pc-encoded-tags", () => {
const malformed = [
  ['null', { t: null }], ['boolean', { t: false }], ['number', { t: 7 }],
  ['array', { t: [] }], ['object', { t: {} }], ['missing', {}],
] as const;
const positions = ['root', 'array', 'object'] as const;
const roots = ['fields', 'app', 'view'] as const;
function at(value: unknown, position: typeof positions[number]): unknown {
  if (position === 'root') return value;
  return position === 'array' ? { t: 'array', v: [value] } : { t: 'object', v: [['nested', value]] };
}
const cases = malformed.flatMap(([type, value]) => positions.map(position => ({ type, value, position })));
it.each(cases)('neutral codec rejects $type discriminator at $position without construction', ({ value, position }) => {
  const encoded = at(value, position) as EncodedPcValue;
  const before = JSON.stringify(encoded);
  expect(() => validateEncodedPcContext(encoded)).toThrow();
  expect(() => decodePcContext(encoded)).toThrow();
  expect(JSON.stringify(encoded)).toBe(before);
});
it.each(cases.flatMap(row => roots.map(root => ({ ...row, root }))))(
  'real cloud consumers reject $type discriminator at $root/$position without rewriting input', ({ value, position, root }) => {
    const cloud = { ...structuredClone(fixture), id: 'encoded-cloud-row', revision: 0 } as unknown as SavedCalculation & PcChart;
    cloud.result.restore[root] = at(value, position) as EncodedPcValue;
    const before = JSON.stringify(cloud);
    expect(() => validatePcChart(cloud)).toThrow();
    expect(() => fromCloud(cloud, 'requesting-user')).toThrow();
    expect(() => toCloudSave(cloud)).toThrow();
    expect(JSON.stringify(cloud)).toBe(before);
  },
);
it.each(['null', 'undefined'] as const)('textual %s and nested null/undefined stay lossless through cloud conversion and decoding', tag => {
  const cloud = { ...structuredClone(fixture), id: 'encoded-cloud-row', revision: 0 } as unknown as SavedCalculation & PcChart;
  cloud.result.restore.fields = { t: 'array', v: [{ t: 'null' }, { t: 'undefined' }] };
  cloud.result.restore.app = { t: 'object', v: [
    ['empty', { t: 'null' }], ['optional', { t: 'undefined' }],
    ['nullText', { t: 'string', v: 'null' }], ['undefinedText', { t: 'string', v: 'undefined' }],
  ] };
  cloud.result.restore.view = { t: tag };
  const before = JSON.stringify(cloud), rawResult = JSON.stringify(cloud.result);
  const local = fromCloud(cloud, 'requesting-user');
  const dto = toCloudSave(local);
  expect(JSON.stringify(local.chart?.result)).toBe(rawResult);
  expect(JSON.stringify(dto.result)).toBe(rawResult);
  const restore = (dto as PcChart).result.restore;
  expect(decodePcContext(restore.fields)).toEqual([null, undefined]);
  const app = decodePcContext(restore.app) as Record<string, unknown>;
  expect(app).toEqual({ empty: null, optional: undefined, nullText: 'null', undefinedText: 'undefined' });
  expect(Object.hasOwn(app, 'optional')).toBe(true);
  expect(decodePcContext(restore.view)).toBe(tag === 'null' ? null : undefined);
  expect(JSON.stringify(cloud)).toBe(before);
});
});
