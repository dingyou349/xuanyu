// Full installed-source rows for the dignity values read by chart and AI.
import {readFile,writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const source=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-status-v313.json','utf8'));
const base={date:'1990/01/04',time:'23:00:00',zone:'+08:00',lat:'30n16',lon:'120e09',hsys:3,harmonic:7};
const day=Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
const night=Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
const boundOptions={
 chaldean:{termsVariant:3},
 custom:{termsVariant:4,customTermsDay:day,customTermsNight:night},
 invalidNight:{termsVariant:4,customTermsDay:day,customTermsNight:[]},
};
const extra=[
 ...[0,1,2,3].map(termsVariant=>({id:`terms-${termsVariant}`,method:'harmonic',request:{...base,termsVariant,leoBoundFirst:true,geminiBoundEmended:true}})),
 ...['Ptolemaic','PtolemaicWaterVariant'].map(triplicity=>({id:`trip-${triplicity}`,method:'draconic',request:{...base,triplicity}})),
 {id:'no-debilities',method:'relocation',request:{...base,dignityDebilities:false,relocLat:'31n14',relocLon:'121e28'}},
 ...['harmonic','draconic','relocation'].map(method=>({id:`node-${method}`,method,request:{...base,nodeExaltation:true,relocLat:'31n14',relocLon:'121e28'}})),
 ...['harmonic','draconic','relocation'].flatMap(method=>['12:00:00','23:00:00'].flatMap(time=>Object.entries(boundOptions).map(([name,options])=>({
  id:`bounds-${method}-${time}-${name}`,method,request:{...base,time,...options,triplicity:'PtolemaicWaterVariant',strongRecption:false,relocLat:'31n14',relocLon:'121e28'}
 })))),
];
const keys=['ruleHouses','exaltHouse','score','dignities','selfDignity','isPeregrining','governSign','governPlanets','moonPhase'];
const cases=[];
for(const {id,method,request} of [...source.cases,...extra]){
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();
 if(!response.ok||!Array.isArray(result.chart?.chart?.objects))throw Error(`invalid reference ${id}`);
 const objects=result.chart.chart.objects.map(obj=>Object.fromEntries([['id',obj.id],...keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]])]));
 cases.push({id,method,request,objects});console.log(id,objects.length);
}
await writeFile('rust/horosa-western/test-data/direction-derived-dignity-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
