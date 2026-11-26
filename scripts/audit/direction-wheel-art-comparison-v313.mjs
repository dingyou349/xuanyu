// Check that the shared wheel-art setting does not change predictive comparison wheels.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_ART_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_ART_OUT||'G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-comparison-v313';
const profile={id:'direction-wheel-art-comparison-v313',name:'双盘样式核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const setArt=async art=>{await Promise.all([
 ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{wheelArt:${JSON.stringify(art)}}});true`),
 local.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt=${JSON.stringify(art)};localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`),
]);await pause(250);};
const capture=(root,isRef)=>`(()=>{const root=${root};const svg=[...root.querySelectorAll('svg')].filter(e=>{const r=e.getBoundingClientRect();return r.width>200&&r.height>200}).sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];if(!svg)return null;const r=svg.getBoundingClientRect(),counts=Object.fromEntries(['circle','path','line','text'].map(x=>[x,svg.querySelectorAll(x).length]));counts.arcPaths=[...svg.querySelectorAll('path')].filter(e=>/[Aa]/.test(e.getAttribute('d')||'')).length;return{box:{left:r.left,right:r.right,w:r.width,h:r.height},page:document.documentElement.scrollWidth,square:!!root.querySelector('${isRef?'.horosa-wheelart-board,.horosa-wheelart-south-board':'.wheelart-board'}'),texts:[...svg.querySelectorAll('text')].map(e=>e.textContent),counts}})()`;
async function touchView(name){const point=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.direction-return-views [role="tab"]')].find(x=>x.textContent.trim()===${JSON.stringify(name)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,h:r.height}})()`);await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(150);return point;}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const [key,name] of [['solarreturn','太阳返照'],['lunarreturn','月亮返照'],['givenyear','流年法']]){
  await local.resize(1440,1000);await setArt('classic');const rp=`document.querySelector('[id$="-panel-${key}"]')`,lp=`document.querySelector('.direction-return-comparison')`;
  await ref.evaluate(`document.querySelector('[data-node-key="${key}"] [role="tab"]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);
  await Promise.all([ref.waitFor(`!!${rp}?.querySelector('svg')`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-wheel svg')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  if(key==='lunarreturn'){
   const instance=`(()=>{const e=${rp}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
   await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='1月').querySelector('.ant-select-selector')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await Promise.all([ref.waitFor(`!!${instance}?.state?.dirChart?.secLuneReturn&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!![...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()==='第二返照对比盘')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  }
  for(const view of key==='lunarreturn'?['对比盘','第二返照对比盘']:['对比盘']){
   await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
   await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(300);
   let base;
   for(const art of ['classic','hellenistic','medieval','northIndian','southIndian']){
    const before=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;await setArt(art);
    const [a,b]=await Promise.all([ref.evaluate(capture(rp,true)),local.evaluate(capture(lp,false))]);
    const requests=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
    const id=`${key}-${view}-${art}`;report[id]={reference:a,local:b,requests};
    if(!a||!b||a.square||b.square||!a.counts.arcPaths||!b.counts.circle||!a.texts.length||!b.texts.length||requests)failures.push({id,error:'comparison wheel missing or changed mode'});
    if(!base)base={reference:a,local:b};else for(const [side,now] of [['reference',a],['local',b]])if(JSON.stringify(now?.texts)!==JSON.stringify(base[side]?.texts)||JSON.stringify(now?.counts)!==JSON.stringify(base[side]?.counts))failures.push({id,error:`${side} wheel content changed`});
    console.log(JSON.stringify({id,ref:a?.counts,local:b?.counts,requests,failures:failures.length}));
   }
   for(const width of [320,390]){
    await local.resize(width,844);await pause(150);const point=await touchView(view);
    const b=await local.evaluate(capture(lp,false));const active=await local.evaluate(`document.querySelector('.direction-return-views [aria-selected="true"]')?.textContent.trim()`);
    report[`${key}-${view}-${width}`]={wheel:b,active,point};
    if(!b||b.square||b.page>width+1||b.box.left<0||b.box.right>width+1||active!==view||point.h<44)failures.push({key,view,width,error:'mobile comparison',b,active,point});
   }
   await local.resize(1440,1000);
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
