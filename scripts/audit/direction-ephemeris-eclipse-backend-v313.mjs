// Compare complete v3.13 ephemeris responses for real solar and lunar eclipses.
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const referenceRoot='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference=await createReferenceClient(referenceRoot,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const birth={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0,includeTransits:false};
const report=[];
const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
for(const [name,startDate,endDate] of [['solar','2026-02-15','2026-02-19'],['lunar','2026-03-01','2026-03-05']]){
 for(const mode of ['max','syzygy']) for(const includeTransits of [false,true]){
  const params={...birth,startDate,endDate,includeTransits,...(mode==='max'?{}:{eclipseTimeMode:mode})};
  const expected=await reference('/astroextra/ephemeris',params);
  const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astroextra/ephemeris',params}),signal:AbortSignal.timeout(120000)});
  const payload=await response.json();
  if(expected.status!==200||response.status!==200||Number(payload.ResultCode)!==0)throw Error(`HTTP/ResultCode failure: ${name}/${mode}`);
  const a=expected.data.Result??expected.data,b=payload.Result;
  const diff=exactDifferences(a,b);
  const entry={name,mode,includeTransits,referenceEclipses:a.eclipses,localEclipses:b.eclipses,diff};
  report.push(entry);console.log(JSON.stringify(entry));
  if(!a.eclipses?.length)throw Error(`No reference eclipse for ${name}/${mode}`);
 }
}
await mkdir('.artifacts/direction-ephemeris/eclipse-v313',{recursive:true});
await writeFile('.artifacts/direction-ephemeris/eclipse-v313/backend.json',JSON.stringify(report,null,2));
if(report.some(item=>item.diff.count))process.exitCode=1;
