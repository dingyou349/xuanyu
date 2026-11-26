// Execute original StarQue CORE78 & buildReading.js as bundled reference JS.
// The SHA-256 implementation of node-forge is bridged to Node's native SHA.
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
if(!root)throw Error('Pass reference tarot directory');
const sha=x=>createHash('sha256').update(x,'utf8').digest('hex');
const bridge="import { createHash } from 'node:crypto';"+
 "export const md = {sha256:{create:()=>{let value='';"+
 "return {update:(v)=>{value+=v;},digest:()=>({toHex:()=>createHash('sha256').update(value,'utf8').digest('hex')})};}}};";
const forgePlugin={name:'node-forge-crypto-bridge',setup(build){
  build.onResolve({filter:/^node-forge$/},()=>({path:'node-forge-crypto-bridge',namespace:'crypto-bridge'}));
  build.onLoad({filter:/.*/,namespace:'crypto-bridge'},()=>({contents:bridge,loader:'js'}));
}};
async function execute(original){
  const output=await esbuild.build({entryPoints:[original],bundle:true,platform:'node',
    format:'cjs',target:'node22',write:false,plugins:[forgePlugin],logLevel:'silent'});
  const mod={exports:{}};
  vm.runInNewContext(output.outputFiles[0].text,{require,module:mod,exports:mod.exports},
    {filename:original,timeout:15000});
  return mod.exports;
}
const coreFile=path.join(root,'decks/core78.js');
const readingFile=path.join(root,'engine/reading.js');
const spreadFile=path.join(root,'engine/spreads.js');
const core=await execute(coreFile);
const correspondences=await execute(path.join(root,'decks/correspondences.js'));
const reading=await execute(readingFile);
const spreads=await execute(spreadFile);
const json=value=>JSON.parse(JSON.stringify(value));
const cards=json(core.CORE78);
const decks=json(core.CORE_DECKS);
if(cards.length!==78||Object.keys(decks).length!==4||!cards.every((v,i)=>v.id===i))throw Error('Original source deck registry shape changed');
const catalog={sourceCore78Sha256:sha(fs.readFileSync(coreFile,'utf8')),
  sourceReadingSha256:sha(fs.readFileSync(readingFile,'utf8')),
  cards,coreDecks:decks,blank:json(core.makeBlankCard(78)),
  signElement:json(correspondences.SIGN_ELEMENT),
  elementSuit:json(correspondences.ELEMENT_SUIT),
  suitElement:json(correspondences.SUIT_ELEMENT),
  elementCn:json(correspondences.ELEMENT_CN),
  signMode:json(correspondences.SIGN_MODE),
  courtMode:json(correspondences.COURT_MODE),
  numberMeta:json(correspondences.NUMBER_META),
  planetTheme:json(correspondences.PLANET_THEME),
  signBrief:json(correspondences.SIGN_BRIEF),
  planetCn:json(correspondences.PLANET_CN),
  signCn:json(correspondences.SIGN_CN)};
const types=['single','three','celtic','first_reversal','calendar31',
  'causal7','horseshoe','zodiac','tree_of_life','week7'];
for(const type of types)if(!spreads.SPREADS[type])throw Error('Missing original '+type);
const seeds=['','42','测试-源代码','starque-origin'];
const variants=[
  {},
  {reversals:true,reversalGen:'shuffle'},
  {reversals:false,reversalGen:'all'},
  {reversals:true,reversalGen:'fingers3'},
  {reversals:true,reversalGen:'all'},
  {reversals:true,crossingUpright:false},
  {includeBlank:true,showBottomCard:true,showCutCard:true},
  {sig:{mode:'manual',manualId:'wands_queen'},reversals:true},
  {reversals:true,pReversed:0.2,dignities:true,showBottomCard:true},
  {dignities:true,edVersion:'mathers'},
  {dignities:true,suitElementSwap:true,edVersion:'mathers'},
  {dignities:false,suitElementSwap:true},
  {sig:{mode:'auto',gender:'male',age:40,sign:'Aries'}},
  {sig:{mode:'auto',gender:'female',age:12,sign:'Libra'}},
  {sig:{mode:'etteilla',gender:'female'},reversals:true},
  {sig:{mode:'etteilla',gender:'male'},reversals:true},

];
function projection(row){
  const render=d=>({
    position:d.position,cardId:d.cardId,isReversed:d.isReversed,
    crossed:d.crossed||false,cardIdFromSource:d.card?.id??null,
    cardSid:d.card?.sid??null,dignity:d.dignity??null,
  });
  return {
    deckId:row.deckId,spreadType:row.spreadType,seed:row.seed,
    significatorId:row.significator?.cardId??null,
    draws:row.draws.map(render),
    firstReversal:row.firstReversal,
    bottomCard:row.bottomCard?{cardId:row.bottomCard.card?.id??null,isReversed:row.bottomCard.isReversed}:null,
    cutCard:row.cutCard?{cardId:row.cutCard.card?.id??null,isReversed:row.cutCard.isReversed}:null,
    restIds:row.restIds,summary:row.summary,
  };
}
const cases=[];
for(const deckId of Object.keys(decks)){
 for(const type of types){
  for(const seed of seeds){
   for(const settings of variants){
    const input={deckId,spreadType:type,seed,settings};
    const actual=projection(reading.buildReading(deckId,type,seed,settings));
    cases.push({...input,expected:json(actual)});
   }
  }
 }
}
const write=(relative,x)=>fs.writeFileSync(path.resolve(here,relative),JSON.stringify(x,null,2)+'\n');
write('../web/src-tauri/src/tarot_core78_original.json',catalog);
write('../web/src-tauri/test-data/tarot-reading-original-oracle.json',{
  sourceCore78Sha256:catalog.sourceCore78Sha256,
  sourceReadingSha256:catalog.sourceReadingSha256,cases});
console.log(JSON.stringify({cards:cards.length,coreDecks:Object.keys(decks).length,
  readingCases:cases.length,coreSha256:catalog.sourceCore78Sha256,
  readingSha256:catalog.sourceReadingSha256}));
