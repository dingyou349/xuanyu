import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const fractional=process.env.HOROSA_GIVENYEAR_FRACTIONAL==='1';
const out=`.artifacts/direction-givenyear-v313/${fractional?'ai-fractional':'ai'}`;await mkdir(out,{recursive:true});
const localOrigin=process.env.HOROSA_GIVENYEAR_WEB||'http://127.0.0.1:5224';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-givenyear"]')`;
const state=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const setter=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const key='horosa.ai.snapshot.module.v1.givenyear';
const ref=await new BrowserSession().open();let local;const report={states:[],contents:[]};
async function typeValue(page,selector,value){
 await page.evaluate(`(${selector}).focus();true`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 for(const ch of String(value))await page.send('Input.insertText',{text:ch});
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
}
async function refSelect(index,label){
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
}
async function capture(stage){
 const reference=await ref.evaluate(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(key)}));return {content:r.content,date:${state}.dirChart.date,aspects:${state}.dirChart.chart.aspects.reduce((n,g)=>n+(g.objects||[]).length,0)}})()`);
 const actual=await local.evaluate(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(key)}));return {content:r.content,meta:r.meta,invalidated:!!r.invalidated,moment:document.querySelector('.givenyear-moment')?.innerText,aspects:document.querySelectorAll('.direction-givenyear .solararc-aspect-entry').length}})()`);
 const lines=content=>content.split('\n').filter(line=>/^(推运时间|推运时区|推运经纬度|时间步进|相位容许度)：/.test(line));
 const snapshotAspects=content=>(content.match(/行运[^\n]*误差/g)||[]).length;
 const item={stage,textEqual:reference.content===actual.content,reference:{date:reference.date,setup:lines(reference.content),aspects:reference.aspects,snapshotAspects:snapshotAspects(reference.content)},local:{moment:actual.moment,setup:lines(actual.content),aspects:actual.aspects,snapshotAspects:snapshotAspects(actual.content),source:!!actual.meta?.sourceSignature,invalidated:actual.invalidated}};
 report.states.push(item);report.contents.push({stage,reference:reference.content,local:actual.content});console.log(JSON.stringify(item));
 if(item.reference.aspects!==item.local.aspects||item.reference.snapshotAspects!==item.reference.aspects||item.local.snapshotAspects!==item.local.aspects||!item.local.source||item.local.invalidated)throw Error(`${stage}: 盘面与快照数据不一致`);
 if(!item.textEqual){const a=reference.content.split('\n'),b=actual.content.split('\n');const i=a.findIndex((line,index)=>line!==b[index]);throw Error(`${stage}: 快照第 ${i+1} 行不一致 ${JSON.stringify({reference:a[i],local:b[i]})}`);}
 return actual;
}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 const seed=fractional?{lat:'33s52',lon:'151e13',gpsLat:-33.86666666666667,gpsLon:151.21666666666667,zone:'+10:00'}:{lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,zone:'+08:00'};
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,...${JSON.stringify(seed)},gender:1,hsys:1,zodiacal:0,siderealAyanamsa:'lahiri'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 local=await new BrowserSession().open();
 const profile=fractional?{id:'test-fractional',name:'坐标对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+10:00',latitude:-33.87,longitude:151.21,createdAt:1,updatedAt:1}:{id:'test-givenyear',name:'流年法对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localOrigin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await local.navigate(`${localOrigin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await ref.waitFor(`!!${state}?.dirChart&&!${state}.updating&&!!localStorage.getItem(${JSON.stringify(key)})`,{timeout:120000});
 await local.waitFor(`!!document.querySelector('.givenyear-moment')&&!!localStorage.getItem(${JSON.stringify(key)})`,{timeout:120000});
 await pause(500);await capture('initial');
 await refSelect(8,'3度');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年相位容许度"]'),'3');true`);
 await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[1]`,35);await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[2]`,139);
 await typeValue(local,`document.querySelector('[aria-label="流年纬度度数"]')`,35);await typeValue(local,`document.querySelector('[aria-label="流年经度度数"]')`,139);
 await ref.evaluate(`${panel}.querySelector('button[type=submit]').click();true`);await local.evaluate(`document.querySelector('[aria-label="提交流年设置"]').click();true`);
 // Degree edits keep the existing hemisphere and minutes on both forms.
 const expected=fractional?{lat:-(35+52/60),lon:139+13/60}:{lat:35,lon:139};
 await ref.waitFor(`Math.abs(${state}?.dirChart?.pos?.lat-(${expected.lat}))<1e-8&&Math.abs(${state}?.dirChart?.pos?.lon-(${expected.lon}))<1e-8&&!${state}.updating`,{timeout:120000});
 await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes(${JSON.stringify(`${expected.lat.toFixed(4)}°, ${expected.lon.toFixed(4)}°`)})`,{timeout:120000});
 await ref.waitFor(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}').content?.includes('相位容许度：3')`,{timeout:120000});
 await local.waitFor(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}');return !r.invalidated&&r.content?.includes('相位容许度：3')})()`,{timeout:120000});
 let stored=await capture('location-orb');
 for(const [label,value] of [['年','1y'],['月','1mo'],['天','1d'],['小时','1h'],['四分钟','4m']]){
  const previous=await ref.evaluate(`${state}.dirChart.date`);
  await refSelect(7,label);await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年步长"]'),${JSON.stringify(value)});true`);
  await local.waitFor(`document.querySelector('[aria-label="流年步长"]')?.value===${JSON.stringify(value)}`);await pause(350);
  await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][7]).closest('.ant-col').nextElementSibling.querySelector('button').click();true`);
  await local.evaluate(`document.querySelector('[aria-label="流年向后一步"]').click();true`);
  const date=await ref.waitFor(`(${state}?.dirChart?.date!==${JSON.stringify(previous)}&&!${state}.updating)?${state}.dirChart.date:null`,{timeout:120000});
  await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes(${JSON.stringify(date)})`,{timeout:30000,label:`local ${value} expected ${date}`});
  await ref.waitFor(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}').content?.includes(${JSON.stringify('推运时间：'+date)})`,{timeout:120000});
  await local.waitFor(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}');return !r.invalidated&&r.content?.includes(${JSON.stringify('推运时间：'+date)})})()`,{timeout:120000});
  stored=await capture(`step-${value}`);
 }
 await local.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await local.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-流年法'))).click();true`);
 await pause(300);
 report.ai=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-流年法'));return {option:e.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent}})()`);
 console.log(JSON.stringify({option:report.ai.option,includesStored:report.ai.preview?.includes(stored.content)}));
 await local.screenshot(`${out}/selection.png`);
 if(!report.ai.option.includes('已就绪')||!report.ai.preview?.includes(stored.content))throw Error('AI 未注入当前流年实算结果');
}catch(error){
 report.failure={message:String(error),reference:await ref.evaluate(`({date:${state}?.dirChart?.date,updating:${state}?.updating,step:[...(${panel}?.querySelectorAll('.ant-select')||[])][7]?.innerText})`).catch(()=>null),
  local:await local?.evaluate(`({moment:document.querySelector('.givenyear-moment')?.innerText,step:document.querySelector('[aria-label="流年步长"]')?.value,error:document.querySelector('.direction-givenyear [role=alert]')?.innerText})`).catch(()=>null)};
 console.log('FAILURE',JSON.stringify(report.failure));throw error;
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local?.close()]);}
