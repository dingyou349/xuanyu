import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/keypoints120.js';
const plugin={name:'snapshot-stub',setup(b){b.onResolve({filter:/^\.\/astroAiSnapshot$/},()=>({path:'s',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const buildPredictiveBirthHeaderLines=()=>[]; export const buildCurrentMomentLines=()=>[]; export const buildMethodNoteLines=()=>[];'}));}};
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/keypoints-reference-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/astro/keypoints120.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/keypoints-mobile-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url),ref=require(resolve('.data/keypoints-reference-v313.cjs')),local=require(resolve('.data/keypoints-mobile-v313.cjs'));
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const planets=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
let comparisons=0;const failures=[];
for(const mode of ['soul','body'])for(let releaseSign=0;releaseSign<12;releaseSign++)for(const offset of [0,1,7,11])for(const variant of ['full','sparse','signlon','houseMap'])for(const maxAge of [30,60,90,120]){
 const objects=planets.map((id,index)=>{
  const signIndex=id==='Moon'?releaseSign:(index*3+offset)%12;
  return variant==='signlon'?{id,sign:signs[signIndex],signlon:15}:{id,lon:signIndex*30+15};
 }).filter(o=>variant!=='sparse'||['Sun','Moon','Saturn'].includes(o.id));
 const asc=releaseSign*30+15;
 if(variant!=='houseMap')objects.push({id:'Asc',lon:asc});
 const chart={objects,...(variant==='houseMap'?{houseMap:{House1:{lon:asc}}}:{})};
 const input={params:{birth:'1990-01-01 12:00:00'},chart},opts={mode,maxAge};
 const a=ref.buildKeypoints(input,opts),b=local.buildKeypoints(input,opts);comparisons++;
 if(JSON.stringify(a)!==JSON.stringify(b))failures.push({mode,releaseSign,offset,variant,maxAge,reference:a,local:b});
}
console.log(JSON.stringify({comparisons,failureCount:failures.length,failures:failures.slice(0,1)},null,2));
if(failures.length)process.exitCode=1;
