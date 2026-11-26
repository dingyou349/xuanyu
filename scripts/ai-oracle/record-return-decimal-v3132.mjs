/** Record actual reference returns for decimal-string birth/return coordinates. */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createReferenceClient } from '../audit/lib/reference-client.mjs';

const root=resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const reference=await createReferenceClient(root);
const cases=[];
for (const kind of ['solar','lunar']) {
  for (const spec of [
    {name:'birth-decimal',lat:'39.9042',lon:'116.4074',dirLat:'39n54',dirLon:'116e24',dirZone:'+08:00',datetime:'2026-11-10 12:00:00'},
    {name:'return-decimal-cross-year',lat:'39n54',lon:'116e24',dirLat:'40.7128',dirLon:'-74.0060',dirZone:'-05:00',datetime:'2026-01-01 00:15:00'},
    {name:'both-decimal',lat:'39.9042',lon:'116.4074',dirLat:'40.7128',dirLon:'-74.0060',dirZone:'-05:00',datetime:'2026-11-10 12:00:00'},
  ]) {
    const {name,lat,lon,dirLat,dirLon,dirZone,datetime}=spec;
    const referenceParams={date:'1990-05-18',time:'16:30:00',zone:'+08:00',ad:1,lat,lon,dirLat,dirLon,dirZone,
      hsys:1,zodiacal:'Tropical',datetime,tmType:'y',asporb:1,nodeRetrograde:false};
    const response=await reference(`/predict/${kind}return`,referenceParams);
    if(response.status!==200 || Number(response.data.ResultCode)!==0 || !response.data.Result) throw Error(`Reference failed: ${kind}/${name}`);
    const [targetDate,targetTime]=datetime.split(' ');
    const nativeParams={date:referenceParams.date,time:referenceParams.time,zone:referenceParams.zone,lat,lon,
      hsys:1,zodiacal:'Tropical',targetDate,targetTime,returnType:kind,returnZone:dirZone,returnLat:dirLat,returnLon:dirLon,asporb:1};
    cases.push({name:`${kind}-${name}`,referenceParams,nativeParams,expected:response.data.Result});
  }
}
await writeFile('rust/horosa-contract/tests/fixtures/ai-return-decimal-reference-v3132.json.gz',gzipSync(JSON.stringify({
  source:'Reference live /predict/solarreturn and /predict/lunarreturn',generator:'scripts/ai-oracle/record-return-decimal-v3132.mjs',cases,
})));
console.log(JSON.stringify(cases.map(({name,expected})=>({name,date:expected.date,pos:expected.pos}))));
