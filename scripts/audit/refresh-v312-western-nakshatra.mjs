#!/usr/bin/env node
/** Re-record the Western sidereal release cases from the pinned source. */
import { readFile, writeFile, rename, utimes } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
const sourceCommit='e31e684315804409818fcc9a89f7e7d714b03b19';
const client=await createReferenceClient(resolve(process.argv[2]||'.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const direction=(value,lat)=>{const minutes=Math.round(Math.abs(value)*60);return Math.floor(minutes/60)+(lat?(value<0?'s':'n'):(value<0?'w':'e'))+String(minutes%60).padStart(2,'0');};
for(const kind of ['astrology','harmonic','draconic']){
const file=`rust/server-rs/tests/goldens/${kind}.json.gz`;
const fixture=JSON.parse(gunzipSync(await readFile(file)));
const selected=fixture.cases.filter(item=>['b01-sid','b08-h2-sid'].includes(item.id));
if(selected.length!==2)throw Error('Missing two preserved sidereal requests');
for(const item of selected){
  const p=item.request.params;
  const params={date:p.date,time:p.time,zone:p.zone,lat:direction(p.latitude,true),lon:direction(p.longitude,false),gender:p.gender==='male',hsys:p.hsys??0,zodiacal:p.zodiacal??0,ad:1,...p.options,_su28Rev:'v312-nakshatra-'+Date.now()};
  const response=await client(kind==='astrology'?'/chart':`/astroextra/${kind}`,params,kind!=='astrology');
  const sourceResult=kind==='astrology'?response.data.Result:response.data;
  if(response.status!==200||!sourceResult?.chart)throw Error('Source failed '+item.id);
  const rustResponse=await fetch('http://127.0.0.1:8090/api/v1/charts/calculate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(item.request)});
  const rust=await rustResponse.json();
  const parity=exactDifferences(sourceResult,rust.result,8);
  if(rustResponse.status!==200||parity.count)throw Error('Source/Rust mismatch before refresh '+item.id+': '+JSON.stringify(parity));
  console.log(JSON.stringify({kind,id:item.id,sourceCommit,changes:exactDifferences(item.response.result,sourceResult,8)}));
  item.response.result=sourceResult;
  item.sourceRelease='v3.12.0';item.sourceCommit=sourceCommit;item.generatedAt=new Date().toISOString();
}
fixture.migrations=[...(fixture.migrations||[]).filter(item=>item.id!=='v312-western-nakshatra'),{id:'v312-western-nakshatra',sourceRelease:'v3.12.0',sourceCommit,generatedAt:new Date().toISOString(),cases:selected.map(item=>item.id),provenance:'Live pinned Java /chart, source-supported cache revision; source process HOROSA_EPHE_PATH_FASTPATH=0. Original requests preserved.'}];
const temporary=file+'.v312.tmp';
await writeFile(temporary,gzipSync(JSON.stringify(fixture,null,2)+'\n',{level:9,mtime:0}));
await rename(temporary,file);await utimes(file,new Date(),new Date());
}
