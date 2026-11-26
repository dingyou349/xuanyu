// Genuine original source fixture: Cartomancy 52 + Sibilla 52.
// Production Rust may load card definitions, never test expected reading outputs.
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
if(!root)throw Error('Pass original components/tarot directory');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const bridge={name:'node-forge-sha256-bridge',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'bridge',namespace:'sha-bridge'}));
 b.onLoad({filter:/.*/,namespace:'sha-bridge'},()=>({contents:shim,loader:'js'}));
}};
async function original(relative){
 const filename=path.join(root,relative);
 const out=await esbuild.build({entryPoints:[filename],bundle:true,
  platform:'node',format:'cjs',target:'node22',write:false,plugins:[bridge],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,{module:mod,exports:mod.exports,require},
 {filename,timeout:15000});
 return mod.exports;
}
const [cart,sib,reader]=await Promise.all([
 original('decks/cartomancy.js'),original('decks/sibilla.js'),original('engine/reading.js')]);
const json=o=>JSON.parse(JSON.stringify(o));
const cards={cartomancy:json(cart.CARTOMANCY_CARDS),sibilla:json(sib.SIBILLA_CARDS)};
const decks={cartomancy:json({...cart.CARTOMANCY_DECK,cards:undefined}),
 sibilla:json({...sib.SIBILLA_DECK,cards:undefined})};
if(cards.cartomancy.length!==52||cards.sibilla.length!==52)throw Error('Expected two 52-card source decks');
const hashes=Object.fromEntries(['decks/cartomancy.js','decks/sibilla.js','engine/reading.js']
 .map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const cases=[];
const seeds=['','42','source-52','Sibilla test','红桃A♦','face-up','celtic-suit'];
const spreadList={
 cartomancy:['single','three','three_sit','celtic','lenormand_box9'],
 sibilla:['single','three','three_sit','lenormand_box9'],
};
const options=[
 {},
 {showBottomCard:true,showCutCard:true},
 {reversals:true},
 {reversals:true,reversalGen:'all',crossingUpright:false},
 {reversals:true,reversalGen:'fingers3',showCutCard:true,showBottomCard:true},
 {reversals:true,crossingUpright:true,showBottomCard:true,showCutCard:true},
];
for(const deckId of Object.keys(cards))
for(const spreadType of spreadList[deckId])
for(const seed of seeds)
for(const settings of options){
 const originalReading=reader.buildReading(deckId,spreadType,seed,settings);
 cases.push({deckId,spreadType,seed,settings,
  expected:json({draws:originalReading.draws,restIds:originalReading.restIds,
   bottomCard:originalReading.bottomCard,cutCard:originalReading.cutCard,
   lenormand:originalReading.lenormand,pairs:originalReading.pairs,ook:originalReading.ook,
   firstReversal:originalReading.firstReversal})});
}
const sourceMeta={hashes,cards,decks};
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_oracle52_source.json'),JSON.stringify(sourceMeta,null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-oracle52-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cardsPerDeck:52,deckCount:2,cases:cases.length,hashes}));
