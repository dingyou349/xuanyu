// Exercise the real point-option controls and retain native requests/results
// for independent comparison with the installed 3.13 Python implementation.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5216';
const out='.artifacts/direction-primary-point-options-v313';
await mkdir(out,{recursive:true});
const profile={id:'pd-points-audit',name:'主限取点对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const labels=['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'];
const keys=['pdIgnoreSigLat','pdIgnorePromLat','pdLunarParallax','pdTruePosition'];
const variants=[[0],[1],[2],[3],[0,1,2,3]];
const browser=await new BrowserSession().open({width:1440,height:900});
const report={cases:[],mobile:[],desktop:[]};
const tab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const openOptions=`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`;
const input=label=>`[...document.querySelectorAll('.pd-point-options label')].find(e=>e.textContent.trim()===${JSON.stringify(label)})?.querySelector('input')`;
async function touch(expression){
 await browser.evaluate(`(()=>{const e=${expression};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);
 await pause(500);
 const rect=await browser.evaluate(`(()=>{const e=${expression},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!(hit===e||e.contains(hit)))throw Error('touch target obscured: '+(hit?.outerHTML||'none').slice(0,180));return {x,y,width:r.width,height:r.height}})()`);
 await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x,y:rect.y}]});
 await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return rect;
}
try{
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await browser.navigate(origin+'/#chart/direction');
 await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await browser.evaluate(`(()=>{const f=window.fetch;window.__pdResults=[];window.__pdCalls=[];window.fetch=async function(input,init){let payload;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)payload=JSON.parse(init.body)}catch{};if(payload)window.__pdCalls.push(payload);const response=await f.apply(this,arguments);if(payload?.method==='primary_direction'){response.clone().json().then(result=>window.__pdResults.push({params:payload.params,response:result}));}return response};return true})()`);
 await browser.evaluate(tab('主限法'));
 await browser.waitFor(`window.__pdResults.length>0&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const enabled of variants){
  await browser.evaluate(openOptions);await browser.waitFor(`!!document.querySelector('.pd-point-options')`);
  for(let i=0;i<labels.length;i++){
   const target=enabled.includes(i);
   await browser.evaluate(`(()=>{const e=${input(labels[i])};if(!e||e.disabled)throw Error('option unavailable');if(e.checked!==${target})e.click();return true})()`);
  }
  await browser.evaluate(openOptions);
  const previous=await browser.evaluate('window.__pdResults.length');
  await browser.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
  await browser.waitFor(`window.__pdResults.length>${previous}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  const item=await browser.evaluate(`window.__pdResults[${previous}]`);
  for(let i=0;i<keys.length;i++)if(item.params[keys[i]]!==(enabled.includes(i)?1:0))throw Error('wrong option in request: '+keys[i]);
  const rows=item.response?.Result?.pd||item.response?.Result?.pdlist;
  if(!Array.isArray(rows)||!rows.length)throw Error('missing native rows');
  report.cases.push({name:enabled.map(i=>keys[i]).join('+'),params:item.params,rows});
 }
 for(const [width,height] of [[1440,900],[1000,600],[768,600],[1440,400]]){
  await browser.resize(width,height);
  await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await browser.evaluate(openOptions);await browser.waitFor(`!!document.querySelector('.pd-point-options')`);await pause(300);
  const bounds=await browser.evaluate(`(()=>{const e=document.querySelector('.pd-extension-dialog'),p=e.getBoundingClientRect(),body=e.querySelector('.modal-body-grid');return {left:p.left,right:p.right,top:p.top,bottom:p.bottom,bodyWidth:body.clientWidth,bodyScrollWidth:body.scrollWidth,labels:[...e.querySelectorAll('.pd-point-options label')].map(l=>l.getBoundingClientRect().height)}})()`);
  report.desktop.push({width,height,...bounds});
  if(bounds.left<0||bounds.right>width||bounds.top<0||bounds.bottom>height||bounds.bodyScrollWidth>bounds.bodyWidth||bounds.labels.some(h=>h>24))throw Error('desktop options overflow or wrap at '+width+'x'+height);
  if(width===1440)await browser.screenshot(out+`/desktop-${height}-options.png`);
  await browser.evaluate(openOptions);
 }
 await browser.resize(1440,900);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const expected=Object.fromEntries(keys.map(k=>[k,1]));
 await browser.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('真位置：开')`,{timeout:120000});
 const snapshot=await browser.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);
 for(const label of labels)if(!snapshot.content.includes(`${label}：开`))throw Error('snapshot missing '+label);
 report.snapshotRows=snapshot.meta?.rows;
 const start=await browser.evaluate('window.__pdCalls.length');
 await browser.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button').click();true`);
 await browser.waitFor(`window.__pdCalls.slice(${start}).some(c=>c.method==='primary_directed_chart')`,{timeout:120000});
 const event=await browser.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 for(const [k,v] of Object.entries(expected))if(event.pdOptions[k]!==v)throw Error('event missing '+k);
 await browser.evaluate(tab('主限天球'));
 await browser.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&${keys.map(k=>`c.params.${k}===1`).join('&&')})`,{timeout:120000});
 report.eventOptions=event.pdOptions;
 for(const width of [320,390]){
  await browser.resize(width,900);await browser.evaluate(tab('主限法'));
  await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await touch(`document.querySelector('.mobile-filter-open-btn')`);
  await browser.waitFor(`!!document.querySelector('[aria-label="主限法运算参数配置"]')`);
  await touch(`[...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))`);
  await browser.waitFor(`!!document.querySelector('.pd-point-options')`);
  const rect=await touch(`${input('真位置')}.closest('label')`);
  if(rect.height<44)throw Error('touch target below 44px');
  const checked=await browser.evaluate(`${input('真位置')}.checked`);
  if(checked)throw Error('mobile touch did not toggle option');
  await browser.screenshot(`${out}/mobile-${width}-options.png`);
  const pageWidth=await browser.evaluate('document.documentElement.scrollWidth');
  if(pageWidth>width)throw Error('mobile page overflow');
  const before=await browser.evaluate('window.__pdResults.length');
  await touch(`[...document.querySelectorAll('.pd-extension-dialog button')].find(e=>e.innerText.includes('应用并重新计算'))`);
  await browser.waitFor(`window.__pdResults.length>${before}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  const result=await browser.evaluate(`window.__pdResults[${before}]`);
  if(result.params.pdTruePosition!==0||result.params.pdLunarParallax!==1)throw Error('mobile request mismatch');
  report.mobile.push({width,pageWidth,target:rect,pdTruePosition:result.params.pdTruePosition});
  // Restore the option before checking the second viewport.
  await touch(`document.querySelector('.mobile-filter-open-btn')`);
  await touch(`[...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))`);
  await touch(`${input('真位置')}.closest('label')`);
  const restore=await browser.evaluate('window.__pdResults.length');
  await touch(`[...document.querySelectorAll('.pd-extension-dialog button')].find(e=>e.innerText.includes('应用并重新计算'))`);
  await browser.waitFor(`window.__pdResults.length>${restore}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 }
 console.log(JSON.stringify({cases:report.cases.map(c=>[c.name,c.rows.length]),snapshotRows:report.snapshotRows,mobile:report.mobile}));
}catch(error){report.failure=String(error);report.diagnostics=await browser.evaluate(`({body:document.body?.innerText?.slice(0,3500)})`).catch(()=>null);throw error;}
finally{await writeFile(out+'/capture.json',JSON.stringify(report,null,2));await browser.close();}
