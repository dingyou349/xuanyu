import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-givenyear-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_GIVENYEAR_WEB||'http://127.0.0.1:5224';
const quick=process.env.HOROSA_LAYOUT_QUICK==='1';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-givenyear"]')`;
const refInstance=`(()=>{const e=${refPanel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
const profile={id:'givenyear-layout-v313',name:'流年布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={desktop:{},mobile:[]},failures=[];
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(400);
}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 await ref.waitFor(`!!${refInstance}?.state?.dirChart&&!${refInstance}.state.updating`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await local.waitFor(`!!document.querySelector('.direction-givenyear .direction-return-result svg')`,{timeout:120000});
 for(const view of quick?['对比盘']:['天象盘','原命盘','对比盘']){
  const isDouble=view==='对比盘';
  await ref.evaluate(`([...${refPanel}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
  await local.evaluate(`([...document.querySelectorAll('.direction-givenyear [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(500);
  report.desktop[view]={};
  for(const width of quick?[1024]:[1024,1200,1440,1600,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(350);
   const [a,b]=await Promise.all([
    ref.evaluate(`(()=>{const p=${refPanel},box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},svg=[...p.querySelectorAll('svg')].sort((x,y)=>y.getBoundingClientRect().width-x.getBoundingClientRect().width)[0],circles=[...svg.querySelectorAll('circle')].map(e=>({r:e.getAttribute('r'),...box(e)})).sort((x,y)=>y.width-x.width),radii=[...svg.querySelectorAll('path')].flatMap(e=>[...(e.getAttribute('d')||'').matchAll(/A([0-9.]+),([0-9.]+)/g)].filter(m=>m[1]===m[2]).map(m=>Number(m[1])));return {wheel:box(svg),ring:circles[0],rimRadius:Math.max(0,...radii),pageWidth:document.documentElement.scrollWidth}})()`),
    local.evaluate(`(()=>{const p=document.querySelector('.direction-givenyear'),box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},svg=p.querySelector('.direction-return-result svg'),circles=[...svg.querySelectorAll('circle')].map(e=>({r:e.getAttribute('r'),...box(e)})).sort((x,y)=>y.width-x.width),controls=Object.fromEntries(['流年纪元','流年月份','流年时区','流年分钟','流年向后一步','流年此刻'].map(n=>[n,box(p.querySelector('[aria-label="'+n+'"]'))]));return {wheel:box(svg),ring:circles[0],side:box(p.querySelector('.direction-return-side')),controls,pageWidth:document.documentElement.scrollWidth}})()`),
   ]);
   report.desktop[view][width]={reference:a,local:b};
   await Promise.all([ref.screenshot(`${out}/layout-${view}-reference-${width}.png`),local.screenshot(`${out}/layout-${view}-local-${width}.png`)]);
   const diameter=2*(isDouble?a.rimRadius:Number(a.ring?.r));
   if(b.pageWidth>width)failures.push({view,width,error:'horizontal overflow',pageWidth:b.pageWidth});
   if(width===1024&&(b.controls['流年月份'].top<=b.controls['流年纪元'].top||b.controls['流年分钟'].top<=b.controls['流年时区'].top||b.controls['流年此刻'].top<=b.controls['流年向后一步'].top))failures.push({view,width,error:'narrow desktop controls should wrap as reference',controls:b.controls});
   if(!diameter||!b.ring)failures.push({view,width,error:'wheel rim not found'});
   else{
    const x=isDouble?a.wheel.left+a.wheel.width/2:a.ring.left+a.ring.width/2;
    const y=isDouble?a.wheel.top+a.wheel.height/2-10:a.ring.top+a.ring.height/2;
    if(Math.abs(diameter-b.ring.width)>12)failures.push({view,width,error:'wheel size',reference:diameter,local:b.ring.width});
    if(Math.abs(x-(b.ring.left+b.ring.width/2))>12)failures.push({view,width,error:'wheel horizontal center',reference:x,local:b.ring.left+b.ring.width/2});
    if(Math.abs(y-(b.ring.top+b.ring.height/2))>20)failures.push({view,width,error:'wheel vertical center',reference:y,local:b.ring.top+b.ring.height/2});
   }
  }
 }
 for(const width of quick?[320]:[320,390]){
  await local.resize(width,844);await pause(500);
  const basic=await local.evaluate(`(()=>{const p=document.querySelector('.direction-givenyear'),sels=['流年纪元','流年纪元年份','流年月份','流年日期日','流年时区','流年小时','流年分钟','流年秒','流年向前一步','流年步长','流年向后一步','流年此刻','确认流年时间','流年相位容许度','流年纬度方向','流年纬度度数','流年纬度分数','流年经度方向','流年经度度数','流年经度分数','流年地点选择','提交流年设置','流年双盘内外圈'],step=p.querySelector('[aria-label="流年步长"]'),style=getComputedStyle(step),ctx=document.createElement('canvas').getContext('2d');ctx.font=style.font;return {width:innerWidth,page:document.documentElement.scrollWidth,stepTextWidth:ctx.measureText(step.selectedOptions[0].textContent).width+24,controls:sels.map(n=>{const e=p.querySelector('[aria-label="'+n+'"]'),r=e?.getBoundingClientRect();return {name:n,left:r?.left,right:r?.right,width:r?.width,height:r?.height}})}})()`);
  if(basic.page>width||basic.controls.some(c=>!c.width||c.left<0||c.right>width+0.5||c.width<44||c.height<44))failures.push({width,error:'mobile control geometry',basic});
  if(basic.controls.find(c=>c.name==='流年步长').width<Math.max(80,basic.stepTextWidth))failures.push({width,error:'mobile selected step label clipped',basic});
  await local.evaluate(`document.querySelector('.direction-givenyear .direction-return-side').scrollIntoView({block:'start'});true`);await pause(300);await local.screenshot(`${out}/mobile-controls-${width}.png`);
  const before=await local.evaluate(`document.querySelector('.givenyear-moment').innerText`);await touch(`document.querySelector('[aria-label="流年向后一步"]')`);
  await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText!==${JSON.stringify(before)}&&!document.querySelector('.direction-givenyear [role=status]')?.textContent.includes('正在计算')`,{timeout:120000});
  const views=[];
  for(const view of ['天象盘','原命盘','对比盘']){
   await touch(`([...document.querySelectorAll('[aria-label="流年星盘视图"] [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)}))`);
   await local.waitFor(`document.querySelector('[aria-label="流年星盘视图"] [aria-selected=true]')?.textContent.trim()===${JSON.stringify(view)}`);
   const geometry=await local.evaluate(`(()=>{const p=document.querySelector('.direction-givenyear'),r=p.querySelector('.direction-return-result svg').getBoundingClientRect(),tabs=[...p.querySelectorAll('[role=tab]')].map(e=>{const t=e.getBoundingClientRect();return {width:t.width,height:t.height}});return {left:r.left,right:r.right,width:r.width,height:r.height,page:document.documentElement.scrollWidth,tabs}})()`);
   if(geometry.page>width||geometry.left<0||geometry.right>width+0.5||geometry.tabs.some(t=>t.width<44||t.height<44))failures.push({width,view,error:'mobile wheel or tabs',geometry});
   await local.evaluate(`document.querySelector('.direction-givenyear .direction-return-result').scrollIntoView({block:'start'});true`);await pause(300);await local.screenshot(`${out}/mobile-${view}-${width}.png`);views.push({view,geometry});
  }
  report.mobile.push({width,basic,before,after:await local.evaluate(`document.querySelector('.givenyear-moment').innerText`),views});
 }
}finally{
 await writeFile(`${out}/layout.json`,JSON.stringify({...report,failures},null,2));
 await Promise.all([ref.close(),local.close()]);
}
console.log(JSON.stringify({desktopViews:Object.keys(report.desktop),mobile:report.mobile.map(x=>x.width),failures}));
if(failures.length)process.exitCode=1;
