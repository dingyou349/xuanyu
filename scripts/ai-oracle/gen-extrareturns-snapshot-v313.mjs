/** Run the installed 3.13 snapshot builder with actual shared helpers. */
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
const original=path.join(source,'components/astro/AstroExtraReturns.js');
const helper=path.join(source,'utils/astroAiSnapshot.js');
const src=readFileSync(original,'utf8'),shared=readFileSync(helper,'utf8');
const section=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0)throw Error(`Missing section: ${a}`);return s.slice(i,j);};
const constants=section(src,'const BODIES = [','async function fetchReturns(');
let snapshot=section(src,'export async function buildExtraReturnsSnapshotText(', '\nclass AstroExtraReturns');
snapshot=snapshot.replace('export async function buildExtraReturnsSnapshotText(chartObj)', 'export function buildExtraReturnsSnapshotText(chartObj, results)')
 .replace('await fetchReturns(chartObj, b.key, 5)', '(results && results[b.key]) || null');
if(snapshot.includes('await fetchReturns'))throw Error('Could not replace reference fetch');
const tail=shared.indexOf('export function buildPredictiveBirthLines(');
if(tail<0)throw Error('Reference shared helpers missing');
const temp=mkdtempSync(path.join(tmpdir(),'extrareturns-313-'));
try{
 const outfile=path.join(temp,'oracle.cjs');
 const entry=`import * as AstroConst from ${JSON.stringify(path.join(source,'constants/AstroConst'))};
 import * as astroAiSnapshot from 'snapshot-tail';
 const birthHeaderLines=c=>astroAiSnapshot.buildPredictiveBirthHeaderLines(c);
 const currentMomentLines=(c,x)=>astroAiSnapshot.buildCurrentMomentLines(c,x);
 const methodNoteLines=k=>astroAiSnapshot.buildMethodNoteLines(k);
 ${constants}\n${snapshot}`;
 const bundle=await build({stdin:{contents:entry,resolveDir:source,loader:'js'},bundle:true,platform:'node',format:'cjs',outfile,write:false,
  plugins:[{name:'shared-tail',setup(b){b.onResolve({filter:/^snapshot-tail$/},()=>({path:'tail',namespace:'ref'}));
   b.onLoad({filter:/.*/,namespace:'ref'},()=>({resolveDir:path.dirname(helper),loader:'js',contents:
    `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${shared.slice(tail)}`}));}}],logLevel:'silent'});
 writeFileSync(outfile,bundle.outputFiles[0].contents);
 const reference=requireWeb(outfile);
 const fixture=JSON.parse(readFileSync(path.join(root,'web/tests/fixtures/ai-minor-fixtures.json'),'utf8'));
 const input=fixture.cases.extrareturns;
 const RealDate=Date,fixed=RealDate.parse(fixture.frozenNow),oldTz=process.env.TZ;
 class FrozenDate extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
 globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
 const expected=reference.buildExtraReturnsSnapshotText(input.chartObj,input.results);
 const trueChart=structuredClone(input.chartObj);trueChart.params.westNodeType='true';
 const withMissing=structuredClone(input.results);withMissing.Node.returns.push({which:6,found:false});
 const edgeExpected=reference.buildExtraReturnsSnapshotText(trueChart,withMissing);
 globalThis.Date=RealDate;if(oldTz===undefined)delete process.env.TZ;else process.env.TZ=oldTz;
 const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const out=path.join(root,'web/tests/fixtures/ai-extrareturns-v313-oracle.json');
 writeFileSync(out,JSON.stringify({version:'3.13.0',sourceSha256:hash(original),snapshotHelperSha256:hash(helper),
  frozenNow:fixture.frozenNow,expected,expectedSha256:createHash('sha256').update(expected).digest('hex'),
  edge:{chart:trueChart,results:withMissing,expected:edgeExpected}},null,2)+'\n');
 console.log(`Wrote reference snapshots to ${out}`);
}finally{rmSync(temp,{recursive:true,force:true});}
