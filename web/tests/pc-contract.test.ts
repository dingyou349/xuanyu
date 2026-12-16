import { describe, expect, it } from 'vitest';
import registry from '../../pc-contract/operations.v1.json';
import requests from '../../pc-contract/fixtures/source-requests.json';
import responses from '../../pc-contract/fixtures/source-responses.json';
import complete from '../../pc-contract/fixtures/complete-natal.json';
import timestamps from '../../pc-contract/fixtures/timestamps.json';
import { isPcChart, validatePcChart, validatePcOperation, validatePcOperationResult } from '../src/pc/contract';
import { encodePcContext } from '../../pc-contract/codec';

describe('shared required and optional natal preferences', () => {
  it('accepts existing seven-key archives and all eleven source-backed keys without changing bytes', () => {
    const original = JSON.stringify(complete); validatePcChart(complete); expect(JSON.stringify(complete)).toBe(original);
    const chart = structuredClone(complete);
    Object.assign(chart.result.restore.preferences, { aspects: '["Asp0","Asp60"]', 'horosa.lifespan.method': 'dorotheus', 'horosa.egypt.school.v1': '{}', 'horosa.tz.cnUnified': '0' });
    const before = JSON.stringify(chart); expect(() => validatePcChart(chart)).not.toThrow(); expect(JSON.stringify(chart)).toBe(before);
  });
  it('accepts null/empty optional values, rejects missing required and wrong optional/unknown/hidden keys', () => {
    const chart = structuredClone(complete); Object.assign(chart.result.restore.preferences, { aspects: null, 'horosa.tz.cnUnified': '' });
    expect(() => validatePcChart(chart)).not.toThrow();
    for (const edit of [
      (p: any) => { delete p.globalSetup; }, (p: any) => { p.aspects = 1; }, (p: any) => { p.token = 'x'; },
      (p: any) => Object.defineProperty(p, 'aspects', { value: '[]', enumerable: false }),
      (p: any) => { p[Symbol('hidden')] = 'x'; },
    ]) { const bad = structuredClone(chart); edit(bad.result.restore.preferences); expect(() => validatePcChart(bad)).toThrow(); }
    let reads = 0; const getter = structuredClone(chart);
    Object.defineProperty(getter.result.restore.preferences, 'aspects', { enumerable: true, get() { reads++; return '[]'; } });
    expect(() => validatePcChart(getter)).toThrow(); expect(reads).toBe(0);
  });
});

describe('shared strict Gregorian UTC timestamps', () => {
  for (const value of timestamps.accepted) it(`preserves ${value}`, () => {
    const chart = structuredClone(complete);
    chart.calculatedAt = value; chart.result.primary.receivedAt = value;
    const before = JSON.stringify(chart);
    expect(() => validatePcChart(chart)).not.toThrow();
    expect(JSON.stringify(chart)).toBe(before);
  });
  for (const value of timestamps.rejected) it(`rejects ${JSON.stringify(value)}`, () => {
    const chart = structuredClone(complete); chart.calculatedAt = value;
    expect(() => validatePcChart(chart)).toThrow();
    const result = structuredClone(complete.result.primary); result.receivedAt = value;
    expect(() => validatePcOperationResult(result)).toThrow();
  });
});

describe('source-shaped PC inputs', () => {
  for (const row of requests.cases) it(row.id, () => {
    const before = JSON.stringify(row.request);
    expect(() => validatePcOperation(row.request)).not.toThrow();
    expect(JSON.stringify(row.request)).toBe(before);
  });
  it('retains every reviewed route-specific option', () => {
    expect(Object.keys(registry.operations['astro.chart'].fields)).toHaveLength(90);
    expect(Object.keys(registry.operations['astro.analysis'].fields)).toHaveLength(60);
    expect(Object.keys(registry.operations['calendar.jdn-date'].fields)).toHaveLength(2);
  });
  it.each([
    ['latitude axis', { lat: '12e30' }], ['fractional DMS', { lat: '39n54:12.5' }],
    ['scientific coordinate', { lon: '1.2e2' }], ['unknown route key', { url: 'http://localhost' }],
    ['invalid minutes', { zone: '+08:60' }], ['malformed terms', { customTermsDay: [[1]] }],
    ['DMS minutes', { lon: '121e60' }], ['DMS seconds', { lat: '39n54:60' }],
    ['missing decimal integer part', { lat: '.12' }], ['missing decimal fraction', { lon: '31.' }],
    ['range', { lon: '180e00:01' }], ['date sign', { ad: -1 }],
    ['boolean integer option', { hsys: true }], ['unlisted enum', { pdMethod: 'arbitrary' }],
    ['wrong separator', { date: '2000-01-01' }], ['bad clock', { time: '24:00:00' }],
  ])('rejects %s without repair', (_name, patch) => {
    const request = structuredClone(requests.cases[0].request);
    Object.assign(request.params, patch);
    expect(() => validatePcOperation(request)).toThrow();
  });
  it('accepts precise source coordinates and integer strings without changing them', () => {
    const request = structuredClone(requests.cases[0].request);
    Object.assign(request.params, { lon: ' 121e30 ', lat: '-12.123456789', hsys: '+03', ad: '01' });
    const before = JSON.stringify(request);
    validatePcOperation(request);
    expect(JSON.stringify(request)).toBe(before);
  });
  it('permits repeated source terms planets but bounds widths and row sums', () => {
    const request = structuredClone(requests.cases[0].request);
    const params = request.params as Record<string, unknown>;
    params.customTermsDay = Array.from({ length: 12 }, () => Array.from({ length: 5 }, () => ['venus', 6]));
    expect(() => validatePcOperation(request)).not.toThrow();
    (params.customTermsDay as any)[0][0][1] = 6.00001;
    expect(() => validatePcOperation(request)).toThrow();
  });
  it('rejects getters without invoking them, symbols, prototypes and sparse arrays', () => {
    let reads = 0;
    const request: any = structuredClone(requests.cases[0].request);
    Object.defineProperty(request.params, 'hsys', { enumerable: true, get() { reads++; return 1; } });
    expect(() => validatePcOperation(request)).toThrow();
    expect(reads).toBe(0);
    const symbol = structuredClone(requests.cases[0].request);
    (symbol.params as any)[Symbol('hidden')] = 1;
    expect(() => validatePcOperation(symbol)).toThrow();
    const inherited = structuredClone(requests.cases[0].request);
    Object.setPrototypeOf(inherited.params, { additional: 1 });
    expect(() => validatePcOperation(inherited)).toThrow();
    const sparse = structuredClone(requests.cases[0].request);
    (sparse.params as any).pdaspects = [0, , 90];
    expect(() => validatePcOperation(sparse)).toThrow();
  });
  it('enforces the envelope, finite numbers and 512 KiB aggregate', () => {
    expect(() => validatePcOperation({ ...requests.cases[0].request, host: 'x' })).toThrow();
    expect(() => validatePcOperation({ version: 1, operation: 'unknown', params: {} })).toThrow();
    const request: any = structuredClone(requests.cases[0].request);
    request.params.gpsLat = Infinity;
    expect(() => validatePcOperation(request)).toThrow();
    request.params.gpsLat = 0;
    request.params.group = Array(1000).fill('界'.repeat(1000));
    expect(() => validatePcOperation(request)).toThrow();
  });
});

describe('complete raw operation responses and natal archives', () => {
  for (const row of responses.cases) it(`full result ${row.id}`, () => {
    const before = JSON.stringify(row.result);
    validatePcOperationResult(row.result);
    expect(JSON.stringify(row.result)).toBe(before);
  });
  it('accepts a pure complete source fixture without rewriting it', () => {
    const before = JSON.stringify(complete);
    validatePcChart(complete);
    expect(isPcChart(complete)).toBe(true);
    expect(JSON.stringify(complete)).toBe(before);
  });
  for (const primary of responses.cases.filter(row => row.result.operation === 'astro.chart')) {
    it(`accepts the three original analysis variants for ${primary.id}`, () => {
      const chart: any = structuredClone(complete);
      chart.params = primary.result.input;
      chart.result.primary = primary.result;
      chart.result.supplemental = responses.cases.filter(row => row.id.startsWith(`${primary.id}/`)).map(row => row.result);
      expect(chart.result.supplemental).toHaveLength(3);
      const before = JSON.stringify(chart);
      expect(() => validatePcChart(chart)).not.toThrow();
      expect(JSON.stringify(chart)).toBe(before);
    });
  }
  it.each(['date', 'time'])('rejects wrong echoed %s and keeps explicit source values ahead of birth fallback', key => {
    const chart: any = structuredClone(complete);
    const echo = key === 'date' ? '2001-01-01' : '01:02:03';
    chart.result.supplemental[0].input[key] = echo;
    expect(() => validatePcChart(chart)).toThrow();
    for (const row of chart.result.supplemental) row.input[key] = echo;
    chart.result.primary.response.Result.params[key] = echo;
    expect(() => validatePcChart(chart)).not.toThrow();
  });
  it.each([undefined, 'invalid birth', 1])('rejects absent or malformed source birth fallback %j', birth => {
    const chart: any = structuredClone(complete);
    if (birth === undefined) delete chart.result.primary.response.Result.params.birth;
    else chart.result.primary.response.Result.params.birth = birth;
    expect(() => validatePcChart(chart)).toThrow();
  });
  it('applies restore depth to logical encoded values, accepting depth 32 and rejecting 33', () => {
    const chart: any = structuredClone(complete);
    let tree: any = null;
    for (let index = 0; index < 32; index++) tree = [tree];
    chart.result.restore.fields = encodePcContext(tree);
    expect(() => validatePcChart(chart)).not.toThrow();
    chart.result.restore.fields = { t: 'array', v: [chart.result.restore.fields] };
    expect(() => validatePcChart(chart)).toThrow();
  });
  it('counts logical restore nodes across fields, app and view before the 2 MiB aggregate', () => {
    const chart: any = structuredClone(complete);
    for (const key of ['fields', 'app', 'view']) chart.result.restore[key] = encodePcContext(Array(30000).fill(null));
    expect(() => validatePcChart(chart)).not.toThrow();
    chart.result.restore.view = encodePcContext(Array(40000).fill(null));
    expect(() => validatePcChart(chart)).toThrow(/node/);
    chart.result.restore.fields = encodePcContext('界'.repeat(250000));
    chart.result.restore.app = encodePcContext('界'.repeat(250000));
    chart.result.restore.view = encodePcContext('界'.repeat(250000));
    expect(() => validatePcChart(chart)).toThrow(/2 MiB/);
  });
  it('allows only known metadata and leaves its validation to archive consumers', () => {
    const chart = { ...complete, id: 'local', notes: '', revision: 1, settings: {} };
    expect(() => validatePcChart(chart)).not.toThrow();
    expect(() => validatePcChart({ ...chart, clientSaveId: 'cloud-only' })).toThrow();
    expect(() => validatePcChart({ ...chart, arbitrary: null })).toThrow();
  });
  it.each(['calculationFormat', 'kind', 'params', 'coreVersion', 'calculatedAt'])('rejects invalid %s', key => {
    const chart: any = structuredClone(complete);
    chart[key] = null;
    expect(() => validatePcChart(chart)).toThrow();
    expect(isPcChart(chart)).toBe(false);
  });
  it('counts the archive label in Unicode codepoints without trimming the source name', () => {
    const chart: any = structuredClone(complete);
    chart.name = '';
    expect(() => validatePcChart(chart)).not.toThrow();
    expect(chart.params).toEqual(complete.params);
    expect(chart.result).toEqual(complete.result);
    chart.name = '🙂'.repeat(80);
    expect(() => validatePcChart(chart)).not.toThrow();
    chart.name += '🙂';
    expect(() => validatePcChart(chart)).toThrow();
  });
  it.each(['missing', 'duplicate', 'wrong-core', 'wrong-echo', 'different-toggle-input'])('rejects %s analysis coverage', failure => {
    const chart: any = structuredClone(complete);
    if (failure === 'missing') chart.result.supplemental.pop();
    if (failure === 'duplicate') chart.result.supplemental.push(structuredClone(chart.result.supplemental[0]));
    if (failure === 'wrong-core') chart.result.supplemental[0].coreVersion = 'a'.repeat(64);
    if (failure === 'wrong-echo') chart.result.supplemental[0].input.lat = '0n00';
    if (failure === 'different-toggle-input') chart.result.supplemental[2].input.fixedStarOrb = 5;
    expect(() => validatePcChart(chart)).toThrow();
  });
  it('rejects raw response failures, malformed result structures and mismatched chart input', () => {
    const row: any = structuredClone(responses.cases[0].result);
    row.response.ResultCode = 1;
    expect(() => validatePcOperationResult(row)).toThrow();
    row.response.ResultCode = '0';
    expect(() => validatePcOperationResult(row)).not.toThrow();
    row.response.Result.chart = null;
    expect(() => validatePcOperationResult(row)).toThrow();
    const chart: any = structuredClone(complete);
    chart.params.hsys = 2;
    expect(() => validatePcChart(chart)).toThrow();
  });
  it('retains arbitrary own JSON response keys without applying decoded-context key restrictions', () => {
    const chart: any = structuredClone(complete);
    chart.result.primary.response.Result.additional = JSON.parse('{"constructor":{"prototype":1},"__proto__":{"sourceOnly":true}}');
    const before = JSON.stringify(chart);
    expect(() => validatePcChart(chart)).not.toThrow();
    expect(JSON.stringify(chart)).toBe(before);
    expect(({} as any).sourceOnly).toBeUndefined();
  });
  it('checks exact encoded tags and saved provenance shape before accepting restore', () => {
    const chart: any = structuredClone(complete);
    chart.result.restore.fields = { t: 'object', v: [['constructor', { t: 'null' }]] };
    expect(() => validatePcChart(chart)).toThrow();
    chart.result.restore.fields = complete.result.restore.fields;
    chart.result.source.pcGitHead = 'b'.repeat(40);
    expect(() => validatePcChart(chart)).toThrow();
  });
});
