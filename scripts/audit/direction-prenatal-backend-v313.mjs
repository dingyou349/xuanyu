// Compare complete prenatal-syzygy responses against the installed 3.13 service.
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
const ref=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const base={time:'12:00:00',zone:'+00:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0};
const cases=[
 {date:'1990/01/01',zone:'+08:00'},
 {date:'2024/04/09',lat:'39n54',lon:'116e24'},
 {date:'2024/03/27',lat:'39n54',lon:'116e24'},
 {date:'2000/02/29',time:'23:59:59',zone:'-05:30',lat:'34s00',lon:'058w00'},
 {date:'1985/06/30',time:'03:41:08',zone:'+05:45',lat:'27n43',lon:'085e19'},
 {date:'1900/01/01',time:'00:00:00',zone:'-08:00',lat:'70n00',lon:'150w00'},
 {date:'2024/03/27',lat:'89n00',lon:'000e00'},
 {date:'2024/03/27',lat:'89s00',lon:'000e00'},
 {date:'1582/10/15',time:'00:00:00'},
 {date:'1500/02/29',zone:'+08:00'},
];
for(const lat of [-89,-70,-66.6,-66.5,-45,0,45,66.5,66.6,70,89])for(const lon of [-150,-90,0,90,150])cases.push({date:'2024/03/27',lat,lon});
const report=[];
for(const [index,overrides] of cases.entries()){
 const params={...base,...overrides};
 const expected=await ref('/astroextra/prenatal_syzygy',params);
 const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'prenatal_syzygy',params}),signal:AbortSignal.timeout(120000)});
 const payload=await response.json();
 if(expected.status!==200||response.status!==200||Number(payload.ResultCode)!==0)throw Error(`Case ${index} failed: ref ${expected.status}, local ${response.status}, result ${payload.ResultCode}`);
 const a=expected.data.Result??expected.data,b=payload.Result,diff=exactDifferences(a,b);
 const row={index,params,diff};report.push(row);console.log(JSON.stringify(row));
}
await mkdir('.artifacts/direction-prenatal-v313',{recursive:true});await writeFile('.artifacts/direction-prenatal-v313/backend.json',JSON.stringify(report,null,2));
if(report.some(x=>x.diff.count))process.exitCode=1;
