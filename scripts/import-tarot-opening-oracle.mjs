// Frozen results are independently produced by executing the ORIGINAL
// StarQue Opening of the Key JS, not by running the new Rust implementation.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const esbuild=createRequire(import.meta.url)('../web/node_modules/esbuild');
const root=process.argv[2];
if(!root)throw Error('Pass path to original StarQue tarot source directory');
const sha=(input)=>createHash('sha256').update(input,'utf8').digest('hex');
const shim="import {createHash} from 'node:crypto';"+
 "export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s,'utf8').digest('hex')})};}}};";
const plug={name:'native-node-crypto-bridge',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'forge',namespace:'starque-shim'}));
 b.onLoad({filter:/.*/,namespace:'starque-shim'},()=>({contents:shim,loader:'js'}));
}};
async function original(relative){
 const input=path.join(root,relative);
 const bundle=await esbuild.build({entryPoints:[input],bundle:true,format:'cjs',
    platform:'node',target:'node22',write:false,plugins:[plug],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(bundle.outputFiles[0].text,
     {require:createRequire(import.meta.url),module:mod,exports:mod.exports},
     {filename:input,timeout:10000});
 return mod.exports;
}
const [core,ook,reading]=await Promise.all([
 original('decks/core78.js'),original('engine/openingOfKey.js'),original('engine/reading.js')
]);
const cards=core.CORE78;
if(cards.length!==78)throw Error('Original 78 cards absent');
const projection=r=>r===null?null:r.error?{error:r.error}:{
  sigId:r.sigId,
  operations:r.operations.map(op=>({
    op:op.op,name:op.name,pileLabel:op.pileLabel,pileIndex:op.pileIndex,
    pileSize:op.pileSize,
    chain:op.chain.map(c=>({cardId:c.card.id,isReversed:c.isReversed})),
    pairs:op.pairs.map(p=>({
      aId:p.a.id,bId:p.b?.id??null,aRev:p.aRev,bRev:p.bRev,
      strength:p.strength,notes:p.notes,
      ...(p.center?{center:p.center}:{}),
    })),
  })),
  op5:r.op5,
};
const seedSamples=['','42','seed-A','seed-B','星阙-开钥','2026-10-10',
 'key-alpha','开钥-双向','ook-seed','多种牌组-金色黎明'];
const idSamples=[0,1,11,22,35,50,77];
const rows=[];
for(const seed of seedSamples)for(const sigId of idSamples)
 for(const table of ['standard','sephira']){
  const expected=projection(ook.openingOfKey(cards,sigId,seed,{table}));
  rows.push({seed,sigId,table,expected});
 }
const guardCases=[
 {seed:'guard',sigId:null,table:'standard'},
 {seed:'guard',sigId:9999,table:'sephira'},
 {seed:'guard',sigId:-1,table:'standard'},
 {seed:'guard',sigId:'35',table:'sephira'},
 {seed:'guard',sigId:35.5,table:'standard'},
 {seed:'guard',sigId:false,table:'sephira'},
 {seed:'guard',sigId:78,table:'standard'},
];
for(const row of guardCases){
 row.expected=projection(ook.openingOfKey(cards,row.sigId,row.seed,{table:row.table}));
}
const blankPool=cards.concat([core.makeBlankCard(78)]);
const blankCases=[];
for(const seed of ['seed-A','ook-seed','星阙-开钥'])for(const sigId of [0,35,77,78])
 for(const table of ['standard','sephira']){
  blankCases.push({seed,sigId,table,expected:projection(
    ook.openingOfKey(blankPool,sigId,seed,{table}))});
 }
const integrated=[];
for(const deckId of ['golden_dawn','thoth','rws'])for(const seed of ['ook-seed','x']){
 for(const mode of ['manual','none'])for(const table of ['standard','sephira']){
  const settings={sig:mode==='manual'?{mode,manualId:'wands_king'}:{mode},
    ookTable:table};
  settings.includeBlank=table==='sephira';
  const r=reading.buildReading(deckId,'opening_of_key',seed,settings);
  integrated.push({deckId,seed,settings,expected:projection(r.ook)});
 }
}
const src='engine/openingOfKey.js';
const filePath=path.resolve(here,'../web/src-tauri/test-data/tarot-opening-original-oracle.json');
const oracle={
 sourceSha256:sha(fs.readFileSync(path.join(root,src),'utf8')),
 sourceFile:src,cases:rows,blankCases,guards:guardCases,integrated,
};
fs.writeFileSync(filePath,JSON.stringify(oracle,null,2)+'\n');
console.log(JSON.stringify({standalone:rows.length,blankCases:blankCases.length,guards:guardCases.length,
 integrated:integrated.length,sourceSha256:oracle.sourceSha256}));
