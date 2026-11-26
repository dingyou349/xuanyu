import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const reference='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/planetaryAges.js';
const stubSnapshot={name:'snapshot-only',setup(b){
 b.onResolve({filter:/^\.\/astroAiSnapshot$/},()=>({path:'snapshot',namespace:'stub'}));
 b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const buildPredictiveBirthHeaderLines=()=>[]; export const buildCurrentMomentLines=()=>[]; export const buildMethodNoteLines=()=>[];'}));
}};
await build({entryPoints:[reference],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[stubSnapshot],outfile:'.data/planetary-ages-reference-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/predictive/planetaryAgesSnapshot.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/planetary-ages-mobile-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url);
const ref=require(resolve('.data/planetary-ages-reference-v313.cjs')).buildPlanetaryAges;
const mobile=require(resolve('.data/planetary-ages-mobile-v313.cjs')).buildPlanetaryAges;
const objects=[{id:'Moon',sign:'Cancer',signlon:10.9},{id:'Sun',sign:'Aries',signlon:15.9}];
const localDate=(y,m,d,h=0,minute=0,second=0)=>{const v=new Date(0);v.setFullYear(y,m-1,d);v.setHours(h,minute,second,0);return v;};
const cases=[
 ['2000-01-01 12:00:00',localDate(2004,1,1,11,59,59)],
 ['2000-01-01 12:00:00',localDate(2004,1,1,12)],
 ['2000-02-29 23:30:15',localDate(2026,2,28,23,30,14)],
 ['2000-02-29 23:30:15',localDate(2026,2,28,23,30,15)],
 ['1990/04/12 08:30:00',localDate(2026,10,30,7,22)],
 ['2020-01-31 12:34:56',localDate(2021,2,28,12,34,56)],
 ['2020-01-31 12:34:56',localDate(2020,3,31,10,10)],
 ['2020-03-08 01:45:00',localDate(2021,3,14,3,15)],
 ['-0044-03-15 12:00:00',localDate(-42,3,13,12)],
 ['0050-02-28 12:00:00',localDate(51,2,26,12)],
 ['1500-02-29 12:00:00',localDate(1501,3,12,12)],
 ['1582-10-04 12:00:00',localDate(1582,10,15,12)],
 ['1582-10-10 12:00:00',localDate(2026,1,1)],
 ['2001-02-30',localDate(2026,1,1)],
 ['',localDate(2026,1,1)],
];
for(let y=1970;y<2030;y+=3){
 for(const m of [1,2,3,7,10,12]){
  const birth=`${y}-${String(m).padStart(2,'0')}-${m===2?'28':'30'} 18:45:30`;
  cases.push([birth,localDate(y+4,m,m===2?28:30,18,45,29)],[birth,localDate(y+4,m,m===2?28:30,18,45,30)]);
 }
}
const failures=[];
for(const zone of ['UTC','Asia/Shanghai','America/New_York']){
 process.env.TZ=zone;
 for(const [birth,asOf] of cases){
  // Rebuild the supplied local target after switching zone.
  const target=localDate(asOf.getUTCFullYear(),asOf.getUTCMonth()+1,asOf.getUTCDate(),asOf.getUTCHours(),asOf.getUTCMinutes(),asOf.getUTCSeconds());
  const input={params:{birth},chart:{objects}};
  const expected=ref(input,target),actual=mobile(input,target);
  const a=expected.curAge,b=actual.curAge;
  if((a===null)!==(b===null)||(a!==null&&Math.abs(a-b)>1e-10)||JSON.stringify(expected.bands)!==JSON.stringify(actual.bands)){
   failures.push({zone,birth,target:target.toISOString(),expected,actual});
  }
 }
}
console.log(JSON.stringify({reference,caseCount:cases.length,zones:3,comparisons:cases.length*3,failures:failures.slice(0,10),failureCount:failures.length},null,2));
if(failures.length)process.exitCode=1;
