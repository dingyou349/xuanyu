import { writeFile } from 'node:fs/promises';
const pairs = [
  [{date:'1905/06/13',time:'04:30:12',zone:'+01:00',lat:'48n51',lon:'002e21'}, {date:'1952/11/05',time:'21:47:30',zone:'-05:00',lat:'40n43',lon:'074w00'}],
  [{date:'2003/08/24',time:'18:05:42',zone:'+09:00',lat:'35n41',lon:'139e41'}, {date:'1978/02/17',time:'00:15:05',zone:'+05:30',lat:'28n37',lon:'077e13'}],
  [{date:'1967/12/31',time:'23:59:30',zone:'-03:00',lat:'34s36',lon:'058w23'}, {date:'1999/04/21',time:'06:24:10',zone:'+10:00',lat:'33s52',lon:'151e12'}],
  [{date:'1984/03/20',time:'09:00:00',zone:'+00:00',lat:'51n30',lon:'000w08'}, {date:'2010/09/22',time:'15:30:00',zone:'+08:00',lat:'31n14',lon:'121e28'}],
];
const variants = [
  {hsys:0,zodiacal:0},
  {hsys:3,zodiacal:1,siderealAyanamsa:'lahiri',westNodeType:'true',topocentricMoon:1},
  {hsys:1,zodiacal:0,orbSystem:'byAspect',luminaryOrbBonus:20},
  {hsys:9,zodiacal:0,orbSystem:'wholeSignMoiety',luminaryOrbBonus:15,termsVariant:1},
];
const localBase = process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090';
async function post(url, body) {
  const response = await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  const data=await response.json();
  if(!response.ok || data.err || Number(data.ResultCode||0)!==0) throw Error(`${url}: ${response.status} ${JSON.stringify(data).slice(0,250)}`);
  return data.Result??data;
}
function compare(a,b,path,differences) {
  if(typeof a==='number'){if(typeof b!=='number'||Math.abs(a-b)>0.0003)differences.push({path,reference:a,local:b});return}
  if(Array.isArray(a)){if(!Array.isArray(b)){differences.push({path,reference:'array',local:typeof b});return}if(a.length!==b.length)differences.push({path:path+'.length',reference:a.length,local:b.length});a.slice(0,Math.min(a.length,b.length)).forEach((v,i)=>compare(v,b[i],`${path}[${i}]`,differences));return}
  if(a&&typeof a==='object'){if(!b||typeof b!=='object'||Array.isArray(b)){differences.push({path,reference:'object',local:typeof b});return}const x=Object.keys(a).sort(),y=Object.keys(b).sort();if(JSON.stringify(x)!==JSON.stringify(y))differences.push({path:path+'.keys',reference:x,local:y});for(const key of x)if(key in b)compare(a[key],b[key],`${path}.${key}`,differences);return}
  if(a!==b)differences.push({path,reference:a,local:b});
}
const report=[];
for(let i=0;i<pairs.length;i++)for(const v of [0,1,2,3]){
  const params={inner:pairs[i][0],outer:pairs[i][1],...variants[v]};
  const [reference,local]=await Promise.all([post('http://127.0.0.1:8899/modern/relative',params),post(`${localBase}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'relative_compare',params})]);
  const differences=[];
  for(const side of ['inner','outer'])compare(reference[side].aspects,local[side].aspects,side+'.aspects',differences);
  report.push({pair:i,variant:v,count:differences.length,examples:differences.slice(0,8)});
}
await writeFile('.artifacts/relative-compare-diverse-report.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(report.some(r=>r.count))process.exitCode=1;
