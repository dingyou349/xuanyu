// Compares real selected event position-circle curves across four projections.
// Requires reference UI :8000, APIs :19994/:18899 and local Vite :5198.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/projection-curves';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
const methods=[['placidus','sampled'],['topocentric','sampled'],['regiomontanus','position-circle'],['campanus','position-circle']];
const reports=[];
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
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane]')`,{timeout:120000});
 const module=await local.evaluate(`(async()=>{const s=await (await fetch('/src/direction/AstroOriginalPrimaryEvent3DSphere.tsx')).text();const i=s.indexOf('"/node_modules/.vite/deps/three.js?'),j=s.indexOf('"',i+1);return i<0?null:s.slice(i+1,j)})()`);
 if(!module)throw Error('找不到 Three.js 模块');
 await local.evaluate(`(async()=>{const t=await import(${JSON.stringify(module)});const add=t.Scene.prototype.add;t.Scene.prototype.add=function(...o){window.__actualScene=this;return add.apply(this,o)};return true})()`);
 for(const [method,kind] of methods){
  console.log('开始',method,kind);
  // Changing only the two P0 selectors leaves the legacy pdMethod unchanged
  // in both UIs.  It still controls point-pool latitude, so sending the
  // projection as pdMethod here compares two different configurations.
  await ref.evaluate(`(()=>{const p=(${sphere}).props;p.onPdConfigApply('core_alchabitius',p.pdTimeKey,p.pdYears,{pdtype:0,direct:true,converse:true,antiscia:false,terms:false,projection:${JSON.stringify(method)},frame:${JSON.stringify(method)},framework:'aspect',parallel:false,raptParallel:false,significators:[],promissorTypes:[]});return true})()`);
  await ref.waitFor(`(${sphere})?.props?.pdProjection===${JSON.stringify(method)}&&(${sphere})?.engine?.res?.frame?.pdMethod==='core_alchabitius'`,{timeout:120000});
  await ref.settleNetwork(30000);
  for(const label of ['弧算法','盘面宫制'])await local.evaluate(`(()=>{const g=[...document.querySelectorAll('.pd-tool-group')].find(e=>e.innerText.includes(${JSON.stringify(label)}));const e=g?.querySelector('select');if(!e||![...e.options].some(o=>o.value===${JSON.stringify(method)}))throw Error('找不到对应选项 '+${JSON.stringify(label)});e.value=${JSON.stringify(method)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText==='重新计算'`);
  await local.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
  await local.waitFor(`(()=>{const o=JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options;return o?.pdProjection===${JSON.stringify(method)}&&o?.pdFrame===${JSON.stringify(method)}})()`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限天球')).click();true`);
  await local.waitFor(`document.querySelectorAll('[data-event-lane] title').length>0`,{timeout:120000});
  const rows=await ref.evaluate(`(()=>{const e=(${sphere}).engine;return e.res.rows.filter(r=>e.res.circles[r.sig]?.type===${JSON.stringify(kind)}).map(r=>({...r,parts:e.res.circles[r.sig].points?.map(x=>x.length)}))})()`);
  const rt=await ref.evaluate(`[...document.querySelectorAll('.horosa-pdsphere-chrome svg title')].map(t=>t.textContent)`),lt=await local.evaluate(`[...document.querySelectorAll('[data-event-lane] title')].map(t=>t.textContent)`);
  // Regiomontanus/Campanus often yield direct and converse rows on the same
  // date; the direction label is part of the visible event identity.
  const matches=(titles,r)=>titles.filter(t=>t.includes(r.date)&&t.includes(r.arc<0?'逆向':'顺向')).length===1;
  const chosen=rows.find(r=>r.date&&matches(rt,r)&&matches(lt,r));
  if(!chosen){
   const debug=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.memoizedProps?.sky;if(s?.rows)return {frame:s.frame,rows:s.rows,session:JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'null')}}return null})()`);
   await writeFile(out+'/unmatched.json',JSON.stringify({method,rows,rt,lt,debug},null,2));
   throw Error(method+' 找不到唯一匹配的真实事件');
  }
  for(const [b,selector] of [[ref,'.horosa-pdsphere-chrome svg title'],[local,'[data-event-lane] title']])await b.evaluate(`(()=>{const t=[...document.querySelectorAll(${JSON.stringify(selector)})].find(t=>t.textContent.includes(${JSON.stringify(chosen.date)})&&t.textContent.includes(${JSON.stringify(chosen.arc<0?'逆向':'顺向')}));t.parentElement.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`);
  await local.waitFor(`document.querySelector('[aria-label="天球所选事件"]')?.innerText.includes(${JSON.stringify(chosen.date)})`);
  await local.waitFor(`document.querySelector('[aria-label="主限弧定位百分比"]')?.innerText==='100%'`,{timeout:30000});
  await ref.waitFor(`(${sphere})?.engine?._selection?.row?.date===${JSON.stringify(chosen.date)}&&!(${sphere}).engine._tweenActive`,{timeout:30000});await pause(1400);
  const reference=await ref.evaluate(`(()=>{const e=(${sphere}).engine,R=e.radius;return e.selGroup.children.filter(o=>o.geometry?.type==='TubeGeometry').map(o=>{const p=o.geometry.parameters,u=p.path.getPoint(0),v=p.path.getPoint(.25);return {normal:u.clone().cross(v).normalize().toArray(),points:Array.from({length:33},(_,i)=>p.path.getPoint(i/32).toArray().map(x=>x/R)),controls:p.path.points?.map(x=>x.toArray().map(y=>y/R)),radius:p.radius/R,segments:p.tubularSegments,radial:p.radialSegments,closed:p.closed,color:o.material.emissive.getHexString(),opacity:o.material.opacity}})})()`);
  const actual=await local.evaluate(`(()=>{const a=[];window.__actualScene.traverse(o=>{if(o.geometry?.type!=='TubeGeometry')return;const p=o.geometry.parameters,u=p.path.getPoint(0),v=p.path.getPoint(.25);a.push({normal:u.clone().cross(v).normalize().toArray(),points:Array.from({length:33},(_,i)=>p.path.getPoint(i/32).toArray().map(x=>x/1.1)),controls:p.path.points?.map(x=>x.toArray().map(y=>y/1.1)),radius:p.radius/1.1,segments:p.tubularSegments,radial:p.radialSegments,closed:p.closed,color:o.material.emissive.getHexString(),opacity:o.material.opacity})});return {tubes:a,event:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')}})()`);
  const dataRef=await ref.evaluate(`(()=>{const s=(${sphere}).engine.res;return {frame:s.frame,point:s.points[${JSON.stringify(chosen.sig)}],circle:s.circles[${JSON.stringify(chosen.sig)}]}})()`);
  const dataLocal=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.memoizedProps?.sky;if(s?.circles)return {frame:s.frame,point:s.points[${JSON.stringify(chosen.sig)}],circle:s.circles[${JSON.stringify(chosen.sig)}]}}return null})()`);
  const rawRef=dataRef?.circle,rawLocal=dataLocal?.circle;
  const diff=(a,b)=>Math.max(...a.flatMap((point,i)=>point.map((x,j)=>Math.abs(x-b[i][j]))));
  const paired=reference.map((a,i)=>{const b=actual.tubes[i];return {reference:{...a,points:undefined,controls:undefined},local:b&&{...b,points:undefined,controls:undefined},pointError:b?diff(a.points,b.points):null,controlError:a.controls&&b?.controls&&a.controls.length===b.controls.length?diff(a.controls,b.controls):null,normalError:b?1-Math.abs(a.normal.reduce((s,x,j)=>s+x*b.normal[j],0)):null}});
  const flatRef=rawRef?.points?.flat(),flatLocal=rawLocal?.points?.flat();
  const rawDifferences=flatRef&&flatLocal?flatRef.map((p,i)=>({i,reference:p,local:flatLocal[i],error:Math.max(Math.abs(p.ra-flatLocal[i]?.ra),Math.abs(p.decl-flatLocal[i]?.decl))})).filter(x=>x.error>1e-5):[];
  reports.push({method,kind,chosen,referenceCount:reference.length,localCount:actual.tubes.length,event:actual.event,tubes:paired,raw:{referenceFrame:dataRef?.frame,localFrame:dataLocal?.frame,referencePoint:dataRef?.point,localPoint:dataLocal?.point,referenceCount:flatRef?.length,localCount:flatLocal?.length,differenceCount:rawDifferences.length,examples:rawDifferences.slice(0,3)}});
  await writeFile(out+'/report.json',JSON.stringify({reports},null,2));
  const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-5;
  if(!reference.length||reference.length!==actual.tubes.length||actual.event?.date!==chosen.date||actual.event?.promittorId!==chosen.prom||actual.event?.significatorId!==chosen.sig||paired.some(({reference:a,local:b,pointError,normalError})=>!b||(a.closed?normalError>1e-8:pointError>1e-5)||!near(a.radius,b.radius)||a.segments!==b.segments||a.radial!==b.radial||a.closed!==b.closed||a.color!==b.color||!near(a.opacity,b.opacity)))throw Error(method+' 位置圈几何不符');
  console.log('通过',method,chosen.date);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
  await local.waitFor(`!!document.querySelector('.pd-calc-btn')`);
 }
 const errors=[ref,local].flatMap(b=>b.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text));
 await writeFile(out+'/report.json',JSON.stringify({reports,errors},null,2));console.log(JSON.stringify({reports,errors},null,2));
 if(errors.length)throw Error('浏览器异常');
}finally{await Promise.all([ref.close(),local.close()])}
