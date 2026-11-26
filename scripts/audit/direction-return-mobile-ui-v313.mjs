// Check real mobile return controls, extra inputs and chart switching.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5224';
const profile={id:'return-mobile-v313',name:'返照移动对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),results=[];
async function touch(selector){
 const p=await page.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(300);
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 for(const kind of ['solar','lunar']){
  await page.resize(1440,1000);await page.navigate(`${web}/#chart/direction`);
  await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(kind==='solar'?'太阳返照':'月亮返照')})).click();true`);
  await page.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000});
  for(const width of [320,390]){
   await page.resize(width,844);await pause(700);
   await page.evaluate(`document.querySelector('.direction-return-side').scrollIntoView({block:'start'});true`);await pause(300);
   await page.screenshot(`${out}/mobile-${kind}-${width}-controls.png`);
   const basic=await page.evaluate(`(()=>{const p=document.querySelector('.direction-return-side'),sels=['返照纪元','返照纪元年份',...(${JSON.stringify(kind)}==='lunar'?['返照日期月份']:[]),'返照时区选项','返照向前一步','返照步长','返照向后一步','确认返照时间','返照相位容许度','返照纬度方向','返照纬度度数','返照纬度分数','返照经度方向','返照经度度数','返照经度分数','返照地点选择','提交返照设置','双盘内外圈'];return {width:innerWidth,page:document.documentElement.scrollWidth,controls:sels.map(n=>{const e=p.querySelector('[aria-label="'+n+'"]'),r=e?.getBoundingClientRect();return {name:n,left:r?.left,right:r?.right,width:r?.width,height:r?.height}})}})()`);
   if(basic.page>width||basic.controls.some(c=>!c.width||c.left<0||c.right>width+0.5||c.width<44||c.height<44))throw Error(`${kind} ${width}px controls clipped: ${JSON.stringify(basic)}`);
   await touch(`document.querySelector('.direction-return-advanced > summary')`);
   const opened=await page.evaluate(`document.querySelector('.direction-return-advanced').open`);if(!opened)throw Error('advanced settings did not open');
   await touch(`document.querySelector('.direction-return-advanced .return-direct-input > summary')`);
   const direct=await page.evaluate(`document.querySelector('.direction-return-advanced .return-direct-input').open`);if(!direct)throw Error('direct date input did not open');
   await page.screenshot(`${out}/mobile-${kind}-${width}-advanced.png`);
   await touch(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()==='对比盘'))`);
   await page.waitFor(`!!document.querySelector('.direction-return-comparison svg')`);
   await page.evaluate(`document.querySelector('.direction-return-comparison').scrollIntoView({block:'start'});true`);await pause(300);
   await page.screenshot(`${out}/mobile-${kind}-${width}-double.png`);
   const double=await page.evaluate(`(()=>{const e=document.querySelector('.direction-return-comparison svg'),r=e.getBoundingClientRect();const tabs=[...document.querySelectorAll('.direction-return-views [role=tab]')].map(e=>{const t=e.getBoundingClientRect();return {width:t.width,height:t.height}});return {left:r.left,right:r.right,width:r.width,height:r.height,page:document.documentElement.scrollWidth,tab:document.querySelector('.direction-return-views [aria-selected=true]')?.textContent,tabs}})()`);
   if(double.page>width||double.left<0||double.right>width+0.5||double.tab!=='对比盘'||double.tabs.some(t=>t.width<44||t.height<44))throw Error(`${kind} ${width}px double layout: ${JSON.stringify(double)}`);
   results.push({kind,width,basic,double,advanced:opened,direct});
   await page.evaluate(`document.querySelector('.direction-return-advanced').open=false;document.querySelector('.return-direct-input').open=false;([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()==='返照盘')).click();true`);
  }
 }
 await writeFile(`${out}/mobile-controls.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await page.close()}
