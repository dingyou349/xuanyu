#!/usr/bin/env node
// Two historical BFF inputs mapped to the reference UI's raw qizhengkin
// endpoint. The running HTTP service is evidence of its own output; source
// checkout and process artifact identity are recorded separately, not assumed.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { open, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const endpoint = 'http://127.0.0.1:8899/qizhengkin/pan';
const outputDirectory = path.join(root, 'rust/horosa-contract/test-data');
const fixturePath = path.join(root, 'rust/server-rs/tests/goldens/qizhengkin.json.gz');
const sourcePaths = [
  'astropy/websrv/horosa_engine_common.py', 'astropy/websrv/kentang/kinastro_common.py',
  'astropy/websrv/webqizhengkinsrv.py', 'vendor/kinastro/astro/qizheng/zhangguo.py',
  'vendor/kinastro/astro/data/zhangguo_star_in_branch.json',
  'astrostudyui/src/services/qizheng.js', 'astrostudyui/src/integrations/kentang/serviceRoot.js',
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8' }).trim();
const fingerprints = async () => Object.fromEntries(await Promise.all(sourcePaths.map(async relative =>
  [relative, sha(await readFile(path.join(reference, relative)))])));

const argumentsList = process.argv.slice(2);
const manifestOnly = argumentsList.length === 1 && argumentsList[0] === '--manifest';
if (!manifestOnly && (argumentsList.length !== 2 || argumentsList[0] !== '--output')) {
  throw Error('Use --manifest or --output <new filename in rust/horosa-contract/test-data>');
}
const outputPath = manifestOnly ? null : path.resolve(root, argumentsList[1]);
if (outputPath && (await realpath(path.dirname(outputPath))) !== (await realpath(outputDirectory))) {
  throw Error('Output parent must be the existing rust/horosa-contract/test-data directory');
}
const fixtureBytes = await readFile(fixturePath);
if (sha(fixtureBytes) !== '3fd1f7344cd09456600d332d93f000428e743b67978c747097153aafcfd9dd6e') throw Error('Historical fixture changed');
const fixture = JSON.parse(gunzipSync(fixtureBytes));
if (fixture.kind !== 'qizhengkin' || fixture.cases.length !== 21 || fixture.replayAt !== '2026-10-22T18:48:24.978220+00:00') throw Error('Historical fixture identity changed');
const catalogBytes = await readFile(path.join(root, 'rust/horosa-service/data/modules.json'));
const module = JSON.parse(catalogBytes).find(item => item.kind === 'qizhengkin');
const defaults = Object.fromEntries(module.optionFields.filter(item => item.default !== undefined).map(item => [item.key, item.default]));
if (JSON.stringify(defaults) !== JSON.stringify({transitMode:'none'})) throw Error('Historical request defaults changed');
const coord = (value, lat) => {
  const minutes = Math.round(Math.abs(value) * 60);
  return `${Math.floor(minutes / 60)}${lat ? (value < 0 ? 's' : 'n') : (value < 0 ? 'w' : 'e')}${String(minutes % 60).padStart(2, '0')}`;
};
const expected = {
  b09: {date:'1969-07-20',time:'20:17:00',zone:'-05:00',latitude:40.71,longitude:-74,gender:'male',hsys:0,zodiacal:0},
  b17: {date:'2023-03-22',time:'12:00:00',zone:'+08:00',latitude:31.2,longitude:121.5,gender:'female',hsys:0,zodiacal:0},
};
const plan = Object.entries(expected).map(([id, params]) => {
  const matches = fixture.cases.filter(item => item.id === id);
  if (matches.length !== 1 || matches[0].status !== 200 || matches[0].request.kind !== 'qizhengkin' ||
      JSON.stringify(matches[0].request.params) !== JSON.stringify(params)) throw Error(`Historical request drift: ${id}`);
  const [year,month,day] = params.date.split('-').map(Number);
  const [hour,minute,second] = params.time.split(':').map(Number);
  // Match the historical BFF refresh mapper, including the boolean gender
  // which that legacy adapter sent. qizhengKinCurrentYear freezes the recorded
  // replay year; it is explicit additional input and must be reported as such.
  const body = {date:params.date,time:params.time,year,month,day,hour,minute,second,zone:params.zone,
    lat:coord(params.latitude,true),lon:coord(params.longitude,false),gender:params.gender === 'male',
    hsys:params.hsys,zodiacal:params.zodiacal,ad:1,...defaults,qizhengKinCurrentYear:2026};
  return {id, originalRequest:matches[0].request, endpoint, body};
});
const before = {head:git('rev-parse','HEAD'), trackedChanges:git('status','--porcelain','--untracked-files=no','--','.'), sourceHashes:await fingerprints()};
if (before.head !== '1f86099610876ae7a4ba6d8c36840a483d57c916' || before.trackedChanges !== '') throw Error('Unexpected reference checkout');
if (before.sourceHashes['vendor/kinastro/astro/data/zhangguo_star_in_branch.json'] !== '2a0487b5b8d3d61d0f968e0ee951bfe5bc874192a191b7cd57772ca2d18ba64c') throw Error('Source table changed');
const metadata = {type:'metadata',schemaVersion:1,source:'Reference UI raw qizhengkin HTTP endpoint; legacy BFF input reconstructed',
  sourceBuildVerified:false,processArtifactIdentityVerified:false, clock:'qizhengKinCurrentYear explicitly set to 2026 for historical replay',
  fixtureSha256:sha(fixtureBytes),catalogSha256:sha(catalogBytes),recorderSha256:sha(await readFile(fileURLToPath(import.meta.url))),
  nodeVersion:process.version,referenceBefore:before,planned:plan};
if (manifestOnly) {
  console.log(JSON.stringify(metadata, null, 2));
} else {
  const file = await open(outputPath, 'wx');
  const write = async value => { await file.writeFile(`${JSON.stringify(value)}\n`); await file.sync(); };
  try {
    await write(metadata);
    for (const item of plan) {
      const response = await fetch(item.endpoint, {method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify(item.body),signal:AbortSignal.timeout(120000)});
      const bytes = Buffer.from(await response.arrayBuffer());
      const raw = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
      let body;
      try { body = JSON.parse(raw); } catch { body = null; }
      await write({type:'response',id:item.id,endpoint:item.endpoint,request:item.body,httpStatus:response.status,
        responseSha256:sha(bytes),responseBase64:bytes.toString('base64'),body});
      if (!response.ok || !body || body.ResultCode !== 0 || !body.Result) throw Error(`${item.id} returned an unsuccessful response`);
      console.log(`${item.id}: HTTP ${response.status}, ${bytes.length} raw bytes`);
    }
    const after = {head:git('rev-parse','HEAD'), trackedChanges:git('status','--porcelain','--untracked-files=no','--','.'), sourceHashes:await fingerprints()};
    if (JSON.stringify(before) !== JSON.stringify(after) || sha(await readFile(fixturePath)) !== sha(fixtureBytes) ||
        sha(await readFile(fileURLToPath(import.meta.url))) !== metadata.recorderSha256 ||
        sha(await readFile(path.join(root, 'rust/horosa-service/data/modules.json'))) !== metadata.catalogSha256) throw Error('Inputs changed during recording');
    await write({type:'complete',recorded:plan.length,referenceAfter:after});
    console.log(`Recorded ${plan.length} responses to ${outputPath}`);
  } catch (error) {
    await write({type:'incomplete',message:String(error)});
    throw error;
  } finally { await file.close(); }
}
