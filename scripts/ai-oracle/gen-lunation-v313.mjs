/** Generate independent fixtures by executing the installed 3.13 source. */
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
const original=path.join(source,'utils/lunationPhase.js');
const helper=path.join(source,'utils/astroAiSnapshot.js');
const temp=mkdtempSync(path.join(tmpdir(),'lunation-313-'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
try{
 const helperText=readFileSync(helper,'utf8');
 const start=helperText.indexOf('export function buildPredictiveBirthLines(');
 if(start<0)throw new Error('Reference snapshot helper not found');
 const outfile=path.join(temp,'oracle.cjs');
 const compiled=await build({entryPoints:[original],bundle:true,platform:'node',format:'cjs',outfile,write:false,
  loader:{'.js':'jsx'},plugins:[{name:'reference-snapshot-tail',setup(b){
   b.onResolve({filter:/^\.\/astroAiSnapshot$/},args=>args.importer===original?{path:'snapshot',namespace:'tail'}:undefined);
   b.onLoad({filter:/.*/,namespace:'tail'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:
    `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${helperText.slice(start)}`}));
  }}],logLevel:'silent'});
 writeFileSync(outfile,compiled.outputFiles[0].contents);
 const ref=requireWeb(outfile);
 const objects=(sun,moon)=>[{id:'Sun',lon:sun},{id:'Moon',lon:moon}];
 const charts=[
  {name:'swiss-1990',params:{birth:'1990-05-18 10:00:00',zone:'+08:00'},chart:{objects:objects(56.885877,330.057698)}},
  {name:'leap-fractional-zone',params:{birth:'2000-02-29 23:45:30',zone:'+05:30'},chart:{objects:objects(359.99,0.01)}},
  {name:'calendar-reform',params:{birth:'1582-10-04 12:00:00',zone:'-04:30'},chart:{objects:objects(12,192)}},
  {name:'bce',params:{birth:'-0044-03-15 08:00:00',zone:'2.5'},chart:{objects:objects(45,315)}},
  {name:'separate-date-time',params:{date:'2000-01-01',time:'12:00:00',zone:'+00:00'},chart:{objects:objects(15,90)}},
  {name:'invalid-zone-fallback',params:{birth:'2000-01-01 12:00:00',zone:'bad'},chart:{objects:objects(15,90)}},
  {name:'missing-birth-fallback',params:{},chart:{objects:objects(15,90)}},
 ];
 const ages=[0,0.5,3,3.3,10,29.5,36.8,90];
 const cases=charts.map(chart=>({name:chart.name,jd:ref.birthJdUtOfChart(chart),
  result:ref.buildLunationPhases(chart,{maxAge:90}),
  ages:ages.map(age=>({age,elong:ref.progressedElongAtAge(chart,age),phase:ref.phaseAtAge(chart,age)}))}));
 const fixture={version:'3.13.0',sourceSha256:hash(original),charts,cases};
 const out=path.join(root,'web/tests/fixtures/lunation-v313-oracle.json');
 writeFileSync(out,JSON.stringify(fixture)+'\n');
 console.log(`Wrote ${cases.length} cases to ${out}`);

 const input=JSON.parse(readFileSync(path.join(root,'web/tests/fixtures/ai-minor-fixtures.json'),'utf8'));
 const RealDate=Date,fixed=RealDate.parse(input.frozenNow),oldTz=process.env.TZ;
 class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
 globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
 const expected=ref.buildLunationPhaseSnapshotText(input.cases.lunationphase.chartObj,{});
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const snapshot={note:'3.13 reference lunar builder, real moment and predictive helpers; Asia/Shanghai clock',
  frozenNow:input.frozenNow,sourceSha256:hash(original),snapshotHelperSha256:hash(helper),expected,
  expectedSha256:createHash('sha256').update(expected).digest('hex')};
 const fullPath=path.join(root,'web/tests/fixtures/ai-lunation-v313-oracle.json');
 writeFileSync(fullPath,JSON.stringify(snapshot,null,2)+'\n');
 console.log(`Wrote full snapshot to ${fullPath}`);
}finally{rmSync(temp,{recursive:true,force:true});}
