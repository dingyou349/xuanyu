// Check actual framework rows selected into the native event chart.
// The installed /pd3d uses aspect rows even for bounds/release; its
// available point/circle data is compared independently when present.
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const reference=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18755';
const out=process.env.HOROSA_SELECTED_OUT||'G:/CodexTemp/horosa-progressions-verify/framework-selected-v313';
await mkdir(out,{recursive:true});
const base={date:'1990/01/04',time:'23:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0,
 pdMethod:'core_alchabitius',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:10,pdDirect:1,pdConverse:1,
 pdaspects:[0,60,90,120,180],pdTerms:0};
const projections=['ptolemy','placidus','regiomontanus','campanus','topocentric','morinus','zodiacal','ra_direct','in_zodiaco_lon','in_zodiaco_abs','horizontal','koch'];
const cases=[];
for(const type of [0,1,4])for(const projection of projections)
 cases.push({name:`release-${type}-${projection}`,params:{...base,pdFramework:'release',pdtype:type,pdProjection:projection}});
for(const type of [0,1,4])for(const variant of [0,1,2,3])for(const projection of ['topocentric','ra_direct'])
 cases.push({name:`bounds-${type}-${variant}-${projection}`,params:{...base,pdFramework:'bounds',pdtype:type,pdProjection:projection,termsVariant:variant}});
if(process.env.HOROSA_SELECTED_CUSTOM==='1'){
 const day=Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
 const night=Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
 for(const [label,birth] of [['day',{date:'1990/01/01',time:'12:00:00'}],['night',{date:'1990/01/01',time:'23:00:00'}],['sidereal',{date:'1990/03/15',time:'12:30:00',lat:'39n54',lon:'116e28',zodiacal:1,siderealAyanamsa:'fagan_bradley'}]])
  for(const type of [0,1,4])for(const projection of ['topocentric','ra_direct'])
   cases.push({name:`custom-${label}-${type}-${projection}`,params:{...base,...birth,pdFramework:'bounds',pdtype:type,pdProjection:projection,termsVariant:4,customTermsDay:day,customTermsNight:night},termTable:label==='night'?night:day});
}
const only=process.env.HOROSA_SELECTED_MATCH;
const chosen=only?cases.filter(c=>c.name.includes(only)):cases;
if(!chosen.length)throw Error('No selected cases');
async function post(url,body){
 const res=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const data=await res.json();if(!res.ok)throw Error(`${res.status}: ${JSON.stringify(data)}`);return data;
}
const report={cases:[],failures:[]};
for(const c of chosen){
 let rec={name:c.name,params:c.params,differences:[]};
 try{
  const original=await post(`${reference}/predict/pd`,c.params);
  if(!Array.isArray(original.pd))throw Error('reference event table missing');
  rec.referenceCount=original.pd.length;
  const row=original.pd[0];
  if(!row){rec.skipped='no events in ten years';}
  else{
   rec.row=row;
   const q={...c.params,eventArc:row[0],eventPromittorId:row[1],eventSignificatorId:row[2],eventCategory:row[3],eventDate:row[4],spherePointIds:[row[1],row[2]]};
   const [sky,res]=await Promise.all([
    post(`${reference}/predict/pd3d`,c.params),
    post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'primary_directed_chart',params:q})]);
   if(!res.Result)throw Error(`native event chart: ${JSON.stringify(res)}`);
   const result=res.Result;
   if(Math.abs(result.directedArc-row[0])>1e-7||result.eventCategory!==row[3])rec.differences.push('selected arc or category');
   for(const [id,role] of [[row[1],'promittor'],[row[2],'significator']]){
    const marker=result.eventPoints?.find(p=>p.id===id&&p.role===role);
    if(!marker){rec.differences.push(`missing selected ${role}: ${id}`);continue;}
    if(!result.sourcePoints?.some(p=>p.id===id))rec.differences.push(`missing selected source point: ${id}`);
    if(role==='promittor'&&c.termTable){
     const match=/^T_([^_]+)_([^_]+)$/.exec(id),signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
     const sign=match?signs.indexOf(match[2]):-1,terms=c.termTable[sign],index=terms?.findIndex(([ruler])=>ruler.toLowerCase()===match[1].toLowerCase())??-1;
     if(sign<0||index<0)rec.differences.push(`unknown custom term: ${id}`);
     else {
      const longitude=sign*30+terms.slice(0,index).reduce((n,[,width])=>n+width,0);
      rec.expectedTermLongitude=longitude;
      if(Math.abs(marker.natal.lon-longitude)>1e-7||Math.abs(marker.natal.lat)>1e-7)rec.differences.push(`custom term longitude/latitude: ${marker.natal.lon},${marker.natal.lat} vs ${longitude},0`);
     }
    }
    const ref=sky.points?.[id];
    if(ref){
     rec.comparedPoints=(rec.comparedPoints||0)+1;
     for(const key of ['lon','lat','ra','decl','raZ','declZ'])
      if(!Number.isFinite(marker.natal?.[key])||Math.abs(marker.natal[key]-ref[key])>1e-7)
       rec.differences.push(`${id}.${key}: ${marker.natal?.[key]} vs ${ref[key]}`);
    }
   }
   const circle=sky.circles?.[row[2]];
   if(circle?.type==='sampled'){
    const expected=circle.points?.flat()||[],actual=result.sampledCircles?.flat()||[];
    rec.comparedSamples=expected.length;
    if(expected.length!==actual.length)rec.differences.push(`circle sample count: ${actual.length} vs ${expected.length}`);
    else for(let i=0;i<expected.length;i++)for(const key of ['ra','decl'])
     if(Math.abs(actual[i][key]-expected[i][key])>1e-7){rec.differences.push(`circle ${i}.${key}`);i=expected.length;break;}
   }
  }
 }catch(error){rec.differences.push(String(error));}
 report.cases.push(rec);if(rec.differences.length)report.failures.push(c.name);
 console.log(JSON.stringify({name:c.name,referenceCount:rec.referenceCount,skipped:rec.skipped,comparedPoints:rec.comparedPoints,comparedSamples:rec.comparedSamples,differences:rec.differences}));
 await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
}
if(report.failures.length)process.exitCode=1;
