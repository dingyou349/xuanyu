// Exercise settings that the installed extension menu retains in release and
// bounds frameworks; compare complete event tables and available sky points.
import {mkdir,writeFile} from 'node:fs/promises';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18757';
const out=process.env.HOROSA_FRAMEWORK_EXTRA_OUT||'G:/CodexTemp/horosa-progressions-verify/framework-extra-v313';
await mkdir(out,{recursive:true});
const base={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,
 pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:100};
const variants=[['default',{}],['side-right',{pdAspectSide:1}],['side-left',{pdAspectSide:2}],
 ['neo',{pdTradConverse:0}],['ignore-sig',{pdIgnoreSigLat:1}],
 ['aspect-lat',{pdPromAspectLat:2}],['ignore-prom',{pdPromAspectLat:2,pdIgnorePromLat:1}],
 ['parallax',{pdLunarParallax:1}],['true-position',{pdTruePosition:1}],
 ['all',{pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1}]];
const post=async(url,body)=>{
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error(`${url}: HTTP ${r.status}`);return r.json();
};
const report={cases:[],failures:[]};
for(const framework of ['release','bounds'])for(const type of [0,1,4])for(const [name,extra] of variants){
 const p={...base,pdFramework:framework,pdtype:type,...extra};
 const rec={framework,type,name,differences:[]};
 try{
  const [expected,nativeRows,sky]=await Promise.all([
   post(`${ref}/predict/pd`,p),
   post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'primary_direction',params:p}),
   post(`${ref}/predict/pd3d`,p)]);
  const a=expected.pd,b=nativeRows.Result?.pd||nativeRows.Result?.pdlist;
  if(!Array.isArray(a)||!Array.isArray(b))throw Error('missing event table');
  rec.count=a.length;
  if(a.length!==b.length)rec.differences.push(`row count ${a.length}/${b.length}`);
  for(let i=0;i<Math.min(a.length,b.length);i++)if(Math.abs(a[i][0]-b[i][0])>1e-7||a[i].slice(1).some((x,j)=>x!==b[i][j+1])){
   rec.differences.push(`row ${i+1}`);break;
  }
  if(a.length){
   const row=a[0],q={...p,eventArc:row[0],eventPromittorId:row[1],eventSignificatorId:row[2],eventCategory:row[3],eventDate:row[4],spherePointIds:[row[1],row[2]]};
   const response=await post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'primary_directed_chart',params:q});
   const result=response.Result;if(!result)throw Error('missing event chart '+JSON.stringify(response));
   rec.row=row;rec.comparedPoints=0;
   for(const [id,role] of [[row[1],'promittor'],[row[2],'significator']]){
    const marker=result.eventPoints?.find(m=>m.id===id&&m.role===role);
    if(!marker){rec.differences.push(`missing marker ${id}`);continue;}
    const point=sky.points?.[id];if(!point)continue;rec.comparedPoints++;
    for(const k of ['lon','lat','ra','decl','raZ','declZ'])if(Math.abs(point[k]-marker.natal[k])>1e-7)
     rec.differences.push(`${id}.${k}: ${point[k]} vs ${marker.natal[k]}`);
   }
  }
 }catch(e){rec.differences.push(String(e));}
 report.cases.push(rec);if(rec.differences.length)report.failures.push(`${framework}-${type}-${name}`);
 console.log(JSON.stringify({framework,type,name,count:rec.count,comparedPoints:rec.comparedPoints,differences:rec.differences}));
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
if(report.failures.length)process.exitCode=1;
