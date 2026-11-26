// Summarise differences in the decoded responses collected from both UIs.
import {readFile,writeFile} from 'node:fs/promises';
const report=JSON.parse(await readFile('.artifacts/direction-return-global/report.json','utf8'));
const summaries=[];
for(const item of report){
 const left=structuredClone(item.reference.result),right=structuredClone(item.local.requests.at(-1)?.result?.Result);
 // The reference wheel mutates its response to attach lazy lookup maps and
 // display collision offsets. Its request sends "Tropical" where the local
 // UI sends numeric 0; both values specify the same zodiacal mode.
 for(const result of [left,right]){
  if(result?.dirChart){delete result.dirChart.houseMap;delete result.dirChart.objectMap;
   for(const object of result.dirChart.chart?.objects||[])delete object.poslon;
  }
  if(result?.dirParams?.zodiacal===0)result.dirParams.zodiacal='Tropical';
  if(result?.dirParams?.zodiacal===1)result.dirParams.zodiacal='Sidereal';
 }
 const groups=new Map();let total=0;
 const sample=value=>value===undefined?'[missing]':value&&typeof value==='object'?(Array.isArray(value)?`[array ${value.length}]`:`[object ${Object.keys(value).length}]`):value;
 function diff(a,b,path){
  if(a===b)return;
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
   for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],`${path}.${key}`);
   return;
  }
  total++;
  const pattern=path.replace(/\.\d+(?=\.|$)/g,'.[]');
  const group=groups.get(pattern)||{path:pattern,count:0,samples:[]};group.count++;
  if(group.samples.length<2)group.samples.push({path,reference:sample(a),local:sample(b)});
  groups.set(pattern,group);
 }
 diff(left,right,'$');
 const summary={variant:item.variant,latitude:item.latitude,referenceDate:left?.date,localDate:right?.date,total,groups:[...groups.values()].sort((a,b)=>b.count-a.count)};
 summaries.push(summary);console.log(JSON.stringify(summary));
}
await writeFile('.artifacts/direction-return-global/diff.json',JSON.stringify(summaries,null,2));
if(summaries.some(item=>item.total!==0))throw Error('归一化后返照结果仍有差异');
