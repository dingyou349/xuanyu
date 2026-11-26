// Live comparison for the legacy virtual-point visibility preferences.
// Requires the reference UI on :8000, reference APIs on :19994/:18899,
// and the local Vite application on :5198 with its native service running.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

async function selectSkyView(browser,value){
 const trigger='[aria-label="主限三维观察视角"]';
 if(await browser.evaluate(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('data-value')`)===value)return;
 await browser.evaluate(`document.querySelector(${JSON.stringify(trigger)}).click();true`);
 const option=`[role="option"][data-value="${value}"]`;
 await browser.waitFor(`!!document.querySelector(${JSON.stringify(option)})`);
 await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(option)});e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));e.click();return true})()`);
 await browser.waitFor(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('data-value')===${JSON.stringify(value)}`);
}

const out='.artifacts/direction-sky/legacy-virtual';
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
const preload=`(()=>{try{localStorage.setItem('horosa.pdsphere.virtualToggles',JSON.stringify({aspect:true,antiscia:true,term:true}));localStorage.setItem('horosa.pdsphere.focusMode','all');localStorage.setItem('horosa.pdsphere.viewMode','globe')}catch{}})()`;
const ids=['A_Saturn_0','C_Mercury_0','T_Jupiter_Capricorn'];
try{
 for(const browser of [ref,local])await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:preload});
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-pdsphere-chrome svg title').length>0`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=(${sphere}).props;p.onPdConfigApply(p.pdMethod,p.pdTimeKey,p.pdYears,{pdtype:0,direct:true,converse:true,antiscia:true,terms:true,projection:p.pdProjection,frame:p.pdFrame,framework:'aspect',parallel:false,raptParallel:false,significators:p.pdSignificators,promissorTypes:p.pdPromissorTypes,termsVariant:0});return true})()`);
 await ref.waitFor(`${JSON.stringify(ids)}.every(id=>(${sphere})?.engine?.pointMeshMap?.has(id))`,{timeout:120000});
 await ref.settleNetwork(30000);
 await local.navigate('http://127.0.0.1:5198/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane]')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.pd-action-cluster button')].find(e=>e.textContent.trim().startsWith('扩展'))).click();true`);
 await local.waitFor(`!!document.querySelector('.pd-modal-dialog')`);
 await local.evaluate(`(()=>{for(const text of ['映点','界']){const l=[...document.querySelectorAll('.pd-modal-dialog label')].find(e=>e.innerText.trim()===text);const i=l.querySelector('input');if(!i.checked)i.click()}document.querySelector('.pd-modal-dialog .modal-footer button').click();return true})()`);
 await local.waitFor(`(()=>{const o=JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options;return o?.pdAntiscia===1&&o?.pdTerms===1})()`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限天球')).click();true`);
 await local.waitFor(`document.querySelectorAll('[data-event-lane] title').length>0`,{timeout:120000});
 const module=await local.evaluate(`(async()=>{const s=await (await fetch('/src/direction/AstroOriginalPrimaryEvent3DSphere.tsx')).text();const start=s.indexOf('"/node_modules/.vite/deps/three.js?');const end=s.indexOf('"',start+1);return start<0?null:s.slice(start+1,end)})()`);
 if(!module)throw Error('找不到同一 Three.js 模块');
 await local.evaluate(`(async()=>{const t=await import(${JSON.stringify(module)});const add=t.Scene.prototype.add;t.Scene.prototype.add=function(...o){window.__actualScene=this;return add.apply(this,o)};return true})()`);
 const target='1990-11-04 13:22:35';
 for(const [browser,selector] of [[ref,'.horosa-pdsphere-chrome svg title'],[local,'[data-event-lane] title']]){
  await browser.evaluate(`(()=>{const t=[...document.querySelectorAll(${JSON.stringify(selector)})].find(t=>t.textContent.includes(${JSON.stringify(target)}));if(!t)throw Error('找不到事件');t.parentElement.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`);
 }
 await local.waitFor(`document.querySelector('[aria-label="天球所选事件"]')?.innerText.includes(${JSON.stringify(target)})`);
 await local.waitFor(`document.querySelector('[aria-label="主限弧定位百分比"]')?.innerText==='100%'`,{timeout:30000});
 await pause(300);
 const reports=[];
 for(const state of [{focus:false,view:'globe'},{focus:true,view:'globe'},{focus:false,view:'center'},{focus:false,view:'globe'}]){
  await ref.evaluate(`(()=>{const e=(${sphere}).engine;e.setFocusMode(${state.focus});e.applyViewMode(${JSON.stringify(state.view)},false);return true})()`);
  await local.evaluate(`(()=>{const f=document.querySelector('[aria-label="主限三维聚焦模式"]');if(f.checked!==${state.focus})f.click();return true})()`);
  await selectSkyView(local,state.view);
  await pause(250);
  const reference=await ref.evaluate(`(()=>{const e=(${sphere}).engine;return ${JSON.stringify(ids)}.map(id=>{const d=e.pointMeshMap.get(id).dot;return {id,type:d.isMesh?'mesh':d.isSprite?'sprite':'other',visible:d.visible,color:d.material.color.getHexString(),opacity:d.material.opacity,radius:d.geometry?.parameters?.radius/e.radius,scale:[d.scale.x,d.scale.y,d.scale.z],position:[d.position.x/e.radius,d.position.y/e.radius,d.position.z/e.radius]}})})()`);
  const actual=await local.evaluate(`(()=>{return ${JSON.stringify(reference)}.map(p=>{const matches=[];window.__actualScene.traverse(o=>{if(o.parent!==window.__actualScene||(!o.isSprite&&!o.isMesh)||!o.material?.color)return;if(Math.hypot(o.position.x/1.1-p.position[0],o.position.y/1.1-p.position[1],o.position.z/1.1-p.position[2])>=1e-5)return;if(o.material.color.getHexString()!=='8a8a8a')return;matches.push({type:o.isMesh?'mesh':'sprite',visible:o.visible,color:o.material.color.getHexString(),opacity:o.material.opacity,radius:o.geometry?.parameters?.radius/1.1,scale:[o.scale.x,o.scale.y,o.scale.z]})});return {id:p.id,matches}})})()`);
  reports.push({state,reference,actual});
 }
 const errors=[ref,local].flatMap(b=>b.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
 const report={target,ids,reports,errors};
 await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-5;
 const bad=reports.some(({reference,actual})=>reference.some(p=>!actual.find(x=>x.id===p.id)?.matches.some(q=>p.type===q.type&&p.visible===q.visible&&p.color===q.color&&near(p.opacity,q.opacity)&&near(p.radius,q.radius)&&p.scale.every((v,i)=>near(v,q.scale[i])))));
 if(bad||errors.length)throw Error('旧偏好的映点、反映点或界静态图元与参考不符');
}finally{await Promise.all([ref.close(),local.close()])}
