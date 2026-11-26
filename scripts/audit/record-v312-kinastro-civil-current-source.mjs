#!/usr/bin/env node
// Re-record exactly the six existing historical Shaozi/Tieban/Beiji inputs.
// This calls only the reference Python HTTP service and never the Rust engine.
// The old fixture is immutable; every unrelated difference is retained and
// makes the recorder fail so it can be reviewed separately.
import { open, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gunzipSync, gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = process.env.HOROSA_REFERENCE_ROOT || 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const base = new URL(process.env.SHUSUAN_REFERENCE_BASE || 'http://127.0.0.1:8899');
if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname) || base.pathname !== '/' || base.search || base.hash || base.username || base.password) {
  throw Error('Reference endpoint must be an HTTP loopback origin');
}
const fixturePath = path.join(root, 'rust/horosa-contract/tests/data/v312-kinastro-civil.json.gz');
const outputPath = path.join(root, 'rust/horosa-contract/test-data/v312-kinastro-civil-current-source.json.gz');
const recorderPath = fileURLToPath(import.meta.url);
const expectedFixtureSha = '50cc39ccd3909680a9dfbf2ac758d38a0b80e31856ec06cd9cc76c8b743509cc';
const expectedIds = ['shaozi-1500-02-29-none', 'shaozi--0044-03-15-none', 'tieban-1500-02-29-none', 'tieban--0044-03-15-none', 'beiji-1500-02-29-none', 'beiji--0044-03-15-none'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8' }).trim();
const escape = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

const directFiles = [
  'astropy/websrv/webshaozisrv.py', 'astropy/websrv/webtiebansrv.py', 'astropy/websrv/webbeijisrv.py',
  'astropy/websrv/kentang/kinastro_common.py', 'astropy/websrv/horosa_engine_common.py',
  'astropy/astrostudy/civil_calendar.py', 'vendor/kinastro/astro/i18n.py',
];
async function filesBelow(relative) {
  const entries = await readdir(path.join(reference, relative), { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    if (entry.name === '__pycache__' || entry.name === 'tests') continue;
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) paths.push(...await filesBelow(child));
    else if (entry.isFile() && /\.(?:py|json|csv|txt)$/i.test(entry.name)) paths.push(child);
  }
  return paths;
}
async function fingerprint() {
  const files = [...directFiles];
  for (const kind of ['shaozi', 'tieban', 'beiji']) files.push(...await filesBelow(`vendor/kinastro/astro/${kind}`));
  files.sort();
  return Object.fromEntries(await Promise.all(files.map(async file => [file, sha(await readFile(path.join(reference, file)))])));
}

function replaceExactly(text, from, to, count) {
  const parts = text.split(from);
  return parts.length - 1 === count ? parts.join(to) : null;
}
// An approved change must match a specific case, field and full replacement.
// In particular, 年干/干支 and arbitrary verses are never rewritten.
function approved(id, pointer, before, after) {
  if (typeof before !== 'string' || typeof after !== 'string') return false;
  const kind = id.split('-')[0];
  let expected = null;
  if (kind === 'shaozi' && id === expectedIds[0]) {
    if (pointer === '/sections/2/rows/3/value' && before === '1（干）') expected = '1（乾）';
    if (pointer === '/snapshot') expected = replaceExactly(before, '时位：1（干）', '时位：1（乾）', 1);
  } else if (kind === 'tieban') {
    if (pointer === '/sections/4/rows/6/value' && before === '得干初爻') expected = '得乾初爻';
    if (pointer === '/snapshot') expected = replaceExactly(before, '九十六刻：得干初爻', '九十六刻：得乾初爻', 1);
  } else if (kind === 'beiji') {
    if (/^\/beiji\/(?:queries\/(?:0|7)|queryGroups\/family\/(?:0|4))\/palaceName$/.test(pointer) && before === '干') expected = '乾';
    if (/^\/sections\/(?:3\/rows\/(?:0|8)|6\/rows\/(?:0|14))\/value$/.test(pointer) && /^干宫 · 码 \d+$/.test(before)) expected = `乾${before.slice(1)}`;
    if (pointer === '/snapshot') {
      const first = replaceExactly(before, '父母属相寿亡：干宫 · 码 ', '父母属相寿亡：乾宫 · 码 ', 2);
      if (first !== null) expected = replaceExactly(first, '子息：干宫 · 码 ', '子息：乾宫 · 码 ', 2);
    }
  }
  return expected !== null && expected === after;
}

function compare(id, before, after, pointer, patches, unexpected) {
  if (Object.is(before, after)) return;
  if (approved(id, pointer, before, after)) { patches.push({ path: pointer, before, after }); return; }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length !== after.length) { unexpected.push({ path: pointer, before, after }); return; }
    before.forEach((value, index) => compare(id, value, after[index], `${pointer}/${index}`, patches, unexpected));
    return;
  }
  if (before && after && typeof before === 'object' && typeof after === 'object' && !Array.isArray(before) && !Array.isArray(after)) {
    const oldKeys = Object.keys(before).sort(), newKeys = Object.keys(after).sort();
    if (JSON.stringify(oldKeys) !== JSON.stringify(newKeys)) { unexpected.push({ path: pointer, oldKeys, newKeys }); return; }
    for (const key of oldKeys) compare(id, before[key], after[key], `${pointer}/${escape(key)}`, patches, unexpected);
    return;
  }
  unexpected.push({ path: pointer, before, after });
}

const bytes = await readFile(fixturePath);
if (sha(bytes) !== expectedFixtureSha) throw Error('Original fixture changed; review before capture');
const fixture = JSON.parse(gunzipSync(bytes));
const selected = fixture.cases.flatMap((item, index) => ['shaozi', 'tieban', 'beiji'].includes(item.request.kind) ? [{ index, item }] : []);
if (fixture.sourceRelease !== 'v3.12.0' || fixture.cases.length !== 20 ||
    JSON.stringify(selected.map(x => x.index)) !== '[12,13,14,15,16,17]' ||
    JSON.stringify(selected.map(x => x.item.id)) !== JSON.stringify(expectedIds)) throw Error('Original fixture case identity/order changed');
const sourcesBefore = await fingerprint();
const headBefore = git('rev-parse', 'HEAD');
const statusBefore = git('status', '--porcelain', '--untracked-files=no', '--', '.');
if (headBefore !== '1f86099610876ae7a4ba6d8c36840a483d57c916' || statusBefore !== '') throw Error('Unexpected reference revision or tracked changes');
const recorderSha = sha(await readFile(recorderPath));
// Reserve before requests and keep an explicit marker if a capture aborts.
const target = await open(outputPath, 'wx');
await target.writeFile('INCOMPLETE: source capture did not finish.\n');
const cases = [];
try {
  for (const { index, item } of selected) {
    const endpoint = `/${item.request.kind}/pan`;
    // Reuse the serialized reference input in the original fixture verbatim.
    const response = await fetch(new URL(endpoint, base), { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(item.sourceRequest), signal: AbortSignal.timeout(120000) });
    const responseText = await response.text();
    let body;
    try { body = JSON.parse(responseText); } catch { throw Error(`${item.id}: non-JSON response`); }
    if (!response.ok || String(body?.ResultCode) !== '0' || !body?.Result || typeof body.Result !== 'object') throw Error(`${item.id}: reference request failed HTTP ${response.status}`);
    const patches = [], unexpected = [];
    compare(item.id, item.result, body.Result, '', patches, unexpected);
    cases.push({ index, id: item.id, request: item.request, sourceRequest: item.sourceRequest, endpoint,
      httpStatus: response.status, responseSha256: sha(Buffer.from(responseText)), responseText, body, patches, unexpected });
    console.log(`${item.id}: ${patches.length} scoped changes, ${unexpected.length} unexpected differences`);
  }
  if (sha(await readFile(fixturePath)) !== expectedFixtureSha || sha(await readFile(recorderPath)) !== recorderSha ||
      JSON.stringify(await fingerprint()) !== JSON.stringify(sourcesBefore) || git('rev-parse', 'HEAD') !== headBefore ||
      git('status', '--porcelain', '--untracked-files=no', '--', '.') !== statusBefore) throw Error('Inputs or source changed during capture');
  const unexpectedCount = cases.reduce((sum, item) => sum + item.unexpected.length, 0);
  const doc = { schemaVersion: 1, source: 'Existing Python reference service', endpoint: base.origin,
    sourceBuildVerified: false, sourceBuildNote: 'Running service and source checkout are not proven to be the same build.',
    git: { head: headBefore, trackedChangesUnderReference: statusBefore }, sourceHashes: sourcesBefore,
    originalFixtureSha256: expectedFixtureSha, recorderSha256: recorderSha, cases, unexpectedCount };
  const zipped = gzipSync(Buffer.from(JSON.stringify(doc) + '\n', 'utf8'));
  await target.truncate(0);
  await target.write(zipped, 0, zipped.length, 0);
  await target.sync();
  console.log(`Recorded ${cases.length} complete responses to ${outputPath}`);
  if (unexpectedCount) { console.error('Unexpected source differences retained; do not apply an overlay.'); process.exitCode = 1; }
} finally {
  await target.close();
}
