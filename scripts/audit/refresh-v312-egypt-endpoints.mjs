#!/usr/bin/env node
/** Re-record v3.12 historical chart and Egyptian-calendar endpoint changes. */
import { readFile, writeFile, rename, utimes } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';

const path = 'rust/server-rs/tests/endpoints/pc-operations.json.gz';
const sourceRoot = process.argv[2] || '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const sourceCommit = 'e31e684315804409818fcc9a89f7e7d714b03b19';
const client = await createReferenceClient(resolve(sourceRoot));
const golden = JSON.parse(gunzipSync(await readFile(path)));
const selected = golden.cases.filter(item => item.id.endsWith('/egypt-calendar/absent')
  || item.id.startsWith('actual-factory-nondefault-custom-signed/analysis-lab/')
  || item.id === 'actual-factory-nondefault-custom-signed'
  || item.id === 'actual-marked-record-default-reset');
if (selected.length !== 7) throw Error(`Expected seven release cases, found ${selected.length}`);
for (const item of selected) {
  const isChart = item.request.body.operation === 'astro.chart';
  if (!isChart && item.request.body.operation !== 'astro.analysis') throw Error(`Unexpected operation: ${item.id}`);
  // getParams consumes this revision only as a Java chart-cache key. It is not
  // echoed, and the fixture's actual request remains unchanged.
  const sourceParams = isChart ? { ...item.request.body.params, _su28Rev: `v312-stable-${Date.now()}` } : item.request.body.params;
  const response = await client(isChart ? '/chart' : '/astroextra/analysis', sourceParams, !isChart);
  const result = isChart ? response.data.Result : response.data;
  if (response.status !== 200 || !(isChart ? result?.chart : result?.egyptianCalendar)) throw Error(`Source calculation failed: ${item.id}`);
  item.response.response.Result = result;
  item.sourceRelease = 'v3.12.0';
  item.sourceCommit = sourceCommit;
  item.generatedAt = new Date().toISOString();
  console.log(JSON.stringify({ id: item.id, status: response.status, sourceCommit, fields: Object.keys(result).length }));
}
golden.migrations = [...(golden.migrations || []).filter(item => !['v312-egyptian-calendar', 'v312-historical-calendar'].includes(item.id)), {
  id: 'v312-historical-calendar', sourceRelease: 'v3.12.0', sourceCommit,
  generatedAt: new Date().toISOString(), cases: selected.map(item => item.id),
  provenance: 'Live pinned Java /chart and Python /astroextra/analysis responses; original requests preserved.',
}];
const temporary = `${path}.v312.tmp`;
await writeFile(temporary, gzipSync(JSON.stringify(golden, null, 2) + '\n', { level: 9, mtime: 0 }));
await rename(temporary, path);
await utimes(path, new Date(), new Date());
