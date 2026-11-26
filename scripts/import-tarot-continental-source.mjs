// Source-executed Golden oracle for Continental Wirth, BOTA and Egyptian decks.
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
if(!root)throw Error('Pass original components/tarot root');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const bridge={name:'sha-compat',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'sh',namespace:'bridge'}));
 b.onLoad({filter:/.*/,namespace:'bridge'},()=>({contents:shim,loader:'js'}));
}};
async function mod(relative){
 const file=path.join(root,relative);
 const out=await esbuild.build({entryPoints:[file],bundle:true,platform:'node',
 format:'cjs',target:'node22',write:false,plugins:[bridge],logLevel:'silent'});
 const module={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,{module,exports:module.exports,require},{filename:file,timeout:16000});
 return module.exports;
}
const [cont,reader,core,spreads]=await Promise.all([
 mod('decks/continental.js'),mod('engine/reading.js'),
 mod('decks/core78.js'),mod('engine/spreads.js')]);
const j=o=>JSON.parse(JSON.stringify(o));
const decks=Object.fromEntries(cont.CONTINENTAL_DECKS.map(d=>[d.id,j({...d,cards:undefined})]));
const pools=Object.fromEntries(cont.CONTINENTAL_DECKS.map(d=>[d.id,j(d.cards)]));
const names=['wirth','bota','egyptian'];
if(names.some(k=>!decks[k])||pools.wirth.length!==22||pools.bota.length!==78)throw Error('Source deck layout changed');
const cases=[];
const seeds=['','42','original-continent','BOTA seed','金字塔-2026','major only'];
const spreadKeys={
 wirth:['single','three','three_sit','celtic','horseshoe','relation'],
 bota:['single','three','three_sit','celtic','first_reversal','major_causation_7'],
 egyptian:['single','three','three_sit','celtic','horseshoe','relation']
};
// Original registry has 71 keys. Determine a supported major-subset spread
// directly from current source caps to avoid guessing a key.
const extraKey=Object.keys(spreads.SPREADS).find(k=>spreads.SPREADS[k].subset==='majors');
if(extraKey&&decks.bota.caps.spreads.includes(extraKey)){
 spreadKeys.bota[5]=extraKey;
}
const sets=[
 {},
 {reversals:true},
 {reversals:true,reversalGen:'all',showBottomCard:true,showCutCard:true},
 {reversals:true,reversalGen:'fingers3'},
 {showBottomCard:true,showCutCard:true,crossingUpright:false},
 {reversals:true,includeBlank:true,showBottomCard:true},
 {sig:{mode:'manual',manualId:'wands_queen'},includeBlank:true,showBottomCard:true},
 {sig:{mode:'auto',gender:'female',age:26,sign:'aries'},reversals:true},
 {sig:{mode:'auto',gender:'female',age:26,sign:'Aries'},reversals:true},
 {majorsOverlay:true,showBottomCard:true},
];
for(const deckId of names)
for(const spreadType of spreadKeys[deckId])
for(const seed of seeds)
for(const settings of sets){
 const result=reader.buildReading(deckId,spreadType,seed,settings);
 cases.push({deckId,spreadType,seed,settings,expected:j({
  draws:result.draws,restIds:result.restIds,
  bottomCard:result.bottomCard,cutCard:result.cutCard,
  significator:result.significator,
  firstReversal:result.firstReversal,pairs:result.pairs,
  lenormand:result.lenormand,ook:result.ook,
 })});
}
const hashes=Object.fromEntries(['decks/continental.js','engine/reading.js','engine/spreads.js']
 .map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_continental_source.json'),
 JSON.stringify({hashes,decks,pools,blank:j(core.makeBlankCard(78))},null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-continental-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,perDeck:Object.fromEntries(names.map(k=>[k,cases.filter(c=>c.deckId===k).length])),
  extras:extraKey,hashes}));
