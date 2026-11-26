// Capture independent 3.13 Python PerChart aspect tables for derived charts.
import {writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const base={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9};
const variants=[
 ['harmonic','harmonic',{}],
 ['draconic','draconic',{}],
 ['relocation','relocation',{relocLat:'31n14',relocLon:'121e28'}],
 ['virtual','harmonic',{virtualPointReceiveAsp:true}],
 ['simple','draconic',{simpleAsp:true}],
 ['by-aspect','harmonic',{orbSystem:'byAspect'}],
 ['whole-sign','harmonic',{orbSystem:'wholeSign'}],
 ['sign-moiety','harmonic',{orbSystem:'wholeSignMoiety'}],
 ['luminary','harmonic',{luminaryOrbBonus:30}],
 ['custom-orbs','harmonic',{orbs:{Sun:5,Moon:4,Mercury:3,SaturnMars:2},orbScale:1.5}],
 ['combined','draconic',{virtualPointReceiveAsp:true,simpleAsp:true,orbSystem:'wholeSignMoiety',luminaryOrbBonus:20,orbs:{Sun:5,Moon:4},orbScale:0.8}],
 ['relocation-virtual','relocation',{relocLat:'33s52',relocLon:'151e12',virtualPointReceiveAsp:true,orbSystem:'byAspect'}],
 ['historical','harmonic',{date:'1500/06/01',time:'06:10:00',zone:'+00:00',lat:'51n30',lon:'0w07'}],
 ['draconic-other','draconic',{date:'2024/06/01',time:'08:31:00'}],
 ['sidereal','harmonic',{date:'1990/06/01',zodiacal:1,siderealAyanamsa:'raman'}],
 ['harmonic-1','harmonic',{harmonic:1}],
 ['harmonic-12','harmonic',{harmonic:12}],
 ['harmonic-360','harmonic',{harmonic:360}],
 ['south-chart','harmonic',{date:'1985/06/01',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1}],
 ['no-parts','draconic',{needpars:false,virtualPointReceiveAsp:true}],
 ['selected-objects','harmonic',{virtualPointReceiveAsp:true,objlists:['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds']}],
 ...[0,1,3,5].map(n=>[`house-advance-${n}`,'harmonic',{houseCuspAdvance:n}]),
 ['whole-sign-houses','harmonic',{hsys:0}],
];
const cases=[];
for(const [id,method,extra] of variants){
 const request={...base,...extra};
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const data=await response.json(),expected=data.chart?.aspects;
 if(!response.ok||!expected||Array.isArray(expected.normalAsp)||!Object.keys(expected.normalAsp).length)throw Error(`invalid reference ${id}`);
 const expectedSu=Object.fromEntries(data.chart.chart.objects.map(({id,su})=>[id,su??null]));
 const expectedObjectHouses=Object.fromEntries(data.chart.chart.objects.map(({id,house})=>[id,house??null]));
 const expectedHouses=data.chart.chart.houses.map(({id,lon,planets,ruler,exalt})=>({id,lon,planets,ruler:ruler??null,exalt:exalt??null}));
 const expectedAntiscias=data.chart.chart.antiscias;
 cases.push({id,method,request,expected,expectedSu,expectedObjectHouses,expectedHouses,expectedAntiscias});
 console.log(id);
}
await writeFile('rust/horosa-western/test-data/direction-derived-aspects-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
