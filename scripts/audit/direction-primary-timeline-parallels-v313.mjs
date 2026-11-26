// Compare real mundane-parallel events rendered on the two timeline tracks.
// The installed reference is read-only; only browser state is changed.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_TIMELINE_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-timeline-parallels-v313';
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5264';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const extended=process.env.HOROSA_TIMELINE_EXTENDED==='1';
await mkdir(out,{recursive:true});
const profile={id:'primary-timeline-parallels-v313',name:'主限时间轴对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const table=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
let report={};
try{
 const build=await(await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(reference)})localStorage.setItem('horosa.pdsphere.tlZoom','4000')`});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.setItem('horosa.pdsphere.tlZoom','4000')}`});
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 if(!extended){
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim()==='In Zodiaco');if(!e)throw Error('Missing reference direction');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')).click();true`);
  await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.textContent.trim()==='In Mundo'));if(!e)throw Error('Missing local direction');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 }
 for(const [browser,toolbar,panel] of [[ref,'.horosa-primary-direction-toolbar','.ant-popover:not(.ant-popover-hidden) .ant-popover-inner'],[local,'.horosa-pd-toolbar','.pd-extension-dialog']]){
  await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
  await browser.waitFor(`!!document.querySelector(${JSON.stringify(panel)})`);
  for(const label of extended?['宫始点','恒星','阿拉伯点','映点','界','平行']:['世界平行','急动'])await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(panel)});const e=[...root.querySelectorAll('label')].find(e=>e.innerText.trim()===${JSON.stringify(label)});const input=e?.querySelector('input');if(!input||input.disabled)throw Error('Missing extension '+${JSON.stringify(label)});if(!input.checked)input.click();return true})()`);
  await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 }
 for(const [browser,selector] of [[ref,'.horosa-primary-direction-toolbar input.ant-input-number-input'],[local,'.horosa-pd-toolbar input.pd-number-input']])await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'20');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur();return true})()`);
 await Promise.all([ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`),local.evaluate(`document.querySelector('.pd-calc-btn').click();true`)]);
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')&&(${table}).getAppliedPdState().${extended?'pdAntiscia':'pdRaptParallel'}===1`,{timeout:180000});
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:180000});
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限天球')).click();true`);
 await ref.waitFor(`!!((${sphere})?.engine?.res?.rows?.some(r=>r.prom?.startsWith('${extended?'T_':'RP_'}'))&&document.querySelector('.horosa-pdsphere-chrome svg title'))`,{timeout:180000});
 await local.waitFor(`!!document.querySelector('[data-event-lane][aria-label*="${extended?'界':'急平行·'}"]')`,{timeout:180000});
 await pause(1000);
 const source=await ref.evaluate(`(()=>{const s=(${sphere});const rows=s.engine.res.rows.map(r=>({arc:r.arc,prom:r.prom,sig:r.sig,date:r.date}));return {zoom:s.state.tlZoom,rows,nodes:[...document.querySelectorAll('.horosa-pdsphere-chrome svg title')].map(t=>{const el=t.parentElement,k=Object.keys(el).find(x=>x.startsWith('__reactFiber'));let f=el[k];while(f&&!String(f.key||'').startsWith('ev-'))f=f.return;const box=el.querySelector('rect');return {index:Number(String(f?.key||'').slice(3)),tag:el.tagName,title:t.textContent,box:box&&['x','y','width','height'].map(k=>Number(box.getAttribute(k))),segs:[...el.querySelectorAll('tspan')].map(s=>({t:s.textContent,astro:s.style.fontFamily==='ywastrochart'}))}})}})()`);
 const actual=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]'),key=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));let sky;for(let f=e?.[key];f;f=f.return)if(f.memoizedProps?.sky?.rows){sky=f.memoizedProps.sky;break}return {rows:sky?.rows.map(r=>({arc:r.arc,prom:r.prom,sig:r.sig,date:r.date})),nodes:[...document.querySelectorAll('[data-event-lane]')].map(el=>{const box=el.querySelector('rect');return {index:Number(el.dataset.seq)-1,label:el.getAttribute('aria-label'),title:el.querySelector('title')?.textContent,lod:el.dataset.eventLod,box:box&&['x','y','width','height'].map(k=>Number(box.getAttribute(k))),segs:[...el.querySelectorAll('tspan')].map(s=>({t:s.textContent,astro:s.style.fontFamily==='ywastrochart'}))}})}})()`);
 const byIndex=new Map(actual.nodes.map(n=>[n.index,n]));
 const rowDifferences=source.rows.map((r,i)=>({index:i,source:r,local:actual.rows?.[i]})).filter(({source:r,local:l})=>!l||r.prom!==l.prom||r.sig!==l.sig||r.date!==l.date||Math.abs(r.arc-l.arc)>1e-7);
 const differences=source.nodes.map(n=>({index:n.index,row:source.rows[n.index],source:n,local:byIndex.get(n.index)})).filter(({source:s,local:l})=>!l||s.title!==l.title||JSON.stringify(s.segs)!==JSON.stringify(l.segs)||(s.tag==='circle')!==(l.lod==='dot')||(s.box&&l.box&&s.box.some((x,i)=>Math.abs(x-l.box[i])>1e-3)));
 const counts=source.rows.reduce((acc,r)=>{const k=r.prom.split('_')[0];acc[k]=(acc[k]||0)+1;return acc},{});
 report={build:build.commit,counts,rowDifferences,differences,source,actual};
 console.log(JSON.stringify({rows:source.rows.length,sourceNodes:source.nodes.length,localRows:actual.rows?.length,localNodes:actual.nodes.length,counts,rowDifferences:rowDifferences.length,differences:differences.length,examples:differences.slice(0,3)},null,2));
 if((extended?['T','A','C','FS','LT','HC'].some(k=>!counts[k]):!counts.MP||!counts.RP)||source.rows.length!==actual.rows?.length||source.nodes.length!==actual.nodes.length||rowDifferences.length||differences.length)throw Error('Timeline events differ');
 report.selections=[];
 report.clicks=[];
 const selectionIds=extended?['T','A','C','FS','FSS','FSD','LT','HC','PD','PC'].map(prefix=>{
  const node=source.nodes.find(n=>n.tag==='g'&&source.rows[n.index].prom.split('_')[0]===prefix);
  if(!node)throw Error(`Missing selectable ${prefix} event`);
  return source.rows[node.index].prom;
 }):['RP_Moon_HOR','MP_Saturn_MER'];
 for(const id of selectionIds){
  const index=source.rows.findIndex((r,i)=>r.prom===id&&source.nodes.some(n=>n.index===i&&n.tag==='g'));
  if(index<0)throw Error(`Missing selectable ${id} event`);
  const row=source.rows[index];
  const locateRef=`(()=>{const e=[...document.querySelectorAll('.horosa-pdsphere-chrome svg title')].map(t=>t.parentElement).find(el=>{const k=Object.keys(el).find(x=>x.startsWith('__reactFiber'));let f=el[k];while(f&&!String(f.key||'').startsWith('ev-'))f=f.return;return f?.key==='ev-${index}'});if(!e)throw Error('Missing reference event');window.__timelineTarget=e;e.scrollIntoView({block:'center',inline:'center'});return true})()`;
  const locateLocal=`(()=>{const e=document.querySelector('[data-event-lane][data-seq="${index+1}"]');if(!e)throw Error('Missing local event');window.__timelineTarget=e;e.scrollIntoView({block:'center',inline:'nearest'});const host=e.closest('[aria-label="主限时间轴横向滚动视口"]');host.scrollLeft=Number(e.querySelector('rect')?.getAttribute('x')||e.querySelector('circle')?.getAttribute('cx'))-host.clientWidth/2;return true})()`;
  for(const [side,browser,locator] of [['reference',ref,locateRef],['local',local,locateLocal]]){
   await browser.evaluate(locator);await pause(250);
   const point=await browser.evaluate(`(()=>{const el=window.__timelineTarget,r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,host=el.closest('[aria-label="主限时间轴横向滚动视口"]');return {x,y,rect:{x:r.x,y:r.y,width:r.width,height:r.height},host:host&&{scrollLeft:host.scrollLeft,scrollWidth:host.scrollWidth,clientWidth:host.clientWidth},hit:document.elementsFromPoint(x,y).slice(0,4).map(e=>({tag:e.tagName,seq:e.closest('[data-seq]')?.dataset.seq,txt:e.textContent?.slice(0,70)}))}})()`);
   report.clicks.push({id,side,point});
   await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
   await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  }
  await ref.waitFor(`(${sphere})?.state?.selIdx===${index}`,{timeout:30000});
  await local.waitFor(`document.querySelector('[data-event-lane][data-seq="${index+1}"]')?.getAttribute('aria-pressed')==='true'`,{timeout:30000});
  await pause(800);
  const refSelected=await ref.evaluate(`(()=>{const s=(${sphere}),r=s.engine?._selection?.row,p=s.engine.res.points[${JSON.stringify(row.prom)}];return {index:s.state.selIdx,row:r&&{arc:r.arc,prom:r.prom,sig:r.sig,date:r.date},pointPresent:!!p,point:p||null}})()`);
  const localSelected=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]'),key=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));let sky;for(let f=e?.[key];f;f=f.return)if(f.memoizedProps?.sky?.rows){sky=f.memoizedProps.sky;break}return {event:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null'),missing:document.querySelector('[aria-label="主限天球事件点缺失"]')?.innerText||null,point:sky?.points?.[${JSON.stringify(row.prom)}]||null}})()`);
  report.selections.push({id,index,reference:refSelected,local:localSelected});
  if(refSelected.row?.prom!==row.prom||refSelected.row?.sig!==row.sig||refSelected.row?.date!==row.date||localSelected.event?.promittorId!==row.prom||localSelected.event?.significatorId!==row.sig||localSelected.event?.date!==row.date)throw Error(`Wrong selected ${id} event`);
  if(Math.abs(localSelected.event.degree-row.arc)>1e-7)throw Error(`Wrong selected ${id} arc`);
  if(refSelected.pointPresent!==!!localSelected.point)throw Error(`Different ${id} point availability`);
  if(refSelected.pointPresent){
   for(const field of ['lon','lat','ra','decl','raZ','declZ']){
    const a=refSelected.point[field],b=localSelected.point[field];
    if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>1e-7)throw Error(`Different ${id} point ${field}`);
   }
   if(refSelected.point.kind!==localSelected.point.kind)throw Error(`Different ${id} point kind`);
  }else if(!localSelected.missing?.includes(id))throw Error(`Missing ${id} point was not explained`);
 }
 console.log('selected',JSON.stringify(report.selections));
 if(process.env.HOROSA_TIMELINE_MOBILE==='1'){
  report.mobile=[];
  for(const width of [320,390]){
   await local.resize(width,900);
   await local.waitFor(`!!document.querySelector('[aria-label="主限时间轴横向滚动视口"]')`);
   await local.evaluate(`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]');host.scrollIntoView({block:'center'});host.scrollLeft=0;return true})()`);
   await pause(300);
   const initial=await local.evaluate(`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]'),r=host.getBoundingClientRect(),svg=host.querySelector('svg');return {viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,age:document.querySelector('[aria-label="主限真实事件年龄定位"]')?.value,selected:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.promittorId,host:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,clientWidth:host.clientWidth,scrollWidth:host.scrollWidth,scrollLeft:host.scrollLeft},touchAction:getComputedStyle(svg).touchAction}})()`);
   const y=(initial.host.top+initial.host.bottom)/2,start=Math.min(width-20,initial.host.right-20),end=Math.max(20,initial.host.left+20);
   let candidate=null;
   for(let attempt=0;attempt<8&&!candidate;attempt++){
    await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start,y,id:1}]});
    for(let i=1;i<=6;i++){
     await pause(55);await local.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start+(end-start)*i/6,y,id:1}]});
    }
    await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(400);
    candidate=await local.evaluate(`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]'),h=host.getBoundingClientRect();for(const el of host.querySelectorAll('[data-event-lane][data-event-lod="chip"]')){const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(x>h.left+10&&x<h.right-10&&y>h.top&&y<h.bottom&&document.elementFromPoint(x,y)?.closest('[data-event-lane]')===el)return {index:Number(el.dataset.seq)-1,x,y}}return null})()`);
   }
   const after=await local.evaluate(`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]');return {scrollLeft:host.scrollLeft,pageWidth:document.documentElement.scrollWidth,age:document.querySelector('[aria-label="主限真实事件年龄定位"]')?.value,selected:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.promittorId}})()`);
   const result={initial,after,candidate};report.mobile.push(result);console.log('mobile swipe',JSON.stringify(result));
   if(initial.pageWidth>width||after.pageWidth>width||initial.host.scrollWidth<=initial.host.clientWidth||after.scrollLeft<30||!candidate)throw Error(`${width}px timeline cannot be scrolled by touch`);
   if(initial.age!==after.age||initial.selected!==after.selected)throw Error(`${width}px scrolling changed the event or age`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:candidate.x,y:candidate.y,id:2}]});await pause(80);
   await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await local.waitFor(`document.querySelector('[data-event-lane][data-seq="${candidate.index+1}"]')?.getAttribute('aria-pressed')==='true'`,{timeout:30000});
   result.selected=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')`);
   if(result.selected?.promittorId!==source.rows[candidate.index].prom||result.selected?.significatorId!==source.rows[candidate.index].sig)throw Error(`${width}px selected the wrong event`);
   if(process.env.HOROSA_TIMELINE_VERTICAL==='1'){
    await local.evaluate(`document.querySelector('[aria-label="主限时间轴横向滚动视口"]').scrollIntoView({block:'center'});true`);await pause(250);
    const scrollState=`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]'),r=host.getBoundingClientRect(),ancestors=[];for(let e=host.parentElement;e;e=e.parentElement){const s=getComputedStyle(e);if(e.scrollHeight>e.clientHeight+1&&/(auto|scroll)/.test(s.overflowY))ancestors.push({name:e.tagName+'.'+String(e.className).replaceAll(' ','.'),top:e.scrollTop,max:e.scrollHeight-e.clientHeight})}const root=document.scrollingElement;if(root&&!ancestors.some(x=>x.name==='ROOT'))ancestors.push({name:'ROOT',top:root.scrollTop,max:root.scrollHeight-root.clientHeight});return {x:r.left+r.width*.65,y:r.top+r.height*.5,ancestors,age:document.querySelector('[aria-label="主限真实事件年龄定位"]')?.value,selected:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.promittorId}})()`;
    result.vertical=[];
    for(const startAt of ['track','event']){
     await local.evaluate(`document.querySelector('[aria-label="主限时间轴横向滚动视口"]').scrollIntoView({block:'center'});true`);await pause(150);
     const before=await local.evaluate(scrollState);
     const point=startAt==='track'?{x:before.x,y:before.y-55}:await local.evaluate(`(()=>{const e=document.querySelector('[data-event-lane][data-seq="${candidate.index+1}"]'),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-event-lane]')===e}})()`);
     if(startAt==='event'&&!point.hit)throw Error(`${width}px selected event is not touchable`);
     await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:3}]});
     for(let i=1;i<=6;i++){await pause(55);await local.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x,y:point.y+i*18,id:3}]});}
     await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(400);
     const afterVertical=await local.evaluate(scrollState);
     const vertical={startAt,point,before,after:afterVertical};result.vertical.push(vertical);console.log('mobile vertical swipe',JSON.stringify(vertical));
     if(!before.ancestors.some((a,i)=>afterVertical.ancestors[i]?.top<a.top-20))throw Error(`${width}px vertical page swipe from ${startAt} was blocked`);
     if(before.age!==afterVertical.age||before.selected!==afterVertical.selected)throw Error(`${width}px vertical scrolling from ${startAt} changed the event or age`);
    }
   }
   if(process.env.HOROSA_TIMELINE_TOUCH_LOCATE==='1'){
    const chosen=source.nodes.find(n=>n.index>20&&n.tag==='g'&&source.rows.filter(r=>r.date===source.rows[n.index].date).length===1);
    if(!chosen)throw Error('Missing unique touch-locate event');
    const point=await local.evaluate(`(()=>{const host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]'),e=host.querySelector('[data-event-lane][data-seq="${chosen.index+1}"]'),shape=e?.querySelector('rect');if(!shape)throw Error('Missing touch-locate chip');host.scrollIntoView({block:'center'});host.scrollLeft=Number(shape.getAttribute('x'))+Number(shape.getAttribute('width'))/2-host.clientWidth/2;const h=host.getBoundingClientRect(),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=h.top+h.height/2;return {x,y,hitEvent:!!document.elementFromPoint(x,y)?.closest('[data-event-lane]')}})()`);
    if(point.hitEvent)throw Error(`${width}px touch-locate point overlaps an event`);
    await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:4}]});await pause(80);
    await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await local.waitFor(`document.querySelector('[data-event-lane][data-seq="${chosen.index+1}"]')?.getAttribute('aria-pressed')==='true'`,{timeout:30000});
    const event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')`);
    result.touchLocate={index:chosen.index,point,event};
    if(event?.promittorId!==source.rows[chosen.index].prom||event?.significatorId!==source.rows[chosen.index].sig||event?.date!==source.rows[chosen.index].date)throw Error(`${width}px touch locate chose the wrong event`);
   }
   await local.screenshot(`${out}/mobile-${width}.png`);
  }
 }
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 await Promise.all([ref.close(),local.close()]);
}
