#!/usr/bin/env node
/** Re-record only clock-independent kinastro results from the pinned 3.12 service. */
import {readFile, writeFile} from 'node:fs/promises';
import {gunzipSync, gzipSync} from 'node:zlib';
import path from 'node:path';
import {createReferenceClient} from './lib/reference-client.mjs';

const root = path.resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const client = await createReferenceClient(root);
const dir = 'rust/server-rs/tests/goldens';
const catalog = JSON.parse(await readFile('rust/horosa-service/data/modules.json', 'utf8'));
const direction = (n, lat) => {const minutes=Math.round(Math.abs(n)*60);return `${Math.floor(minutes/60)}${lat?n<0?'s':'n':n<0?'w':'e'}${String(minutes%60).padStart(2,'0')}`;};
for (const kind of ['chunzi','fendjing','nanji','qizhengkin','shaozi','tieban']) {
  const file = path.join(dir, `${kind}.json.gz`);
  const golden = JSON.parse(gunzipSync(await readFile(file)));
  if (!golden.deterministic) throw Error(`${kind} has a live clock; use a frozen source instead`);
  for (const item of golden.cases) {
    if (item.status !== 200) continue; // Invalid-input contract cases stay unchanged.
    const p=item.request.params;
    const [year,month,day]=p.date.split('-').map(Number);
    const [hour,minute,second=0]=p.time.split(':').map(Number);
    const options=Object.fromEntries(catalog.find(m=>m.kind===kind).optionFields.filter(f=>f.default!==undefined).map(f=>[f.key,f.default]));
    Object.assign(options,p.options||{});
    const args={date:p.date,time:p.time,year,month,day,hour,minute,second,zone:p.zone,
      lat:direction(p.latitude,true),lon:direction(p.longitude,false),gender:p.gender==='male',hsys:p.hsys??0,zodiacal:p.zodiacal??0,ad:1,...options};
    const response=await client(`/${kind}/pan`,args,true);
    if(response.status!==200 || String(response.data.ResultCode)!=='0') throw Error(`${kind}/${item.id}: source failed`);
    item.response.result=response.data.Result;
  }
  // The deterministic corpus retains its explicit native replay clock; generatedAt is the real recording time.
  golden.replayAt=golden.replayAt || golden.generatedAt;
  golden.generatedAt=new Date().toISOString();
  golden.sourceRelease='v3.12.0';
  golden.sourceCommit='e31e684315804409818fcc9a89f7e7d714b03b19';
  await writeFile(file,gzipSync(JSON.stringify(golden),{level:9}));
  console.log(`${kind}: ${golden.cases.filter(c=>c.status===200).length} actual source results recorded`);
}
