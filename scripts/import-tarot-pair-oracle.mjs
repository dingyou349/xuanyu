// Execute original StarQue pairReading.js against complete CORE78.
// Runtime Rust reads only reference gaze/couple constants, never these goldens.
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
if(!root)throw Error('Expected path of original StarQue components/tarot');
const bridge={name:'original-node-forge-bridge',setup(b){
 b.onResolve({filter:/^node-forge$/},()=>({path:'compat',namespace:'source-bridge'}));
 b.onLoad({filter:/.*/,namespace:'source-bridge'},()=>({contents:"import {createHash} from 'node:crypto';export const md={sha256:{create:()=>{let v='';return {update:s=>{v+=s;},digest:()=>({toHex:()=>createHash('sha256').update(v).digest('hex')})};}}};",loader:'js'}));
}};
async function original(relative){
 const filename=path.join(root,relative);
 const output=await esbuild.build({entryPoints:[filename],bundle:true,format:'cjs',
    platform:'node',write:false,target:'node22',plugins:[bridge],logLevel:'silent'});
 const mod={exports:{}};
 vm.runInNewContext(output.outputFiles[0].text,
    {module:mod,exports:mod.exports,require},{filename,timeout:15000});
 return mod.exports;
}
const [pairs,core,notes,reading]=await Promise.all([
 original('engine/pairReading.js'),original('decks/core78.js'),
 original('decks/cardNotes.js'),original('engine/reading.js'),
]);
const j=x=>JSON.parse(JSON.stringify(x));
const cards=j(core.CORE78),blank=j(core.makeBlankCard(78));
if(cards.length!==78)throw Error('Original tarot source CORE78 count changed');
const sha=f=>createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
const rules={sourcePairSha256:sha('engine/pairReading.js'),
 notesSha256:sha('decks/cardNotes.js'),marseilleSha256:sha('decks/marseilleMeanings.js'),
 couples:j(pairs.MAJOR_COUPLES),
 gaze:Object.fromEntries(cards.map(c=>[c.sid,notes.noteOf(c)?.gaze??null])),
};
const dual=[];
for(const a of [...cards,blank])for(const b of [...cards,blank]){
 dual.push({a:a.id,b:b.id,expected:j(pairs.buildPairReading([{card:a},{card:b}]))});
}
const custom=[
 [],
 [0],[0,21],[11,8],[0,21,0],[11,8,1,2,3,4,5,6,7,9,10,12],
 Array.from({length:22},(_,i)=>i),
 Array.from({length:78},(_,i)=>i),
 [22,23,24,25,26,27,28,29,30,31],
 [78,0,22,55,77,78,21],
 [0,11,22,33,44,55,66,77],
];
const customCases=custom.map(ids=>({ids,expected:j(pairs.buildPairReading(ids.map(id=>({card: id===78?blank:cards[id]}))))}));
const seeds=['','42','pair-test','源星阙 2026'];
const spreads=['single','three','celtic','week7','first_reversal','opening_of_key'];
const integrated=[];
for(const deckId of ['rws','tdm','thoth','golden_dawn'])
for(const seed of seeds)
for(const spreadType of spreads)
for(const includeBlank of [false,true]){
 const settings={includeBlank,reversals:true};
 const r=reading.buildReading(deckId,spreadType,seed,settings);
 integrated.push({deckId,spreadType,seed,settings,expected:j(r.pairs)});
}
const output={
 sourceHashes:rules,dual,customCases,integrated,
};
fs.writeFileSync(path.resolve(here,'../web/src-tauri/src/tarot_pair_rules_original.json'),
 JSON.stringify(rules,null,2)+'\n');
fs.writeFileSync(path.resolve(here,'../web/src-tauri/test-data/tarot-pair-original-oracle.json'),
 JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({orderedPairs:dual.length,custom:customCases.length,
 readingIntegrations:integrated.length,sourceSHA256:rules.sourcePairSha256}));
