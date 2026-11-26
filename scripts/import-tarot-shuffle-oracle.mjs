// Generate *authentic* StarQue Tarot shuffle golden output, not a mock.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dir=process.argv[2];if(!dir)throw Error('Original StarQue tarot directory required');
const original=fs.readFileSync(path.join(dir,'engine/shuffle.js'),'utf8');
const forge={md:{sha256:{create:()=>{
  let str='';
  return {update:s=>{str+=s;},digest:()=>({toHex:()=>createHash('sha256').update(str,'utf8').digest('hex')})};
}}}};
const src=original.replace(/^import.*$/gm,'').replace(/^export default.*$/gm,'').replace(/\bexport /g,'')
  +'\n({ shuffle, tarotShuffle })';
const f=vm.runInNewContext(src,{forge});
const seeds=['','42','占星-星阙','seed-甲子-1','rnd-4294967295'];
for(let i=0;i<24;i++)seeds.push('source-tarot-'+i);
const options=[
  {size:78,usesReversals:true,pReversed:0.5},
  {size:78,usesReversals:false,pReversed:0.5},
  {size:22,usesReversals:true,pReversed:0.5},
  {size:36,usesReversals:true,pReversed:0},
  {size:54,usesReversals:true,pReversed:1},
  {size:78,usesReversals:true,pReversed:0.2},
  {size:78,usesReversals:true,pReversed:0.8},
  {size:78,usesReversals:false,pReversed:0.8},
  {size:97,usesReversals:true,pReversed:0.5},
  {size:1,usesReversals:true,pReversed:0.5},
];
const cases=[];
for(const seed of seeds)for(const opts of options){
 const expected=JSON.parse(JSON.stringify(f.shuffle(seed,opts)));
 cases.push({seed,opts,expected});
}
const result={sourceFile:path.join('tarot','engine','shuffle.js'),
  sourceSha256:createHash('sha256').update(original,'utf8').digest('hex'),
  cases, legacy:seeds.map(seed=>({seed,expected:JSON.parse(JSON.stringify(f.tarotShuffle(seed)))}))};
const out=path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  '../web/src-tauri/test-data/tarot-shuffle-original-oracle.json');
fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,legacy:result.legacy.length,sourceSha256:result.sourceSha256}));
