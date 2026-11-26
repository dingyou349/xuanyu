// Full reference records for the three 28-mansion star lists, all nine modes.
import {writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,relocLat:'31n14',relocLon:'121e28'};
const variants=[
 ['north','harmonic',{}],
 ['southern','draconic',{date:'2002/06/02',time:'19:44:19',zone:'-03:30',lat:'33s52',lon:'58w23',southchart:true}],
 ['relocation','relocation',{relocLat:'33s52',relocLon:'151e12',southchart:true}],
 ['sidereal','harmonic',{zodiacal:1,siderealAyanamsa:'raman'}],
 ['historical','harmonic',{date:'1600/02/29',time:'00:01:00',zone:'+05:45',lat:'27n42',lon:'85e19'}],
];
const cases=[];
for(let mode=0;mode<=8;mode++)for(const [id,method,extra] of variants)
 cases.push({id:`${mode}-${id}`,method,request:{...base,...extra,doubingSu28:mode}});
for(const method of ['jiyuan','jintui','huiyuan'])for(const precess of [0,1])
 cases.push({id:`6-${method}-${precess}`,method:'harmonic',request:{...base,doubingSu28:6,guolaoTuibianMethod:method,guolaoGufaPrecess:precess}});
for(const mode of [7,8])for(const anchor of ['dongzhi','chunfen'])
 cases.push({id:`${mode}-${anchor}`,method:'harmonic',request:{...base,doubingSu28:mode,guolaoEqTropicalAnchor:anchor}});
for(const item of cases){
 const response=await fetch(`${api}/astroextra/${item.method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(item.request),signal:AbortSignal.timeout(120000)});
 const data=await response.json(),chart=data.chart?.chart;
 if(!response.ok||!chart||['fixedStarSu28','su28Adjust','su28Virtual'].some(k=>chart[k]?.length!==28))throw Error(`invalid reference ${item.id}`);
 item.fields=Object.fromEntries(['fixedStarSu28','su28Adjust','su28Virtual'].map(k=>[k,chart[k]]));
}
await writeFile('rust/horosa-western/test-data/direction-derived-su28-fields-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
console.log(JSON.stringify({cases:cases.length,lists:cases.length*3,rows:cases.length*3*28}));
