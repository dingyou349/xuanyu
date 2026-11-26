// Capture the installed 3.13 legacy projection's table and sky independently.
import {writeFile} from 'node:fs/promises';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const base={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,
 pdMethod:'core_alchabitius',pdFrame:'alcabitius',pdFramework:'aspect',pdtype:0,pdYears:100,
 pdProjection:'horosa_legacy',pdTimeKey:'Ptolemy'};
const variants=[
 ['default',{}],['right',{pdAspectSide:1}],['left',{pdAspectSide:2}],
 ['neo-left',{pdTradConverse:0,pdAspectSide:2}],
 ['neo-converse',{pdTradConverse:0,pdDirect:0,pdConverse:1}],
 ['ignore-sig',{pdIgnoreSigLat:1}],['ignore-prom',{pdIgnorePromLat:1,pdPromAspectLat:2}],
 ['parallax',{pdLunarParallax:1}],['true-position',{pdTruePosition:1}],
 ['combined',{pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1}],
 ['old-method',{pdMethod:'horosa_legacy'}],['old-method-right',{pdMethod:'horosa_legacy',pdAspectSide:1}],
 ['old-method-options',{pdMethod:'horosa_legacy',pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1}],
 ['sydney',{date:'2000/02/29',time:'23:45:30',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1,pdAspectSide:2,pdLunarParallax:1}],
 ['future',{date:'2024/05/17',time:'11:30:00',pdAspectSide:1,pdTruePosition:1}],
 ['seconds',{lat:'30n00:30',lon:'120e00:45',pdAspectSide:1}],
 ['sidereal',{zodiacal:1,siderealAyanamsa:'fagan_bradley',pdAspectSide:2}],
];
const post=async(path,params)=>{const r=await fetch(`${ref}${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(`${path}: ${r.status}`);return r.json();};
const cases=[];
for(const [name,opts] of variants){
 const params={...base,...opts};const [table,sky]=await Promise.all([post('/predict/pd',params),post('/predict/pd3d',params)]);
 if(!Array.isArray(table.pd)||!sky.points||!sky.frame||!sky.circles)throw Error(`invalid result: ${name}`);
 cases.push({name,params,rows:table.pd,points:sky.points,circles:sky.circles,frame:sky.frame});
 console.log(name,table.pd.length,Object.keys(sky.points).length);
}
await writeFile('rust/horosa-western/test-data/primary-legacy-options-v313.json',JSON.stringify({source:'installed StarQue 3.13 /predict/pd and /predict/pd3d',cases})+'\n');
