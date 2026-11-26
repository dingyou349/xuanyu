// Capture independent installed-3.13 polar cusp rows and 3-D source points.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const root=process.env.HOROSA_ORIGINAL_ROOT||path.join(process.env.LOCALAPPDATA,'Programs/Horosa/resources/rt/project');
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
const base={date:'2001/02/03',time:'12:00:00',ad:1,zone:'+01:00',lat:'70n00',lon:'18e57',hsys:1,zodiacal:0,
 pdMethod:'core_alchabitius',pdYears:100,pdaspects:[0],pdSignificators:['Cusps'],pdPromissorTypes:['cusps']};
const cases=[];
for(const pdFrame of ['placidus','koch'])for(const pdtype of [0,1]){
 const name=`${pdFrame}-${pdtype}`,params={...base,pdFrame,pdtype,pdProjection:'horizontal'};
 const call=async p=>{const response=await fetch(`${api}${p}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error(`${name} ${p}: HTTP ${response.status}`);return response.json();};
 const [table,sky]=await Promise.all([call('/predict/pd'),call('/predict/pd3d')]);
 if(!Array.isArray(table.pd)||!sky.points)throw Error(`${name}: invalid source response`);
 const points=Object.fromEntries(Object.entries(sky.points).filter(([id])=>/^(N|HC)_Cusp/.test(id)));
 if(!Object.keys(points).length)throw Error(`${name}: no cusp points`);
 cases.push({name,params,rows:table.pd,points});
 console.log(name,table.pd.length,Object.keys(points).length);
}
const source=await readFile(path.join(root,'astropy/astrostudy/perpredict.py'));
const releases=[];
for(const time of ['00:00:00','06:00:00','12:00:00','18:00:00']){
 const params={...base,time,pdFrame:'placidus',pdProjection:'ptolemy',pdtype:0,pdFramework:'release',pdaspects:[0,60,90,120,180]};
 const response=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});
 const result=await response.json();
 if(!response.ok||!Array.isArray(result.pd))throw Error(`release ${time}: invalid source response`);
 releases.push({name:`release-${time}`,params,rows:result.pd});console.log(`release-${time}`,result.pd.length);
}
await writeFile('rust/horosa-western/test-data/primary-polar-cusps-v313.json',JSON.stringify({referenceBuild:build.commit,sourceSha256:createHash('sha256').update(source).digest('hex'),cases,releases},null,2)+'\n');
