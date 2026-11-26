// Capture the installed reference's complete polar-star lists and ayanamsa label.
import {writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,relocLat:'31n14',relocLon:'121e28'};
const inputs=[
 ['default',{}],
 ['tropical-explicit',{zodiacal:0,siderealAyanamsa:'lahiri'}],
 ['sidereal-default',{zodiacal:1}],
 ['sidereal-lahiri',{zodiacal:1,siderealAyanamsa:'lahiri'}],
 ['sidereal-alias',{zodiacal:1,siderealAyanamsa:'kp'}],
 ['sidereal-raman',{zodiacal:1,siderealAyanamsa:'raman'}],
 ['sidereal-fallback-alias',{zodiacal:1,siderealAyanamsa:'',ayanamsa:'kp'}],
 ['sidereal-custom',{zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:25}],
 ['zheng-default',{doubingSu28:4}],
 ['zheng-ayanamsa',{doubingSu28:4,siderealAyanamsa:'raman'}],
 ['zheng-fallback-alias',{doubingSu28:4,siderealAyanamsa:'',ayanamsa:'kp'}],
 ['north-southchart',{southchart:true}],
 ['south',{date:'2002/06/02',time:'19:44:19',zone:'-03:30',lat:'33s52',lon:'58w23',relocLat:'51n30',relocLon:'0w08'}],
 ['south-to-north-southchart',{date:'2002/06/02',time:'19:44:19',zone:'-03:30',lat:'33s52',lon:'58w23',relocLat:'51n30',relocLon:'0w08',southchart:true}],
 ['southchart',{date:'2002/06/02',time:'19:44:19',zone:'-03:30',lat:'33s52',lon:'58w23',relocLat:'23s33',relocLon:'46w38',southchart:true}],
 ['historical',{date:'1600/02/29',time:'00:01:00',zone:'+05:45',lat:'27n42',lon:'85e19'}],
 ['polar',{date:'2024/06/21',time:'10:00:00',zone:'+01:00',lat:'69n39',lon:'18e57',relocLat:'69n39',relocLon:'18e57',hsys:0}],
];
const keys=['siderealAyanamsa','beidou','beiji','fixedStars'];
const cases=[];
for(const method of ['harmonic','draconic','relocation'])for(const [id,overrides] of inputs){
 const request={...base,...overrides};
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();const chart=result.chart?.chart;
 if(!response.ok||!chart||keys.some(k=>!Object.hasOwn(chart,k)))throw Error(`${method}-${id} missing field: HTTP ${response.status}`);
 cases.push({id:`${method}-${id}`,method,request,fields:Object.fromEntries(keys.map(k=>[k,chart[k]]))});
}
await writeFile('rust/horosa-western/test-data/direction-derived-polar-stars-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,labels:[...new Set(cases.map(c=>c.fields.siderealAyanamsa))],lengths:[...new Set(cases.map(c=>`${c.fields.beidou.length}/${c.fields.beiji.length}`))]}));
