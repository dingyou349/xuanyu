import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-givenyear-v313';await mkdir(out,{recursive:true});
const localOrigin=process.env.HOROSA_GIVENYEAR_WEB||'http://127.0.0.1:5224';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-givenyear"]')`;
const state=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const setter=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const payload=(birth,lat='30n00',lon='120e00',zone='+08:00')=>`{birth:${JSON.stringify(birth)},ad:1,zone:${JSON.stringify(zone)},lat:${JSON.stringify(lat)},lon:${JSON.stringify(lon)},gpsLat:${parseInt(lat)},gpsLon:${parseInt(lon)},gender:1,hsys:1,zodiacal:0,siderealAyanamsa:'lahiri'}`;
const report=[];const ref=await new BrowserSession().open();let local;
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
async function ready(){
 await Promise.all([ref.waitFor(`!!${state}?.dirChart&&!${state}.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-givenyear .direction-return-result')&&!document.querySelector('.direction-givenyear [role=status]')?.textContent.includes('正在计算')`,{timeout:120000})]);
 await pause(300);
}
async function snap(stage){
 const reference=await ref.evaluate(`(()=>{const s=${state};return {date:s.dirChart.date,pos:s.dirChart.pos,zone:s.params.dirZone,orb:s.params.asporb,view:s.chartTab,inverse:s.inverse,step:[...${panel}.querySelectorAll('.ant-select')][7]?.innerText.trim(),aspects:s.dirChart.chart.aspects.flatMap(g=>(g.objects||[]).map(o=>[g.directId,o.natalId,o.aspect,o.delta]))}})()`);
 const actual=await local.evaluate(`(()=>{const p=document.querySelector('.direction-givenyear');return {date:p.querySelector('.givenyear-moment')?.innerText.match(/-?\\d{4,5}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}/)?.[0],text:p.querySelector('.givenyear-moment')?.innerText,zone:p.querySelector('[aria-label="流年时区"]')?.value,orb:Number(p.querySelector('[aria-label="流年相位容许度"]')?.value),view:p.querySelector('[aria-label="流年星盘视图"] [aria-selected="true"]')?.innerText.trim(),inverse:p.querySelector('[aria-label="流年双盘内外圈"]')?.value==='transit',step:p.querySelector('[aria-label="流年步长"]')?.selectedOptions[0]?.textContent.trim(),aspects:[...p.querySelectorAll('.solararc-aspect-entry')].map(e=>[e.dataset.direct,e.dataset.natal,Number(e.dataset.aspect),Number(e.dataset.delta)])}})()`);
 const viewNames={singlechart:'天象盘',nautalchart:'原命盘',doublechart:'对比盘'};
 const mismatch=reference.date!==actual.date||reference.zone!==actual.zone||reference.orb!==actual.orb||viewNames[reference.view]!==actual.view||reference.inverse!==actual.inverse||reference.step!==actual.step||!actual.text?.includes(`${reference.pos.lat.toFixed(4)}°, ${reference.pos.lon.toFixed(4)}°`)||reference.aspects.length!==actual.aspects.length||reference.aspects.some((row,i)=>row.some((v,j)=>j===3?Math.abs(v-actual.aspects[i]?.[j])>1e-8:v!==actual.aspects[i]?.[j]));
 report.push({stage,reference:{...reference,aspects:reference.aspects.length},local:{...actual,aspects:actual.aspects.length},mismatch});console.log(JSON.stringify(report.at(-1)));
 if(mismatch)throw Error(`${stage}: 参考和本端的日期、地点、视图或相位不一致`);
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:${payload('1990-01-01 12:00:00')}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 local=await new BrowserSession().open();
 const profile={id:'givenyear-v313',name:'流年法对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localOrigin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await local.navigate(`${localOrigin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await ready();await snap('initial');
 await refSelect(8,'3度');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年相位容许度"]'),'3');true`);
 await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[1]`,35);await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[2]`,139);
 await typeValue(local,`document.querySelector('[aria-label="流年纬度度数"]')`,35);await typeValue(local,`document.querySelector('[aria-label="流年经度度数"]')`,139);
 await ref.evaluate(`${panel}.querySelector('button[type=submit]').click();true`);await local.evaluate(`document.querySelector('[aria-label="提交流年设置"]').click();true`);
 await ref.waitFor(`${state}?.dirChart?.pos?.lat===35&&${state}?.dirChart?.pos?.lon===139&&!${state}.updating`,{timeout:120000});
 await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes('35.0000°, 139.0000°')`,{timeout:120000});await ready();await snap('location-orb');
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][7]).closest('.ant-col').nextElementSibling.querySelector('button').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="流年向后一步"]').click();true`);
 await ref.waitFor(`${state}.dirChart.date.endsWith('12:04:00')&&!${state}.updating`,{timeout:120000});await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes('12:04:00')`,{timeout:120000});await ready();await snap('four-minute-step');
 await refSelect(3,'西5区');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年时区"]'),'-05:00');true`);
 await ref.waitFor(`${state}.params.dirZone==='-05:00'&&!${state}.updating`,{timeout:120000});await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes('UTC-05:00')`,{timeout:120000});await ready();await snap('zone');
 await refSelect(13,'天象盘在内盘');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年双盘内外圈"]'),'transit');true`);
 await ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()==='天象盘')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="流年星盘视图"] [role=tab]')].find(e=>e.textContent.trim()==='天象盘')).click();true`);
 await snap('view-inverse');
 await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role=tab]').click();true`);await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星弧')).click();true`);
 await pause(300);await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await ready();await snap('technique-switch');
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:${payload('1991-02-03 12:00:00','40n00','74e00','+05:00')}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1991-02-03 12:00:00'`,{timeout:120000});
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);await local.waitFor(`!!document.querySelector('.pd-modal-dialog input[type="date"]')`);
 await local.evaluate(`(()=>{const s=${setter},d=document.querySelector('.pd-modal-dialog');s(d.querySelector('input[type="date"]'),'1991-02-03');s(d.querySelector('input[placeholder^="纬度"]'),'40n00');s(d.querySelector('input[placeholder^="经度"]'),'74e00');s(d.querySelectorAll('.orb-input-group input')[2],'+05:00');return true})()`);
 await local.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await ref.waitFor(`!!${state}?.dirChart&&!${state}.updating&&${state}.params.date==='1991-02-03'`,{timeout:120000});await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes('UTC+05:00')`,{timeout:120000});await ready();await snap('natal-rebase');
 await typeValue(ref,`${panel}.querySelector('input[placeholder="年"]')`,2024);await typeValue(local,`document.querySelector('[aria-label="流年纪元年份"]')`,2024);
 await refSelect(1,'1月');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年月份"]'),'1');true`);
 await refSelect(2,'31');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年日期日"]'),'31');true`);
 await refSelect(7,'月');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年步长"]'),'1mo');true`);
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][7]).closest('.ant-col').nextElementSibling.querySelector('button').click();true`);await local.evaluate(`document.querySelector('[aria-label="流年向后一步"]').click();true`);
 await ref.waitFor(`${state}.dirChart.date.startsWith('2024-03-01')&&!${state}.updating`,{timeout:120000});await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes('2024-03-01')`,{timeout:120000});await ready();await snap('month-end-step');
 await refSelect(7,'四分钟');await local.evaluate(`(${setter})(document.querySelector('[aria-label="流年步长"]'),'4m');true`);
 for(const width of [320,390]){
  await local.resize(width,844);await pause(400);const previous=await local.evaluate(`document.querySelector('.givenyear-moment')?.innerText`);
  await touch(`document.querySelector('[aria-label="流年向后一步"]')`);await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText!==${JSON.stringify(previous)}&&!document.querySelector('.direction-givenyear [role=status]')?.textContent.includes('正在计算')`,{timeout:120000});
  const mobile=await local.evaluate(`(()=>{const b=document.querySelector('[aria-label="流年向后一步"]').getBoundingClientRect();return {width:innerWidth,page:document.documentElement.scrollWidth,button:{width:b.width,height:b.height},moment:document.querySelector('.givenyear-moment')?.innerText,view:document.querySelector('[aria-label="流年星盘视图"] [aria-selected="true"]')?.textContent.trim()}})()`);
  report.push({stage:`mobile-${width}`,...mobile});console.log(JSON.stringify(report.at(-1)));await local.screenshot(`${out}/mobile-${width}.png`);
  if(mobile.page>width||mobile.button.width<44||mobile.button.height<44||!mobile.moment?.includes('35.0000°, 139.0000°'))throw Error(`${width}px 布局或触摸异常`);
 }
}finally{await writeFile(`${out}/browser.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local?.close()]);}
