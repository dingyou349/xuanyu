// Verify that the browser audit visited every choice in the reference tree.
import {readFile,writeFile} from 'node:fs/promises';
import {createReferenceClient} from './lib/reference-client.mjs';

const out=process.env.HOROSA_ZR_OUT||'.artifacts/direction-zr-v313';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const ref=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const birth={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',ad:1,hsys:1,zodiacal:0};
const natal=(await ref('/chart',birth)).data?.Result;
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const point=process.env.ZR_AI_POINT||'Pars Fortuna';
if(point!=='Pars Fortuna'&&!signs.includes(point))throw Error(`Unsupported coverage point: ${point}`);
const sign=signs.includes(point)?point:natal?.chart?.objects?.find(object=>object.id==='Pars Fortuna')?.sign;
if(!sign)throw Error('Reference natal Fortune sign missing');
const tree=(await ref('/predict/zr',{...birth,startSign:sign,stopLevelIdx:3})).data?.Result?.zr;
if(!Array.isArray(tree)||!tree.length)throw Error('Reference release tree missing');
const expected={l2_in_l1:[],l3_in_l2:[],l4_in_l3:[]};
tree.forEach((l1,i)=>{
 if(!Array.isArray(l1.sublevel))throw Error(`Reference L1 ${i} missing L2`);
 expected.l2_in_l1.push([i]);
 l1.sublevel.forEach((l2,j)=>{
  if(!Array.isArray(l2.sublevel))throw Error(`Reference L1 ${i}, L2 ${j} missing L3`);
  expected.l3_in_l2.push([i,j]);
  l2.sublevel.forEach((_,k)=>expected.l4_in_l3.push([i,j,k]));
 });
});
const visits=JSON.parse(await readFile(`${out}/ai-progress.json`,'utf8'));
const browser=JSON.parse(await readFile(`${out}/browser-ai.json`,'utf8'));
if(browser.aiPoint&&browser.aiPoint!==point)throw Error(`Browser audit point ${browser.aiPoint} does not match ${point}`);
if(!browser.aiPoint&&point!=='Pars Fortuna')throw Error('Browser audit does not identify its point');
if(!Array.isArray(browser.aiSelections)||JSON.stringify(browser.aiSelections)!==JSON.stringify(visits))
 throw Error('Browser audit does not prove the saved coverage visits');
const report={point,sign,modes:{},failures:[]};
for(const [mode,expectedSelections] of Object.entries(expected)){
 const rows=visits.filter(row=>row.mode===mode);
 const stringify=x=>JSON.stringify(x);
 const wanted=new Set(expectedSelections.map(stringify)),actual=new Set(rows.map(row=>stringify(row.selection)));
 const missing=[...wanted].filter(value=>!actual.has(value));
 const extra=[...actual].filter(value=>!wanted.has(value));
 const duplicates=rows.length-actual.size;
 report.modes[mode]={expected:wanted.size,visited:actual.size,duplicates,missing,extra};
 if(missing.length||extra.length||duplicates)report.failures.push(mode);
}
await writeFile(`${out}/coverage.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
if(report.failures.length)process.exitCode=1;
