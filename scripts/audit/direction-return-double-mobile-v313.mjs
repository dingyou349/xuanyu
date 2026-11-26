// Exercise inner/outer source selection and the corresponding mobile position list.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_DOUBLE_WEB||'http://127.0.0.1:5344';
const out=process.env.HOROSA_DOUBLE_OUT||'G:/CodexTemp/horosa-progressions-verify/return-double-mobile-v313';
const profile={id:'return-double-mobile-v313',name:'双盘手机核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const techniques=[{name:'太阳返照',method:'solar_lunar_return'}, {name:'月亮返照',method:'solar_lunar_return',second:true}, {name:'流年法',method:'transits'}];
const trace=`(()=>{const original=window.fetch.bind(window);window.__doubleRequests=[];window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'null')}catch{};const entry=['solar_lunar_return','transits'].includes(body?.method)?{method:body.method,done:false}:null;if(entry)window.__doubleRequests.push(entry);const response=await original(...args);if(entry){entry.result=await response.clone().json();entry.done=true}return response}})()`;
const page=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
async function touch(expression){
 const p=await page.evaluate(`(()=>{const e=${expression};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(160);return p;
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon','Asc','MC']));localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));} ${trace}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const tech of techniques){
  await page.resize(1440,1000);
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await page.waitFor(`!!document.querySelector('.direction-return-wheel svg')&&window.__doubleRequests.at(-1)?.method===${JSON.stringify(tech.method)}&&window.__doubleRequests.at(-1)?.done`,{timeout:120000});await page.settleNetwork(30000);
  if(tech.second){
   await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await page.waitFor(`window.__doubleRequests.at(-1)?.done&&!!window.__doubleRequests.at(-1)?.result?.Result?.secLuneReturn&&!![...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()==='第二返照对比盘')`,{timeout:120000});await page.settleNetwork(30000);
  }
  const data=await page.evaluate(`(()=>{const x=window.__doubleRequests.at(-1).result.Result;return ${tech.second?'x.secLuneReturn':'x'}})()`);
  const views=tech.second?['对比盘','第二返照对比盘']:['对比盘'];
  // Capture both lunar sides from the same real response.
  const first=tech.second?await page.evaluate(`window.__doubleRequests.at(-1).result.Result`):data;
  for(const view of views){
   const expected=view==='第二返照对比盘'?data:first;
   for(const width of [320,390]){
    await page.resize(width,844);await pause(200);
    const tab=await touch(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(view)}))`);
    await page.waitFor(`document.querySelector('.direction-return-views [aria-selected=true]')?.textContent.trim()===${JSON.stringify(view)}&&!!document.querySelector('.direction-return-comparison svg')`);
    for(const inside of [true,false]){
     const selectName=tech.name==='流年法'?'流年双盘内外圈':'双盘内外圈',value=inside?(tech.name==='流年法'?'transit':'return'):'natal';
     const before=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;
     const select=await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="${selectName}"]');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));const r=e.getBoundingClientRect();return{width:r.width,height:r.height}})()`);await pause(250);
     const open=await page.evaluate(`document.querySelector('.return-mobile-positions').open`);let summary=null;
     if(!open)summary=await touch(`document.querySelector('.return-mobile-positions summary')`);
     const section=tech.name==='流年法'?'天象盘':view==='第二返照对比盘'?'第二返照盘':'返照盘';
     const label=section+(inside?'（内圈）':'（外圈）');
     const state=await page.evaluate(`(()=>{const s=document.querySelector('.direction-return-comparison svg'),r=s.getBoundingClientRect(),p=s.querySelector('[data-chart="返照"][data-body="Asc"]');return{page:document.documentElement.scrollWidth,box:{left:r.left,right:r.right,width:r.width},lon:Number(p?.getAttribute('data-longitude')),row:[...document.querySelectorAll(${JSON.stringify(`.return-mobile-positions [aria-label="${label}"] li`)})].map(x=>x.textContent).find(x=>x.startsWith('上升'))}})()`);
     const source=(inside?expected.dirChart?.chart?.objects:expected.chart?.objects)?.find(o=>o.id==='Asc');
     const seconds=Math.round(Math.abs(source?.signlon)*3600),degree=Math.floor(seconds/3600),minute=Math.floor(seconds%3600/60);
     const requests=page.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
     const key=`${tech.name}-${view}-${width}-${inside?'inside':'outside'}`;report[key]={tab,select,summary,state,source,requests};
     if(!source||Math.abs(state.lon-source.lon)>0.0000006||!state.row?.includes(`${degree}º ${minute}′`)||state.page>width+1||state.box.left<0||state.box.right>width+1||tab.width<44||tab.height<44||select.width<44||select.height<44||(summary&&(summary.width<44||summary.height<44))||requests)failures.push({key,state,source,tab,select,summary,requests});
     console.log(JSON.stringify({key,display:state.lon,source:source?.lon,row:state.row,page:state.page,requests,failures:failures.length}));
    }
   }
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await page.close();}
if(failures.length)process.exitCode=1;
