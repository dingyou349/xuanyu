// Capture the installed 3.13 endpoint's actual rows and sky for the two
// zodiacal pd_engine methods. This does not modify the reference installation.
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const base={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'31n38',lon:'118e27',hsys:1,
 pdMethod:'core_alchabitius',pdFrame:'alcabitius',pdFramework:'aspect',pdtype:0,pdYears:50,
 pdTimeKey:'Ptolemy',pdDirect:1,pdConverse:1};
const variants=[
 ['default',{}],['left',{pdAspectSide:2}],['right',{pdAspectSide:1}],
 ['neo',{pdTradConverse:0}],['neo-left-direct',{pdTradConverse:0,pdAspectSide:2,pdDirect:1,pdConverse:0}],
 ['neo-right-converse',{pdTradConverse:0,pdAspectSide:1,pdDirect:0,pdConverse:1}],
 ['ignore-sig',{pdIgnoreSigLat:1}],['ignore-prom',{pdIgnorePromLat:1}],
 ['parallax',{pdLunarParallax:1}],['true-position',{pdTruePosition:1}],
 ['point-options',{pdLunarParallax:1,pdTruePosition:1,pdIgnoreSigLat:1,pdIgnorePromLat:1}],
 ['aspect-lat-1',{pdPromAspectLat:1}],['aspect-lat',{pdPromAspectLat:2}],
 ['aspect-lat-3',{pdPromAspectLat:3}],['aspect-lat-4',{pdPromAspectLat:4}],['parallel',{pdParallel:1}],
 ['extras',{pdAntiscia:1,pdTerms:1,pdParallel:1,pdSignificators:['Desc','IC','Cusps','Stars'],pdPromissorTypes:['cusps','stars','lots']}],
 ['sydney',{date:'2000/02/29',time:'23:45:30',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1}],
 ['sydney-sidereal',{date:'2000/02/29',time:'23:45:30',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1,zodiacal:1,siderealAyanamsa:'fagan_bradley'}],
 ['sydney-future',{date:'2024/05/17',time:'11:30:00',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1}],
 ['sydney-topocentric',{date:'2000/02/29',time:'23:45:30',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1,topocentricMoon:1,pdLunarParallax:1}],
 ['true-node',{westNodeType:'true'}],['topocentric-moon',{topocentricMoon:1}],
 ['fortune-reversal',{lotReversal:1}],['fortune-sign',{lotProjection:'sign'}],
 ['sidereal',{zodiacal:1,siderealAyanamsa:'fagan_bradley'}],['future',{date:'2024/05/17',time:'11:30:00'}],
 ['bce',{date:'-44/03/15',time:'12:00:00',zone:'+00:00',lat:'40n00',lon:'10w00',pdTimeKey:'Naibod'}],
 ['long-years',{pdYears:370,pdaspects:[0,90]}],['without-conjunction',{pdaspects:[60,90,120,180],pdAntiscia:1}],
 ['seconds-coordinates',{lat:'31n38:24',lon:'118e27:18'}],['high-north',{lat:'65n00'}],['high-south',{lat:'65s00'}],
];
const skyNames=new Set(['default','left','neo-left-direct','point-options','extras','sidereal','seconds-coordinates',
 'aspect-lat-1','aspect-lat','aspect-lat-3','aspect-lat-4',
 'sydney','sydney-sidereal','sydney-topocentric','true-node','topocentric-moon','fortune-reversal','fortune-sign']);
const post=async(path,body)=>{const r=await fetch(`${ref}${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(`${path} HTTP ${r.status}`);return r.json();};
const cases=[];
for(const projection of ['zodiacal','ra_direct'])for(const [name,options] of variants){
 const params={...base,pdProjection:projection,...options};
 const [table,sky]=await Promise.all([post('/predict/pd',params),skyNames.has(name)?post('/predict/pd3d',params):null]);
 if(!Array.isArray(table.pd)||sky&&(!sky.points||!sky.frame||!sky.circles))throw Error('invalid source response');
 const c={name:`${projection}-${name}`,params,rows:table.pd};
 if(sky)Object.assign(c,{points:sky.points,circles:sky.circles,frame:sky.frame});
 cases.push(c);console.log(c.name,c.rows.length);
}
const body=JSON.stringify({source:'installed StarQue 3.13 /predict/pd and /predict/pd3d',cases});
await writeFile('rust/horosa-western/test-data/primary-direct-zodiacal-v313.json',body+'\n');
console.log('Wrote',cases.length,'cases, sha256',createHash('sha256').update(body).digest('hex'));
