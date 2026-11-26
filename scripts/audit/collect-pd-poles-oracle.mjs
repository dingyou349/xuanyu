// Run against the isolated v3.12 Python service on 18899 to regenerate the
// native test fixture. Requests and complete responses are preserved together.
import {writeFile} from 'node:fs/promises';
const base={date:'1990/01/01',time:'12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0};
const cases=[];
for(const projection of ['ptolemy','placidus','regiomontanus','campanus','topocentric']){
 for(const pdtype of [0,1])cases.push({name:`${projection}-${pdtype}`,params:{...base,pdProjection:projection,pdFrame:'alcabitius',pdtype}});
}
cases.push({name:'south-true-latitude',params:{...base,date:'1984/06/21',time:'23:19:00',zone:'-03:00',lat:'33s52',lon:'70w40',pdProjection:'topocentric',pdFrame:'regiomontanus',pdtype:1}});
cases.push({name:'extra-points',params:{...base,pdProjection:'regiomontanus',pdFrame:'campanus',pdtype:1,pdSignificators:['Desc','IC','Cusps','Stars','Lots','Syzygy','Spirit']}});
cases.push({name:'recent',params:{...base,date:'2020/03/02',time:'03:43:11',zone:'+05:30',lat:'28n36',lon:'77e12',pdProjection:'ptolemy',pdtype:0}});
cases.push({name:'sidereal',params:{...base,date:'1979/10/14',time:'18:35:00',zone:'+05:30',lat:'19n04',lon:'72e52',zodiacal:1,siderealAyanamsa:'lahiri',pdProjection:'campanus',pdtype:1,pdSignificators:['Stars','Cusps','Spirit']}});
cases.push({name:'extreme-latitude',params:{...base,date:'2001/02/03',lat:'70n00',lon:'18e57',zone:'+01:00',pdProjection:'topocentric',pdtype:1,pdSignificators:['Cusps']}});
cases.push({name:'terms-direction',params:{...base,pdProjection:'placidus_under_pole',pdtype:2}});
cases.push({name:'legacy-method-fallback',params:{...base,pdMethod:'regiomontanus',pdtype:0,pdSignificators:['Cusps']}});
for(const item of cases){
 const response=await fetch('http://127.0.0.1:18899/predict/pdpoles',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(item.params)});
 item.result=await response.json();console.log(item.name,response.status,Object.keys(item.result));
}
await writeFile('rust/horosa-western/test-data/pd-poles-v312-oracle.json',JSON.stringify(cases,null,2));
