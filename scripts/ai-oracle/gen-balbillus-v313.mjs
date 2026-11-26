/** Execute the installed 3.13 source as an independent Balbillus oracle.
 * Run from the repository root: node scripts/ai-oracle/gen-balbillus-v313.mjs
 * Snapshot helpers are intentionally stubbed on both sides; this fixture covers
 * the complete Balbillus-owned text, tree, option table and dates, not the shared
 * birth/current/method-note helpers. The original Moment implementation is used.
 */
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
const original=path.join(source,'utils/balbillus.js');
const years=path.join(source,'utils/timeLordYears.js');
const temp=mkdtempSync(path.join(tmpdir(),'balbillus-313-'));
try{
 const outfile=path.join(temp,'oracle.cjs');
 const compiled=await build({entryPoints:[original],bundle:true,platform:'node',format:'cjs',outfile,write:false,
  plugins:[{name:'isolate-snapshot-helpers',setup(b){
   b.onResolve({filter:/^\.\/astroAiSnapshot$/},args=>args.importer===original?{path:'snapshot',namespace:'stub'}:undefined);
   b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const buildPredictiveBirthHeaderLines=()=>[]; export const buildCurrentMomentLines=()=>[]; export const buildMethodNoteLines=()=>[];',loader:'js'}));
  }}],logLevel:'silent'});
 writeFileSync(outfile,compiled.outputFiles[0].contents);
 const ref=requireWeb(outfile);
 const charts=[
  {name:'leap',params:{birth:'2000-02-29 12:00:00'},chart:{objects:[['Sun',18.999],['Moon',33],['Mercury',359.999],['Venus',0],['Mars',298.001],['Jupiter',104.999],['Saturn',201]].map(([id,lon])=>({id,lon}))}},
  {name:'reform',params:{birth:'1582-10-04 12:00:00'},chart:{objects:[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',280]].map(([id,lon])=>({id,lon}))}},
  {name:'bce',params:{birth:'-0044-03-15 12:00:00'},chart:{objects:[['Sun',359.9],['Moon',0.1],['Mercury',29.99],['Venus',30],['Mars',180],['Jupiter',105],['Saturn',200.99]].map(([id,lon])=>({id,lon}))}},
  {name:'legacy-sample',params:{birth:'2000-01-01 12:00:00'},chart:{objects:[['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',280]].map(([id,lon])=>({id,lon}))}},
 ];
 const options=[];
 for(const yearType of Object.keys(ref.BALBILLUS_YEAR_TYPES))for(const mode of ['nearest','forward'])for(const subRule of ['once','cycle','fill'])
  options.push({yearType,mode,subRule,startPlanet:'Sun'});
 for(const startPlanet of ['Moon','Mercury','Venus','Mars','Jupiter','Saturn'])options.push({yearType:'solar',mode:'nearest',subRule:'once',startPlanet});
 const pick=n=>({key:n.key,planet:n.planet,level:n.level,startDays:n.startDays,durDays:n.durDays,startDate:n.startDate,durYears:n.durYears,isLeaf:n.isLeaf});
 const cases=[];
 for(const chart of charts)for(const opts of options){
  if(chart.name==='legacy-sample'&&(opts.yearType!=='solar'||opts.subRule!=='once'||opts.startPlanet!=='Sun'))continue;
  const ctx=ref.buildBalbillusContext(chart,opts),roots=ref.buildBalbillusRoots(ctx);
  const children=roots.slice(0,3).map(n=>ref.buildBalbillusChildren(ctx,n));
  const grandchildren=children[0]?.[0]?ref.buildBalbillusChildren(ctx,children[0][0]):[];
  cases.push({chart:chart.name,opts,order:ctx.order,roots:roots.map(pick),children:children.map(ns=>ns.map(pick)),grandchildren:grandchildren.map(pick),
   ...(chart.name==='leap'&&opts.startPlanet==='Sun'?{snapshot:ref.buildBalbillusSnapshotText(chart,opts)}:{})});
 }
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const fixture={version:'3.13.0',sources:{'utils/balbillus.js':hash(original),'utils/timeLordYears.js':hash(years)},yearTypes:ref.BALBILLUS_YEAR_TYPES,charts,cases};
 const out=path.join(root,'web/tests/fixtures/balbillus-v313-oracle.json');
 writeFileSync(out,JSON.stringify(fixture)+'\n');
 console.log(`Wrote ${cases.length} reference cases to ${out}`);

 // One full, frozen-clock snapshot additionally executes the original shared
 // predictive helpers. The slice excludes their unrelated React UI imports.
 const helper=path.join(source,'utils/astroAiSnapshot.js');
 const helperText=readFileSync(helper,'utf8');
 const start=helperText.indexOf('export function buildPredictiveBirthLines(');
 if(start<0)throw new Error('Reference snapshot helper not found');
 const fullOut=path.join(temp,'full.cjs');
 const full=await build({entryPoints:[original],bundle:true,platform:'node',format:'cjs',outfile:fullOut,write:false,
  loader:{'.js':'jsx'},plugins:[{name:'reference-snapshot-tail',setup(b){
   b.onResolve({filter:/^\.\/astroAiSnapshot$/},args=>args.importer===original?{path:'snapshot',namespace:'tail'}:undefined);
   b.onLoad({filter:/.*/,namespace:'tail'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:
    `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${helperText.slice(start)}`}));
  }}],logLevel:'silent'});
 writeFileSync(fullOut,full.outputFiles[0].contents);
 const reference=requireWeb(fullOut),inputs=JSON.parse(readFileSync(path.join(root,'web/tests/fixtures/ai-minor-fixtures.json'),'utf8'));
 const RealDate=Date,fixed=RealDate.parse(inputs.frozenNow),oldTz=process.env.TZ;
 class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
 globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
 const expected=reference.buildBalbillusSnapshotText(inputs.cases.balbillus.chartObj,{});
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const fullFixture={note:'3.13 reference builder, civilMoment, real moment and reference predictive helpers; Asia/Shanghai clock',
  frozenNow:inputs.frozenNow,sourceSha256:hash(original),snapshotHelperSha256:hash(helper),expected,expectedSha256:createHash('sha256').update(expected).digest('hex')};
 const fullPath=path.join(root,'web/tests/fixtures/ai-balbillus-v313-oracle.json');
 writeFileSync(fullPath,JSON.stringify(fullFixture,null,2)+'\n');
 console.log(`Wrote full snapshot to ${fullPath}`);
}finally{rmSync(temp,{recursive:true,force:true});}
