#!/usr/bin/env node
import { readFile, writeFile, rename, utimes } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';
const source = path.resolve(process.argv[2] || '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const client = await createReferenceClient(source);
const catalog = JSON.parse(await readFile('rust/horosa-service/data/modules.json', 'utf8'));
const java = await readFile('backend/cloud-node/src/catalog/modules.ts', 'utf8');
const routes = new Map([...java.matchAll(/module\("([^"]+)",\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*(true|false),\s*"([^"]+)"/g)].map(match => [match[1], { python: match[2] === 'true', path: match[3] }]));
const fixture = { sourceRelease: 'v3.12.0', sourceCommit: 'e31e684315804409818fcc9a89f7e7d714b03b19', generatedAt: new Date().toISOString(), provenance: 'Live pinned public source responses, original corpus supplies inputs only', cases: [] };
const direction = (n, latitude) => { const m = Math.round(Math.abs(n) * 60); return `${Math.floor(m / 60)}${latitude ? n < 0 ? 's' : 'n' : n < 0 ? 'w' : 'e'}${String(m % 60).padStart(2, '0')}`; };
for (const kind of ['taixuan', 'shenyishu']) {
  const golden = JSON.parse(gunzipSync(await readFile(`rust/server-rs/tests/goldens/${kind}.json.gz`)));
  const original = golden.cases.find(row => row.status === 200).request;
  const route = routes.get(kind);
  const scenarios = [['1500-02-29', '12:00:00'], ['-0044-03-15', '12:00:00'], ['12000-03-15', '12:00:00'],
    ...(kind === 'shenyishu' ? ['1990-05-18', '2024-02-03', '2024-03-04', '1500-02-28'].map(date => [date, '23:30:00']) : [])];
  for (const [date, time] of scenarios) {
    const request = structuredClone(original); request.params.date = date; request.params.time = time;
    const p = request.params;
    const [, year, month, day] = date.match(/^(-?\d+)-(\d+)-(\d+)$/);
    const [hour, minute, second = 0] = p.time.split(':').map(Number);
    const options = Object.fromEntries((catalog.find(row => row.kind === kind).optionFields || []).filter(row => row.default !== undefined && row.default !== null).map(row => [row.key, row.default]));
    const params = { date, time: p.time, zone: p.zone, lat: direction(p.latitude, true), lon: direction(p.longitude, false), gender: p.gender === 'male', hsys: p.hsys ?? 0, zodiacal: p.zodiacal ?? 0, ad: Number(year) < 0 ? -1 : 1, ...options, ...(p.options || {}) };
    if (route.python) Object.assign(params, { year: Number(year), month: Number(month), day: Number(day), hour, minute, second });
    const response = await client(route.path, params, route.python);
    if (response.status !== 200 || String(response.data.ResultCode) !== '0') throw Error(`Reference failed: ${kind}/${date}`);
    fixture.cases.push({ id: `${kind}-${date}-${time}`, kind, request, endpoint: route.path, params, expected: response.data.Result });
    console.log(`${kind}/${date}/${time}: recorded source`);
  }
}
const filename = 'rust/horosa-contract/tests/fixtures/release-v312-taixuan-shenyishu-civil.json.gz';
await writeFile(filename + '.tmp', gzipSync(JSON.stringify(fixture) + '\n', { level: 9, mtime: 0 }));
await rename(filename + '.tmp', filename); await utimes(filename, new Date(), new Date());
