// Compare real 3.13 triplicity snapshot text with the native port.
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source=resolve(root,'utils/triplicityRulers.js');
const snapshotFile=resolve(root,'utils/astroAiSnapshot.js');
const raw=await readFile(snapshotFile,'utf8');
const start=raw.indexOf('export function buildPredictiveBirthLines(');
if(start<0)throw Error('Reference predictive snapshot helper missing');
const plugin={name:'reference-snapshot-tail',setup(b){
 b.onResolve({filter:/^\.\/astroAiSnapshot$/},()=>({path:'snapshot',namespace:'snapshot-tail'}));
 b.onLoad({filter:/.*/,namespace:'snapshot-tail'},()=>({
  resolveDir:dirname(snapshotFile),loader:'js',contents:`import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${raw.slice(start)}`,
 }));
}};
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/triplicity-reference-snapshot-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/astro/triplicityRulers.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/triplicity-mobile-snapshot-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url);
const ref=require(resolve('.data/triplicity-reference-snapshot-v313.cjs'));
const local=require(resolve('.data/triplicity-mobile-snapshot-v313.cjs'));
const fixtures=JSON.parse(await readFile('web/tests/fixtures/ai-minor-fixtures.json','utf8'));
const RealDate=Date,fixed=RealDate.parse(fixtures.frozenNow);
class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const failures=[];let comparisons=0;
for(const [index,sign] of signs.entries()) for(const isDiurnal of [true,false])
 for(const system of ['Dorothean','Ptolemaic','PtolemaicWaterVariant'])
  for(const division of ['thirds','halves']) for(const lifespan of [30,75.5,120]){
   const chart=structuredClone(fixtures.cases.triplicityrulers.chartObj);
   chart.chart.isDiurnal=isDiurnal;
   const luminary=chart.chart.objects.find(o=>o.id===(isDiurnal?'Sun':'Moon'));
   luminary.sign=sign;luminary.lon=index*30+15;luminary.signlon=15;
   const options={system,division,lifespan};
   const expected=ref.buildTriplicityRulersSnapshotText(chart,options);
   const actual=local.buildTriplicityRulersSnapshotText(chart,options);
   comparisons++;
   if(expected!==actual){
    const a=expected.split('\n'),b=actual.split('\n');
    failures.push({sign,isDiurnal,...options,differences:a.map((line,i)=>line!==b[i]?{line:i+1,reference:line,local:b[i]}:null).filter(Boolean).slice(0,4)});
   }
  }
const sha=data=>createHash('sha256').update(data).digest('hex');
const report={referenceSourceSha256:sha(await readFile(source)),referenceSnapshotSha256:sha(await readFile(snapshotFile)),frozenNow:fixtures.frozenNow,comparisons,failures};
await mkdir('.artifacts/direction-triplicity-v313',{recursive:true});
await writeFile('.artifacts/direction-triplicity-v313/snapshot.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({comparisons,failures:failures.length,first:failures[0]||null}));
if(failures.length)process.exitCode=1;
