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
const decks=['cartomancy','sibilla'];
const spreads=['single','three','three_sit','celtic','lenormand_box9'];
const seeds=['','42','source-52-report','扑克牌','Sibilla-2026'];
const settings=[
 {},
 {question:'最近关系如何发展？',showBottomCard:true,showCutCard:true},
 {question:'工作/财富',birth:{year:1988,month:6,day:17,refYear:2026}},
 {question:'重大选择',reversals:true,reversalGen:'all',meaningSystem:'waite'},
 {question:'春季方案',reversals:true,reversalGen:'fingers3',dignities:true,suitElementSwap:true},
 {question:'家人与过去',birth:{year:'1995',month:'9',day:'23',refYear:'2026'},showCutCard:true,
   meaningSystem:'degrees',reversalMode:'retreat'},
 {question:'最先出现',majorsOverlay:true,includeBlank:true,sig:{mode:'manual',manualId:'card_hearts_01'},
   showBottomCard:true,verdictMode:'numeric'},
 {question:'最终结果',reversals:false,variant:'C',showCorrespondences:true,
   meaningSystem:'waite',reversalMode:'blocked'}
];
const j=x=>JSON.parse(JSON.stringify(x));
const cases=[];
for(const deckId of decks)for(const spreadType of spreads.filter(x=>deckId==="cartomancy"||x!=="celtic"))
for(const seed of seeds)for(const opts of settings){
 const reading=j(read.buildReading(deckId,spreadType,seed,opts));
 for(const clarifier of [false,true]){
  const full=report.buildReadingText(reading,null,{clarifier});
  cases.push({deckId,spreadType,seed,settings:opts,clarifier,reading,expectedFull:full});
 }
}
const hashes=Object.fromEntries(['engine/reading.js','engine/reportText.js',
 'engine/verdict.js','decks/cartomancy.js','decks/sibilla.js']
 .map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const outpath=path.resolve(here,'../web/src-tauri/test-data/tarot-oracle52-full-report-original-oracle.json');
fs.writeFileSync(outpath,JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,celtic:cases.filter(x=>x.spreadType==='celtic').length,
  box9:cases.filter(x=>x.spreadType==='lenormand_box9').length,
  three:cases.filter(x=>x.spreadType==='three').length,
  sample:cases[0].expectedFull.slice(0,700),hashes}));
