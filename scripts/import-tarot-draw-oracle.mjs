// Execute ORIGINAL StarQue tarot/spreads.js and tarot/shuffle.js to generate
// immutable source-layout definitions + an independent draw oracle.
// Never import mobile fixtures or manufacture expected card positions.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const tarotDir=process.argv[2];
if(!tarotDir)throw Error('Original StarQue tarot source directory required');
const jsFile=path.join(tarotDir,'engine','spreads.js');
const shuffleFile=path.join(tarotDir,'engine','shuffle.js');
const js=fs.readFileSync(jsFile,'utf8');
const shuffleJS=fs.readFileSync(shuffleFile,'utf8');
const digest=str=>createHash('sha256').update(str,'utf8').digest('hex');
const src=js.replace(/^import .*$/gm,'').replace(/^export default.*$/gm,'')
  .replace(/\bexport /g,'')+'\n({SPREADS,SPREAD_KEYS,DEFAULT_SPREAD,TAROT_SPREADS,TAROT_SPREADS_78_EXTRA,drawSpread})';
const real=vm.runInNewContext(src,{getCard:(id)=>({id})});
const forge={md:{sha256:{create:()=>{
  let str='';
  return {update:s=>{str+=s;},digest:()=>({toHex:()=>digest(str)})};
}}}};
const shuffleSrc=shuffleJS.replace(/^import .*$/gm,'').replace(/^export default.*$/gm,'')
  .replace(/\bexport /g,'')+'\n({shuffle})';
const sh=vm.runInNewContext(shuffleSrc,{forge}).shuffle;
const spreads=JSON.parse(JSON.stringify(real.SPREADS));
const keys=real.SPREAD_KEYS;
if(keys.length<50 || Object.keys(spreads).length!==keys.length)throw Error('Source spreads unexpectedly missing');
for(const [name,s] of Object.entries(spreads)){
  if(!Array.isArray(s.positions)||s.positions.length<1||s.positions.length>78)
    throw Error('Source invalid layout '+name);
  if(s.positions.some((v,i)=>v.i!==i+1))
    throw Error('Source position ordering changed '+name);
}
const specs={sourceFile:'astrostudyui/src/components/tarot/engine/spreads.js',
  sourceSha256:digest(js),sourceShuffleSha256:digest(shuffleJS),
  defaultSpread:real.DEFAULT_SPREAD,
  tarotSpreads:JSON.parse(JSON.stringify(real.TAROT_SPREADS)),
  tarotSpreads78Extra:JSON.parse(JSON.stringify(real.TAROT_SPREADS_78_EXTRA)),
  spreadKeys:JSON.parse(JSON.stringify(keys)),
  spreads};
const seeds=['','42','星阙-牌阵','test-alpha','2026-10-10','seed-甲子-1'];
const cases=[];
for(const seed of seeds)for(const type of keys){
  const usesReversals=(seed.length%2===0);
  const opts={size:78,usesReversals,pReversed:seed.length%3===0?0.8:0.5};
  const out=sh(seed,opts);
  const draws=real.drawSpread(type,out,(id)=>({id}));
  cases.push({seed,spreadType:type,opts,
    expected:JSON.parse(JSON.stringify(draws.map(d=>({
      position:d.position,cardId:d.cardId,isReversed:d.isReversed
    }))))});
}
const unusual=[
  {spreadType:'celtic',seed:'cross-check',opts:{size:78,usesReversals:true,pReversed:1}},
  {spreadType:'lenormand_3',seed:'always-upright',opts:{size:78,usesReversals:true,pReversed:1}},
  {spreadType:'calendar31',seed:'31-day-cards',opts:{size:78,usesReversals:false,pReversed:0.5}}
];
for(const c of unusual){
  const draws=real.drawSpread(c.spreadType,sh(c.seed,c.opts),id=>({id}));
  cases.push({...c,expected:JSON.parse(JSON.stringify(draws.map(d=>({
    position:d.position,cardId:d.cardId,isReversed:d.isReversed
  }))))});
}
const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const write=(relative,obj)=>fs.writeFileSync(path.resolve(scriptDir,relative),JSON.stringify(obj,null,2)+'\n');
write('../web/src-tauri/src/tarot_spreads_original.json',specs);
write('../web/src-tauri/test-data/tarot-draw-original-oracle.json',{
  originalSpreadsSha256:specs.sourceSha256, originalShuffleSha256:specs.sourceShuffleSha256,
  cases,
});
console.log(JSON.stringify({spreadCount:keys.length,
  classicSpreadCount:specs.tarotSpreads.length,
  extraSpreadCount:specs.tarotSpreads78Extra.length,
  testCases:cases.length,
  sourceSha256:specs.sourceSha256}));
