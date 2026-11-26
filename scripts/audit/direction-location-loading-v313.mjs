// Delay the real natal HTTP request, then exercise each location entry point.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5367';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-loading-v313';
const old=process.env.HOROSA_LOCATION_EXPECT_OLD==='1';
await mkdir(out,{recursive:true});
const report=[];
for(const [name,label,method] of [['太阳返照','返照地点选择','solar_lunar_return'],['月亮返照','返照地点选择','solar_lunar_return'],['流年法','流年地点选择','transits']]){
 const page=await new BrowserSession().open();
 try{
  const profile={id:'location-loading-v313',name:'延迟本命',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const fetchOriginal=window.fetch.bind(window);window.__nativeCalls=[];window.fetch=async function(input,init){let body;try{body=JSON.parse(init?.body||'null')}catch{}if(String(input).includes('/api/v1/pc/operations')&&body?.operation==='astro.chart'&&!window.__heldNatal){window.__heldNatal=true;await new Promise(resolve=>{window.__releaseNatal=resolve});}const entry=body?.method===${JSON.stringify(method)}?{body,done:false}:null;if(entry)window.__nativeCalls.push(entry);const response=await fetchOriginal(input,init);if(entry){entry.status=response.status;entry.result=await response.clone().json();entry.done=true}return response}}`});
  await page.navigate(`${web}/#chart/direction`);
  await page.waitFor(`!!window.__releaseNatal&&!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);
  const before=await page.evaluate(`({picker:!!document.querySelector('[aria-label="${label}"]'),message:document.querySelector('.direction-stage-main')?.innerText})`);
  if(old){
   if(!before.picker)throw Error(`${name}: old page did not expose the picker during natal loading`);
   await page.evaluate(`document.querySelector('[aria-label="${label}"]').click();true`);
   const coords=await page.evaluate(`({latitude:document.querySelector('[aria-label="手输纬度"]').value,longitude:document.querySelector('[aria-label="手输经度"]').value})`);
   await page.evaluate(`([...document.querySelectorAll('[role=dialog] button')].find(e=>e.textContent.trim()==='确定')).click();window.__releaseNatal();true`);
   await page.waitFor(`window.__nativeCalls.some(e=>e.done&&e.status===200)`,{timeout:120000});
   const request=await page.evaluate(`window.__nativeCalls.filter(e=>e.done).at(-1).body.params`);
   report.push({name,before,coords,request:{returnLat:request.returnLat,returnLon:request.returnLon,dirLat:request.dirLat,dirLon:request.dirLon}});
  }else{
   if(before.picker||!before.message?.includes('正在计算本命盘'))throw Error(`${name}: premature location controls ${JSON.stringify(before)}`);
   await page.evaluate(`window.__releaseNatal();true`);
   await page.waitFor(`!!document.querySelector('[aria-label="${label}"]')&&window.__nativeCalls.some(e=>e.done&&e.status===200)`,{timeout:120000});
   await page.evaluate(`document.querySelector('[aria-label="${label}"]').click();true`);
   const coords=await page.evaluate(`({latitude:document.querySelector('[aria-label="手输纬度"]').value,longitude:document.querySelector('[aria-label="手输经度"]').value})`);
   if(coords.latitude!=='30'||coords.longitude!=='120')throw Error(`${name}: wrong natal location ${JSON.stringify(coords)}`);
   const beforeSubmit=await page.evaluate(`window.__nativeCalls.length`);
   await page.evaluate(`([...document.querySelectorAll('[role=dialog] button')].find(e=>e.textContent.trim()==='确定')).click();true`);
   await page.waitFor(`!document.querySelector('[role=dialog][aria-label="返照地点选择"]')`);
   await page.evaluate(`document.querySelector('[aria-label="${name==='流年法'?'提交流年设置':'提交返照设置'}"]').click();true`);
   await page.waitFor(`window.__nativeCalls.length>${beforeSubmit}&&window.__nativeCalls.at(-1).done`,{timeout:120000});
   const entry=await page.evaluate(`window.__nativeCalls.at(-1)`),params=entry.body.params;
   const lat=params.returnLat??params.dirLat,lon=params.returnLon??params.dirLon;
   if(entry.status!==200||Number(entry.result.ResultCode)!==0||lat!=='30n00'||lon!=='120e00')throw Error(`${name}: wrong submitted location ${JSON.stringify({lat,lon,status:entry.status})}`);
   report.push({name,before,coords,request:{lat,lon},status:entry.status,resultCode:entry.result.ResultCode});
  }
 }finally{await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
