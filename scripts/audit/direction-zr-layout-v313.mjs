// Record the desktop column order and geometry for the two real pages.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-zr-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('.ant-tree-treenode');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&typeof s.wholeSignChartSig==='function')return s}return null})()`;
const profile={id:'zr-layout-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={},failures=[];
try{
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'黄道星释布局对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}?.querySelector('.ant-tree-treenode')`,{timeout:120000});
 await ref.waitFor(`(()=>{const s=${instance};return !!s?.state?.wsChartObj&&s.state.wsChartObjSig===s.wholeSignChartSig(s.props.value)})()`,{timeout:120000,label:'reference whole-sign chart'});
 await local.navigate('http://127.0.0.1:5223/#chart/direction');await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"]')`,{timeout:120000});
 const localWhole=`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.type?.name==='AstroZodiacalReleaseOriginalPanel')for(let h=f.memoizedState;h;h=h.next){const v=h.memoizedState;if(v?.key&&v?.chart)return v.chart}return null})()`;
 try{await local.waitFor(`!!(${localWhole})`,{timeout:30000,label:'local whole-sign chart'});}catch(error){
  const debug=await local.evaluate(`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber')),out=[];for(let f=e?.[k];f;f=f.return){let i=0;for(let h=f.memoizedState;h;h=h.next,i++){const v=Array.isArray(h.memoizedState)?h.memoizedState[0]:h.memoizedState;if(v&&typeof v==='object'&&(v.hasBirth!==undefined||v.reason||v.chart))out.push({component:f.type?.name,index:i,hasBirth:v.hasBirth,reason:v.reason,key:v.key,params:v.params,chartName:v.chart?.name})}}return out})()`);
  await writeFile(`${out}/whole-chart-debug.json`,JSON.stringify(debug,null,2));throw error;
 }
 const charts=await Promise.all([
  ref.evaluate(`(()=>{const c=${instance}.state.wsChartObj;return {params:c.params,houses:c.chart?.houses,asc:c.chart?.objects?.find(o=>o.id==='Asc')}})()`),
  local.evaluate(`(()=>{const c=${localWhole},p=c.result||c,e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber')),candidates=[];for(let f=e?.[k];f;f=f.return){let i=0;for(let h=f.memoizedState;h;h=h.next,i++){const v=h.memoizedState;if(v?.key&&v?.chart)candidates.push({component:f.type?.name,index:i,key:v.key,name:v.chart?.name,outerParams:v.chart?.params,resultParams:v.chart?.result?.params})}}return {name:c.name,outerParams:c.params,params:p.params,houses:p.chart?.houses,asc:p.chart?.objects?.find(o=>o.id==='Asc'),candidates}})()`)
 ]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(300);
  const [a,b]=await Promise.all([
   ref.evaluate(`(()=>{const p=${panel},row=p.querySelector('.ant-row'),box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}};return {panel:box(p),columns:[...row.children].map(box),wheel:box(p.querySelector('svg')),tree:box(p.querySelector('.horosa-zodiacal-release-tree-scroll')),radios:[...p.querySelectorAll('.horosa-zr-base-radio')].map(box),mainHeight:document.querySelector('#mainContent')?.clientHeight}})()`),
   local.evaluate(`(()=>{const p=document.querySelector('.zr-panel'),box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},ancestors=[];for(let e=p;e&&e!==document.body;e=e.parentElement){const s=getComputedStyle(e);ancestors.push({tag:e.tagName,className:e.className,maxWidth:s.maxWidth,...box(e)})}return {panel:box(p),columns:['.zr-wheel','.zr-periods','.zr-settings'].map(s=>box(p.querySelector(s))),wheel:box(p.querySelector('.zr-chart svg')),tree:box(p.querySelector('.zr-tree')),radios:[...p.querySelectorAll('.zr-radio')].map(e=>({...box(e),minHeight:getComputedStyle(e).minHeight,margin:getComputedStyle(e).margin,padding:getComputedStyle(e).padding})),pageWidth:document.documentElement.scrollWidth,ancestors}})()`)
  ]);
  report[width]={reference:a,local:b};await ref.screenshot(`${out}/layout-reference-${width}.png`);await local.screenshot(`${out}/layout-local-${width}.png`);
  if(b.columns.some(c=>Math.abs(c.top-b.columns[0].top)>3)||!(b.columns[0].left<b.columns[1].left&&b.columns[1].left<b.columns[2].left))failures.push({width,error:'desktop columns are not side by side'});
  if(b.pageWidth>width)failures.push({width,error:'horizontal page overflow',pageWidth:b.pageWidth});
  for(let i=0;i<3;i++)if(Math.abs(a.columns[i].width-b.columns[i].width)>Math.max(20,a.columns[i].width*.05))failures.push({width,error:`column ${i+1} width differs`,reference:a.columns[i].width,local:b.columns[i].width});
  const referenceWheelCenter=a.wheel.top+a.wheel.height/2,localWheelCenter=b.wheel.top+b.wheel.height/2;
  if(Math.abs(referenceWheelCenter-localWheelCenter)>8)failures.push({width,error:'wheel is not vertically centered',reference:referenceWheelCenter,local:localWheelCenter});
  if(width>=1200){
   const referenceRadioStep=a.radios[1].top-a.radios[0].top,localRadioStep=b.radios[1].top-b.radios[0].top;
   if(Math.abs(referenceRadioStep-localRadioStep)>2)failures.push({width,error:'base-point radio spacing differs',reference:referenceRadioStep,local:localRadioStep});
  }
 }
 await writeFile(`${out}/layout.json`,JSON.stringify({charts,viewports:report,failures},null,2));console.log(JSON.stringify({charts,viewports:report,failures}));
 if(process.env.HOROSA_EXPECT_LAYOUT&&failures.length)process.exitCode=1;
}finally{await ref.close();await local.close();}
