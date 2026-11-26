// Compare the zodiacal paths that the UI still marks as unsupported. The
// installed service is the oracle; the native service is an isolated build.
import {mkdir,writeFile} from 'node:fs/promises';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18757';
const out=process.env.HOROSA_REMAINING_OUT||'G:/CodexTemp/horosa-progressions-verify/remaining-projections-v313';
await mkdir(out,{recursive:true});
const base={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,
 pdMethod:'core_alchabitius',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:100,pdFramework:'aspect',pdtype:0};
const variants=[['default',{}],['side-right',{pdAspectSide:1}],['side-left',{pdAspectSide:2}],
 ['neo',{pdTradConverse:0}],['ignore-sig',{pdIgnoreSigLat:1}],['aspect-lat',{pdPromAspectLat:2}],
 ['ignore-prom',{pdPromAspectLat:2,pdIgnorePromLat:1}],['parallax',{pdLunarParallax:1}],
 ['true-position',{pdTruePosition:1}],['all',{pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,
 pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1}]];
const post=async(url,body)=>{const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(`${url}: HTTP ${r.status}`);return r.json();};
const report={cases:[],failures:[]};
for(const projection of ['zodiacal','ra_direct','horosa_legacy'])for(const [name,options] of variants){
 const p={...base,pdProjection:projection,...options},c={projection,name,differences:[]};
 try{
  const [sourceRows,sourceSky,nativeRows,nativeSky]=await Promise.all([
   post(`${ref}/predict/pd`,p),post(`${ref}/predict/pd3d`,p),
   post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'primary_direction',params:p}),
   post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'pd_sky_geometry',params:p})]);
  const a=sourceRows.pd,b=nativeRows.Result?.pd||nativeRows.Result?.pdlist,sky=nativeSky.Result;
  if(!Array.isArray(a)||!Array.isArray(b)||!sourceSky.points||!sky?.points)throw Error('missing events or sky');
  c.rowCounts=[a.length,b.length];
  if(a.length!==b.length)c.differences.push(`row count ${a.length}/${b.length}`);
  for(let i=0;i<Math.min(a.length,b.length);i++)if(Math.abs(a[i][0]-b[i][0])>1e-7||a[i].slice(1).some((x,j)=>x!==b[i][j+1])){c.differences.push({row:i+1,source:a[i],native:b[i]});break;}
  const ka=Object.keys(sourceSky.points).sort(),kb=Object.keys(sky.points).sort();
  c.pointCounts=[ka.length,kb.length];c.missing=ka.filter(k=>!sky.points[k]);c.extra=kb.filter(k=>!sourceSky.points[k]);
  if(c.missing.length||c.extra.length)c.differences.push({missing:c.missing,extra:c.extra});
  for(const id of ka){const x=sourceSky.points[id],y=sky.points[id];if(!y)continue;const fields=['lon','lat','ra','decl','raZ','declZ'].filter(k=>Math.abs(x[k]-y[k])>1e-7);if(x.kind!==y.kind||fields.length){c.differences.push({point:id,fields,source:x,native:y});break;}}
 }catch(e){c.differences.push(String(e));}
 report.cases.push(c);if(c.differences.length)report.failures.push(`${projection}-${name}`);
 console.log(JSON.stringify(c));
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
if(report.failures.length)process.exitCode=1;
