import { describe, expect, it } from 'vitest';
import { selectAiPool, type AiBenefitPool } from '../src/ai/entitlementSelection.js';

type SelectionInput = Parameters<typeof selectAiPool>[0];

const rule = { dailyUnits: 10, modelUnits: { modelA: 3 } };
const pools: readonly AiBenefitPool[] = [
  { id: 'later', startsAt: '2026-11-01T00:00:00Z', expiresAt: '2026-12-01T00:00:00Z', remainingUnits: 9, rule },
  { id: 'earlier', startsAt: '2026-11-01T00:00:00Z', expiresAt: '2026-11-20T00:00:00Z', remainingUnits: 3, rule },
];
const request: SelectionInput = { now: '2026-11-13T00:00:00Z', model: 'modelA', freeAllowed: true, freeRemaining: 1, pools };

function pool(overrides: Partial<AiBenefitPool> = {}): AiBenefitPool {
  return { ...pools[1]!, ...overrides };
}

function denied(input: unknown): void {
  expect(selectAiPool(input as SelectionInput)).toBeNull();
}

describe('selectAiPool', () => {
  it('uses an allowed free request before any benefit pool', () => {
    expect(selectAiPool(request)).toEqual({ kind: 'free', units: 1 });
  });

  it('uses the earliest expiring sufficient benefit when free units are exhausted', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0 })).toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
  });

  it('denies a model absent from every benefit rule', () => {
    denied({ ...request, freeRemaining: 0, model: 'modelB' });
  });

  it('does not use free units for a model outside the free allowance', () => {
    expect(selectAiPool({ ...request, freeAllowed: false })).toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
  });

  it('can use free units without any benefit pool', () => {
    expect(selectAiPool({ ...request, pools: [] })).toEqual({ kind: 'free', units: 1 });
    denied({ ...request, freeRemaining: 0, pools: [] });
  });

  it('skips scheduled and expired pools', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [
      pool({ id: 'scheduled', startsAt: '2026-11-14T00:00:00Z' }),
      pool({ id: 'expired', expiresAt: request.now }),
      pool({ id: 'active' }),
    ] })).toEqual({ kind: 'benefit', poolId: 'active', units: 3 });
  });

  it('skips an earlier pool that cannot pay the complete model cost', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [pool({ remainingUnits: 2 }), pools[0]!] }))
      .toEqual({ kind: 'benefit', poolId: 'later', units: 3 });
  });

  it('does not split one request across insufficient pools', () => {
    denied({ ...request, freeRemaining: 0, pools: [pool({ id: 'one', remainingUnits: 2 }), pool({ id: 'two', remainingUnits: 2 })] });
  });

  it('uses the selected pool model cost from its own rule', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [
      pool({ remainingUnits: 2, rule: { dailyUnits: 4, modelUnits: { modelA: 2 } } }),
      pools[0]!,
    ] })).toEqual({ kind: 'benefit', poolId: 'earlier', units: 2 });
  });

  it.each([
    ['2026-11-12T23:59:59.999999Z', null],
    ['2026-11-13T00:00:00Z', null],
    ['2026-11-13T00:00:00.000001Z', { kind: 'benefit', poolId: 'microsecond', units: 3 }],
    ['2026-11-13T00:00:00.000002Z', { kind: 'benefit', poolId: 'microsecond', units: 3 }],
    ['2026-11-13T00:00:00.000003Z', null],
    ['2026-11-13T00:00:00.000004Z', null],
  ])('uses a closed start and open expiry at microsecond precision for %s', (now, expected) => {
    expect(selectAiPool({ ...request, now, freeRemaining: 0, pools: [pool({
      id: 'microsecond', startsAt: '2026-11-13T00:00:00.000001Z', expiresAt: '2026-11-13T00:00:00.000003Z',
    })] })).toEqual(expected);
  });

  it('orders expiry instants without discarding microseconds', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [
      pool({ id: 'a-later', startsAt: '2026-10-01T00:00:00Z', expiresAt: '2026-11-14T00:00:00.000002Z' }),
      pool({ id: 'z-earlier', expiresAt: '2026-11-14T00:00:00.000001Z' }),
    ] })).toEqual({ kind: 'benefit', poolId: 'z-earlier', units: 3 });
  });

  it('orders equal-expiry pools by their actual start instants', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [
      pool({ id: 'a-later-start', startsAt: '2026-11-01T00:00:00.000002Z' }),
      pool({ id: 'z-earlier-start', startsAt: '2026-11-01T00:00:00.000001Z' }),
    ] })).toEqual({ kind: 'benefit', poolId: 'z-earlier-start', units: 3 });
  });

  it('treats different UTC and fractional representations of the same instant as equal', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [
      pool({ id: 'z', startsAt: '2026-11-01T00:00:00.1Z', expiresAt: '2026-11-20T00:00:00.100000Z' }),
      pool({ id: 'a', startsAt: '2026-11-01T00:00:00.100000+00:00', expiresAt: '2026-11-20T00:00:00.1+00:00' }),
    ] })).toEqual({ kind: 'benefit', poolId: 'a', units: 3 });
  });

  it.each([
    ['A', 'a'],
    ['z', 'ä'],
    ['pool', 'pool-longer'],
    ['\uE000', '\u{10000}'],
    ['\u{1F600}', '\u{1F601}'],
  ])('breaks a time tie by Unicode code points: %s before %s', (first, second) => {
    for (const ids of [[second, first], [first, second]]) {
      expect(selectAiPool({ ...request, freeRemaining: 0, pools: ids.map(id => pool({ id })) }))
        .toEqual({ kind: 'benefit', poolId: first, units: 3 });
    }
  });

  it.each([
    ['2000-02-29T00:00:00Z', '2000-02-29T00:00:00.000001Z'],
    ['2024-02-29T00:00:00Z', '2024-03-01T00:00:00Z'],
    ['0099-12-31T23:59:59.999998Z', '0099-12-31T23:59:59.999999Z'],
    ['1969-12-31T23:59:59.999998Z', '1969-12-31T23:59:59.999999Z'],
  ])('accepts valid calendar instants including leap days and early years: %s', (startsAt, expiresAt) => {
    expect(selectAiPool({ ...request, now: startsAt, freeRemaining: 0, pools: [pool({ startsAt, expiresAt })] }))
      .toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
  });

  it('accepts safe integer limits without losing model units', () => {
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [pool({
      remainingUnits: Number.MAX_SAFE_INTEGER,
      rule: { dailyUnits: Number.MAX_SAFE_INTEGER, modelUnits: { modelA: Number.MAX_SAFE_INTEGER } },
    })] })).toEqual({ kind: 'benefit', poolId: 'earlier', units: Number.MAX_SAFE_INTEGER });
  });

  it('does not authorize inherited object properties as model costs', () => {
    for (const model of ['toString', 'constructor', '__proto__']) {
      denied({ ...request, model, freeRemaining: 0 });
    }
    denied({ ...request, freeRemaining: 0, pools: [pool({ rule: { dailyUnits: 10, modelUnits: Object.create({ modelA: 3 }) } })] });
    expect(selectAiPool({ ...request, model: '__proto__', freeRemaining: 0, pools: [pool({
      rule: { dailyUnits: 10, modelUnits: JSON.parse('{"__proto__":3}') as Record<string, number> },
    })] })).toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
  });

  it('accepts model costs stored in a dictionary without a prototype', () => {
    const modelUnits: Record<string, number> = Object.assign(Object.create(null) as Record<string, number>, { modelA: 3 });
    expect(selectAiPool({ ...request, freeRemaining: 0, pools: [pool({ rule: { dailyUnits: 10, modelUnits } })] }))
      .toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
  });

  it('does not mutate or debit the input when selecting a pool', () => {
    const frozenPool = Object.freeze(pool({ rule: Object.freeze({ dailyUnits: 10, modelUnits: Object.freeze({ modelA: 3 }) }) }));
    const input = Object.freeze({ ...request, freeRemaining: 0, pools: Object.freeze([frozenPool]) });
    expect(selectAiPool(input)).toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
    expect(selectAiPool(input)).toEqual({ kind: 'benefit', poolId: 'earlier', units: 3 });
    expect(frozenPool.remainingUnits).toBe(3);
    expect(input.freeRemaining).toBe(0);
  });
});

describe('selectAiPool malformed input', () => {
  it.each([null, undefined, [], 'request', {}])('denies an invalid request object: %j', input => denied(input));

  it.each([
    { model: '' }, { model: '  ' }, { model: null }, { model: 3 },
    { freeAllowed: 'true' }, { freeAllowed: 1 }, { freeAllowed: undefined },
    { pools: null }, { pools: {} }, { pools: undefined },
  ])('denies invalid request fields even when free units remain: %j', overrides => denied({ ...request, ...overrides }));

  it.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '1', null, undefined])
    ('denies invalid free units: %s', freeRemaining => denied({ ...request, freeRemaining }));

  it.each([
    '', 'not-a-time', '2026-11-13', '2026-11-13T00:00:00', '2026-11-13 00:00:00Z',
    '2026-11-13T00:00:00+08:00', '2026-11-13T00:00:00-00:00',
    '2026-11-13T00:00:00.1234567Z', '2026-11-13T00:00:00.Z',
    '2026-02-29T00:00:00Z', '1900-02-29T00:00:00Z', '2026-02-30T00:00:00Z',
    '2026-04-31T00:00:00Z', '2026-00-01T00:00:00Z', '2026-13-01T00:00:00Z',
    '2026-11-00T00:00:00Z', '2026-11-32T00:00:00Z', '2026-11-13T24:00:00Z',
    '2026-11-13T00:60:00Z', '2026-11-13T00:00:60Z',
    '2026-11-13T00:00:00Z\n', ' 2026-11-13T00:00:00Z', '2026-11-13T00:00:00Z ',
    null, new Date('2026-11-13T00:00:00Z'),
  ])('denies invalid UTC instants in every time field: %s', instant => {
    denied({ ...request, now: instant });
    denied({ ...request, pools: [pool(), { ...pool({ id: 'other' }), startsAt: instant }] });
    denied({ ...request, pools: [pool(), { ...pool({ id: 'other' }), expiresAt: instant }] });
  });

  it.each([null, undefined, [], 'pool'])('denies invalid pools even when another pool and free units are usable: %j', invalid => {
    denied({ ...request, pools: [pool(), invalid] });
  });

  it.each(['', '  ', null, 1])('denies invalid pool IDs before selecting free units: %j', id => {
    denied({ ...request, pools: [pool(), { ...pool(), id }] });
  });

  it('denies duplicate IDs even if the duplicate pool is expired', () => {
    denied({ ...request, pools: [pool(), pool({ startsAt: '2026-10-01T00:00:00Z', expiresAt: '2026-10-02T00:00:00Z' })] });
  });

  it.each([
    ['2026-11-20T00:00:00Z', '2026-11-20T00:00:00Z'],
    ['2026-11-20T00:00:00.1Z', '2026-11-20T00:00:00.100000+00:00'],
    ['2026-11-20T00:00:00.000002Z', '2026-11-20T00:00:00.000001Z'],
  ])('denies non-increasing bounds even when free units remain: %s to %s', (startsAt, expiresAt) => {
    denied({ ...request, pools: [pool({ startsAt, expiresAt })] });
  });

  it.each([-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '3', null, undefined])
    ('denies invalid remaining benefit units before selecting free units: %s', remainingUnits => {
      denied({ ...request, pools: [{ ...pool(), remainingUnits }] });
    });

  it('accepts zero remaining benefit units without granting a benefit request', () => {
    expect(selectAiPool({ ...request, pools: [pool({ remainingUnits: 0 })] })).toEqual({ kind: 'free', units: 1 });
    denied({ ...request, freeRemaining: 0, pools: [pool({ remainingUnits: 0 })] });
  });

  it.each([null, undefined, [], 'rule'])('denies malformed rules before selecting free units: %j', invalidRule => {
    denied({ ...request, pools: [{ ...pool(), rule: invalidRule }] });
  });

  it.each([0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '10', null, undefined])
    ('denies invalid daily units before selecting free units: %s', dailyUnits => {
      denied({ ...request, pools: [{ ...pool(), rule: { ...rule, dailyUnits } }] });
    });

  it.each([null, undefined, [], 'models', new Date('2026-11-13T00:00:00Z'), new Map(), new Set(), Object.create({ modelA: 3 })])
    ('denies malformed model cost records before selecting free units: %j', modelUnits => {
      denied({ ...request, pools: [{ ...pool(), rule: { ...rule, modelUnits } }] });
    });

  it.each([0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, 11, '3', null, undefined])
    ('denies invalid model costs, including costs for unrequested models: %s', cost => {
      denied({ ...request, pools: [{ ...pool(), rule: { dailyUnits: 10, modelUnits: { modelA: cost } } }] });
      denied({ ...request, pools: [{ ...pool(), rule: { dailyUnits: 10, modelUnits: { modelA: 3, modelB: cost } } }] });
    });

  it.each(['', '  '])('denies empty model IDs before selecting free units: %j', model => {
    denied({ ...request, pools: [pool({ rule: { dailyUnits: 10, modelUnits: { modelA: 3, [model]: 2 } } })] });
  });

  it('validates non-enumerable own model costs before selecting free units', () => {
    const modelUnits = Object.defineProperty({ modelA: 3 }, 'modelB', { value: 0 });
    denied({ ...request, pools: [pool({ rule: { dailyUnits: 10, modelUnits } })] });
  });
});
