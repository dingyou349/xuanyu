#!/usr/bin/env node
// Compare complete synthetic readings with a running 3.13.2 reference and
// the local service. Usage: node compare-geomancy-options-v3132.mjs <reference-root> <local-origin>
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { createReferenceClient } from './lib/reference-client.mjs';

const [referenceRoot, localOrigin] = process.argv.slice(2);
if (!referenceRoot || !localOrigin) throw Error('Expected reference root and local service origin');
const fixture = JSON.parse(await readFile(new URL('../../rust/horosa-contract/test-data/geomancy-options-v3132.json', import.meta.url), 'utf8'));
const client = await createReferenceClient(referenceRoot);
let failures = 0;
for (const item of fixture.cases) {
  const { status, data } = await client('/geomancy/reading', { ...fixture.base, ...item.options }, true);
  if (status !== 200 || Number(data?.ResultCode) !== 0 || !data?.Result?.reading) {
    throw Error(`${item.id}: reference request failed (HTTP ${status})`);
  }
  const body = { kind: 'geomancy', name: 'audit', params: {
    date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 31.2333333333,
    longitude: 121.4666666667, gender: 'male', hsys: 0, zodiacal: 0,
    options: { seed: 19900101, question: 'audit', ...item.options },
  } };
  const response = await fetch(new URL('/api/v1/charts/calculate', localOrigin), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw Error(`${item.id}: local request failed (HTTP ${response.status})`);
  const local = (await response.json())?.result?.reading;
  if (!local) throw Error(`${item.id}: local response has no reading`);
  const reference = data.Result.reading;
  const keys = [...new Set([...Object.keys(reference), ...Object.keys(local)])];
  const differing = keys.filter((key) => !isDeepStrictEqual(reference[key], local[key]));
  if (differing.length) {
    failures++;
    console.error(`${item.id}: differing reading fields: ${differing.join(', ')}`);
  }
}
if (failures) throw Error(`${failures} of ${fixture.cases.length} readings differed`);
console.log(`Matched all fields in ${fixture.cases.length} synthetic readings.`);
