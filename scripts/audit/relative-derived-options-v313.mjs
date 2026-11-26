import {mkdir,writeFile} from 'node:fs/promises';
const reference = process.env.HOROSA_REFERENCE_API || 'http://127.0.0.1:8899';
const localApi = process.env.HOROSA_LOCAL_API || 'http://127.0.0.1:8090';
const a={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'26n04',lon:'119e19'};
const b={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'26n04',lon:'119e19'};
const cases=[
 {id:'tropical',hsys:1,zodiacal:0},
 {id:'fagan',hsys:0,zodiacal:1,siderealAyanamsa:'fagan_bradley',westNodeType:'true'},
 {id:'lahiri',hsys:3,zodiacal:1,siderealAyanamsa:'lahiri'},
 {id:'custom-ayanamsa',hsys:1,zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.5},
 {id:'classical',hsys:9,zodiacal:0,termsVariant:1,triplicity:'Ptolemaic',lotReversal:0,sectBuffer:'ptolemy5',lotsDocReverse:1},
 {id:'aspect',hsys:1,zodiacal:0,orbSystem:'aspect',aspectIncludeCusps:1,aspectIncludeLots:1,antisciaOrb:2},
];
async function post(url,body){const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(`${url}: ${r.status} ${await r.text()}`);return r.json();}
const reports=[];
for(const relative of [3,4]) for(const {id,...fields} of cases){
 const original=await post(`${reference}/modern/relative`,{relative,inner:a,outer:b,...fields});
 const originals=relative===3?[original]:[original.inner,original.outer];
 const times=relative===3?[['1988-08-08','00:00:00']]:[['1989-04-20','18:00:00'],['1987-11-26','06:00:00']];
 for(const [i,chart] of originals.entries()){
  const [date,time]=times[i]; const envelope=await post(`${localApi}/api/v1/pc/operations`,{version:1,operation:'astro.relative.chart',params:{date,time,zone:'+08:00',lat:'26n04',lon:'119e19',...fields}});
  const local=envelope.response?.Result; const errors=[];
  if(!chart?.chart||!local?.chart){reports.push({relative,id,side:i,errors:['missing result']});continue;}
  for(const field of ['objects','houses']) for(const row of chart.chart[field]||[]){
   const x=(local.chart[field]||[]).find(v=>v.id===row.id);
   if(!x){errors.push(`${field}.${row.id} missing`);continue;}
   if(typeof row.lon==='number'&&typeof x.lon==='number'){const d=Math.abs(row.lon-x.lon);if(Math.min(d,Math.abs(360-d))>0.0003)errors.push(`${field}.${row.id}.lon ${d}`);}
   if(row.sign!==x.sign) errors.push(`${field}.${row.id}.sign`);
   if(field==='objects'&&row.house!==x.house)errors.push(`${field}.${row.id}.house`);
   if(row.dignities?.term!==undefined&&row.dignities.term!==x.dignities?.term)errors.push(`${field}.${row.id}.term ${row.dignities.term}/${x.dignities?.term}`);
  }
  const aspectKeys=obj=>{const ret=[];for(const [bucket,bodies] of Object.entries(obj.aspects||{}))for(const [body,categories] of Object.entries(bodies||{}))for(const [category,contacts] of Object.entries(categories||{}))if(Array.isArray(contacts))for(const contact of contacts)ret.push(`${bucket}|${body}|${category}|${contact.id}|${contact.asp}`);return ret.sort();};
  const aa=aspectKeys(chart),bb=aspectKeys(local);for(const k of aa)if(!bb.includes(k))errors.push('missing '+k);for(const k of bb)if(!aa.includes(k))errors.push('extra '+k);
  for(const field of ['receptions','mutuals'])if(JSON.stringify(chart[field])!==JSON.stringify(local[field]))errors.push(field+' differs');
  reports.push({relative,id,side:i,errors});console.log(relative,id,i,errors.length,errors.slice(0,8).join('; '));
 }
}
await mkdir('.artifacts/relative-derived-options-v313',{recursive:true});await writeFile('.artifacts/relative-derived-options-v313/report.json',JSON.stringify({reports},null,2));if(reports.some(r=>r.errors.length))process.exitCode=1;
