// Original StarQue report oracle: actually execute JS reading + reportText
// for 52-card Cartomancy/Sibilla. Frozen expectations only read in Rust tests.
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url),esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];if(!root)throw Error('Original StarQue tarot root required');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const plugin={name:'source-sha256',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'sha',namespace:'sha'}));
 b.onLoad({filter:/.*/,namespace:'sha'},()=>({contents:shim,loader:'js'}));
}};
async function source(rel){
 const abs=path.join(root,rel);
 const out=await esbuild.build({entryPoints:[abs],bundle:true,platform:'node',format:'cjs',
 target:'node22',write:false,plugins:[plugin],logLevel:'silent'});
 const mod={exports:{}};vm.runInNewContext(out.outputFiles[0].text,
  {module:mod,exports:mod.exports,require},{filename:abs,timeout:20000});
 return mod.exports;
}
const [read,report,reg]=await Promise.all([
 source('engine/reading.js'),source('engine/reportText.js'),source('engine/deckRegistry.js')
]);
const decks=['etteilla'];
const spreads=['single','three','three_sit','horseshoe','celtic','relation','first_reversal'];
const seeds=['source-etteilla-settings','739'];
const settings=[
 {reversals:false,question:'Without reversals'},
 {sig:{mode:'etteilla',gender:'male'},showCutCard:true},
 {sig:{mode:'etteilla',gender:'female'},showBottomCard:true},
 {birth:{year:1987,month:4,day:17,refYear:2026},showCutCard:true},
 {timingMethod:'major_number',verdictMode:'numeric',quintMode:'fool22'},
 {timingMethod:'major_zodiac',verdictMode:'polarity',meaningSystem:'waite'},
 {timingMethod:'decan_full',verdictMode:'weighted_center',reversalGen:'fingers3'},
 {timingMethod:'ace_hunt',showCutCard:true,showBottomCard:true},
 {courtElementSystem:'alt',courtZodiacSystem:'simple',showCorrespondences:true},
 {reversalMode:'retreat',showBottomCard:true},
 {dignities:true,majorsOverlay:true,includeBlank:true},
 {quintMode:'fool22',timingUnit:'day',birth:{year:'1990',month:'8',day:'12',refYear:'2026'}},
 {verdictMode:'anchor',reversalGen:'all',reversals:true}
];const j=x=>JSON.parse(JSON.stringify(x));
const cases=[];
for(const deckId of decks)for(const spreadType of spreads)
for(const seed of seeds)for(const opts of settings){
 const reading=j(read.buildReading(deckId,spreadType,seed,opts));
 for(const clarifier of [false,true]){
  const full=report.buildReadingText(reading,null,{clarifier});
  cases.push({deckId,spreadType,seed,settings:opts,clarifier,reading,expectedFull:full});
 }
}
const hashes=Object.fromEntries(['engine/reading.js','engine/reportText.js',
 'engine/verdict.js','decks/etteilla.js']
 .map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const outpath=path.resolve(here,'../web/src-tauri/test-data/tarot-etteilla-report-settings-original-oracle.json');
fs.writeFileSync(outpath,JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,celtic:cases.filter(x=>x.spreadType==='celtic').length,
  box9:cases.filter(x=>x.spreadType==='lenormand_box9').length,
  three:cases.filter(x=>x.spreadType==='three').length,
  sample:cases[0].expectedFull.slice(0,700),hashes}));
