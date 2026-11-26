// Original StarQue Tarot timing five-method *executed* oracle & static rules.
// Golden test output is sourced solely by bundled original source JS.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];
if(!root)throw Error('Pass original StarQue tarot component directory');
const sha=x=>createHash('sha256').update(x).digest('hex');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s,'utf8').digest('hex')})};}}};";
const plugin={name:'node-forge-sha256-bridge',setup(build){
 build.onResolve({filter:/^node-forge$/},()=>({path:'bridge',namespace:'starque-sha256'}));
 build.onLoad({filter:/.*/,namespace:'starque-sha256'},()=>({contents:shim,loader:'js'}));
}};
async function source(relative){
 const fname=path.join(root,relative);
 const out=await esbuild.build({entryPoints:[fname],bundle:true,platform:'node',
  format:'cjs',target:'node22',write:false,plugins:[plugin],logLevel:'silent'});
 const module={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,
  {module,exports:module.exports,require},{filename:fname,timeout:15000});
 return module.exports;
}
const [core,corr,timing,reading]=await Promise.all([
 source('decks/core78.js'),source('decks/correspondences.js'),
 source('engine/timingMethods.js'),source('engine/reading.js')
]);
const j=x=>JSON.parse(JSON.stringify(x));
const cards=j(core.CORE78);
if(cards.length!==78||timing.TIMING_METHODS.length!==5)throw Error('Source count changed');
const signs=Object.keys(corr.SIGN_CN);
const signRanges=Object.fromEntries(signs.map(s=>[s,corr.signDateRange(s)]));
const rules={
 sourceSha256:sha(fs.readFileSync(path.join(root,'engine/timingMethods.js'))),
 sourceCorrespondencesSha256:sha(fs.readFileSync(path.join(root,'decks/correspondences.js'))),
 seasonCourts:j(timing.SEASON_COURTS),seasonCn:j(timing.SEASON_CN),
 signCn:j(corr.SIGN_CN),planetCn:j(corr.PLANET_CN),
 planetWeekday:j(corr.PLANET_WEEKDAY),signRanges,
 decanDate:j(corr.DECAN_DATE),decan:j(corr.DECAN),
 courtSpanSigns:j(corr.COURT_SPAN_SIGNS),
 aceQuadrantSigns:j(corr.ACE_QUADRANT_SIGNS),
 timingMethods:j(timing.TIMING_METHODS)
};
const seeds=['','42','星阙-原始计时','timing-C'];
const spreads=['single','three','celtic','first_reversal'];
const cases=[];
for(const deckId of ['rws','tdm','thoth','golden_dawn'])
for(const spreadType of spreads)
for(const seed of seeds)
for(const includeBlank of [false,true]){
 const settings={includeBlank,reversals:true,timingUnit:seed==='42'?'月':seed===''?'天':'周'};
 const sourceReading=reading.buildReading(deckId,spreadType,seed,settings);
 for(const method of timing.TIMING_METHODS){
  const expected=timing.computeTimingLines(sourceReading,
    includeBlank?[...cards,core.makeBlankCard(78)]:cards,method,
    {unit:settings.timingUnit});
  cases.push({deckId,spreadType,seed,settings,method,expected:j(expected)});
 }
}
const decanCases=[...cards,core.makeBlankCard(78)].map(card=>({
 cardId:card.id,expected:timing.decanTimingOf(card)
}));
const aceCases=[];
for(const seed of [...seeds,'ace-A','ace-B','ace-C','春夏','winter-date']){
 for(const includeBlank of [false,true]){
  aceCases.push({seed,includeBlank,
    expected:j(timing.aceHuntTiming(includeBlank?[...cards,core.makeBlankCard(78)]:cards,seed))});
 }
}
function write(relative,obj){
 fs.writeFileSync(path.resolve(here,relative),JSON.stringify(obj,null,2)+'\n');
}
write('../web/src-tauri/src/tarot_timing_rules_original.json',rules);
write('../web/src-tauri/test-data/tarot-timing-original-oracle.json',{
 timingSourceSha256:rules.sourceSha256,sourceCorrespondencesSha256:rules.sourceCorrespondencesSha256,
 cases,decanCases,aceCases,
});
console.log(JSON.stringify({timingCases:cases.length,decanCases:decanCases.length,
 aceCases:aceCases.length,sha256:rules.sourceSha256}));
