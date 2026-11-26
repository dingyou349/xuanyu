// Compare Escape when the location timezone dropdown is open and closed.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5368';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-escape-v313';
await mkdir(out,{recursive:true});
const profile={id:'location-escape-v313',name:'地点关闭对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen})]);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="solarreturn"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await Promise.all([ref.waitFor(`!![...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000})]);
 await ref.evaluate(`([...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`);await local.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);await pause(600);
 const inspect=(reference)=>reference?`({dialog:!!document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-content'),menu:!!document.querySelector('[class*="tzSelect___"].ant-select-open')})`:`(()=>{const e=document.querySelector('[aria-label="地点时区"]');return {dialog:!!document.querySelector('.return-location-sheet'),menu:e?.getAttribute('aria-expanded')==='true'}})()`;
 const click=async(page,selector)=>{const p=await page.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',buttons:1,clickCount:1});await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',buttons:0,clickCount:1});await pause(300)};
 const escape=async(page)=>{await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await pause(300)};
 const result={};
 for(const [name,page,isRef] of [['reference',ref,true],['local',local,false]]){
  await click(page,isRef?'[class*="tzSelect___"] .ant-select-selector':'[aria-label="地点时区"]');
  const opened=await page.evaluate(inspect(isRef));await escape(page);const afterFirst=await page.evaluate(inspect(isRef));await escape(page);const afterSecond=await page.evaluate(inspect(isRef));
  result[name]={opened,afterFirst,afterSecond};
 }
 await writeFile(`${out}/report.json`,JSON.stringify(result,null,2));
 for(const phase of ['opened','afterFirst','afterSecond'])if(JSON.stringify(result.reference[phase])!==JSON.stringify(result.local[phase]))throw Error(`${phase} differs: ${JSON.stringify(result)}`);
 console.log(JSON.stringify(result));
}finally{await Promise.all([ref.close(),local.close()]);}
