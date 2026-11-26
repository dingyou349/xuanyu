// True source-run full-report golden for birth, opening-of-key & single-card ending.
// Do not substitute predicted fixture answers at runtime.
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url),esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];if(!root)throw Error('Original StarQue tarot root required');
const shim="import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let s='';return {update:v=>{s+=v;},digest:()=>({toHex:()=>createHash('sha256').update(s).digest('hex')})};}}};";
const plugin={name:'node-forge-SHA-only',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'bridge',namespace:'hash'}));
 b.onLoad({filter:/.*/,namespace:'hash'},()=>({contents:shim,loader:'js'}));
}};
async function original(relative){
 const abs=path.join(root,relative);
 const out=await esbuild.build({entryPoints:[abs],bundle:true,platform:'node',
  format:'cjs',target:'node22',write:false,logLevel:'silent',plugins:[plugin]});
 const mod={exports:{}};
 vm.runInNewContext(out.outputFiles[0].text,{module:mod,exports:mod.exports,require},
  {filename:abs,timeout:20000});return mod.exports;
}
const [reading,report]=await Promise.all([original('engine/reading.js'),original('engine/reportText.js')]);
const decks=['rws','tdm','thoth','golden_dawn'];
const spreads=['single','three','celtic','first_reversal','opening_of_key'];
const seeds=['','42','core-lifecard-2026','生命牌与开钥'];
const settings=[
 {},
 {birth:{year:1989,month:8,day:17}},
 {birth:{year:2000,month:2,day:29,refYear:2026},
  sig:{mode:'auto',gender:'female',sign:'Aries',age:29}},
 {birth:{year:1993,month:12,day:31,refYear:2030},
  sig:{mode:'manual',manualId:'cups_queen'},ookTable:'sephira',
  quintMode:'fool22',reversals:true},
 {birth:{year:1975,month:1,day:9,refYear:2025},
  sig:{mode:'manual',manualId:'swords_king'},ookTable:'standard',
  showCutCard:true,reversals:true,timingMethod:'ace_hunt'},
 {birth:{year:2006,month:7,day:8,refYear:2027},
  sig:{mode:'none'},reversals:true,reversalGen:'all'},
 {birth:{year:1998,month:4,day:23,refYear:2026},
  sig:{mode:'manual',manualId:'wands_queen'},
  reversals:true,reversalGen:'fingers3',dignities:true},
 {birth:{year:2011,month:3,day:19,refYear:2028},
  sig:{mode:'manual',manualId:'swords_page'},showBottomCard:true,
  verdictMode:'anchor',majorsOverlay:true,includeBlank:true},
 {birth:{year:'1995',month:'9',day:'23',refYear:'2026'},
  sig:{mode:'manual',manualId:'pentacles_knight'},ookTable:'sephira',
  reversals:false}
];
const j=x=>JSON.parse(JSON.stringify(x));
const cases=[];
for(const deckId of decks)for(const spreadType of spreads)
for(const seed of seeds)for(const settingsRow of settings){
 for(const clarifier of [false,true]){
  const readingResult=reading.buildReading(deckId,spreadType,seed,settingsRow);
  const full=report.buildReadingText(readingResult,null,{clarifier});
  // Test-only independent suffix, checked alongside full source report.
  const markers=['\n[生命牌]','\n[开钥]'];
  let i=Math.min(...markers.map(m=>{
   const idx=full.indexOf(m);return idx<0?Infinity:idx;
  }));
  if(i===Infinity){
   const footer='\n（单张牌阵:以上即为对所问之事的一句核心指引。）';
   i=full.endsWith(footer)?full.length-footer.length:full.length;
  }
  const tail=full.slice(i).replace(/^\n/,'');
  cases.push({deckId,spreadType,seed,settings:settingsRow,clarifier,
   expectedFull:full,expectedTail:tail,expectedOok:j(readingResult.ook),
   expectedBirth:readingResult.settings.birth});
 }
}
const hashes=Object.fromEntries(['engine/reading.js','engine/reportText.js','engine/verdict.js',
 'engine/openingOfKey.js','engine/deckRegistry.js'].map(f=>
 [f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const output=path.join(here,'../web/src-tauri/test-data/tarot-report-tail-original-oracle.json');
fs.writeFileSync(output,JSON.stringify({hashes,cases},null,2)+'\n');
const counts={
 birth:cases.filter(c=>c.expectedTail.includes('[生命牌]')).length,
 ook:cases.filter(c=>c.expectedTail.includes('[开钥]')).length,
 single:cases.filter(c=>c.expectedTail.includes('单张牌阵:')).length,
 ookError:cases.filter(c=>c.expectedOok?.error).length,
 ookOp:cases.filter(c=>c.expectedOok?.operations).length
};
console.log(JSON.stringify({cases:cases.length,counts,
 sample:cases.find(c=>c.expectedTail.includes('[开钥]'))?.expectedTail.slice(0,1100),
 hashes}));
