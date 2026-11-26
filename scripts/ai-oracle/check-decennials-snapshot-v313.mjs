import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const component=resolve(root,'components/astro/AstroDecennials.js'),helper=resolve(root,'utils/astroAiSnapshot.js');
const raw=await readFile(component,'utf8'),start=raw.indexOf('const AI_MODE_L1_ALL'),end=raw.indexOf('class AstroDecennials');
const helperRaw=await readFile(helper,'utf8'),helperStart=helperRaw.indexOf('export function buildPredictiveBirthLines(');
if(start<0||end<0||helperStart<0)throw Error('Reference extraction markers missing');
const imports=`import * as AstroConst from '../../constants/AstroConst';\nimport * as AstroText from '../../constants/AstroText';\nimport { DECENNIAL_START_MODE_SECT_LIGHT, DECENNIAL_ORDER_ZODIACAL, DECENNIAL_ORDER_CHALDEAN, DECENNIAL_DAY_METHOD_VALENS, DECENNIAL_DAY_METHOD_HEPHAISTIO, DECENNIAL_CALENDAR_TRADITIONAL, DECENNIAL_CALENDAR_ACTUAL, DECENNIAL_TRADITIONAL_PLANETS, buildDecennialTimeline, getDecennialCalendarLabel, getDecennialDisplayText, getDecennialNominalHint, getDecennialDayMethodLabel, getDecennialOrderLabel, getDecennialPlanetLongName, getDecennialPlanetShortName, getDecennialStartLabel } from '../../utils/decennials';\nimport {buildCurrentMomentLines,buildMethodNoteLines} from '../../utils/astroAiSnapshot';\n`;
const plugin={name:'reference-helper-tail',setup(b){
 b.onResolve({filter:/astroAiSnapshot$/},()=>({path:'tail',namespace:'snapshot-tail'}));
 b.onLoad({filter:/.*/,namespace:'snapshot-tail'},()=>({resolveDir:dirname(helper),loader:'js',contents:`import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${helperRaw.slice(helperStart)}`}));
}};
await build({stdin:{contents:imports+raw.slice(start,end),resolveDir:dirname(component),sourcefile:component,loader:'jsx'},bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],outfile:'.data/decennials-reference-snapshot-v313.cjs',logLevel:'silent'});
await build({entryPoints:['web/src/ai/original/predictive/decennialsSnapshot.ts'],bundle:true,platform:'node',format:'cjs',loader:{'.js':'jsx'},outfile:'.data/decennials-mobile-snapshot-v313.cjs',logLevel:'silent'});
const require=createRequire(import.meta.url),ref=require(resolve('.data/decennials-reference-snapshot-v313.cjs')),local=require(resolve('.data/decennials-mobile-snapshot-v313.cjs'));
const fixture=JSON.parse(await readFile('web/tests/fixtures/ai-decennials-fixtures.json','utf8'));
const RealDate=Date,fixed=RealDate.parse(fixture.frozenNow);
class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
globalThis.Date=FrozenDate;
const failures=[];let comparisons=0;const saved={};
for(const host of ['UTC','Asia/Shanghai','America/New_York'])for(const [name,entry] of Object.entries(fixture.cases)){
 process.env.TZ=host;
 const a=ref.buildDecennialsSnapshotText(entry.chartObj,entry.opts),b=local.buildDecennialsSnapshotText(entry.chartObj,entry.opts);comparisons++;
 if(host==='Asia/Shanghai')saved[name]={chartObj:entry.chartObj,opts:entry.opts,expected:a};
 if(a!==b){const al=a.split('\n'),bl=b.split('\n');failures.push({host,name,differences:al.map((line,i)=>line!==bl[i]?{index:i,reference:line,local:bl[i]}:null).filter(Boolean).slice(0,3)});}
}
const sha=s=>createHash('sha256').update(s).digest('hex');
await writeFile('.artifacts/direction-decennials-v313/source-snapshot.json',JSON.stringify({note:'Reference installed v3.13 component and timeline; Asia/Shanghai host',frozenNow:fixture.frozenNow,componentSha256:sha(await readFile(component)),helperSha256:sha(await readFile(helper)),cases:saved},null,2)+'\n');
console.log(JSON.stringify({comparisons,failureCount:failures.length,failures:failures.slice(0,12)},null,2));if(failures.length)process.exitCode=1;
