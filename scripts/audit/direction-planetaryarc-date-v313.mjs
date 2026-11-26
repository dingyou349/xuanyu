import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
const out='.artifacts/direction-planetaryarc-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-planetaryarc"]')`;
const selector=`(()=>{const e=${refPanel}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(typeof f.stateNode?.clickPlus==='function')return f.stateNode;return null})()`;
const panel=`(()=>{const e=${refPanel}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function')return f.stateNode;return null})()`;
const sel=label=>`document.querySelector('[aria-label="行星弧${label}"]')`;
const selectLocal=async(label,value)=>{await loc.evaluate(`(()=>{const e=${sel(label)};Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);};
async function selectReference(field,text){
 const i={纪元:0,月:1,日:2,时区:3,小时:4,分钟:5,秒:6}[field];
 await ref.evaluate(`(()=>{const root=${refPanel};const e=root.querySelectorAll('.horosa-direction-form .ant-select')[${i}];if(!e)throw Error('missing reference field ${field}');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e)throw Error('missing reference option '+${JSON.stringify(text)});e.click();return true})()`);
}
async function setYear(browser,year){
 const query=browser===ref?`${refPanel}.querySelector('input[placeholder="年"]')`:sel('目标年份');
 await browser.evaluate(`(()=>{const e=${query};e.focus();e.select();return true})()`);
 await browser.send('Input.insertText',{text:String(year)});await pause(250);
 await browser.evaluate(`${query}.blur();true`);await pause(600);
}
const refState=`(()=>{const s=${selector},d=s.datetime;return {date:[d.ad*d.year,d.month,d.date],time:[d.hour,d.minute,d.second],zone:d.zone}})()`;
const locState=`(()=>({date:[Number(${sel('纪元')}.value)*Number(${sel('目标年份')}.value),Number(${sel('目标月')}.value),Number(${sel('目标日')}.value)],time:[Number(${sel('目标小时')}.value),Number(${sel('目标分钟')}.value),Number(${sel('目标秒')}.value)],zone:${sel('目标时区')}.value}))()`;
const cases=[];
async function check(label,date,time,zone){
 const expected={date,time,zone};await ref.waitFor(`JSON.stringify(${refState})===${JSON.stringify(JSON.stringify(expected))}`,{timeout:30000});await loc.waitFor(`JSON.stringify(${locState})===${JSON.stringify(JSON.stringify(expected))}`,{timeout:30000});
 const refCall=`(window.__planetaryarcCalls||[]).filter(x=>x?.datetime&&x.dirZone===${JSON.stringify(zone)}&&(()=>{const m=/^(-?\\d+)-(\\d+)-(\\d+) (\\d+):(\\d+)(?::(\\d+))?$/.exec(x.datetime);return !!m&&JSON.stringify([+m[1],+m[2],+m[3]])===${JSON.stringify(JSON.stringify(date))}&&JSON.stringify([+m[4],+m[5],+(m[6]||0)])===${JSON.stringify(JSON.stringify(time))}})()).at(-1)`;
 const locCall=`(window.__planetaryarcCalls||[]).filter(x=>x?.datetime&&x.dirZone===${JSON.stringify(zone)}&&(()=>{const m=/^(-?\\d+)-(\\d+)-(\\d+) (\\d+):(\\d+)(?::(\\d+))?$/.exec(x.datetime);return !!m&&JSON.stringify([+m[1],+m[2],+m[3]])===${JSON.stringify(JSON.stringify(date))}&&JSON.stringify([+m[4],+m[5],+(m[6]||0)])===${JSON.stringify(JSON.stringify(time))}})()).at(-1)`;
 await Promise.all([ref.waitFor(`!!(${refCall})`,{timeout:60000}),loc.waitFor(`!!(${locCall})`,{timeout:60000})]);
 const [a,b]=await Promise.all([ref.evaluate(refCall),loc.evaluate(locCall)]);cases.push({label,expected,referenceParams:a,localParams:b});
}
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'planetaryarc-date-v313',name:'日期对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'日期对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryarc"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role="tab"]').click();true`);await ref.waitFor(`!!${selector}&&!!${panel}?.state?.dirChart`,{timeout:120000});
 await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='行星弧')).click();true`);await loc.waitFor(`!!document.querySelector('[aria-label^="行星弧双盘"] [data-chart="行星弧"][data-body="Sun"]')`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=${panel};const original=p.requestDirection.bind(p);window.__planetaryarcCalls=[];p.requestDirection=(params)=>{window.__planetaryarcCalls.push({...params});return original(params)};return true})()`);
 await loc.evaluate(`(()=>{const f=window.fetch;window.__planetaryarcCalls=[];window.fetch=async function(input,init){let p;try{if(String(input).includes('/api/v1/predict/native')){const b=JSON.parse(init?.body||'{}');p=b.method==='planetary_arc'?b.params:null;}}catch{};if(p)window.__planetaryarcCalls.push(p);return f.apply(this,arguments)};return true})()`);
 await setYear(ref,2024);await setYear(loc,2024);await selectReference('月','1月');await selectLocal('目标月',1);await selectReference('日','31');await selectLocal('目标日',31);await selectReference('月','2月');await selectLocal('目标月',2);
 await selectReference('小时','14点未');await selectLocal('目标小时',14);await selectReference('分钟','42分');await selectLocal('目标分钟',42);await selectReference('秒','37秒');await selectLocal('目标秒',37);await selectReference('时区','西5区');await selectLocal('目标时区','-05:00');
 await check('leap-month-clamp',[2024,2,29],[14,42,37],'-05:00');
 await selectReference('纪元','BC');await selectLocal('纪元',-1);await check('era',[ -2024,2,28],[14,42,37],'-05:00');
 await selectReference('纪元','AD');await selectLocal('纪元',1);await selectReference('月','1月');await selectLocal('目标月',1);await selectReference('日','31');await selectLocal('目标日',31);
 // Exercise the visible month-step and plus buttons on both pages.
 await ref.evaluate(`(()=>{const e=${refPanel}.querySelectorAll('.horosa-direction-form .ant-select')[7];e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.textContent.trim()==='月')).click();true`);
 await selectLocal('步长','1mo');await ref.evaluate(`(()=>{const s=${selector};const root=s.rootRef.current;const buttons=[...root.querySelectorAll('button')];const plus=buttons[1];if(!plus)throw Error('reference plus button missing');plus.click();return true})()`);await loc.evaluate(`${sel('向后一步')}.click();true`);
 await check('month-step-overflow',[2024,3,1],[14,42,37],'-05:00');
 const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 await writeFile(out+'/date-inputs.json',JSON.stringify(cases,null,2));
 for(const item of cases){const params=item.localParams;const expected=await reference('/predict/planetaryarc',item.referenceParams);const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'planetary_arc',params}),signal:AbortSignal.timeout(120000)});const actual=await response.json();const diff=exactDifferences(expected.data.Result??expected.data,actual.Result??actual);item.backend={referenceStatus:expected.status,localStatus:response.status,resultCode:actual.ResultCode,...diff};if(expected.status!==200||response.status!==200||Number(actual.ResultCode)!==0||diff.count)throw Error(`${item.label} backend mismatch: ${JSON.stringify(item.backend)}`);}
 await selectLocal('步长','4m');const mobile={};
 for(const width of [320,390]){
  await loc.resize(width,844);await pause(300);await loc.evaluate(`document.querySelector('.profection-date-fields').scrollIntoView({block:'center'});true`);await pause(300);
  const size=await loc.evaluate(`(()=>{const e=document.querySelector('.planetary-arc-controls'),ctx=document.createElement('canvas').getContext('2d');const a=[...e.querySelectorAll('.profection-date-fields input,.profection-date-fields select,.profection-clock-fields select,.profection-step button,.profection-step select')].map(x=>{const r=x.getBoundingClientRect(),style=getComputedStyle(x);ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;const widest=x.tagName==='SELECT'?Math.max(...[...x.options].map(o=>ctx.measureText(o.textContent).width)):0;return {label:x.getAttribute('aria-label')||x.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,widestOption:widest,optionSpace:r.width-26}});return {viewport:innerWidth,height:innerHeight,page:document.documentElement.scrollWidth,controls:a}})()`);
  if(size.page>size.viewport+1||size.controls.some(e=>e.left<0||e.right>size.viewport+1||e.top<110||e.bottom>size.height-60||e.width<20||e.height<24||e.widestOption>e.optionSpace+1))throw Error(`${width}px mobile date controls clipped: ${JSON.stringify(size)}`);
  mobile[width]=size;await loc.screenshot(out+`/date-controls-${width}.png`);
 }
 await writeFile(out+'/date-controls.json',JSON.stringify({cases,mobile},null,2));console.log(JSON.stringify({cases:cases.map(c=>({label:c.label,differences:c.backend.count})),mobile}));
}finally{await ref.close();await loc.close()}
