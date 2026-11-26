// Run genuine original StarQue Lenormand/Kipper JavaScript to freeze tests.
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
if(!root)throw Error('Original StarQue tarot source path is required');
const shim={name:'sha256-compat',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'sha',namespace:'s'}));
 b.onLoad({filter:/.*/,namespace:'s'},()=>({contents:"import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};",loader:'js'}));
}};
async function source(file){
 const filename=path.join(root,file);
 const out=await esbuild.build({entryPoints:[filename],bundle:true,platform:'node',
  format:'cjs',target:'node22',write:false,plugins:[shim],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,{module:mod,exports:mod.exports,require},
 {filename,timeout:12000});
 return mod.exports;
}
const [len,kip,reading,method]=await Promise.all([
 source('decks/lenormand.js'),source('decks/kipper.js'),
 source('engine/reading.js'),source('engine/lenormandReading.js'),
]);
const json=v=>JSON.parse(JSON.stringify(v));
const cards={lenormand:json(len.LENORMAND_CARDS),kipper:json(kip.KIPPER_CARDS)};
const decks={lenormand:json({...len.LENORMAND_DECK,cards:undefined}),
 kipper:json({...kip.KIPPER_DECK,cards:undefined})};
if(cards.lenormand.length!==36||cards.kipper.length!==36)throw Error('Source oracle decks must be 36 cards');
const hashes={};
for(const file of ['decks/lenormand.js','decks/kipper.js','engine/lenormandReading.js','engine/reading.js']){
 hashes[file]=createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
}
const spreadTypes=['single','lenormand_3','lenormand_box9','grand_tableau'];
const seeds=['','42','seed-L','星阙雷诺曼','GT-2026','kipper','repeatable'];
const sourceRuns=[];
for(const deckId of ['lenormand','kipper'])
for(const spreadType of spreadTypes)
for(const seed of seeds)
for(const options of [{},{showBottomCard:true,showCutCard:true}]){
 const r=reading.buildReading(deckId,spreadType,seed,options);
 sourceRuns.push({deckId,spreadType,seed,options,
   expected:{draws:r.draws.map(d=>({position:d.position,cardId:d.cardId,
      isReversed:d.isReversed,card:d.card})),
     lenormand:json(r.lenormand),restIds:json(r.restIds),
     bottomCard:json(r.bottomCard),cutCard:json(r.cutCard)}
 });
}
const custom=[];
const orders=[
 Array.from({length:36},(_,i)=>i),
 Array.from({length:36},(_,i)=>35-i),
 Array.from({length:36},(_,i)=>(i*7)%36),
 Array.from({length:9},(_,i)=>i),
 Array.from({length:36},(_,i)=>i).filter(x=>x!==0&&x!==1),
];
for(const deckId of ['lenormand','kipper'])
for(const ids of orders)
for(const cols of [8,9]){
 const draws=ids.map(id=>({card:cards[deckId][id]}));
 custom.push({deckId,ids,cols,expected:json(method.grandTableau(draws,cols))});
}
const boxCases=[];
for(const deckId of ['lenormand','kipper'])
for(const ids of [[],[0],[0,1,2],[0,1,2,3,4,5,6,7,8],Array.from({length:12},(_,i)=>i)]){
 const ds=ids.map(id=>({card:cards[deckId][id]}));
 boxCases.push({deckId,ids,expectedBox:json(method.box9(ds)),
  expectedPair:method.pairString(ds)});
}
const meta={sourceHashes:hashes,cards,decks};
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_oracle36_source.json'),
  JSON.stringify(meta,null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-oracle36-original-oracle.json'),
  JSON.stringify({sourceHashes:hashes,sourceRuns,custom,boxCases},null,2)+'\n');
console.log(JSON.stringify({sourceRuns:sourceRuns.length,
  grandTableauCustom:custom.length,boxCases:boxCases.length,hashes}));
