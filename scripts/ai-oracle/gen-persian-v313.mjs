/** Execute the installed 3.13 Persian builder with its original calendar and snapshot helpers. */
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
const original=path.join(source,'components/astro/AstroPersianDirected.js');
const helper=path.join(source,'utils/astroAiSnapshot.js');
const src=readFileSync(original,'utf8'),shared=readFileSync(helper,'utf8');
const begin=src.indexOf('const RATE = '),end=src.indexOf('\nclass AstroPersianDirected',begin);
const tail=shared.indexOf('export function buildPredictiveBirthLines(');
if(begin<0||end<0||tail<0)throw Error('Reference sections missing');
const temp=mkdtempSync(path.join(tmpdir(),'persian-313-'));
try{
 const outfile=path.join(temp,'oracle.cjs');
 const entry=`import moment from 'moment';
 import {momentOfCivilDateTimeStr,civilDateAfterDays} from ${JSON.stringify(path.join(source,'utils/civilMoment'))};
 import * as AstroConst from ${JSON.stringify(path.join(source,'constants/AstroConst'))};
 import * as AstroText from ${JSON.stringify(path.join(source,'constants/AstroText'))};
 import * as astroAiSnapshot from 'snapshot-tail';
 const birthHeaderLines=c=>astroAiSnapshot.buildPredictiveBirthHeaderLines(c);
 const currentMomentLines=(c,x)=>astroAiSnapshot.buildCurrentMomentLines(c,x);
 const methodNoteLines=k=>astroAiSnapshot.buildMethodNoteLines(k);
 ${src.slice(begin,end)}`;
 const bundle=await build({stdin:{contents:entry,resolveDir:source,loader:'js'},bundle:true,platform:'node',format:'cjs',outfile,write:false,
  plugins:[{name:'shared-tail',setup(b){b.onResolve({filter:/^snapshot-tail$/},()=>({path:'tail',namespace:'ref'}));
   b.onLoad({filter:/.*/,namespace:'ref'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:
    `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${shared.slice(tail)}`}));}}],logLevel:'silent'});
 writeFileSync(outfile,bundle.outputFiles[0].contents);
 const reference=requireWeb(outfile);
 const fixture=JSON.parse(readFileSync(path.join(root,'web/tests/fixtures/ai-minor-fixtures.json'),'utf8'));
 const RealDate=Date,fixed=RealDate.parse(fixture.frozenNow),oldTz=process.env.TZ;
 class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
 globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
 const expected=reference.buildPersianDirectedSnapshotText(fixture.cases.persiandirected.chartObj,{rateKey:'persian',direction:'direct'});
 const cases=[];
 for(const birth of ['1990-05-18 00:00:00','1582-10-04 12:00:00','-0001-12-31 06:00:00']){
  const chart={params:{birth},chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:.142}],houses:[{lon:30}]}};
  for(const rate of ['persian','prophected','naibod'])for(const direction of ['direct','converse'])
   cases.push({chart,rate,direction,hits:reference.buildPersianHits(chart,rate,5,direction),age:reference.directedAgeYears(birth,'0001-01-02 06:00:00')});
 }
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const out=path.join(root,'web/tests/fixtures/ai-persian-v313-oracle.json');
 writeFileSync(out,JSON.stringify({version:'3.13.0',sourceSha256:hash(original),snapshotHelperSha256:hash(helper),calendarHelperSha256:hash(path.join(source,'utils/civilMoment.js')),frozenNow:fixture.frozenNow,expected,expectedSha256:createHash('sha256').update(expected).digest('hex'),cases},null,2)+'\n');
 console.log(`Wrote reference snapshot and ${cases.length} calendar/rate cases to ${out}`);
}finally{rmSync(temp,{recursive:true,force:true});}
