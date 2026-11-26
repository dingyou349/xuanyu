// Capture installed PerChart feral and stationState values, including true,
// false, S, D, absent, orbital-policy and derived-chart cases.
import {readFile,writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const source=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-dignity-v313.json','utf8'));
const base={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,relocLat:'31n14',relocLon:'121e28'};
const dates=['1987/03/15','2000/01/01','2024/04/01','2024/04/02','2024/04/25','2024/04/26'];
const modes=['off','absSpeed','relSpeed','exactWindow','distance'];
const extra=[
 ...['harmonic','draconic','relocation'].flatMap(method=>dates.flatMap(date=>modes.map(stationMarking=>({
  id:`${method}-${date}-${stationMarking}`,method,request:{...base,date,stationMarking}
 })))),
 ...[1,3,9,19].flatMap(harmonic=>['perObject','byAspect','wholeSign','wholeSignMoiety'].map(orbSystem=>({
  id:`harmonic-${harmonic}-${orbSystem}`,method:'harmonic',request:{...base,harmonic,orbSystem,strongRecption:false,luminaryOrbBonus:30,orbScale:0.8}
 }))),
 ...['harmonic','draconic','relocation'].map(method=>({id:`selected-${method}`,method,request:{...base,objlists:['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds'],stationMarking:'absSpeed'}})),
];
const cases=[];let feral=0,s=0,d=0;
for(const {id,method,request} of [...source.cases,...extra]){
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();const actual=result.chart?.chart?.objects;
 if(!response.ok||!Array.isArray(actual))throw Error(`invalid reference ${id}`);
 const objects=actual.map(obj=>Object.fromEntries([['id',obj.id],...['feral','stationState'].filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]])]));
 feral+=objects.filter(x=>x.feral===true).length;
 s+=objects.filter(x=>x.stationState==='S').length;d+=objects.filter(x=>x.stationState==='D').length;
 cases.push({id,method,request,objects});
}
if(!feral||!s||!d)throw Error(`oracle lacks positive states: feral=${feral}, S=${s}, D=${d}`);
await writeFile('rust/horosa-western/test-data/direction-derived-feral-station-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,feral,s,d}));
