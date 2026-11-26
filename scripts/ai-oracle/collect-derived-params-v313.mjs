// Source-observed parameter echo and star-contact rosters for the three derived charts.
import {writeFile} from 'node:fs/promises';

const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,relocLat:'31n14',relocLon:'121e28'};
const inputs=[
 ['default',{}],
 ['traditional',{tradition:true}],
 ['traditional-string',{tradition:'1',starOrb:2}],
 ['traditional-custom',{tradition:1,termsVariant:3,stationMarking:'distance',starOrb:2}],
 ['decimal-coordinates',{date:'2000-2-5',time:'3:04',lat:39.9,lon:-116.4,relocLat:-31.2,relocLon:121.5}],
 ['southern',{date:'1987-03-15',time:'12:34:56',zone:'-05:00',lat:'12s30',lon:'122w30',relocLat:'33s51',relocLon:'151e12'}],
 ['bc-signed',{date:'-0044/03/15',time:'05:30:00'}],
 ['bc-ad',{date:'0044/03/15',ad:-1,time:'05:30:00'}],
 ['term-string',{termsVariant:'2'}],
 ['term-out-of-range',{termsVariant:8}],
 ['term-fraction',{termsVariant:1.9}],
 ['term-null',{termsVariant:null}],
 ['zero-numeric-relocation',{relocLat:0,relocLon:0}],
 ['zero-string-relocation',{relocLat:'0n00',relocLon:'0e00'}],
];
const cases=[];
for(const method of ['harmonic','draconic','relocation'])for(const [id,overrides] of inputs){
 const request={...base,...overrides};
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();const chart=result.chart;
 if(!response.ok||!chart?.params||!Array.isArray(chart.chart?.stars))throw Error(`${method}-${id}: source chart missing, HTTP ${response.status}`);
 cases.push({id:`${method}-${id}`,method,request,params:chart.params,stars:chart.chart.stars,
  ...(Array.isArray(result.conjunctions)?{conjunctions:result.conjunctions}:{}),
  ...(method==='relocation'?{location:Object.fromEntries(['relocLat','relocLon','natalLat','natalLon'].map(k=>[k,result[k]]))}:{})});
}
await writeFile('rust/horosa-western/test-data/direction-derived-params-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,starRows:cases.reduce((n,c)=>n+c.stars.length,0)}));
