// Locate actual charts exercising both sides of each VOC mode and chariot exemption.
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const modes=['lilly','exempt4','by_orb','by_sign_perfect','kenodromia','by_sign_orb'];
const withoutPars=process.env.HOROSA_PROBE_NO_PARS==='1';
const result={};
for(const method of ['harmonic','draconic','relocation']){
 const found=Object.fromEntries(modes.map(mode=>[mode,{yes:null,no:null}]));let exempt=null;
 for(let n=1;n<=60;n++){
  const request={date:`1990/01/${String((n-1)%28+1).padStart(2,'0')}`,time:n%2?'12:00:00':'23:00:00',zone:'+08:00',lat:'30n16',lon:'120e09',hsys:3,harmonic:n,relocLat:'31n14',relocLon:'121e28',vocIncludeOuter:true,...(withoutPars?{needpars:false}:{})};
  async function query(extra){
   const res=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...request,...extra}),signal:AbortSignal.timeout(120000)});
   const data=await res.json();if(!res.ok||!data.chart?.chart?.objects)throw Error(`bad ${method} ${n}`);
   return data.chart.chart.objects;
  }
  for(const mode of modes){
   if(found[mode].yes&&found[mode].no)continue;
   const objects=await query({vocMode:mode});const voc=objects.find(o=>o.id==='Moon').isVOC;
   found[mode][voc?'yes':'no']??=request;
  }
  if(!exempt){
   const opts={cazimiOrb:1,combustOrb:12,underBeamsOrb:20};
   const off=await query(opts),on=await query({...opts,combustOwnChariotExempt:true});
   const changed=off.filter(o=>o.sunPos!==on.find(p=>p.id===o.id)?.sunPos).map(o=>o.id);
   if(changed.length)exempt={request,changed};
  }
  if(modes.every(m=>found[m].yes&&found[m].no)&&exempt)break;
 }
 result[method]={found,exempt};
}
console.log(JSON.stringify(result,null,2));
