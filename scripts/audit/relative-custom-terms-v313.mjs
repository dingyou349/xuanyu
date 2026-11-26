import { mkdir, writeFile } from 'node:fs/promises';
const ref=(process.env.HOROSA_REFERENCE_API || 'http://127.0.0.1:8899') + '/modern/relative';
const local=(process.env.HOROSA_LOCAL_API || 'http://127.0.0.1:8090') + '/api/v1/pc/operations';
const inner={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'26n04',lon:'119e19'};
const outer={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'26n04',lon:'119e19'};
const day=Array.from({length:12},()=>[['saturn',20],['jupiter',3],['mars',3],['venus',2],['mercury',2]]);
const night=Array.from({length:12},()=>[['mercury',20],['venus',3],['mars',3],['jupiter',2],['saturn',2]]);
async function post(url,body){const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});const json=await response.json();if(!response.ok||json.err||Number(json.ResultCode||0)!==0) throw new Error(`${url}: ${response.status} ${JSON.stringify(json).slice(0,400)}`);return json.Result??json;}
const report=[];
for(const relative of [1,2]){
 const params={hsys:1,zodiacal:0,relative,inner,outer,termsVariant:4,customTermsDay:day,customTermsNight:night};
 const source=await post(ref,params), ours=(await post(local,{version:1,operation:'astro.relative',params})).response.Result;
 const plain=await post(ref,{...params,termsVariant:0,customTermsDay:undefined,customTermsNight:undefined});
 const diffs=[], changed=[];
 for(const side of relative===1?[null]:['inner','outer']){
  const a=side?source[side]:source,b=side?ours[side]:ours,c=side?plain[side]:plain;
  for(const item of a.chart.objects){
   if(item.dignities?.term===undefined)continue;
   const actual=b.chart.objects.find(o=>o.id===item.id), baseline=c.chart.objects.find(o=>o.id===item.id);
   if(item.dignities.term!==actual?.dignities?.term)diffs.push({side,id:item.id,expected:item.dignities.term,actual:actual?.dignities?.term});
   if(item.dignities.term!==baseline?.dignities?.term)changed.push({side,id:item.id,expected:item.dignities.term,baseline:baseline?.dignities?.term});
  }
 }
 report.push({relative,differences:diffs,changedCount:changed.length,examples:changed.slice(0,4)});
}
await mkdir('.artifacts/relative-custom-terms-v313',{recursive:true});
await writeFile('.artifacts/relative-custom-terms-v313/report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));if(report.some(x=>x.differences.length||!x.changedCount))process.exitCode=1;
