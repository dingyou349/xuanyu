#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';
const client = await createReferenceClient(resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const java = await readFile('backend/cloud-node/src/catalog/modules.ts', 'utf8');
const routes = new Map([...java.matchAll(/module\("([^"]+)",\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*(true|false),\s*"([^"]+)"/g)].map((m) => [m[1], { python: m[2] === 'true', path: m[3] }]));
const catalog = JSON.parse(await readFile('rust/horosa-service/data/modules.json', 'utf8'));
const direction = (v, lat) => { const minutes = Math.round(Math.abs(v) * 60); return `${Math.floor(minutes / 60)}${lat ? v < 0 ? 's' : 'n' : v < 0 ? 'w' : 'e'}${String(minutes % 60).padStart(2, '0')}`; };
const cases = [];
for (const kind of ['bazi', 'ziwei', 'astrology', 'nongli', 'calendar', 'liureng-gods', 'jinkou']) {
  const original = JSON.parse(gunzipSync(await readFile(`rust/server-rs/tests/goldens/${kind}.json.gz`))).cases[0].request;
  const route = routes.get(kind);
  for (const date of ['1500-02-29', '-0044-03-15']) {
    const request = structuredClone(original); request.params.date = date;
    const p = request.params;
    const options = Object.fromEntries((catalog.find((x) => x.kind === kind)?.optionFields || []).filter((x) => x.default != null).map((x) => [x.key, x.default]));
    Object.assign(options, p.options || {});
    const sourceRequest = { date, time: p.time, zone: p.zone, lat: direction(p.latitude, true), lon: direction(p.longitude, false), gender: p.gender === 'male', hsys: p.hsys ?? 0, zodiacal: p.zodiacal ?? 0, ad: date.startsWith('-') ? -1 : 1, ...options };
    if (route.python) { const [, year, month, day] = date.match(/^(-?\d+)-(\d+)-(\d+)$/); const [hour, minute, second = 0] = p.time.split(':').map(Number); Object.assign(sourceRequest, { year: Number(year), month: Number(month), day: Number(day), hour, minute, second }); }
    const response = await client(route.path, { ...sourceRequest, _su28Rev: 'shared-historical-' + Date.now() }, route.python);
    if (response.status !== 200 || response.data?.ResultCode !== 0) throw Error(`${kind}/${date}: ${JSON.stringify(response.data).slice(0,300)}`);
    cases.push({ id: `${kind}-${date}`, request, sourceRequest, endpoint: route.path, expected: response.data.Result });
    console.log(`${kind}/${date}: source200`);
  }
}
await mkdir('rust/horosa-contract/test-data', { recursive: true });
await writeFile('rust/horosa-contract/test-data/release-v312-historical-shared.json', JSON.stringify({ sourceRelease: 'v3.12.0', sourceCommit: 'e31e684315804409818fcc9a89f7e7d714b03b19', generatedAt: new Date().toISOString(), provenance: 'Live pinned reference Java/Python; historical dates applied to preserved first golden inputs; source-supported cache revision; HOROSA_EPHE_PATH_FASTPATH=0.', cases }));
