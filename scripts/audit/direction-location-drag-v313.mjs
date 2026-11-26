// Compare actual desktop pointer dragging and Escape dismissal with the installed reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-drag-v313';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5368';
await mkdir(out,{recursive:true});
const profile={id:'location-drag-v313',name:'地点拖动对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const scale=Number(process.env.HOROSA_LOCATION_SCALE||1);
const rect=(reference)=>`(()=>{const r=document.querySelector(${JSON.stringify(reference?'.ant-modal-content':'.return-location-sheet')}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`;
const title=(reference)=>`(()=>{const r=document.querySelector(${JSON.stringify(reference?'.ant-modal-title':'.return-location-header .picker-title')}).getBoundingClientRect();return {x:r.x+Math.min(40,r.width/2),y:r.y+r.height/2}})()`;
const move=async(page,point,dx,dy)=>{
 await page.send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',buttons:1,clickCount:1});
 await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:point.x+dx,y:point.y+dy,button:'left',buttons:1});
 await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x+dx,y:point.y+dy,button:'left',buttons:0,clickCount:1});await pause(150);
};
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="solarreturn"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await Promise.all([ref.waitFor(`!![...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000})]);
 await ref.evaluate(`([...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`);await local.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);await pause(700);
 if(scale!==1){await Promise.all([ref.evaluate(`document.documentElement.style.zoom=${scale};true`),local.evaluate(`document.documentElement.style.zoom=${scale};true`)]);await pause(800);}
 const result={};
 for(const [name,page,isRef] of [['reference',ref,true],['local',local,false]]){
  const before=await page.evaluate(rect(isRef));const p=await page.evaluate(title(isRef));await move(page,p,120,70);const after=await page.evaluate(rect(isRef));
  const q=await page.evaluate(title(isRef));
  await page.send('Input.dispatchMouseEvent',{type:'mousePressed',x:q.x,y:q.y,button:'right',buttons:2,clickCount:1});
  await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:q.x+80,y:q.y+40,button:'right',buttons:2});
  await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:q.x+80,y:q.y+40,button:'right',buttons:0,clickCount:1});
  const afterRight=await page.evaluate(rect(isRef));
  await page.send('Input.dispatchMouseEvent',{type:'mousePressed',x:q.x,y:q.y,button:'left',buttons:1,clickCount:1});
  await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:-3000,y:-3000,button:'left',buttons:1});await pause(100);
  const topLeft=await page.evaluate(rect(isRef));
  await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:4000,y:4000,button:'left',buttons:1});await pause(100);
  const bottomRight=await page.evaluate(rect(isRef));
  await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:4000,y:4000,button:'left',buttons:0,clickCount:1});
  await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await pause(400);
  const dismissed=await page.evaluate(`!document.querySelector(${JSON.stringify(isRef?'.ant-modal-wrap:not([style*="display: none"]) .ant-modal-content':'.return-location-sheet')})`);
  await page.evaluate(isRef?`([...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`:`document.querySelector('[aria-label="返照地点选择"]').click();true`);await pause(700);
  const reopened=await page.evaluate(rect(isRef));
  result[name]={before,after,delta:{x:after.x-before.x,y:after.y-before.y},afterRight,topLeft,bottomRight,dismissed,reopened};
 }
 await writeFile(`${out}/report.json`,JSON.stringify(result,null,2));
 for(const phase of ['before','after'])for(const property of ['x','y','width','height'])if(Math.abs(result.reference[phase][property]-result.local[phase][property])>2)throw Error(`${phase} ${property} differs: ${JSON.stringify(result)}`);
 for(const axis of ['x','y'])if(Math.abs(result.reference.delta[axis]-result.local.delta[axis])>1)throw Error(`drag ${axis} differs: ${JSON.stringify(result)}`);
 for(const name of ['reference','local'])for(const axis of ['x','y'])if(Math.abs(result[name].afterRight[axis]-result[name].after[axis])>1)throw Error(`right button moved ${name}: ${JSON.stringify(result)}`);
 for(const name of ['reference','local'])for(const phase of ['topLeft','bottomRight'])for(const axis of ['x','y']){
  const expected=phase==='topLeft'?(axis==='x'?80*scale-result[name].before.width:0):(axis==='x'?1440-80*scale:1000-80*scale);
  if(Math.abs(result[name][phase][axis]-expected)>2)throw Error(`${name} ${phase} ${axis} is outside expected bound: ${JSON.stringify(result)}`);
 }
 for(const name of ['reference','local'])for(const axis of ['x','y'])if(Math.abs(result[name].reopened[axis]-result[name].bottomRight[axis])>1)throw Error(`${name} did not retain position: ${JSON.stringify(result)}`);
 for(const phase of ['topLeft','bottomRight','reopened'])for(const axis of ['x','y'])if(Math.abs(result.reference[phase][axis]-result.local[phase][axis])>2)throw Error(`${phase} ${axis} differs: ${JSON.stringify(result)}`);
 if(!result.reference.dismissed||!result.local.dismissed)throw Error(`Escape did not dismiss both dialogs: ${JSON.stringify(result)}`);
 console.log(JSON.stringify(result));
}finally{await Promise.all([ref.close(),local.close()]);}
