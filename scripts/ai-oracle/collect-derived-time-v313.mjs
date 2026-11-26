// Independent installed Windows reference for the five PerChart timing fields.
import {writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,relocLat:'31n14',relocLon:'121e28'};
const inputs=[
 ['default',{}],
 ...['sunrise','unequal','equal24'].map(planetaryHourMethod=>[`western-${planetaryHourMethod}`,{planetaryHourMethod,time:'05:25:00'}]),
 ...['true','mean','off'].flatMap(trueSolarTime=>['sunrise','unequal','equal24'].map(planetaryHourMethod=>[
  `solar-${trueSolarTime}-${planetaryHourMethod}`,{trueSolarTime,planetaryHourMethod,time:'23:55:00',lon:'90e00'}])),
 ['marker',{doubingSu28:1,time:'00:05:00'}],
 ['sidereal',{zodiacal:1,siderealAyanamsa:'lahiri',hsys:0,date:'2000/01/01',time:'06:21:00'}],
 ['southwest',{date:'2002/06/02',time:'19:44:19',zone:'-03:30',lat:'33s52',lon:'58w23',relocLat:'51n30',relocLon:'0w08'}],
 ['historical',{date:'1600/02/29',time:'00:01:00',zone:'+05:45',lat:'27n42',lon:'85e19'}],
 ['bc-ad',{date:'0044/03/15',ad:-1,time:'05:30:00'}],
 ['bc-signed',{date:'-0044/03/15',time:'05:30:00'}],
 ['bc-ad-marked',{date:'0044/03/15',ad:-1,time:'05:30:00',doubingSu28:0}],
 ['bc-ad-equal24',{date:'0044/03/15',ad:-1,time:'05:30:00',planetaryHourMethod:'equal24'}],
 ['bc-ad-unequal',{date:'0044/03/15',ad:-1,time:'19:30:00',planetaryHourMethod:'unequal'}],
 ['bc-ad-true-solar',{date:'0044/03/15',ad:-1,time:'05:30:00',trueSolarTime:'true'}],
 ['polar',{date:'2024/06/21',time:'10:00:00',zone:'+01:00',lat:'69n39',lon:'18e57',relocLat:'69n39',relocLon:'18e57',hsys:0}],
];
const keys=['dayofweek','dayerStar','timerStar','sunRiseTime','sunSetTime'];
const cases=[];
for(const method of ['harmonic','draconic','relocation'])for(const [id,overrides] of inputs){
 const request={...base,...overrides};
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();const chart=result.chart?.chart;
 if(!response.ok||!chart||keys.some(k=>!Object.hasOwn(chart,k)))throw Error(`${method}-${id} missing source chart/time field: HTTP ${response.status}`);
 cases.push({id:`${method}-${id}`,method,request,fields:Object.fromEntries(keys.map(k=>[k,chart[k]]))});
}
await writeFile('rust/horosa-western/test-data/direction-derived-time-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,distinctRulers:[...new Set(cases.map(c=>c.fields.timerStar))]}));
