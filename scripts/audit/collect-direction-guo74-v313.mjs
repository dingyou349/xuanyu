// Capture installed 3.13's original Guo74-derived chart results as an oracle.
// The service must be the pinned 7d09acb4 build; retain each original request.
import {writeFile} from 'node:fs/promises';

const source = process.env.HOROSA_REFERENCE_API || 'http://127.0.0.1:8899';
const web = process.env.HOROSA_REFERENCE_WEB || 'http://127.0.0.1:8003';
const info = await (await fetch(`${web}/build-info.json`)).json();
if (info.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('unexpected reference build');
const base = {date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9,orb:2,doubingSu28:1};
const cases = [
 ['harmonic-before-lichun','harmonic',{}],
 ['harmonic-boolean-mode','harmonic',{doubingSu28:true}],
 ['harmonic-string-mode','harmonic',{doubingSu28:'true'}],
 ['harmonic-after-lichun','harmonic',{date:'2000/02/05'}],
 ['draconic-before-lichun','draconic',{date:'2024/02/04',time:'16:00:00'}],
 ['draconic-after-lichun','draconic',{date:'2024/02/04',time:'17:00:00'}],
 ['draconic-last-second-before-lichun','draconic',{date:'2024/02/04',time:'16:27:07'}],
 ['draconic-first-second-after-lichun','draconic',{date:'2024/02/04',time:'16:27:08'}],
 ['harmonic-sidereal','harmonic',{date:'1990/06/01',zodiacal:1,siderealAyanamsa:'lahiri'}],
 ['harmonic-south','harmonic',{date:'2026/10/01',zone:'+10:00',lat:'33s52',lon:'151e12',southchart:1}],
 ['relocation-north-to-south','relocation',{relocLat:'33s52',relocLon:'151e12',southchart:1}],
 ['relocation-south-to-north','relocation',{date:'1985/06/01',lat:'33s52',lon:'151e12',zone:'+10:00',relocLat:'51n30',relocLon:'0w07',southchart:1}],
 ['harmonic-historical','harmonic',{date:'1500/06/01',time:'06:10:00',zone:'+00:00',lat:'51n30',lon:'0w07'}],
 ['harmonic-first-ad-before-lichun','harmonic',{date:'0001/01/01',ad:1}],
 ['harmonic-first-bce-before-lichun','harmonic',{date:'0001/01/01',ad:-1}],
 ['draconic-bce','draconic',{date:'0500/06/01',ad:-1}],
 ['draconic-future','draconic',{date:'2200/06/01',time:'12:00:00',zone:'-05:00',lat:'40n43',lon:'74w00'}],
];
const result = [];
for (const [id,method,extra] of cases) {
 const request = {...base,...extra};
 const response = await fetch(`${source}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const data = await response.json();
 const chart = data.chart?.chart;
 if (!response.ok || !chart || chart.fixedStarSu28?.length !== 28) throw Error(`Invalid reference chart ${id}`);
 const compactStar = ({id,name,ra,decl,lon,lat,sign,signlon,wuxing,animal,type})=>({id,name,ra,decl,lon,lat,sign,signlon,wuxing,animal,type});
 const stars = chart.fixedStarSu28.map(compactStar);
 const objects = chart.objects.map(({id,su28})=>({id,su28:su28??null}));
 result.push({id,method,request,expected:{displayCoord:chart.displayCoord,stars,objects,
  signsRA:chart.signsRA,signsRaDoubingSu28:chart.signsRaDoubingSu28,
  su28Virtual:chart.su28Virtual.map(compactStar)}});
 console.log(JSON.stringify({id,first:stars[0].name,ra:stars[0].ra,objects:objects.length}));
}
await writeFile('rust/horosa-western/test-data/direction-guo74-v313.json',JSON.stringify({sourceCommit:info.commit,provenance:'Installed 3.13 Python astroextra endpoints, original 28 stars and object assignments.',cases:result},null,2)+'\n');
