// Compare the analysis fields affected by the void and fixed-star controls.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = { date:'1776/07/04', time:'12:00:00', zone:'-05:00', lat:'39n57', lon:'75w09', hsys:0 };
const cases = [
  { id:'void-sign', params:{...base, voidClassical:false} },
  { id:'void-classical', params:{...base, voidClassical:true} },
  { id:'fixed-star-2.5', params:{...base, fixedStarOrb:2.5} },
  { id:'fixed-star-magnitude', params:{...base, fixedStarOrb:1, fixedStarOrbMode:'byMagnitude'} },
];
function compare(expected, actual, path, differences) {
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (!Number.isFinite(expected) || !Number.isFinite(actual) || Math.abs(expected-actual)>0.0003) differences.push({path,expected,actual});
  } else if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) differences.push({path:`${path}.length`,expected:expected.length,actual:actual.length});
    for (let i=0; i<Math.min(expected.length,actual.length); i++) compare(expected[i],actual[i],`${path}[${i}]`,differences);
  } else if (expected && actual && typeof expected==='object' && typeof actual==='object' && !Array.isArray(expected) && !Array.isArray(actual)) {
    for (const [key,value] of Object.entries(expected)) compare(value,actual[key],`${path}.${key}`,differences);
  } else if (JSON.stringify(expected)!==JSON.stringify(actual)) differences.push({path,expected,actual});
}
const results=[];
for (const item of cases) {
  const expected=await reference('/astroextra/analysis',item.params,true);
  const response=await fetch('http://127.0.0.1:8090/api/v1/predict/native',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({endpoint:'astroextra/analysis',params:item.params}),signal:AbortSignal.timeout(120000),
  });
  const envelope=await response.json();
  const left=expected.data.Result ?? expected.data, right=envelope.Result;
  if (expected.status!==200 || !response.ok || envelope.ResultCode!==0 || !left?.aspectDynamics || !right?.aspectDynamics || !Array.isArray(left.fixedStarHits) || !Array.isArray(right.fixedStarHits)) throw Error(`${item.id}: invalid analysis response`);
  const differences=[];
  compare(left.aspectDynamics.void,right.aspectDynamics.void,'aspectDynamics.void',differences);
  compare(left.fixedStarHits,right.fixedStarHits,'fixedStarHits',differences);
  const result={...item,differences,referenceVoid:left.aspectDynamics.void,referenceFixedStars:left.fixedStarHits.length};
  results.push(result);
  console.log(JSON.stringify({id:item.id,void:left.aspectDynamics.void,fixedStars:left.fixedStarHits.length,differences:differences.length,examples:differences.slice(0,4)}));
}
await mkdir('.artifacts/aux-analysis-options-v313',{recursive:true});
await writeFile('.artifacts/aux-analysis-options-v313/report.json',JSON.stringify({referenceCommit:build.commit,tolerance:0.0003,results},null,2));
if (results.some(result=>result.differences.length)) process.exitCode=1;
