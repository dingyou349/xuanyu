import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src/utils/triplicityRulers.js';
const plugin={name:'snapshot-stub',setup(b){b.onResolve({filter:/^\.\/astroAiSnapshot$/},()=>({path:'s',namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const buildPredictiveBirthHeaderLines=()=>[]; export const buildCurrentMomentLines=()=>[]; export const buildMethodNoteLines=()=>[];'}));}};
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/triplicity-reference-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/astro/triplicityRulers.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/triplicity-mobile-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url),ref=require(resolve('.data/triplicity-reference-v313.cjs')),local=require(resolve('.data/triplicity-mobile-v313.cjs'));
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const base=[['Sun',15,1],['Moon',100,2],['Mercury',160,3],['Venus',330,4],['Mars',285,5],['Jupiter',95,7],['Saturn',200,12]].map(([id,lon,house])=>({id,lon,house,movedir:id==='Saturn'?'Retrograde':'Direct'}));
const failures=[];let comparisons=0;
for(const zone of ['UTC','Asia/Shanghai','America/New_York'])for(const birth of ['1990-01-01 12:00:00','2000-02-29 23:34:56','-0044-03-15 12:00:00','1500-02-29 12:00:00','1582-10-04 12:00:00',''])for(const sign of signs)for(const isDiurnal of [true,false])for(const system of ['Dorothean','Ptolemaic','PtolemaicWaterVariant'])for(const division of ['thirds','halves'])for(const lifespan of [30,75,75.5,120]){
 process.env.TZ=zone;
 const lum=isDiurnal?'Sun':'Moon';
 const objects=base.map(o=>o.id===lum?{...o,sign,lon:signs.indexOf(sign)*30+15}:o);
 const input={params:{birth},chart:{objects,isDiurnal}},opts={system,division,lifespan};
 const a=ref.buildTriplicityPeriods(input,opts),b=local.buildTriplicityPeriods(input,opts);
 comparisons++;
 if(JSON.stringify(a)!==JSON.stringify(b))failures.push({zone,birth,sign,isDiurnal,system,division,lifespan,reference:a,local:b});
}
console.log(JSON.stringify({comparisons,failureCount:failures.length,failures:failures.slice(0,2)},null,2));
if(failures.length)process.exitCode=1;
