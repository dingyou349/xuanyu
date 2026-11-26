// Compare the real local ACG endpoints with the installed 3.13 reference.
import { mkdir, writeFile } from 'node:fs/promises';
const referenceRoot = 'http://127.0.0.1:8899';
const localRoot = `${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/predict/native`;
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const base = { date:'1990/01/01', time:'12:00:00', zone:'+08:00', lat:'30n00', lon:'120e00', ad:1,
  mode:'mundo', coord:'geo', hsys:'placidus', lsMode:'great', geodetic:'sepharial', geodeticVar:'longitude',
  geodeticZero:'', cuspLines:'0', posType:'apparent', horizon:'geometric', nodeType:'mean', lilithType:'mean',
  draconic:'off', harmonic:'1', vibration:'0', midpointMode:'zodiac', lotsCustom:'', asteroids:'0', ayanamsa:'', stars:'0' };
const cases = [
 ['default','acg',{}], ['zodiac','acg',{mode:'zodiac'}], ['topocentric','acg',{coord:'topo'}],
 ['heliocentric','acg',{coord:'helio'}], ['true-positions-nodes','acg',{posType:'true',nodeType:'true',horizon:'apparent'}],
 ['harmonic-draconic','acg',{harmonic:'5',draconic:'true'}], ['sidereal','acg',{ayanamsa:'lahiri'}],
 ['cusp-lines','acg',{cuspLines:'1',hsys:'regiomontanus'}], ['fixed-stars','acg',{stars:'1'}],
 ['vibration-lots','acg',{vibration:'1',lotsCustom:'asc,venus,sun,sect',midpointMode:'mundo'}],
 ['geodetic','acg',{geodetic:'johndro',geodeticVar:'ra',geodeticZero:'-10',lsMode:'rhumb'}],
 ['ccg','acg',{ccgDate:'2026/03/20',ccgTime:'22:45:57',ccgMix:'transit'}],
 ['bce-directional','acg',{date:'-0044/03/15',ad:0,lat:'31s14:30',lon:'74w00'}],
 ['bce-era','acg',{date:'0044/03/15',ad:0,lat:'41n54',lon:'12e30'}],
 ['southern-coordinates','acg',{date:'1980/07/04',zone:'-03:00',lat:'34s36',lon:'58w23'}],
 ['synastry','acg',{relMode:'synastry',relDate:'1991/03/12',relTime:'08:20:00',relZone:'-05:00',relLat:'40n43',relLon:'74w00'}],
 ['davison','acg',{relMode:'davison',relDate:'1991/03/12',relTime:'08:20:00',relZone:'-05:00',relLat:'40n43',relLon:'74w00'}],
 ['composite','acg',{relMode:'composite',relDate:'1991/03/12',relTime:'08:20:00',relZone:'-05:00',relLat:'40n43',relLon:'74w00'}],
 ['point','acgpoint',{clickLat:51.5,clickLon:-0.12,orb:2,hsys:'whole',ayanamsa:'lahiri'}],
 ['event','acgevent',{kind:'aries_ingress',direction:'next',fromDate:'1990/01/01',zone:'+08:00'}],
];
function differences(a,b){
 let count=0,max=0;const examples=[];
 function visit(x,y,path){
  if(x===y)return;
  if(typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)){
   const d=Math.abs(x-y); if(d<=1e-8)return; max=Math.max(max,d);
  } else if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){
   for(const k of new Set([...Object.keys(x),...Object.keys(y)]))visit(x[k],y[k],path+'/'+k);return;
  }
  count++;if(examples.length<12)examples.push({path,expected:x&&typeof x==='object'?'[object]':x,actual:y&&typeof y==='object'?'[object]':y});
 }
 visit(a,b,'');return {count,maxNumericDelta:max,examples};
}
const report=[];
for(const [id,endpoint,extra] of cases){
 const params=endpoint==='acgevent'?extra:{...base,...extra};
 const post=(url,body)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const ref=await post(`${referenceRoot}/location/${endpoint}`,params);const raw=await ref.json();
 const loc=await post(localRoot,{endpoint:`/location/${endpoint}`,params});const body=await loc.json();
 const diff=differences(raw,body.Result??body);
 const item={id,refStatus:ref.status,localStatus:loc.status,diff,refError:raw.err,localError:body.message};report.push(item);
 console.log(JSON.stringify(item));
}
await mkdir('.artifacts/aux-acg-v313',{recursive:true});
await writeFile('.artifacts/aux-acg-v313/report.json',JSON.stringify(report,null,2));
if(report.some(x=>x.refStatus!==x.localStatus||x.refError||x.localError||x.diff.count))process.exitCode=1;
