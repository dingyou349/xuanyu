// Preserve the installed 3.13 service's mansion data as independent goldens.
import {writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,orb:2};
const variants=[
 ['harmonic','harmonic',{}],
 ['draconic','draconic',{date:'2024/06/01'}],
 ['north-to-south','relocation',{relocLat:'33s52',relocLon:'151e12',southchart:1}],
 ['south-to-north','relocation',{date:'1985/06/01',zone:'+10:00',lat:'33s52',lon:'151e12',relocLat:'51n30',relocLon:'0w07',southchart:1}],
 ['southern-birth','harmonic',{date:'2026/10/01',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1}],
 ['sidereal','harmonic',{date:'1990/06/01',zodiacal:1,siderealAyanamsa:'raman'}],
 ['historical','harmonic',{date:'1500/06/01',time:'06:10:00',zone:'+00:00',lat:'51n30',lon:'0w07'}],
 ['local-new-year','harmonic',{date:'2001/01/01',time:'00:01:00',zone:'+14:00'}],
 ['bce-new-year','harmonic',{date:'0001/01/01',ad:-1,time:'00:01:00',zone:'+14:00'}],
];
const cases=[];
for(const mode of [0,2,3,4,5,6,7,8])for(const [label,method,extra] of variants)
 cases.push({id:`mode-${mode}-${label}`,method,request:{...base,...extra,doubingSu28:mode}});
for(const method of ['jiyuan','jintui','huiyuan'])for(const precess of [0,1])
 cases.push({id:`mode-6-${method}-${precess}`,method:'harmonic',request:{...base,doubingSu28:6,guolaoTuibianMethod:method,guolaoGufaPrecess:precess}});
cases.push({id:'mode-6-local-new-year-precession',method:'harmonic',request:{...base,date:'2001/01/01',time:'00:01:00',zone:'+14:00',doubingSu28:6,guolaoGufaPrecess:1}});
cases.push({id:'mode-6-bce-new-year-precession',method:'harmonic',request:{...base,date:'0001/01/01',ad:-1,time:'00:01:00',zone:'+14:00',doubingSu28:6,guolaoGufaPrecess:1}});
for(const mode of [7,8])for(const anchor of ['dongzhi','chunfen'])
 cases.push({id:`mode-${mode}-${anchor}`,method:'harmonic',request:{...base,doubingSu28:mode,guolaoEqTropicalAnchor:anchor}});
const compact=({id,name,ra,decl,lon,lat,sign,signlon,wuxing,animal,type})=>({id,name,ra,decl,lon,lat,sign,signlon,wuxing,animal,type});
for(const c of cases){
 const response=await fetch(`${api}/astroextra/${c.method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c.request),signal:AbortSignal.timeout(120000)});
 const data=await response.json(),chart=data.chart?.chart;
 if(!response.ok||!chart||['fixedStarSu28','su28Adjust','su28Virtual'].some(k=>chart[k]?.length!==28))throw Error(`invalid reference ${c.id}`);
 c.expected={displayCoord:chart.displayCoord,stars:chart.fixedStarSu28.map(compact),adjust:chart.su28Adjust.map(compact),virtual:chart.su28Virtual.map(compact),
  signsRA:chart.signsRA,signsRaDoubingSu28:chart.signsRaDoubingSu28,objects:chart.objects.map(({id,su28})=>({id,su28:su28??null}))};
 console.log(c.id);
}
await writeFile('rust/horosa-western/test-data/direction-su28-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
