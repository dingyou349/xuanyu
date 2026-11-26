// Live comparison of yellow/zodiacal encounter core and link.
// Requires reference UI :8000, APIs :19994/:18899 and local Vite :5198.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/encounter-geometry';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-pdsphere-chrome svg title').length>0`,{timeout:120000});
 await local.navigate('http://127.0.0.1:5198/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限天球')).click();true`);
 await local.waitFor(`document.querySelectorAll('[data-event-lane] title').length>0`,{timeout:120000});
 const module=await local.evaluate(`(async()=>{const s=await (await fetch('/src/direction/AstroOriginalPrimaryEvent3DSphere.tsx')).text();const i=s.indexOf('"/node_modules/.vite/deps/three.js?'),j=s.indexOf('"',i+1);return i<0?null:s.slice(i+1,j)})()`);
 if(!module)throw Error('找不到 Three.js 模块');
 await local.evaluate(`(async()=>{const t=await import(${JSON.stringify(module)});const add=t.Scene.prototype.add;t.Scene.prototype.add=function(...o){window.__actualScene=this;return add.apply(this,o)};return true})()`);
 const reports=[];
 for(const target of ['1990-03-21 22:20:48','1990-11-04 13:22:35','1991-08-06 19:21:12']){
  for(const [b,selector] of [[ref,'.horosa-pdsphere-chrome svg title'],[local,'[data-event-lane] title']])await b.evaluate(`(()=>{const t=[...document.querySelectorAll(${JSON.stringify(selector)})].find(t=>t.textContent.includes(${JSON.stringify(target)}));if(!t)throw Error('找不到事件');t.parentElement.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`);
  await local.waitFor(`document.querySelector('[aria-label="天球所选事件"]')?.innerText.includes(${JSON.stringify(target)})`);
  await local.waitFor(`document.querySelector('[aria-label="主限弧定位百分比"]')?.innerText==='100%'`,{timeout:30000});
  await ref.waitFor(`(${sphere})?.engine?._selection?.row?.date===${JSON.stringify(target)}&&!(${sphere}).engine._tweenActive`,{timeout:30000});await pause(1400);
  const r=await ref.evaluate(`(()=>{const e=(${sphere}).engine,R=e.radius,core=e._selection.pulseTargets.find(x=>x.mode==='color'&&x.material.type==='MeshBasicMaterial'),c=e.selGroup.children.find(x=>x.isMesh&&x.material===core?.material),link=e.selGroup.children.find(x=>x.isLine&&x.material.isLineDashedMaterial&&x.geometry.attributes.position.count===2&&x.material.opacity===.75);if(!c)throw Error('参考缺少相遇核心');return {row:e._selection.row,radius:R,core:{position:[c.position.x/R,c.position.y/R,c.position.z/R],radius:c.geometry.parameters.radius/R,color:c.material.color.getHexString()},link:link?{points:Array.from(link.geometry.attributes.position.array,x=>x/R),opacity:link.material.opacity,dash:link.material.dashSize/R,gap:link.material.gapSize/R,color:link.material.color.getHexString()}:null}})()`);
  const l=await local.evaluate(`(()=>{const R=1.1,root=window.__actualScene,c=root.children.find(o=>o.isMesh&&o.geometry.type==='SphereGeometry'&&o.material.color.getHexString()===${JSON.stringify(r.core.color)}),link=root.children.find(o=>o.isLine&&o.material.isLineDashedMaterial&&o.geometry.attributes.position.count===2&&o.material.opacity===.75);if(!c)throw Error('本端缺少相遇核心');return {core:{position:[c.position.x/R,c.position.y/R,c.position.z/R],radius:c.geometry.parameters.radius/R,color:c.material.color.getHexString()},link:link?{points:Array.from(link.geometry.attributes.position.array,x=>x/R),opacity:link.material.opacity,dash:link.material.dashSize/R,gap:link.material.gapSize/R,color:link.material.color.getHexString()}:null}})()`);
  const maxDiff=(a,b)=>a.length===b.length?Math.max(...a.map((x,i)=>Math.abs(x-b[i]))):Infinity;
  reports.push({target,row:r.row,referenceRadius:r.radius,core:{reference:r.core,local:l.core,positionError:maxDiff(r.core.position,l.core.position)},link:{reference:r.link,local:l.link,positionError:r.link&&l.link?maxDiff(r.link.points,l.link.points):null}});
 }
 const errors=[ref,local].flatMap(b=>b.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
 await writeFile(out+'/report.json',JSON.stringify({reports,errors},null,2));console.log(JSON.stringify({reports,errors},null,2));
 const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-5;
 if(errors.length||reports.some(({core:c,link:l})=>c.positionError>1e-5||!near(c.reference.radius,c.local.radius)||c.reference.color!==c.local.color||!!l.reference!==!!l.local||(l.reference&&l.local&&(l.positionError>1e-5||!near(l.reference.opacity,l.local.opacity)||!near(l.reference.dash,l.local.dash)||!near(l.reference.gap,l.local.gap)||l.reference.color!==l.local.color))))throw Error('相遇核心或连线与参考不符');
}finally{await Promise.all([ref.close(),local.close()])}
