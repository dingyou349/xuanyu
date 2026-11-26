// Capture the original three AI Beiji inputs from the existing Python reference.
// Never call the native implementation or modify the original fixture.
import { open, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = process.env.HOROSA_REFERENCE_ROOT || 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const base = process.env.SHUSUAN_REFERENCE_BASE || 'http://127.0.0.1:8899';
const fixturePath = path.join(root, 'web/tests/fixtures/ai-kinastro-mount-v313-oracle.json');
const outputPath = path.join(root, 'rust/horosa-contract/test-data/ai-kinastro-beiji-current-source.json.gz');
const recorderPath = fileURLToPath(import.meta.url);
const expectedFixtureSha = '215458db6b6201d1591a0d310592af7d9797a499bb9ca757deabf98300eba88c';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const referenceFiles = [
  'astropy/websrv/webbeijisrv.py', 'astropy/websrv/kentang/kinastro_common.py',
  'vendor/kinastro/astro/beiji/__init__.py', 'vendor/kinastro/astro/beiji/calculator.py',
  'vendor/kinastro/astro/beiji/constants.py', 'vendor/kinastro/astro/beiji/renderer.py',
  'vendor/kinastro/astro/beiji/data/beiji_tiaowen.txt',
];
const fingerprint = async () => Object.fromEntries(await Promise.all(referenceFiles.map(async file => [file, sha(await readFile(path.join(reference, file)))])));
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8' }).trim();
const escape = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

// Only allow 干 -> 乾 when it actually names the trigram/palace. In
// particular, 干 in 年干 and arbitrary verse text is never normalized.
function isPalaceCorrection(before, after) {
  if (typeof before !== 'string' || typeof after !== 'string' || before.length !== after.length) return false;
  let changed = false;
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after[i]) continue;
    if (before[i] !== '干' || after[i] !== '乾' ||
        !(before.startsWith('干宫', i) || before.startsWith('干卦宫', i))) return false;
    changed = true;
  }
  return changed;
}

function compare(before, after, pointer, patches, unexpected) {
  if (Object.is(before, after)) return;
  if (isPalaceCorrection(before, after)) { patches.push({ path:pointer, before, after }); return; }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length !== after.length) { unexpected.push({path:pointer, before, after}); return; }
    before.forEach((value, index) => compare(value, after[index], `${pointer}/${index}`, patches, unexpected));
    return;
  }
  if (before && after && typeof before === 'object' && typeof after === 'object' && !Array.isArray(before) && !Array.isArray(after)) {
    const oldKeys = Object.keys(before).sort(), newKeys = Object.keys(after).sort();
    if (JSON.stringify(oldKeys) !== JSON.stringify(newKeys)) { unexpected.push({path:pointer, oldKeys, newKeys}); return; }
    for (const key of oldKeys) compare(before[key], after[key], `${pointer}/${escape(key)}`, patches, unexpected);
    return;
  }
  unexpected.push({path:pointer, before, after});
}

const bytes = await readFile(fixturePath);
if (sha(bytes) !== expectedFixtureSha) throw Error('Original AI mount fixture changed; review before capture');
const fixture = JSON.parse(bytes);
const selected = fixture.cases.flatMap((item, index) => item.kind === 'beiji' ? [{index, item}] : []);
if (fixture.cases.length !== 36 || JSON.stringify(selected.map(x => x.index)) !== '[24,25,26]') throw Error('Original case identity/order changed');
const sourcesBefore = await fingerprint();
const headBefore = git('rev-parse', 'HEAD');
const statusBefore = git('status', '--porcelain', '--untracked-files=no', '--', '.');
if (headBefore !== '1f86099610876ae7a4ba6d8c36840a483d57c916' || statusBefore !== '') throw Error('Unexpected reference revision or tracked changes');
const recorderSha = sha(await readFile(recorderPath));
// Reserve before any requests. Failed runs leave a visibly incomplete file.
const target = await open(outputPath, 'wx');
await target.writeFile('INCOMPLETE: source capture did not finish.\n');
const cases = [];
try {
  for (const {index, item} of selected) {
    const p = item.params;
    const [year, month, day] = p.date.split('-').map(Number);
    const [hour, minute, second] = p.time.split(':').map(Number);
    const request = {...p, ...item.options, year, month, day, hour, minute, second,
      lat:p.latitude, lon:p.longitude, gender:p.gender === 'female' ? '0' : '1', pos:''};
    const response = await fetch(`${base}/beiji/pan`, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(request), signal:AbortSignal.timeout(60000)});
    const responseText = await response.text();
    let body;
    try { body = JSON.parse(responseText); } catch { throw Error(`case ${index}: non-JSON response`); }
    if (!response.ok || body?.ResultCode !== 0 || typeof body?.Result?.snapshot !== 'string') throw Error(`case ${index}: source request failed HTTP ${response.status}`);
    const result = body.Result;
    const {technique,dateStr,timeStr,timezone,gender,sections,dayBoundary} = result;
    const projection = {technique,dateStr,timeStr,timezone,gender,sections,...(dayBoundary ? {dayBoundary} : {})};
    const patches = [], unexpected = [];
    compare(item.pan, projection, '/pan', patches, unexpected);
    compare(item.snapshot, result.snapshot, '/snapshot', patches, unexpected);
    cases.push({index, kind:item.kind, params:p, options:item.options, request, httpStatus:response.status,
      responseSha256:sha(Buffer.from(responseText)), responseText, body, patches, unexpected});
    console.log(`case ${index}: ${patches.length} approved display changes, ${unexpected.length} unexpected differences`);
  }
  if (sha(await readFile(fixturePath)) !== expectedFixtureSha || sha(await readFile(recorderPath)) !== recorderSha ||
      JSON.stringify(await fingerprint()) !== JSON.stringify(sourcesBefore) || git('rev-parse','HEAD') !== headBefore ||
      git('status','--porcelain','--untracked-files=no','--','.') !== statusBefore) throw Error('Inputs or source changed during capture');
  const unexpectedCount = cases.reduce((n, c) => n + c.unexpected.length, 0);
  const doc = {schemaVersion:1, source:'Existing Python /beiji/pan reference service', endpoint:base,
    sourceBuildVerified:false, sourceBuildNote:'Running service and source checkout are not proven to be the same build.',
    git:{head:headBefore,trackedChangesUnderReference:statusBefore}, sourceHashes:sourcesBefore,
    originalFixtureSha256:expectedFixtureSha, recorderSha256:recorderSha, cases, unexpectedCount};
  const zipped = gzipSync(Buffer.from(JSON.stringify(doc) + '\n', 'utf8'));
  await target.truncate(0);
  await target.write(zipped, 0, zipped.length, 0);
  await target.sync();
  console.log(`Recorded ${cases.length} full responses to ${outputPath}`);
  if (unexpectedCount) { console.error('Unexpected source differences retained for review; do not apply overlay.'); process.exitCode = 1; }
} finally {
  await target.close();
}
