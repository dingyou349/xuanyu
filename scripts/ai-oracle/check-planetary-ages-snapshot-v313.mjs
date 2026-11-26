// Compare real 3.13 planetary ages snapshot text with the native port.
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source=resolve(root,'utils/planetaryAges.js');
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
await build({entryPoints:[source],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/planetary-ages-reference-snapshot-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/predictive/planetaryAgesSnapshot.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/planetary-ages-mobile-snapshot-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url);
const ref=require(resolve('.data/planetary-ages-reference-snapshot-v313.cjs'));
const local=require(resolve('.data/planetary-ages-mobile-snapshot-v313.cjs'));
const fixtures=JSON.parse(await readFile('web/tests/fixtures/ai-minor-fixtures.json','utf8'));
const RealDate=Date,fixed=RealDate.parse(fixtures.frozenNow);
class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
const births=['2024-10-19 00:00:00','2018-10-19 00:00:00','2008-10-19 00:00:00','1996-10-19 00:00:00','1976-10-19 00:00:00','1966-10-19 00:00:00','1946-10-19 00:00:00','2000-02-29 23:34:56','-0044-03-15 12:00:00','1500-02-29 12:00:00','1582-10-04 12:00:00',''];
const failures=[];let comparisons=0;
for(const zone of ['UTC','Asia/Shanghai','America/New_York']) for(const birth of births){
 process.env.TZ=zone;
 const chart=structuredClone(fixtures.cases.triplicityrulers.chartObj);
 chart.params.birth=birth;
 const expected=ref.buildPlanetaryAgesSnapshotText(chart);
 const actual=local.buildPlanetaryAgesSnapshotText(chart);
 comparisons++;
 if(expected!==actual){
  const a=expected.split('\n'),b=actual.split('\n');
  failures.push({zone,birth,differences:a.map((line,i)=>line!==b[i]?{line:i+1,reference:line,local:b[i]}:null).filter(Boolean).slice(0,4)});
 }
}
const sha=data=>createHash('sha256').update(data).digest('hex');
const report={referenceSourceSha256:sha(await readFile(source)),referenceSnapshotSha256:sha(await readFile(snapshotFile)),frozenNow:fixtures.frozenNow,comparisons,failures};
await mkdir('.artifacts/direction-planetary-ages-v313',{recursive:true});
await writeFile('.artifacts/direction-planetary-ages-v313/snapshot.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({comparisons,failures:failures.length,first:failures[0]||null}));
if(failures.length)process.exitCode=1;
