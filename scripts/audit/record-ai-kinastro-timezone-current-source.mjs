#!/usr/bin/env node
// Four exact existing AI inputs, one for each remaining shared timezone caller.
// Calls only the reference Python HTTP service. The old fixtures stay untouched.
import { open, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = process.env.HOROSA_REFERENCE_ROOT || 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const base = new URL(process.env.SHUSUAN_REFERENCE_BASE || 'http://127.0.0.1:8899');
if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname) || base.pathname !== '/' || base.search || base.hash || base.username || base.password) throw Error('Reference endpoint must be an HTTP loopback origin');
const fixtures = {
  kinastro: { path: path.join(root, 'web/tests/fixtures/ai-kinastro-mount-v313-oracle.json'), sha: '215458db6b6201d1591a0d310592af7d9797a499bb9ca757deabf98300eba88c' },
  qizhengkin: { path: path.join(root, 'rust/horosa-contract/tests/data/ai-qizhengkin-mount-v313.json'), sha: '829af70cc4ddf97249ea289323f08e2a0f3c91447bf86677e4061cc148804dd0' },
};
const outputPath = path.join(root, 'rust/horosa-contract/test-data/ai-kinastro-timezone-current-source.json.gz');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8' }).trim();
const sourceFiles = ['astropy/websrv/horosa_engine_common.py', 'astropy/websrv/kentang/kinastro_common.py',
  'astropy/astrostudy/civil_calendar.py', ...['beiji','fendjing','nanji','chunzi','qizhengkin'].map(kind => `astropy/websrv/web${kind}srv.py`)];
const fingerprint = async () => Object.fromEntries(await Promise.all(sourceFiles.map(async file => [file, sha(await readFile(path.join(reference, file)))])));
const escape = key => String(key).replaceAll('~', '~0').replaceAll('/', '~1');

function compare(before, after, pointer, approved, unexpected) {
  if (Object.is(before, after)) return;
  if (typeof before === 'string' && typeof after === 'string') {
    const zoneRow = pointer === '/pan/sections/0/rows/2/value' && before === 'UTC+8' && after === 'UTC+08:00';
    const snapshot = pointer === '/snapshot' && before.split('时区：UTC+8\n').length === 2 && before.replace('时区：UTC+8\n', '时区：UTC+08:00\n') === after;
    if (zoneRow || snapshot) { approved.push({path:pointer,before,after}); return; }
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (before.length !== after.length) { unexpected.push({path:pointer,before,after}); return; }
    before.forEach((value, index) => compare(value, after[index], `${pointer}/${index}`, approved, unexpected));
    return;
  }
  if (before && after && typeof before === 'object' && typeof after === 'object' && !Array.isArray(before) && !Array.isArray(after)) {
    const oldKeys = Object.keys(before).sort(), newKeys = Object.keys(after).sort();
    if (JSON.stringify(oldKeys) !== JSON.stringify(newKeys)) { unexpected.push({path:pointer,oldKeys,newKeys}); return; }
    for (const key of oldKeys) compare(before[key], after[key], `${pointer}/${escape(key)}`, approved, unexpected);
    return;
  }
  unexpected.push({path:pointer,before,after});
}

for (const fixture of Object.values(fixtures)) {
  const bytes = await readFile(fixture.path);
  if (sha(bytes) !== fixture.sha) throw Error(`Historical fixture changed: ${fixture.path}`);
  fixture.data = JSON.parse(bytes);
}
const selections = [
  {fixture:'kinastro',index:0,kind:'fendjing'},
  {fixture:'kinastro',index:4,kind:'nanji'},
  {fixture:'kinastro',index:8,kind:'chunzi'},
  {fixture:'qizhengkin',index:0,kind:'qizhengkin'},
];
if (fixtures.kinastro.data.cases.length !== 36 || fixtures.qizhengkin.data.cases.length !== 14) throw Error('Fixture counts changed');
for (const spec of selections) {
  const item = fixtures[spec.fixture].data.cases[spec.index];
  if ((item.kind || 'qizhengkin') !== spec.kind || item.params.zone !== '+08:00' || item.pan.sections[0].rows[2].label !== '时区' || item.pan.sections[0].rows[2].value !== 'UTC+8') throw Error(`Original case identity changed: ${spec.kind}`);
}
const sourceBefore = await fingerprint();
const headBefore = git('rev-parse','HEAD');
const statusBefore = git('status','--porcelain','--untracked-files=no','--','.');
if (headBefore !== '1f86099610876ae7a4ba6d8c36840a483d57c916' || statusBefore !== '') throw Error('Unexpected reference revision or tracked changes');
const recorderSha = sha(await readFile(fileURLToPath(import.meta.url)));
const target = await open(outputPath, 'wx');
await target.writeFile('INCOMPLETE: source capture did not finish.\n');
const cases = [];
try {
  for (const spec of selections) {
    const item = fixtures[spec.fixture].data.cases[spec.index], p = item.params;
    const [year,month,day] = p.date.split('-').map(Number), [hour,minute,second] = p.time.split(':').map(Number);
    const coord = (degrees, positive, negative) => `${Math.floor(Math.abs(degrees))}${degrees < 0 ? negative : positive}${String(Math.round((Math.abs(degrees) % 1) * 60)).padStart(2,'0')}`;
    // Reproduce the respective original fixture generator's request exactly.
    const request = spec.kind === 'qizhengkin'
      ? {...p,year,month,day,hour,minute,second,gender:p.gender === 'female' ? '0' : '1',lat:coord(p.latitude,'n','s'),lon:coord(p.longitude,'e','w'),qizhengKinCurrentYear:2026,...item.options}
      : {...p,...item.options,year,month,day,hour,minute,second,lat:p.latitude,lon:p.longitude,gender:p.gender === 'female' ? '0' : '1',pos:''};
    const endpoint = `/${spec.kind}/pan`;
    const response = await fetch(new URL(endpoint,base), {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
    const responseText = await response.text();
    let body;
    try { body = JSON.parse(responseText); } catch { throw Error(`${spec.kind}: non-JSON response`); }
    if (!response.ok || body?.ResultCode !== 0 || typeof body?.Result?.snapshot !== 'string') throw Error(`${spec.kind}: source request failed HTTP ${response.status}`);
    const result = body.Result;
    const projection = {};
    for (const [key,value] of Object.entries(item.pan)) {
      if (key === 'qizheng') projection.qizheng = Object.fromEntries(Object.keys(value).map(part => [part,result.qizheng?.[part]]));
      else if (Object.hasOwn(result,key)) projection[key] = result[key];
    }
    const approved = [], unexpected = [];
    compare(item.pan,projection,'/pan',approved,unexpected);
    compare(item.snapshot,result.snapshot,'/snapshot',approved,unexpected);
    cases.push({...spec,params:p,options:item.options,request,endpoint,httpStatus:response.status,
      responseSha256:sha(Buffer.from(responseText)),responseText,body,approved,unexpected});
    console.log(`${spec.kind}: ${approved.length} reviewed timezone changes, ${unexpected.length} other differences`);
  }
  for (const fixture of Object.values(fixtures)) if (sha(await readFile(fixture.path)) !== fixture.sha) throw Error('Historical fixture changed during capture');
  if (sha(await readFile(fileURLToPath(import.meta.url))) !== recorderSha || JSON.stringify(await fingerprint()) !== JSON.stringify(sourceBefore) || git('rev-parse','HEAD') !== headBefore || git('status','--porcelain','--untracked-files=no','--','.') !== statusBefore) throw Error('Source changed during capture');
  const unexpectedCount = cases.reduce((n,c) => n + c.unexpected.length,0);
  const doc = {schemaVersion:1,source:'Existing Python reference service, one exact historical AI request per handler',endpoint:base.origin,
    sourceBuildVerified:false,sourceBuildNote:'Running service and source checkout are not proven to be the same build.',
    git:{head:headBefore,trackedChangesUnderReference:statusBefore},sourceHashes:sourceBefore,
    oldFixtureHashes:Object.fromEntries(Object.entries(fixtures).map(([key,value]) => [key,value.sha])),recorderSha256:recorderSha,cases,unexpectedCount};
  const zipped = gzipSync(Buffer.from(JSON.stringify(doc)+'\n','utf8'));
  await target.truncate(0); await target.write(zipped,0,zipped.length,0); await target.sync();
  console.log(`Recorded ${cases.length} complete responses to ${outputPath}`);
  if (unexpectedCount) { console.error('Other differences retained for review; do not apply an overlay.'); process.exitCode = 1; }
} finally { await target.close(); }
