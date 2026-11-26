#!/usr/bin/env node
/** Refresh the original derived-unit requests using the pinned, live v3.12 Python source. */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';
const sourceCommit = 'e31e684315804409818fcc9a89f7e7d714b03b19';
const client = await createReferenceClient(resolve(process.argv[2] || '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const radix = { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39N54', lon: '116E24', hsys: 3, harmonic: 9, orb: 2, zodiacal: 1 };
const cases = [];
for (const [id, kind, options] of [['harmonic-sidereal', 'harmonic', {}], ['draconic-sidereal', 'draconic', {}], ['draconic-sidereal-ecliptic', 'draconic', { su28Mode: 2 }]]) {
  const request = { ...radix, ...options };
  // Native derived helpers accept su28Mode as an alias; the public Python
  // PerChart constructor names this input doubingSu28. Preserve both requests.
  const sourceRequest = 'su28Mode' in request ? { ...request, doubingSu28: request.su28Mode } : request;
  const response = await client(`/astroextra/${kind}`, sourceRequest, true);
  const chart = response.data?.chart?.chart;
  if (response.status !== 200 || !chart || Object.keys(chart.nakshatras || {}).length !== 31) throw Error(`Invalid source response: ${id}`);
  cases.push({ id, kind, request, sourceRequest, expected: { zodiacal: chart.zodiacal, displayCoord: chart.displayCoord, nakshatras: chart.nakshatras } });
  console.log(JSON.stringify({ id, sourceCommit, objects: Object.keys(chart.nakshatras).length, sun: chart.nakshatras.Sun, asc: chart.nakshatras.Asc }));
}
await mkdir('rust/horosa-western/test-data', { recursive: true });
await writeFile('rust/horosa-western/test-data/release-v312-derived-nakshatra.json', JSON.stringify({ sourceRelease: 'v3.12.0', sourceCommit, generatedAt: new Date().toISOString(), provenance: 'Live pinned source Python /astroextra/harmonic and /astroextra/draconic; original derived-unit inputs retained; HOROSA_EPHE_PATH_FASTPATH=0.', cases }, null, 2) + '\n');
