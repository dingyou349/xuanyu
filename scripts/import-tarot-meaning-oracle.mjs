// Execute ORIGINAL StarQue Tarot card meaning, reversal and verdict source.
// Authoritative source outputs only; no invented expected values or UI fixtures.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const esbuild=createRequire(import.meta.url)('../web/node_modules/esbuild');
const root=process.argv[2];
if(!root)throw Error('Original Tarot source directory required');
const cryptoShim="import {createHash} from 'node:crypto';"+
  "export const md={sha256:{create:()=>{let input='';return {update:v=>{input+=v;},"+
  "digest:()=>({toHex:()=>createHash('sha256').update(input,'utf8').digest('hex')})};}}};";
const bridge={name:'forge-crypto-bridge',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'crypto',namespace:'original-bridge'}));
 b.onLoad({filter:/.*/,namespace:'original-bridge'},()=>({contents:cryptoShim,loader:'js'}));
}};
async function source(relative){
 const input=path.join(root,relative);
 const output=await esbuild.build({entryPoints:[input],bundle:true,platform:'node',
   format:'cjs',target:'node22',write:false,plugins:[bridge],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(output.outputFiles[0].text,
   {require:createRequire(import.meta.url),module:mod,exports:mod.exports},{filename:input,timeout:20000});
 return mod.exports;
}
const [core,cardSchema,degree,reverse,verdict,reading]=await Promise.all([
  source('decks/core78.js'),source('engine/cardSchema.js'),
  source('decks/marseilleMeanings.js'),source('engine/reversalModes.js'),
  source('engine/verdict.js'),source('engine/reading.js')
]);
const json=(v)=>JSON.parse(JSON.stringify(v));
const cards=json([...core.CORE78,core.makeBlankCard(78)]);
const systems=['manual','waite','degrees'];
const modes=[...reverse.REVERSAL_MODES,'unknown',''];
if(cards.length!==79||reverse.REVERSAL_MODES.length!==13)throw Error('Original card/reversal count changed');
const degreeByCard=cards.map(c=>({id:c.id,degree:degree.degreesMeaningOf(c)}));
const meanings=[];
for(const c of cards)for(const system of systems)for(const mode of modes){
 for(const reversed of [false,true]){
  meanings.push({cardId:c.id,system,mode,reversed,
    expected:cardSchema.cardMeaning(c,reversed,system,mode)});
 }
}
// Source yes/no paths are called on real source buildReading() draws,
// including hand-picked non-default deck settings.
const seeds=['','42','源星阙 test','yesno-2026'];
const spreads=['single','three','celtic','week7','first_reversal'];
const decks=['rws','tdm','thoth','golden_dawn'];
const variants=[
  {},{reversals:true},{reversals:false},{reversals:true,reversalGen:'all'},
  {reversals:true,crossingUpright:false},{reversals:true,reversalGen:'fingers3'},
  {reversals:true,meaningSystem:'waite',reversalMode:'projection'},
  {reversals:true,meaningSystem:'degrees',reversalMode:'retreat'},
  {reversals:true,meaningSystem:'manual',reversalMode:'delayed'},
  {includeBlank:true,reversals:true,reversalMode:'retreat'},
];
const verdictCases=[];
for(const deckId of decks)for(const spreadType of spreads)for(const seed of seeds)
for(const settings of variants){
 const result=reading.buildReading(deckId,spreadType,seed,settings);
 const actual=verdict.YESNO_MODES.map(mode=>({mode,result:json(verdict.yesNo(result.draws,mode))}));
 const quint=[];
 for(const mode of ['standard','fool22'])for(const includeCourts of [true,false]){
   const c=verdict.quintessence(result.draws,core.CORE78,includeCourts,mode);
   quint.push({mode,includeCourts,cardId:c?.id??null});
 }
 const groups=verdict.theosophicalGroups(result.draws,core.CORE78);
 const theosophical=groups?Object.fromEntries(Object.entries(groups)
    .map(([k,c])=>[k,c?.id??null])):null;
 verdictCases.push({deckId,spreadType,seed,settings,
   draws:result.draws.map(d=>({cardId:d.card?.id??null,
     isReversed:d.isReversed,position:d.position})),
   expected:{yesNo:actual,quint,theosophical:json(theosophical),
    cardMeanings:result.draws.map(d=>({
      cardId:d.cardId,system:result.settings.meaningSystem,
      reversalMode:result.settings.reversalMode,isReversed:d.isReversed,
      meaning:cardSchema.cardMeaning(d.card,d.isReversed,
        result.settings.meaningSystem,result.settings.reversalMode)
    }))
   }
 });
}
const digest=(p)=>createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
// Static canonical degree RULES are permitted as production reference data;
// the dynamic interpretation of each card must still be implemented in Rust.
const degreeRules={
 sourceSha256:digest('decks/marseilleMeanings.js'),
 degreeCore:json(degree.DEGREE_CORE),
 degreeBySuit:json(degree.DEGREE_BY_SUIT),
 courtStage:json(degree.COURT_STAGE),
 courtStageLabel:json(degree.COURT_STAGE_LABEL),
 majorKeywords:json(degree.MAJOR_KW_TDM)
};
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_degree_rules_original.json'),
 JSON.stringify(degreeRules,null,2)+'\n');

const out={
 sourceHashes:{
  cardSchema:digest('engine/cardSchema.js'),
  degrees:digest('decks/marseilleMeanings.js'),
  reverse:digest('engine/reversalModes.js'),
  verdict:digest('engine/verdict.js'),
 },
 reversalModes:json(reverse.REVERSAL_MODES),
 degrees:degreeByCard,
 meanings, verdictCases,
};
const dest=path.resolve(here,'../web/src-tauri/test-data/tarot-meaning-original-oracle.json');
fs.writeFileSync(dest,JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({cards:cards.length,modes:modes.length,meaningCases:meanings.length,
 verdictCases:verdictCases.length,meaningsHash:out.sourceHashes.cardSchema}));
