// Generate genuine original StarQue Visconti-Sforza / Minchiate golden
// output by executing original JS, never by predicting fixture expectations.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url),esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];
if(!root)throw Error('Pass original StarQue components/tarot directory');
const bridge={name:'sha256-compat',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'hash',namespace:'sha-compat'}));
 b.onLoad({filter:/.*/,namespace:'sha-compat'},()=>({
  contents:"import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return{update:x=>{s+=x;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};",
  loader:'js'
 }));
}};
async function original(rel){
 const abs=path.join(root,rel);
 const bundle=await esbuild.build({entryPoints:[abs],bundle:true,
  platform:'node',format:'cjs',target:'node22',write:false,plugins:[bridge],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(bundle.outputFiles[0].text,{module:mod,exports:mod.exports,require},{filename:abs,timeout:15000});
 return mod.exports;
}
const [v,m,reading,spreads]=await Promise.all([
 original('decks/visconti.js'), original('decks/minchiate.js'),
 original('engine/reading.js'),original('engine/spreads.js')
]);
const j=x=>JSON.parse(JSON.stringify(x));
const decks={visconti:j({...v.VISCONTI_DECK,cards:undefined}),
 minchiate:j({...m.MINCHIATE_DECK,cards:undefined})};
const cards={visconti:j(v.VISCONTI_CARDS),minchiate:j(m.MINCHIATE_CARDS)};
if(cards.visconti.length!==78||cards.minchiate.length!==97)
 throw Error('Source historic deck sizes have changed');
const seedList=['','42','historical 15th','大牌 2026','minchiate-97','dummett-C'];
const options=[
 {},{reversals:true},{reversals:true,reversalGen:'all'},
 {reversals:true,reversalGen:'fingers3'},
 {reversals:true,dignities:true,suitElementSwap:true,edVersion:'mathers'},
 {dignities:true},
 {showBottomCard:true,showCutCard:true},
 {includeBlank:true,showCutCard:true},
 {majorsOverlay:true,showBottomCard:true},
 {crossingUpright:false,reversals:true,showCutCard:true},
 {sig:{mode:'manual',manualId:'wands_queen'},majorsOverlay:true},
 {variant:'B',showCorrespondences:true,numOverride:true}
];
const cases=[];
for(const [id,deck] of Object.entries(decks))
for(const spreadType of deck.caps.spreads)
for(const seed of seedList)
for(const settings of options){
 const r=reading.buildReading(id,spreadType,seed,settings);
 cases.push({deckId:id,seed,spreadType,settings,expected:j({
  draws:r.draws,restIds:r.restIds,bottomCard:r.bottomCard,cutCard:r.cutCard,
  significator:r.significator,firstReversal:r.firstReversal,pairs:r.pairs,
  lenormand:r.lenormand,ook:r.ook
 })});
}
const hashes=Object.fromEntries(['decks/visconti.js','decks/minchiate.js','engine/reading.js','engine/spreads.js']
 .map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const meta={hashes,decks,cards,dummettOrders:j(v.DUMMETT_ORDERS)};
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_historical_source.json'),JSON.stringify(meta,null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-historical-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,byDeck:Object.fromEntries(Object.keys(decks).map(k=>[k,cases.filter(r=>r.deckId===k).length])),
  sizes:{visconti:cards.visconti.length,minchiate:cards.minchiate.length},hashes}));
