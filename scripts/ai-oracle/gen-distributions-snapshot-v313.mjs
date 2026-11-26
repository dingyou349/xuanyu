/** Freeze snapshot text by executing the 3.13 reference UI source and helpers. */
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
const original=path.join(source,'components/astro/AstroDistributions.js');
const helper=path.join(source,'utils/astroAiSnapshot.js');
const options=path.join(source,'utils/distributionsOptions.js');
const src=readFileSync(original,'utf8'),shared=readFileSync(helper,'utf8');
const section=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error(`Missing section ${a}`);return s.slice(i,j);};
const helpers=section(src,'function distName(', '// 请求体')+section(src,'function rowAt(', '// 界推运 AI 快照');
const snapshot=section(src,'export function buildDistributionsSnapshotFromResult(', 'const SETTING_KEYS');
const tail=shared.indexOf('export function buildPredictiveBirthLines(');
if(tail<0)throw Error('Reference shared helpers missing');
const temp=mkdtempSync(path.join(tmpdir(),'distributions-313-'));
try{
 const outfile=path.join(temp,'oracle.cjs');
 const entry=`import * as AstroText from ${JSON.stringify(path.join(source,'constants/AstroText'))};
 import {civilInstantMsOfStr} from ${JSON.stringify(path.join(source,'utils/dateStrSafe'))};
 import {normalizeDistSettings,distSettingsLine,partnerAspectText} from ${JSON.stringify(options)};
 import * as astroAiSnapshot from 'snapshot-tail';
 const birthHeaderLines=c=>astroAiSnapshot.buildPredictiveBirthHeaderLines(c);
 const currentMomentLines=(c,x)=>astroAiSnapshot.buildCurrentMomentLines(c,x);
 const methodNoteLines=k=>astroAiSnapshot.buildMethodNoteLines(k);
 ${helpers}\n${snapshot}`;
 const bundle=await build({stdin:{contents:entry,resolveDir:source,loader:'js'},bundle:true,platform:'node',format:'cjs',outfile,write:false,
  plugins:[{name:'shared-tail',setup(b){b.onResolve({filter:/^snapshot-tail$/},()=>({path:'tail',namespace:'ref'}));
   b.onLoad({filter:/.*/,namespace:'ref'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:
    `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${shared.slice(tail)}`}));}}],logLevel:'silent'});
 writeFileSync(outfile,bundle.outputFiles[0].contents);
 const reference=requireWeb(outfile);
 const fixture=JSON.parse(readFileSync(path.join(root,'rust/horosa-western/test-data/distributions-v313-oracle.json'),'utf8'));
 const selected=[
  ['hangzhou',{},'2026-10-18T04:00:00.000Z'],
  ['hangzhou',{distReleaser:'Moon'},'2026-10-18T04:00:00.000Z'],
  ['sydney-sidereal',{distMethod:'exact',distYear:'julian',distYears:120},'2026-10-18T04:00:00.000Z'],
  ['historical',{},'1535-03-15T04:00:00.000Z'],
 ];
 const RealDate=Date,oldTz=process.env.TZ;process.env.TZ='Asia/Shanghai';
 const cases=selected.map(([profile,opts,frozenNow])=>{
  const p=fixture.profiles.find(x=>x.name===profile).params;
  const found=fixture.cases.find(x=>x.profile===profile&&JSON.stringify(x.settings)===JSON.stringify(opts));
  if(!found)throw Error(`Missing fixture ${profile} ${JSON.stringify(opts)}`);
  const chart={params:{...p,birth:`${p.date.replace(/\//g,'-')} ${p.time}`},chart:{objects:p.objects}};
  const fixed=RealDate.parse(frozenNow);
  class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
  globalThis.Date=FrozenDate;
  return {profile,chart,result:found.expected,opts,frozenNow,expected:reference.buildDistributionsSnapshotFromResult(chart,found.expected,opts)};
 });
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const out=path.join(root,'web/tests/fixtures/ai-distributions-v313-oracle.json');
 writeFileSync(out,JSON.stringify({version:'3.13.0',sourceSha256:hash(original),optionsSha256:hash(options),snapshotHelperSha256:hash(helper),cases})+'\n');
 console.log(`Wrote ${cases.length} reference snapshots to ${out}`);
}finally{rmSync(temp,{recursive:true,force:true});}
