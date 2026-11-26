// Capture the installed 3.13 divisional endpoints' primary-direction settings echo.
import { writeFile } from 'node:fs/promises';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const base = { date:'1990/01/01', time:'12:04:00', zone:'+08:00', lat:'30n00', lon:'120e00', hsys:1, zodiacal:0, ad:1 };
const inputs = [
  {id:'defaults',options:{}},
  {id:'selected',options:{showPdBounds:0,pdtype:1,pdMethod:'topocentric',pdTimeKey:'Naibod',pdDirect:0,pdConverse:0,pdAntiscia:1,pdTerms:1,pdGeometry:'classic',pdAspectSide:2,pdTradConverse:0,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1,pdSolarArcRegressive:1,pdYearDays:1,pdPromAspectLat:3}},
  {id:'invalid-and-strings',options:{showPdBounds:null,pdtype:'1',pdMethod:'invalid',pdTimeKey:null,pdDirect:'False',pdConverse:'True',pdAntiscia:'true',pdTerms:'1',pdGeometry:' Classic ',pdAspectSide:99,pdTradConverse:'False',pdIgnoreSigLat:'false',pdIgnorePromLat:'1',pdYearDays:2,pdPromAspectLat:'invalid'}}
];
const keys=['showPdBounds','pdtype','pdMethod','pdTimeKey','pdDirect','pdConverse','pdAntiscia','pdTerms','pdGeometry','pdAspectSide','pdTradConverse','pdIgnoreSigLat','pdIgnorePromLat','pdLunarParallax','pdTruePosition','pdSolarArcRegressive','pdYearDays','pdPromAspectLat','pdSyncRev'];
const cases=[];
for (const input of inputs) for (const method of ['chart13','chart12']) {
  const params={...base,...input.options};
  const response=await fetch(`http://127.0.0.1:8899/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});
  const result=await response.json();
  if (!response.ok || !result.params) throw Error(`${input.id}/${method}: invalid result`);
  cases.push({id:`${input.id}-${method}`,method,params,expected:Object.fromEntries(keys.map(k=>[k,result.params[k]]))});
}
await writeFile('rust/horosa-western/test-data/aux-divisional-params-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(`Saved ${cases.length} reference parameter cases`);
