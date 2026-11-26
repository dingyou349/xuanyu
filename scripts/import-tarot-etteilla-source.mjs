// Freeze real source-run Etteilla 78-card draws + dual significator.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url),esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];
if(!root)throw Error('Original StarQue tarot source directory required');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const plug={name:'node-forge-hash-compat',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'compat',namespace:'bridge'}));
 b.onLoad({filter:/.*/,namespace:'bridge'},()=>({contents:shim,loader:'js'}));
}};
async function src(file){
 const abs=path.join(root,file);
 const out=await esbuild.build({entryPoints:[abs],bundle:true,platform:'node',
  format:'cjs',target:'node22',write:false,plugins:[plug],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,
   {module:mod,exports:mod.exports,require},{filename:abs,timeout:16000});
 return mod.exports;
}
const [e,reader]=await Promise.all([src('decks/etteilla.js'),src('engine/reading.js')]);
const j=x=>JSON.parse(JSON.stringify(x));
const deck=j({...e.ETTEILLA_DECK,cards:undefined});
const cards=j(e.ETTEILLA_CARDS);
if(cards.length!==78||e.ETTEILLA_WEEK.length!==8)throw Error('Original Etteilla structure changed');
const cases=[];
const seeds=['','42','Etteilla-man','Source-Woman','原版创世周','fingers3'];
const spreadTypes=deck.caps.spreads;
const settings=[
 {},
 {reversals:false},
 {reversals:true,reversalGen:'all',showBottomCard:true},
 {reversals:true,reversalGen:'fingers3',showCutCard:true},
 {sig:{mode:'etteilla',gender:'male'},showBottomCard:true},
 {sig:{mode:'etteilla',gender:'female'},showCutCard:true},
 {sig:{mode:'manual',manualId:'wands_queen'},reversals:true},
 {sig:{mode:'auto',gender:'female',age:26,sign:'Aries'},reversals:true},
 {includeBlank:true,reversals:true,showBottomCard:true,showCutCard:true},
 {majorsOverlay:true,showBottomCard:true,crossingUpright:false},
 {dignities:true,reversals:true,edVersion:'mathers'},
];
for(const spreadType of spreadTypes)
for(const seed of seeds)
for(const settingsRow of settings){
 const r=reader.buildReading('etteilla',spreadType,seed,settingsRow);
 cases.push({spreadType,seed,settings:settingsRow,expected:j({
  draws:r.draws,restIds:r.restIds,firstReversal:r.firstReversal,
  significator:r.significator,bottomCard:r.bottomCard,
  cutCard:r.cutCard,pairs:r.pairs,ook:r.ook,lenormand:r.lenormand
 })});
}
const hashes=Object.fromEntries(['decks/etteilla.js','engine/reading.js'].map(f=>[
 f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_etteilla_source.json'),
 JSON.stringify({hashes,deck,cards,week:j(e.ETTEILLA_WEEK)},null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-etteilla-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,spreads:spreadTypes,hashes}));
