// Oracle for source-full core reading envelope and first report section.
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url);
const esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];if(!root)throw Error('Original source root required');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const plugin={name:'hash-bridge',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'bridge',namespace:'hash'}));
 b.onLoad({filter:/.*/,namespace:'hash'},()=>({contents:shim,loader:'js'}));
}};
async function source(relative){
 const abs=path.join(root,relative);
 const out=await esbuild.build({entryPoints:[abs],bundle:true,
  platform:'node',format:'cjs',target:'node22',write:false,logLevel:'silent',plugins:[plugin]});
 const mod={exports:{}};vm.runInNewContext(out.outputFiles[0].text,
  {module:mod,exports:mod.exports,require},{filename:abs,timeout:15000});
 return mod.exports;
}
const [reading,registry,report,schema,reversal,core]=await Promise.all([
 source('engine/reading.js'),source('engine/deckRegistry.js'),
 source('engine/reportText.js'),source('engine/cardSchema.js'),
 source('engine/reversalModes.js'),source('decks/core78.js')
]);
const j=x=>JSON.parse(JSON.stringify(x));
const ids=['rws','tdm','thoth','golden_dawn'];
const metadata={decks:{},names:{},reversalModeLabels:{}};
for(const deckId of ids){
 const deck=registry.getDeck(deckId);
 metadata.decks[deckId]=j({...deck,cards:undefined});
 metadata.names[deckId]=j([...core.CORE78,core.makeBlankCard(78)]
   .map(c=>schema.displayName(c,deck)));
}
for(const [key,v] of Object.entries(reversal.REVERSAL_TEMPLATES))
 metadata.reversalModeLabels[key]=v.label;
const seeds=['','42','source-overview','占星 塔罗 2026'];
const types=['single','three','celtic','first_reversal','opening_of_key','major_causation_7'];
const settings=[
 {},
 {question:'关系与事业如何选择？',showBottomCard:true,showCutCard:true},
 {reversals:true,reversalGen:'fingers3',crossingUpright:false,
  variant:'B',meaningSystem:'waite',reversalMode:'blocked'},
 {reversals:true,dignities:true,edVersion:'mathers',
  suitElementSwap:true,includeBlank:true,majorsOverlay:true},
 {sig:{mode:'auto',sign:'Aries',age:29,gender:'female'},
  reversals:true,quintMode:'fool22',timingMethod:'major_zodiac'},
 {sig:{mode:'manual',manualId:'wands_queen'},
  reversals:false,variant:'C',courtElementSystem:'alt',
  courtZodiacSystem:'simple',reversalGen:'all',showCutCard:true},
];
const cases=[];
for(const deckId of ids)for(const spreadType of types)
for(const seed of seeds)for(const opts of settings){
 const full=j(reading.buildReading(deckId,spreadType,seed,opts));
 const fullText=report.buildReadingText(full,null,{});
 const overview=fullText.includes('\n[逐牌详解]')?
  fullText.split('\n[逐牌详解]')[0]:fullText;
 cases.push({deckId,spreadType,seed,settings:opts,expected:full,overview});
}
const hashes=Object.fromEntries([
 'engine/reading.js','engine/reportText.js','engine/deckRegistry.js',
 'engine/cardSchema.js','engine/reversalModes.js'
].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
fs.writeFileSync(path.join(here,'../web/src-tauri/src/tarot_reading_envelope_original.json'),
 JSON.stringify({hashes,metadata},null,2)+'\n');
fs.writeFileSync(path.join(here,'../web/src-tauri/test-data/tarot-complete-overview-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,metaDecks:ids,
  oneOverview:cases[0].overview,oneSettings:cases[0].expected.settings,
  names:metadata.names.rws.slice(0,2),hashes}));
