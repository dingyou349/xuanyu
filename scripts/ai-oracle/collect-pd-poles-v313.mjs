// Capture the installed 3.13 pole endpoint for projections and point options.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const root=process.env.HOROSA_ORIGINAL_ROOT||path.join(process.env.LOCALAPPDATA,'Programs/Horosa/resources/rt/project');
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
const base={date:'1990/01/01',time:'12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0,pdFrame:'alcabitius',pdMethod:'core_alchabitius'};
const projections=['ptolemy','placidus','regiomontanus','campanus','topocentric','morinus','zodiacal','placidus_under_pole','ra_direct','in_zodiaco_lon','in_zodiaco_abs','horosa_legacy','horizontal','koch'];
const cases=[];
for(const pdProjection of projections)for(const pdtype of [0,1,4])cases.push({name:`${pdProjection}-${pdtype}`,params:{...base,pdProjection,pdtype}});
for(const pdProjection of ['ptolemy','regiomontanus','topocentric','horizontal','koch']){
 for(const options of [{pdIgnoreSigLat:1},{pdTruePosition:1},{pdIgnoreSigLat:1,pdTruePosition:1}])
  cases.push({name:`${pdProjection}-mundane-${Object.keys(options).join('-')}`,params:{...base,pdProjection,pdtype:1,...options}});
}
cases.push(
 {name:'extras',params:{...base,pdProjection:'horizontal',pdtype:1,pdSignificators:['Desc','IC','Cusps','Stars','Lots','Syzygy','Spirit']}},
 {name:'sidereal-extras',params:{...base,date:'1979/10/14',time:'18:35:00',zone:'+05:30',lat:'19n04',lon:'72e52',zodiacal:1,siderealAyanamsa:'lahiri',pdProjection:'campanus',pdtype:1,pdSignificators:['Stars','Cusps','Spirit']}},
 {name:'south',params:{...base,date:'1984/06/21',time:'23:19:00',zone:'-03:00',lat:'33s52',lon:'70w40',pdProjection:'koch',pdtype:1}},
 {name:'high-latitude',params:{...base,date:'2001/02/03',lat:'70n00',lon:'18e57',zone:'+01:00',pdProjection:'horizontal',pdtype:1}},
 {name:'legacy-method',params:{...base,pdMethod:'morinus',pdtype:0}},
);
// Independent chart dates/hemispheres and circumpolar bodies exercise branch
// selection, true-position displacements, and the mean/true natal node.
for(const [name,chart] of Object.entries({
 night:{date:'1979/10/14',time:'23:35:00',zone:'+05:30',lat:'19n04',lon:'72e52'},
 southern:{date:'1984/06/21',time:'23:19:00',zone:'-03:00',lat:'33s52',lon:'70w40'},
 equator:{date:'2024/04/08',time:'11:23:00',zone:'-05:00',lat:'0n00',lon:'78w30'},
 polar:{date:'2001/02/03',time:'23:30:00',zone:'+01:00',lat:'70n00',lon:'18e57'},
})){
 for(const pdProjection of ['ptolemy','topocentric','horizontal','koch']){
  cases.push({name:`${name}-${pdProjection}-true`,params:{...base,...chart,pdProjection,pdtype:1,pdTruePosition:1,westNodeType:'true'}});
  cases.push({name:`${name}-${pdProjection}-zero-lat`,params:{...base,...chart,pdProjection,pdtype:1,pdIgnoreSigLat:1}});
 }
}
for(const pdFrame of ['alcabitius','placidus','regiomontanus','campanus','topocentric','meridian','porphyry','equal','wholesign','morinus','koch','equal_hour_circle'])
 cases.push({name:`cusps-${pdFrame}`,params:{...base,pdFrame,pdProjection:'horizontal',pdtype:1,pdSignificators:['Cusps']}});
for(const pdtype of [2,3])
 cases.push({name:`term-mode-${pdtype}`,params:{...base,pdProjection:'regiomontanus',pdtype,pdTruePosition:1}});
cases.push(
 {name:'south-relocated-extras',params:{...base,date:'1984/06/21',time:'23:19:00',zone:'-03:00',lat:'33s52',lon:'70w40',southchart:1,pdProjection:'horizontal',pdtype:1,pdTruePosition:1,pdSignificators:['Cusps','Stars','Lots','Syzygy','Spirit']}},
 {name:'sidereal-night-true',params:{...base,date:'1979/10/14',time:'23:35:00',zone:'+05:30',lat:'19n04',lon:'72e52',zodiacal:1,siderealAyanamsa:'lahiri',pdProjection:'topocentric',pdtype:1,pdTruePosition:1}},
 {name:'topocentric-moon',params:{...base,topocentricMoon:1,pdProjection:'horizontal',pdtype:1,pdTruePosition:1,pdSignificators:['Spirit']}},
 {name:'unknown-projection',params:{...base,pdProjection:'invalid',pdtype:1}},
 {name:'polar-cusps',params:{...base,date:'2001/02/03',lat:'70n00',lon:'18e57',zone:'+01:00',pdFrame:'placidus',pdProjection:'horizontal',pdtype:1,pdSignificators:['Cusps']}},
 {name:'fortune-variant',params:{...base,lotProjection:'sign',lotReversal:'off',pdProjection:'horizontal',pdtype:1,pdTruePosition:1,pdSignificators:['Lots','Spirit']}},
 {name:'sidereal-extras-true',params:{...base,date:'1979/10/14',time:'23:35:00',zone:'+05:30',lat:'19n04',lon:'72e52',zodiacal:1,siderealAyanamsa:'lahiri',pdProjection:'horizontal',pdtype:1,pdTruePosition:1,pdSignificators:['Cusps','Stars','Lots','Syzygy','Spirit']}},
);
for(const time of ['05:30:00','06:00:00','06:30:00','06:40:00','06:45:00','07:00:00','17:30:00','18:00:00','18:30:00'])
 cases.push({name:`sect-${time}`,params:{...base,time,sectBuffer:'ptolemy5',pdProjection:'horizontal',pdtype:1,pdTruePosition:1,pdSignificators:['Spirit']}});
for(const c of cases){
 const r=await fetch(`${api}/predict/pdpoles`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c.params),signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error(`${c.name}: HTTP ${r.status}`);
 c.result=await r.json();
 if(!c.result?.projection||!c.result?.poles||!Object.keys(c.result.poles).length)throw Error(`${c.name}: invalid result`);
 console.log(c.name,Object.keys(c.result.poles).length);
}
const source=await readFile(path.join(root,'astropy/astrostudy/perpredict.py'));
const output={source:'installed 3.13 /predict/pdpoles',referenceBuild:build.commit,sourceSha256:createHash('sha256').update(source).digest('hex'),cases};
await writeFile('rust/horosa-western/test-data/pd-poles-v313-oracle.json',JSON.stringify(output,null,2)+'\n');
console.log('Wrote',cases.length,'cases');
