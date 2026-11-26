// Live WebGL comparison of PD movement path, progress and arrow.
// Requires reference UI :8000, APIs :19994/:18899 and local Vite :5198.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/path-geometry';await mkdir(out,{recursive:true});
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
  await ref.waitFor(`(${sphere})?.engine?._selection?.row?.date===${JSON.stringify(target)}&&!(${sphere}).engine._tweenActive`,{timeout:30000});await pause(200);
  const r=await ref.evaluate(`(()=>{const e=(${sphere}).engine,R=e.radius,g=e.selGroup.children.find(o=>o.isLine&&o.material.isLineDashedMaterial&&o.geometry.attributes.position.count===97),p=e._selection.progressLine,a=e.selGroup.children.find(o=>o.isMesh&&o.geometry.type==='ConeGeometry');if(!g||!p||!a)throw Error('参考缺少路径');return {row:e._selection.row,radius:R,guide:{points:Array.from(g.geometry.attributes.position.array,x=>x/R),opacity:g.material.opacity,dash:g.material.dashSize/R,gap:g.material.gapSize/R,color:g.material.color.getHexString()},progress:{points:Array.from(p.geometry.attributes.position.array,x=>x/R),opacity:p.material.opacity,count:p.geometry.drawRange.count},arrow:{position:[a.position.x/R,a.position.y/R,a.position.z/R],quaternion:a.quaternion.toArray(),radius:a.geometry.parameters.radius/R,height:a.geometry.parameters.height/R,opacity:a.material.opacity,color:a.material.color.getHexString()}}})()`);
  const l=await local.evaluate(`(()=>{const R=1.1,root=window.__actualScene,g=root.children.find(o=>o.isLine&&o.material.isLineDashedMaterial&&o.geometry.attributes.position.count===97),p=root.children.find(o=>o.isLine&&o.material.isLineBasicMaterial&&!o.material.isLineDashedMaterial&&o.geometry.attributes.position.count===97&&o.material.opacity===.95),a=root.children.find(o=>o.isMesh&&o.geometry.type==='ConeGeometry');if(!g||!p||!a)throw Error('本端缺少路径');return {guide:{points:Array.from(g.geometry.attributes.position.array,x=>x/R),opacity:g.material.opacity,dash:g.material.dashSize/R,gap:g.material.gapSize/R,color:g.material.color.getHexString()},progress:{points:Array.from(p.geometry.attributes.position.array,x=>x/R),opacity:p.material.opacity,count:p.geometry.drawRange.count},arrow:{position:[a.position.x/R,a.position.y/R,a.position.z/R],quaternion:a.quaternion.toArray(),radius:a.geometry.parameters.radius/R,height:a.geometry.parameters.height/R,opacity:a.material.opacity,color:a.material.color.getHexString()}}})()`);
  const tubeRef=await ref.evaluate(`(()=>{const e=(${sphere}).engine,o=e.selGroup.children.find(o=>o.geometry?.type==='TubeGeometry');if(!o)return null;const p=o.geometry.parameters;const u=p.path.getPoint(0),v=p.path.getPoint(.25);return {normal:u.clone().cross(v).normalize().toArray(),length:u.length()/e.radius,radius:p.radius/e.radius,segments:p.tubularSegments,radial:p.radialSegments,closed:p.closed,color:o.material.emissive.getHexString(),opacity:o.material.opacity}})()`);
  const tubeLocal=await local.evaluate(`(()=>{let o=null;window.__actualScene.traverse(x=>{if(x.geometry?.type==='TubeGeometry')o=x});if(!o)return null;const p=o.geometry.parameters;const u=p.path.getPoint(0),v=p.path.getPoint(.25);return {normal:u.clone().cross(v).normalize().toArray(),length:u.length()/1.1,radius:p.radius/1.1,segments:p.tubularSegments,radial:p.radialSegments,closed:p.closed,color:o.material.emissive.getHexString(),opacity:o.material.opacity}})()`);
  const maxDiff=(a,b)=>a.length===b.length?Math.max(...a.map((x,i)=>Math.abs(x-b[i]))):Infinity;
  const normalError=tubeRef&&tubeLocal?1-Math.abs(tubeRef.normal.reduce((s,x,i)=>s+x*tubeLocal.normal[i],0)):Infinity;
  const report={target,row:r.row,referenceRadius:r.radius,guide:{reference:{...r.guide,points:undefined},local:{...l.guide,points:undefined},maxPositionError:maxDiff(r.guide.points,l.guide.points)},progress:{reference:{...r.progress,points:undefined},local:{...l.progress,points:undefined},maxPositionError:maxDiff(r.progress.points,l.progress.points)},arrow:{reference:r.arrow,local:l.arrow,positionError:maxDiff(r.arrow.position,l.arrow.position),quaternionError:maxDiff(r.arrow.quaternion,l.arrow.quaternion)},tube:{reference:tubeRef,local:tubeLocal,normalError}};
  reports.push(report);
 }
 const errors=[ref,local].flatMap(b=>b.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
 await writeFile(out+'/report.json',JSON.stringify({reports,errors},null,2));console.log(JSON.stringify({reports,errors},null,2));
 const near=(a,b)=>Math.abs(a-b)<1e-5;
 if(errors.length||reports.some(({guide:g,progress:p,arrow:a,tube:t})=>g.maxPositionError>1e-5||p.maxPositionError>1e-5||a.positionError>1e-5||a.quaternionError>1e-5||g.reference.color!==g.local.color||!near(g.reference.opacity,g.local.opacity)||!near(g.reference.dash,g.local.dash)||!near(g.reference.gap,g.local.gap)||p.reference.count!==p.local.count||!near(p.reference.opacity,p.local.opacity)||a.reference.color!==a.local.color||!near(a.reference.radius,a.local.radius)||!near(a.reference.height,a.local.height)||!near(a.reference.opacity,a.local.opacity)||!t.reference||!t.local||t.normalError>1e-8||!near(t.reference.length,t.local.length)||!near(t.reference.radius,t.local.radius)||t.reference.segments!==t.local.segments||t.reference.radial!==t.local.radial||t.reference.closed!==t.local.closed||t.reference.color!==t.local.color||!near(t.reference.opacity,t.local.opacity)))throw Error('播放路径、进度线、箭头或位置圈与参考不符');
}finally{await Promise.all([ref.close(),local.close()])}

