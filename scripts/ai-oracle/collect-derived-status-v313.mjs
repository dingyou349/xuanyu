// Source-oracle rows for status fields consumed by the derived-chart snapshot.
import {readFile,writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const source=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-degrees-v313.json','utf8'));
const base={date:'1990/01/04',time:'23:00:00',zone:'+08:00',lat:'30n16',lon:'120e09',hsys:3,harmonic:7};
const extra=[
 ...['harmonic','draconic','relocation'].map(method=>({id:`night-${method}`,method,request:{...base,relocLat:'33s52',relocLon:'151e12'}})),
 {id:'night-phase-thresholds',method:'harmonic',request:{...base,cazimiOrb:1,combustOrb:12,underBeamsOrb:20}},
 ...['ptolemy5','apparent'].flatMap(sectBuffer=>['harmonic','draconic','relocation'].map(method=>({
  id:`${sectBuffer}-${method}`,method,request:{...base,time:'06:45:00',sectBuffer,relocLat:'33s52',relocLon:'151e12'}
 }))),
 ...['narrow','scorpioFull','bothFull'].map(viaCombustaVariant=>({id:`via-${viaCombustaVariant}`,method:'harmonic',request:{...base,viaCombustaVariant}})),
];
const keys=['outOfBounds','oobDelta','oobMode','meanSpeed','movedir','wholeSignHouse','joy','joyHouse','ofSect','phase','phasisElong','phasisEvent',
 'aboveHorizon','hayyiz','apogeeDir','numberTrend','lightTrend','isViaCombust','isViaRepression'];
const cases=[];
for(const {id,method,request} of [...source.cases,...extra]){
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();
 if(!response.ok||!Array.isArray(result.chart?.chart?.objects))throw Error(`invalid reference ${id}`);
 const objects=result.chart.chart.objects.map(obj=>Object.fromEntries([['id',obj.id],...keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]])]));
 cases.push({id,method,request,chartDay:result.chart.chart.isDiurnal,objects});console.log(id,objects.length);
}
await writeFile('rust/horosa-western/test-data/direction-derived-status-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
