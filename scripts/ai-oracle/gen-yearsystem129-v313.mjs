/** Build independent fixtures by running the installed 3.13 129-year source. */
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const requireWeb=createRequire(path.join(root,'web/package.json'));
const {build}=requireWeb('esbuild');
const source=process.env.HOROSA_ORIGINAL_SRC||path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const original=path.join(source,'utils/yearSystem129.js');
const helper=path.join(source,'utils/astroAiSnapshot.js');
const temp=mkdtempSync(path.join(tmpdir(),'year129-313-'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const makeChart=(name,birth,isDiurnal,positions)=>({name,params:{birth,zone:'+08:00',lon:120,lat:30},chart:{isDiurnal,objects:positions.map(([id,lon])=>({id,lon}))}});
const charts=[
 makeChart('leap-day','2000-02-29 12:00:00',true,[['Sun',215.5451],['Moon',73.5725],['Mercury',229.4145],['Venus',207.8709],['Mars',137.0786],['Jupiter',143.9438],['Saturn',9.4822]]),
 makeChart('reform-night','1582-10-04 12:00:00',false,[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',280]]),
 makeChart('bce','-0044-03-15 12:00:00',true,[['Sun',359.9],['Moon',0.1],['Mercury',29.99],['Venus',30],['Mars',180],['Jupiter',105],['Saturn',200.99]]),
];
try{
 const outfile=path.join(temp,'oracle.cjs');
 const compiled=await build({entryPoints:[original],bundle:true,platform:'node',format:'cjs',outfile,write:false,
  plugins:[{name:'isolate-snapshot-helpers',setup(b){
   b.onResolve({filter:/^\.\/astroAiSnapshot$/},args=>args.importer===original?{path:'snapshot',namespace:'stub'}:undefined);
   b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const buildPredictiveBirthHeaderLines=()=>[]; export const buildCurrentMomentLines=()=>[]; export const buildMethodNoteLines=()=>[];',loader:'js'}));
  }}],logLevel:'silent'});
 writeFileSync(outfile,compiled.outputFiles[0].contents);
 const ref=requireWeb(outfile),options=[];
 for(const yearType of Object.keys(ref.YS129_YEAR_TYPES))for(const order of Object.keys(ref.YS129_ORDERS))for(const subRule of Object.keys(ref.YS129_SUB_RULES))
  options.push({yearType,order,subRule,startPlanet:'Sun'});
 for(const startPlanet of ref.YS129_START_OPTIONS.filter(p=>p!=='Sun'))
  options.push({yearType:'solar',order:'zodiacal',subRule:'days',startPlanet});
 const cases=[];
 for(const chart of charts)for(const opts of options){
  const result=ref.computeYearSystem129(chart,opts);
  cases.push({chart:chart.name,opts,order:result.order,rows:result.rows,optionsLine:ref.yearSystem129OptionsLine(chart,opts)});
 }
 const out=path.join(root,'web/tests/fixtures/yearsystem129-v313-oracle.json');
 writeFileSync(out,JSON.stringify({version:'3.13.0',sources:{'utils/yearSystem129.js':hash(original),'utils/timeLordYears.js':hash(path.join(source,'utils/timeLordYears.js'))},charts,cases})+'\n');
 console.log(`Wrote ${cases.length} independent 129-year cases to ${out}`);

 const helperText=readFileSync(helper,'utf8'),start=helperText.indexOf('export function buildPredictiveBirthLines(');
 if(start<0)throw new Error('Reference snapshot helper not found');
 const fullOut=path.join(temp,'full.cjs');
 const full=await build({entryPoints:[original],bundle:true,platform:'node',format:'cjs',outfile:fullOut,write:false,loader:{'.js':'jsx'},
  plugins:[{name:'reference-snapshot-tail',setup(b){
   b.onResolve({filter:/^\.\/astroAiSnapshot$/},args=>args.importer===original?{path:'snapshot',namespace:'tail'}:undefined);
   b.onLoad({filter:/.*/,namespace:'tail'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:`import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${helperText.slice(start)}`}));
  }}],logLevel:'silent'});
 writeFileSync(fullOut,full.outputFiles[0].contents);
 const reference=requireWeb(fullOut),frozenNow='2026-10-18T04:00:00.000Z',opts={startPlanet:'sect',order:'chaldean',yearType:'hellenistic',subRule:'proportional'};
 const RealDate=Date,oldTz=process.env.TZ,fixed=RealDate.parse(frozenNow);
 class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
 globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
 const expected=reference.buildYearSystem129SnapshotText(charts[0],opts);
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const fullPath=path.join(root,'web/tests/fixtures/ai-yearsystem129-v313-oracle.json');
 writeFileSync(fullPath,JSON.stringify({version:'3.13.0',frozenNow,chart:charts[0],opts,sourceSha256:hash(original),snapshotHelperSha256:hash(helper),expected},null,2)+'\n');
 console.log(`Wrote full 129-year snapshot to ${fullPath}`);
}finally{rmSync(temp,{recursive:true,force:true});}
