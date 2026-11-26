// Verify historical natal editing through the production UI, native service,
// and the installed reference. HOROSA_CIVIL_WEB points at the build under test.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_CIVIL_WEB||'http://127.0.0.1:5346';
const out=process.env.HOROSA_CIVIL_OUT||'G:/CodexTemp/horosa-progressions-verify/radix-civil-v313';
const profile={id:'radix-civil-v313',name:'历法验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const setter=`(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const local=await new BrowserSession().open(),ref=await new BrowserSession().open(),results=[];
await mkdir(out,{recursive:true});
async function openEditor(){
 const visible=`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&e.getClientRects().length&&!e.disabled)`;
 if(!await local.evaluate(`!!(${visible})`)){
  await local.evaluate(`(document.querySelector('[aria-label="星运工具（桌面）"]')||document.querySelector('[aria-label="星运工具（移动）"]')).click();true`);
  await local.waitFor(`!!(${visible})`,{timeout:120000});
 }
 await local.evaluate(`(${visible}).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运出生日期"]')`);
}
async function setDate(date){
 if(await local.evaluate(`document.querySelector('[aria-label="星运出生日期"]').type==='date'`)){
  await local.evaluate(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='输入历史日期').click();true`);
 }
 await local.evaluate(`(${setter})(document.querySelector('[aria-label="星运出生日期"]'),${JSON.stringify(date)});true`);
}
try{
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});window.__civilNatal=[];const original=window.fetch.bind(window);window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'null')}catch{}const response=await original(...args);if(body?.operation==='astro.chart')window.__civilNatal.push({params:body.params,body:await response.clone().json()});return response}}`});
 await Promise.all([local.resize(1440,1000),ref.resize(1440,1000)]);
 await Promise.all([local.navigate(`${web}/#chart/direction`),ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899')]);
 await Promise.all([local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000}),ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000})]);
 console.log('reference and local pages ready');
 let previous='1990-01-01';
 for(const [date,ad] of [['-0300-04-09',-1],['0300-04-09',1],['1500-02-29',1],['1990-02-28',1]]){
  console.log(`checking ${date}`);
  await openEditor();
  const displayed=await local.evaluate(`document.querySelector('[aria-label="星运出生日期"]').value`);
  if(displayed!==previous)throw Error(`Reopened date ${displayed} != ${previous}`);
  if(date==='1990-02-28'){
   await setDate('1582-10-10');
   const before=await local.evaluate('window.__civilNatal.length');
   await local.evaluate(`document.querySelector('.pd-modal-dialog.small .modal-footer button').click();true`);await pause(150);
   const invalid=await local.evaluate(`({alert:document.querySelector('.pd-modal-dialog.small [role="alert"]')?.textContent,count:window.__civilNatal.length})`);
   if(!invalid.alert||invalid.count!==before)throw Error('Gregorian reform gap was accepted');
  }
  await setDate(date);
  await local.evaluate(`document.querySelector('.pd-modal-dialog.small .modal-footer button').click();true`);
  const [,year,month,day]=/^(-?\d+)-(\d{2})-(\d{2})$/.exec(date);
  const slash=`${Number(year)}/${month}/${day}`;
  await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')&&window.__civilNatal.some(x=>x.params.date===${JSON.stringify(slash)}&&x.params.ad===${ad}&&x.body?.response?.Result?.chart?.objects?.length)`,{timeout:120000});
  const birth=`${Number(year)}-${month}-${day} 12:00:00`;
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:${ad},zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'历法验证'}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}&&Number((${props}).astro.chartObj.params.ad)===${ad}`,{timeout:120000});
  const actual=await local.evaluate(`window.__civilNatal.findLast(x=>x.params.date===${JSON.stringify(slash)}&&x.params.ad===${ad})`);
  const reference=await ref.evaluate(`({birth:(${props}).astro.chartObj.params.birth,objects:(${props}).astro.chartObj.chart.objects})`);
  const localChart=actual.body.response.Result;
  if(actual.params.birth!==birth||localChart.params.birth!==birth)throw Error(`Wrong birth: ${JSON.stringify(actual.params)}`);
  let maxLongitudeError=0,count=0;
  for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn']){
   const a=reference.objects.find(x=>x.id===id),b=localChart.chart.objects.find(x=>x.id===id);
   if(!a||!b||!Number.isFinite(Number(a.lon))||!Number.isFinite(Number(b.lon)))throw Error(`Missing ${id} longitude`);
   const delta=Math.abs((((Number(a.lon)-Number(b.lon))+180)%360+360)%360-180);
   maxLongitudeError=Math.max(maxLongitudeError,delta);count++;
  }
  if(maxLongitudeError>1e-5)throw Error(`${date} longitude difference ${maxLongitudeError}`);
  results.push({date,ad,displayed,referenceBirth:reference.birth,backendBirth:localChart.params.birth,count,maxLongitudeError});
  console.log(JSON.stringify(results.at(-1)));
  previous=`${Number(year)}-${month}-${day}`;
 }
 await openEditor();
 if(!await local.evaluate(`document.querySelector('[aria-label="星运出生日期"]').type==='date'`))throw Error('Modern calendar picker did not return');
 await local.evaluate(`document.querySelector('.pd-modal-dialog.small .close-btn').click();true`).catch(async()=>{
  await local.evaluate(`document.querySelector('.pd-modal-dialog.small button[aria-label]')?.click();true`);
 });
 await local.resize(390,844);await pause(500);
 // Reopen at phone width and capture the historical input, including the date hint.
 await openEditor();await setDate('-0300-04-09');await pause(200);
 const layout=await local.evaluate(`(()=>{const e=document.querySelector('.pd-modal-dialog.small'),r=e.getBoundingClientRect();return{viewport:innerWidth,page:document.documentElement.scrollWidth,dialog:r.toJSON(),date:document.querySelector('[aria-label="星运出生日期"]').value}})()`);
 await local.screenshot(`${out}/mobile.png`);
 if(layout.page>layout.viewport||layout.dialog.left<0||layout.dialog.right>layout.viewport||layout.date!=='-0300-04-09')throw Error(`Mobile layout ${JSON.stringify(layout)}`);
 results.push({mobile:layout});
 await writeFile(`${out}/report.json`,JSON.stringify({results},null,2));
 console.log(JSON.stringify({ok:true,results}));
}catch(error){await writeFile(`${out}/report.json`,JSON.stringify({results,error:String(error.stack||error)},null,2));console.error(error);process.exitCode=1;}
finally{await Promise.all([local.close(),ref.close()]);}
