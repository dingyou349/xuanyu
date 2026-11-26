// Original executed oracle for [定局] and [对读]; runtime Rust never
// consumes this oracle, only source-authored static rule data.
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const require=createRequire(import.meta.url),esbuild=require('../web/node_modules/esbuild');
const root=process.argv[2];if(!root)throw Error('Original StarQue components/tarot root required');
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
  {module:mod,exports:mod.exports,require},{filename:abs,timeout:16000});
 return mod.exports;
}
const [reading,report,core,verdict,timing,courts,combos]=await Promise.all([
 source('engine/reading.js'),source('engine/reportText.js'),source('decks/core78.js'),
 source('engine/verdict.js'),source('engine/timingMethods.js'),
 source('decks/courtSystems.js'),source('decks/comboThemes.js')
]);
const j=x=>JSON.parse(JSON.stringify(x));
const base=core.CORE78;
const courtData={};
const triggers={};const courtRuleOrder={};
for(const c of base.filter(c=>c.court)){
 const single=courts.courtSignDetect([{card:c}])[0];
 courtData[c.sid]=single;
 courtRuleOrder[c.sid]=j(courts.courtSignDetect(base.map(card=>({card}))).find(x=>x.sid===c.sid).hits);
 triggers[c.sid]={};
 for(const other of base){
  const res=courts.courtSignDetect([{card:c},{card:other}])[0];
  if(res.hits.length)triggers[c.sid][other.sid]=j(res.hits);
 }
}
const rules={comboRules:j(combos.COMBO_THEMES),
 guardNotes:j(combos.COMBO_GUARD_NOTES),courtBase:j(courtData),
 courtTriggers:j(triggers),courtRuleOrder:j(courtRuleOrder),yesNoLabels:j(verdict.YESNO_MODE_LABEL),
 timingLabels:j(timing.TIMING_METHOD_LABEL)};
const decks=['rws','tdm','thoth','golden_dawn'];
const spreads=['three','three_sit','celtic','horseshoe','relation','major_causation_7','first_reversal'];
const seeds=['','42','report-verdict-pair','星阙定局2026'];
const settings=[
 {},
 {verdictMode:'orientation',reversals:true},
 {verdictMode:'numeric',reversals:false,quintMode:'fool22'},
 {verdictMode:'single3',reversals:true,reversalGen:'all',
  timingMethod:'major_zodiac',quintMode:'fool22'},
 {verdictMode:'weighted_center',reversals:true,includeBlank:true,
  timingMethod:'major_number',timingUnit:'天'},
 {verdictMode:'anchor',reversals:true,dignities:true,
  timingMethod:'decan_full',quintMode:'fool22'},
 {verdictMode:'polarity',reversals:true,reversalGen:'fingers3',
  timingMethod:'ace_hunt',suitElementSwap:true},
 {verdictMode:'single',reversals:true,meaningSystem:'waite',
  timingMethod:'suit_unit',majorsOverlay:true},
 {verdictMode:'invalid',reversals:false,timingMethod:'invalid',
  quintMode:'invalid',showBottomCard:true}
];
const cases=[];
for(const deckId of decks)for(const spreadType of spreads)
for(const seed of seeds)for(const settingsRow of settings){
 for(const clarifier of [false,true]){
  const full=j(reading.buildReading(deckId,spreadType,seed,settingsRow));
  const text=report.buildReadingText(full,null,{clarifier});
  const start=text.indexOf('[定局]');
  const endCandidates=['\n[生命牌]','\n[开钥]','\n[组合读法]']
    .map(marker=>text.indexOf(marker,start)).filter(pos=>pos>=0);
  let ending=start>=0?(endCandidates.length?Math.min(...endCandidates):text.length):0;
  let result=start>=0?text.slice(start,ending):'';
  // For single-card spreads the source appends a separate epilogue; not in selected list.
  const tail='\n（单张牌阵:以上即为对所问之事的一句核心指引。）';
  if(result.endsWith(tail))result=result.slice(0,-tail.length);
  cases.push({deckId,spreadType,seed,settings:settingsRow,clarifier,
    expectedSettings:full.settings,expected:result});
 }
}
const hashes=Object.fromEntries(['engine/reading.js','engine/reportText.js',
 'engine/verdict.js','engine/timingMethods.js','decks/comboThemes.js',
 'decks/courtSystems.js'].map(f=>[f,createHash('sha256').update(
 fs.readFileSync(path.join(root,f))).digest('hex')]));
fs.writeFileSync(path.join(here,'../web/src-tauri/src/tarot_report_verdict_rules_original.json'),
 JSON.stringify({hashes,rules},null,2)+'\n');
fs.writeFileSync(path.join(here,'../web/src-tauri/test-data/tarot-report-verdict-pair-original-oracle.json'),
 JSON.stringify({hashes,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,yesNoModeLabels:rules.yesNoLabels,
 nonempty:cases.filter(c=>c.expected).length,
 pair:cases.filter(c=>c.expected.includes('[对读]')).length,
 sample:cases[0].expected.slice(0,850),hashes}));
