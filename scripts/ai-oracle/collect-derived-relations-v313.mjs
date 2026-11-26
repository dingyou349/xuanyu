// Collect derived-chart relationship and mutable status fields from installed 3.13.
import {readFile,writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const source=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-dignity-v313.json','utf8'));
const base={date:'1990/01/04',time:'12:00:00',zone:'+08:00',lat:'30n16',lon:'120e09',hsys:3,harmonic:7,relocLat:'31n14',relocLon:'121e28'};
const probe=(date,time,harmonic)=>({...base,date,time,harmonic,vocIncludeOuter:true});
const trueVoc={
 harmonic:{by_orb:probe('1990/01/03','12:00:00',3),by_sign_orb:probe('1990/01/03','12:00:00',3),by_sign_perfect:probe('1990/01/01','12:00:00',1)},
 draconic:{by_orb:probe('1990/01/07','12:00:00',7),by_sign_orb:probe('1990/01/07','12:00:00',7),by_sign_perfect:probe('1990/01/04','23:00:00',4)},
 relocation:{by_orb:probe('1990/01/07','12:00:00',7),by_sign_orb:probe('1990/01/07','12:00:00',7),by_sign_perfect:probe('1990/01/01','12:00:00',1)},
};
const chariot={harmonic:probe('1990/01/03','12:00:00',3),draconic:probe('1990/01/01','12:00:00',1),relocation:probe('1990/01/17','12:00:00',17)};
const relationPolicies={
 expanded:{orbSystem:'perObject',luminaryOrbBonus:100,orbScale:1.3},
 moiety:{orbSystem:'wholeSignMoiety',luminaryOrbBonus:50,orbScale:0.7},
 aspect:{orbSystem:'byAspect',orbs:{Sun:3,Moon:3,Mercury:3,Venus:3,Mars:3,Jupiter:3,Saturn:3}},
 sign:{orbSystem:'wholeSign'},
};
const extra=[
 ...['harmonic','draconic','relocation'].flatMap(method=>['12:00:00','23:00:00'].map(time=>({id:`chaldean-${method}-${time}`,method,request:{...base,time,termsVariant:3,strongRecption:false}}))),
 ...['lilly','exempt4','by_orb','by_sign_perfect','kenodromia','by_sign_orb'].flatMap(vocMode=>['harmonic','draconic','relocation'].map(method=>({id:`voc-${vocMode}-${method}`,method,request:{...base,vocMode,vocIncludeOuter:true}}))),
 ...Object.entries(trueVoc).flatMap(([method,modes])=>Object.entries(modes).map(([vocMode,request])=>({id:`voc-true-${vocMode}-${method}`,method,request:{...request,vocMode}}))),
 ...Object.entries(chariot).flatMap(([method,request])=>[false,true].map(combustOwnChariotExempt=>({id:`chariot-${method}-${combustOwnChariotExempt}`,method,request:{...request,cazimiOrb:1,combustOrb:12,underBeamsOrb:20,combustOwnChariotExempt}}))),
 ...['harmonic','draconic','relocation'].flatMap(method=>[1,9,19].flatMap((day,index)=>Object.entries(relationPolicies).map(([name,options])=>({
  id:`relation-${method}-${day}-${name}`,method,request:{...probe(`1990/01/${String(day).padStart(2,'0')}`,index%2?'23:00:00':'12:00:00',[3,8,17][index]),...options,strongRecption:false,termsVariant:3}
 })))),
 {id:'weak-custom',method:'harmonic',request:{...base,strongRecption:false,termsVariant:1,leoBoundFirst:true,triplicity:'PtolemaicWaterVariant',cazimiOrb:1,combustOrb:12,underBeamsOrb:20}},
];
const keys=['sunPos','isVOC'];
const cases=[];
for(const {id,method,request} of [...source.cases,...extra]){
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();
 const chart=result.chart;
 if(!response.ok||!Array.isArray(chart?.chart?.objects))throw Error(`invalid reference ${id}`);
 const objects=chart.chart.objects.map(obj=>Object.fromEntries([['id',obj.id],...keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]])]));
 if(id.startsWith('voc-true-')&&objects.find(o=>o.id==='Moon')?.isVOC!==true)throw Error(`probe no longer exercises true VOC: ${id}`);
 const fields=Object.fromEntries(['receptions','mutuals','declParallel','surround'].filter(key=>Object.hasOwn(chart,key)).map(key=>[key,chart[key]]));
 cases.push({id,method,request,objects,fields});console.log(id,Object.keys(fields).join(','));
}
await writeFile('rust/horosa-western/test-data/direction-derived-relations-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
