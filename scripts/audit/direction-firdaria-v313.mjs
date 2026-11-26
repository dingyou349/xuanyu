// Compare the live Firdaria rows and persisted AI snapshots with StarQue 3.13.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-firdaria-v313';await mkdir(out,{recursive:true});
const key='horosa.ai.snapshot.module.v1.firdaria';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profiles=[
 {name:'day',birth:'1990-01-01 12:00:00',zone:'+08:00',lat:30,lon:120,latText:'30n00',lonText:'120e00',diurnal:true},
 {name:'night',birth:'1990-01-01 23:00:00',zone:'+08:00',lat:30,lon:120,latText:'30n00',lonText:'120e00',diurnal:false},
 {name:'south',birth:'1988-07-15 22:35:00',zone:'+10:00',lat:-33,lon:151,latText:'33s00',lonText:'151e00',diurnal:false},
];
const ref=await new BrowserSession().open();let loc;const report=[];
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 for(const p of profiles){
  loc=await new BrowserSession().open();await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
  const [date,time]=p.birth.split(' '),profile={id:`firdaria-v313-${p.name}`,name:`法达${p.name}`,gender:'male',date,time,zone:p.zone,latitude:p.lat,longitude:p.lon,createdAt:1,updatedAt:1};
  await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem(${JSON.stringify(key)})}`});
  await ref.resize(1440,1000);await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
  await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
  await ref.evaluate(`localStorage.removeItem(${JSON.stringify(key)});(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(p.birth)},ad:1,zone:${JSON.stringify(p.zone)},lat:${JSON.stringify(p.latText)},lon:${JSON.stringify(p.lonText)},gpsLat:${p.lat},gpsLon:${p.lon},gender:1,hsys:1,zodiacal:0,name:${JSON.stringify(profile.name)}}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(p.birth)}&&Array.isArray((${props})?.astro?.chartObj?.predictives?.firdaria)`,{timeout:120000});
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="firdaria"] [role="tab"]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="firdaria"] [role="tab"]').click();true`);
  await ref.waitFor(`document.querySelectorAll('[id$="-panel-firdaria"] tbody').length===9&&!!JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')?.content`,{timeout:120000});
  await loc.resize(1440,1000);await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='法达星限')).click();true`);
  await loc.waitFor(`document.querySelectorAll('.firdaria-periods table').length===9&&!!JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')?.content`,{timeout:120000});
  const reference=await ref.evaluate(`(()=>{const c=(${props}).astro.chartObj,p=document.querySelector('[id$="-panel-firdaria"]');return {diurnal:c.chart.isDiurnal,jd:c.chart.date.jd,periods:c.predictives.firdaria,rows:[...p.querySelectorAll('tbody')].map(t=>[...t.querySelectorAll('tr')].filter(r=>r.querySelectorAll('td').length===3).map(r=>[...r.querySelectorAll('td')].map(e=>e.textContent.trim()))),snapshot:JSON.parse(localStorage.getItem(${JSON.stringify(key)})).content}})()`);
  const local=await loc.evaluate(`({rows:[...document.querySelectorAll('.firdaria-periods tbody')].map(t=>[...t.querySelectorAll('tr')].map(r=>[...r.querySelectorAll('td')].map(e=>e.textContent.trim()))),snapshot:JSON.parse(localStorage.getItem(${JSON.stringify(key)})).content})`);
  const event=loc.events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request?.url?.includes('/api/v1/predict/native')).map(e=>{try{return JSON.parse(e.params.request.postData||'{}')}catch{return {}}}).findLast(e=>e.endpoint==='western/timing/compute'&&e.params?.method==='firdaria');
  if(reference.diurnal!==p.diurnal||event?.params?.diurnal!==p.diurnal||Math.abs(event.params.jd-reference.jd)>1e-8)throw Error('natal request mismatch '+JSON.stringify({profile:p.name,reference:{jd:reference.jd,diurnal:reference.diurnal},event}));
  if(JSON.stringify(reference.rows)!==JSON.stringify(local.rows)||reference.snapshot!==local.snapshot){
   await writeFile(`${out}/${p.name}-mismatch.json`,JSON.stringify({reference,local,event},null,2));throw Error('Firdaria rows or snapshot differ '+p.name);
  }
  report.push({profile:p,request:event.params,rows:reference.rows.length,subRows:reference.rows.reduce((n,r)=>n+r.length,0),snapshot:reference.snapshot});
  console.log('verified',p.name,reference.rows.length,reference.rows.reduce((n,r)=>n+r.length,0));
  await loc.close();loc=null;
 }
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
}finally{await ref.close();if(loc)await loc.close()}
