// Compare real 3.13 keypoints snapshot text with the native port.
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source=resolve(root,'utils/keypoints120.js');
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
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/keypoints-reference-snapshot-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/astro/keypoints120.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/keypoints-mobile-snapshot-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url);
const ref=require(resolve('.data/keypoints-reference-snapshot-v313.cjs'));
const local=require(resolve('.data/keypoints-mobile-snapshot-v313.cjs'));
const fixtures=JSON.parse(await readFile('web/tests/fixtures/ai-minor-fixtures.json','utf8'));
const RealDate=Date,fixed=RealDate.parse(fixtures.frozenNow);
class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const planets=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'];
const births=['1990-01-01 12:00:00','2000-02-29 23:34:56','-0044-03-15 12:00:00'];
const failures=[];let comparisons=0;
for(const zone of ['UTC','Asia/Shanghai','America/New_York']) for(const birth of births)
 for(const mode of ['soul','body']) for(let releaseSign=0;releaseSign<12;releaseSign++)
  for(const variant of ['full','sparse','signlon','houseMap']) for(const maxAge of [60,120]){
   process.env.TZ=zone;
   const chart=structuredClone(fixtures.cases.keypoints.chartObj);
   chart.params.birth=birth;
   chart.chart.objects=planets.map((id,i)=>{
    const si=id==='Moon'?releaseSign:(i*3+7)%12;
    return variant==='signlon'?{id,sign:signs[si],signlon:15}:{id,lon:si*30+15};
   }).filter(o=>variant!=='sparse'||['Sun','Moon','Saturn'].includes(o.id));
   const asc=releaseSign*30+15;
   if(variant==='houseMap')chart.chart.houseMap={House1:{lon:asc}};
   else chart.chart.objects.push({id:'Asc',lon:asc});
   const opts={mode,maxAge};
   const expected=ref.buildKeypointsSnapshotText(chart,opts);
   const actual=local.buildKeypointsSnapshotText(chart,opts);
   comparisons++;
   if(expected!==actual){
    const a=expected.split('\n'),b=actual.split('\n');
    failures.push({zone,birth,mode,releaseSign,variant,maxAge,differences:a.map((line,i)=>line!==b[i]?{line:i+1,reference:line,local:b[i]}:null).filter(Boolean).slice(0,4)});
   }
  }
const sha=data=>createHash('sha256').update(data).digest('hex');
const report={referenceSourceSha256:sha(await readFile(source)),referenceSnapshotSha256:sha(await readFile(snapshotFile)),frozenNow:fixtures.frozenNow,comparisons,failures};
await mkdir('.artifacts/direction-keypoints-v313',{recursive:true});
await writeFile('.artifacts/direction-keypoints-v313/snapshot.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({comparisons,failures:failures.length,first:failures[0]||null}));
if(failures.length)process.exitCode=1;
