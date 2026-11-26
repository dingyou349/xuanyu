#!/usr/bin/env node
import { readFile, writeFile, rename, utimes } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';
const source = path.resolve(process.argv[2] || '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const client = await createReferenceClient(source);
// Keep the checked-in requests reproducible without an ignored audit folder.
// Stored expected values are never read as an oracle during re-recording.
const filename = 'rust/horosa-contract/tests/fixtures/release-v312-western-civil.json';
const output = process.argv[3] || filename;
const recorded = JSON.parse(await readFile(filename, 'utf8'));
const selected = recorded.cases.map(({ id, kind, request, endpoint, referenceParams }) => ({ id, kind, request, endpoint, referenceParams }));
if (selected.length !== 10) throw Error('Expected ten independent historical inputs');
const fixture = { sourceRelease: 'v3.12.0', sourceCommit: 'e31e684315804409818fcc9a89f7e7d714b03b19', generatedAt: new Date().toISOString(), provenance: 'Live pinned upstream public endpoints; only inputs read from audit corpus', cases: [] };
for (const row of selected) {
  const response = await client(row.endpoint, row.referenceParams);
  if (response.status !== 200 || String(response.data.ResultCode) !== '0') throw Error(`Reference failed: ${row.id}`);
  fixture.cases.push({ id: row.id, kind: row.kind, request: row.request, endpoint: row.endpoint, referenceParams: row.referenceParams, expected: response.data.Result });
  console.log(`${row.kind}/${row.id}: recorded source`);
}
await writeFile(output + '.tmp', JSON.stringify(fixture) + '\n');
await rename(output + '.tmp', output); await utimes(output, new Date(), new Date());
