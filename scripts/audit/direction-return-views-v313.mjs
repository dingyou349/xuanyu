// Measure the actual 3.13 and local return workspaces at desktop widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const technique=process.env.HOROSA_RETURN_KIND||'solar';const isDouble=process.env.HOROSA_RETURN_DOUBLE==='1';
const out='.artifacts/direction-return-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const localOrigin=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5224';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-${technique}return"]')`;
const refInstance=`(()=>{const e=${refPanel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
const profile={id:'return-layout-v313',name:'返照布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={},failures=[];
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localOrigin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="${technique}return"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="${technique}return"] [role=tab]').click();true`);
 await ref.waitFor(`!!${refInstance}?.state?.dirChart&&!${refInstance}.state.updating`,{timeout:120000});
 await local.navigate(`${localOrigin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(technique==='lunar'?'月亮返照':'太阳返照')})).click();true`);
 await local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000});
 if(isDouble){await ref.evaluate(`([...${refPanel}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);await local.evaluate(`([...document.querySelectorAll('.direction-return [role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);await pause(1000);}
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(400);
  const [a,b]=await Promise.all([
   ref.evaluate(`(()=>{const p=${refPanel},box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},svg=[...p.querySelectorAll('svg')].sort((x,y)=>y.getBoundingClientRect().width-x.getBoundingClientRect().width)[0],ancestors=[];for(let e=svg;e&&e!==p;e=e.parentElement)ancestors.push({tag:e.tagName,className:String(e.className?.baseVal||e.className||''),...box(e)});const circles=[...svg.querySelectorAll('circle')].map(e=>({r:e.getAttribute('r'),stroke:getComputedStyle(e).stroke,fill:getComputedStyle(e).fill,opacity:getComputedStyle(e).opacity,...box(e)})).sort((x,y)=>y.width-x.width).slice(0,5);const paths=[...svg.querySelectorAll('path')].map(e=>({d:e.getAttribute('d'),...box(e)})).sort((x,y)=>y.width-x.width).slice(0,8);const radii=[...svg.querySelectorAll('path')].flatMap(e=>[...(e.getAttribute('d')||'').matchAll(/A([0-9.]+),([0-9.]+)/g)].filter(m=>m[1]===m[2]).map(m=>Number(m[1])));const rimRadius=Math.max(0,...radii);const controls=[...p.querySelectorAll('input,.ant-select,button,.ant-form-item-label')].map(e=>({tag:e.tagName,text:(e.innerText||e.getAttribute('value')||e.getAttribute('aria-label')||'').slice(0,60),...box(e)})).filter(e=>e.width>0&&e.height>0);return {panel:box(p),wheel:box(svg),circles,paths,rimRadius,controls,ancestors,pageWidth:document.documentElement.scrollWidth}})()`),
   local.evaluate(`(()=>{const p=document.querySelector('.direction-return'),box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},svg=p.querySelector('.direction-return-result svg'),ancestors=[];for(let e=svg;e&&e!==p;e=e.parentElement)ancestors.push({tag:e.tagName,className:String(e.className?.baseVal||e.className||''),...box(e)});const circles=[...svg.querySelectorAll('circle')].map(e=>({r:e.getAttribute('r'),...box(e)})).sort((x,y)=>y.width-x.width).slice(0,5);const controls=[...p.querySelectorAll('.direction-return-side input,.direction-return-side select,.direction-return-side button,.direction-return-side .pd-label,.direction-return-inverse')].map(e=>({tag:e.tagName,text:(e.innerText||e.getAttribute('aria-label')||'').slice(0,60),...box(e)})).filter(e=>e.width>0&&e.height>0);const metrics=['.direction-return-side','.direction-return-side > .horosa-pd-toolbar','[aria-label=\"返照纪元\"]','[aria-label=\"返照纪元年份\"]','[aria-label=\"返照向前一步\"]','[aria-label=\"返照纬度方向\"]','[aria-label=\"返照纬度度数\"]','[aria-label=\"双盘内外圈\"]','[aria-label=\"返照分项日期\"]','[aria-label=\"返照步进控制\"]','.direction-return-orb','.return-coordinate-fields','.return-coordinate-row','.return-location-actions','.direction-return-inverse'].map(sel=>{const e=p.querySelector(sel),c=getComputedStyle(e);return {sel,...box(e),padding:c.padding,margin:c.margin,gap:c.gap,align:c.alignItems,lineHeight:c.lineHeight,display:c.display}});return {panel:box(p),wheel:box(svg),circles,controls,metrics,side:box(p.querySelector('.direction-return-side')),result:box(p.querySelector('.direction-return-result')),ancestors,pageWidth:document.documentElement.scrollWidth}})()`),
  ]);
  report[width]={reference:a,local:b};
  await Promise.all([ref.screenshot(`${out}/layout-${technique}-${isDouble?'double':'single'}-reference-${width}.png`),local.screenshot(`${out}/layout-${technique}-${isDouble?'double':'single'}-local-${width}.png`)]);
  if(b.pageWidth>width)failures.push({width,error:'horizontal page overflow',pageWidth:b.pageWidth});
  const referenceRing=a.circles[0],localRing=b.circles[0];
  const referenceDiameter=2*(isDouble?a.rimRadius:Number(referenceRing?.r));
  if(!referenceDiameter||!localRing)failures.push({width,error:'wheel rim not found'});
  else {
   // Reference uses CSS zoom; its radii in the SVG geometry match the visible pixels.
   const refX=isDouble?a.wheel.left+a.wheel.width/2:referenceRing.left+referenceRing.width/2;
   const refY=isDouble?a.wheel.top+a.wheel.height/2-10:referenceRing.top+referenceRing.height/2;
   if(Math.abs(referenceDiameter-localRing.width)>12)failures.push({width,error:'wheel size differs',reference:referenceDiameter,local:localRing.width});
   if(Math.abs(refY-(localRing.top+localRing.height/2))>20)failures.push({width,error:'wheel center differs',reference:refY,local:localRing.top+localRing.height/2});
   if(Math.abs(refX-(localRing.left+localRing.width/2))>12)failures.push({width,error:'wheel horizontal center differs',reference:refX,local:localRing.left+localRing.width/2});
  }
 }
 await writeFile(`${out}/layout-${technique}-${isDouble?'double':'single'}.json`,JSON.stringify({viewports:report,failures},null,2));
 console.log(JSON.stringify({viewports:report,failures}));
 if(process.env.HOROSA_EXPECT_LAYOUT&&failures.length)process.exitCode=1;
}finally{await ref.close();await local.close();}
