// Compare return form state when chart options or birth data are recalculated.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-rebase';await mkdir(out,{recursive:true});
const kind=process.env.HOROSA_RETURN_KIND||'solar';
if(!['solar','lunar'].includes(kind))throw Error(`Unknown return kind: ${kind}`);
const ref=await new BrowserSession().open();let local;
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-${kind}return"]')`;
const state=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const set=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const payload=(birth,zodiacal,lat='30n00',lon='120e00',zone='+08:00')=>`{birth:${JSON.stringify(birth)},ad:1,zone:${JSON.stringify(zone)},lat:${JSON.stringify(lat)},lon:${JSON.stringify(lon)},gpsLat:${Number.parseInt(lat)},gpsLon:${Number.parseInt(lon)},gender:1,hsys:1,zodiacal:${zodiacal},siderealAyanamsa:'lahiri'}`;
let report=[];
async function typeValue(page,selector,value){
 await page.evaluate(`(${selector}).focus();true`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 for(const ch of String(value))await page.send('Input.insertText',{text:ch});
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function snapshot(stage){
 const value={stage,reference:await ref.evaluate(`({birth:(${props}).astro.chartObj.params.birth,zodiacal:(${props}).astro.chartObj.params.zodiacal,year:${state}?.params?.datetime?.year,view:${state}?.chartTab,orb:${state}?.params?.asporb,lat:${state}?.params?.dirLat,lon:${state}?.params?.dirLon,date:${state}?.dirChart?.date})`),local:await local.evaluate(`({year:document.querySelector('[aria-label="返照纪元年份"]')?.value,view:document.querySelector('[aria-label="返照星盘视图"] [aria-selected="true"]')?.textContent.trim(),orb:document.querySelector('[aria-label="返照相位容许度"]')?.value,other:document.querySelector('[aria-label="返照地点不同于本命地"]')?.checked,lat:document.querySelector('[aria-label="返照地点纬度"]')?.value,lon:document.querySelector('[aria-label="返照地点经度"]')?.value,date:document.querySelector('.direction-return-result')?.innerText.match(/-?\\d{4,5}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}/)?.[0]})`)};
 value.reference.zone=await ref.evaluate(`${state}?.params?.dirZone`);
 value.reference.pos=await ref.evaluate(`${state}?.dirChart?.pos`);
 value.local.zone=await local.evaluate(`document.querySelector('[aria-label="返照地点时区"]')?.value`);
 value.local.resultText=await local.evaluate(`document.querySelector('.direction-return-result')?.innerText.split('\\n')[0]`);
 report.push(value);console.log(JSON.stringify(value));
 if(Number(value.local.year)!==value.reference.year||value.local.view!=='对比盘'||value.reference.view!=='doublechart'||
  Number(value.local.orb)!==value.reference.orb||value.local.lat!==value.reference.lat||value.local.lon!==value.reference.lon||
  value.local.zone!==value.reference.zone||value.local.date!==value.reference.date||!value.local.other||
  !value.local.resultText?.includes(`${value.reference.pos.lat.toFixed(4)}°, ${value.reference.pos.lon.toFixed(4)}°`))throw Error(`${stage}: 返照重排状态不一致`);
}
async function rebase(birth,zodiacal,lat='30n00',lon='120e00',zone='+08:00'){
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:${payload(birth,zodiacal,lat,lon,zone)}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}&&(${props}).astro.chartObj.params.lat===${JSON.stringify(lat)}&&(${props}).astro.chartObj.params.lon===${JSON.stringify(lon)}&&(${props}).astro.chartObj.params.zone===${JSON.stringify(zone)}&&['1','sidereal'].includes(String((${props}).astro.chartObj.params.zodiacal).toLowerCase())===${zodiacal===1}`,{timeout:120000});
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
 await local.waitFor(`!!document.querySelector('.pd-modal-dialog input[type="date"]')`);
 await local.evaluate(`(()=>{const s=${set},d=document.querySelector('.pd-modal-dialog');s(d.querySelector('input[type="date"]'),${JSON.stringify(birth.slice(0,10))});s(d.querySelector('input[placeholder^="纬度"]'),${JSON.stringify(lat)});s(d.querySelector('input[placeholder^="经度"]'),${JSON.stringify(lon)});s(d.querySelectorAll('.orb-input-group input')[2],${JSON.stringify(zone)});return true})()`);
 await chooseXQSelect(local,'星运黄道模式',String(zodiacal));
 await local.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);
 await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await Promise.all([ref.waitFor(`!!${state}?.dirChart&&!${state}.updating&&${state}.params.lat===${JSON.stringify(lat)}&&${state}.params.lon===${JSON.stringify(lon)}&&${state}.params.zone===${JSON.stringify(zone)}&&['1','sidereal'].includes(String(${state}.params.zodiacal).toLowerCase())===${zodiacal===1}`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result')&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
 await pause(500);
}
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:${payload('1990-01-01 12:00:00',0)}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="${kind}return"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
 local=await new BrowserSession().open();
 await local.navigate('http://127.0.0.1:5203/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(kind==='solar'?'太阳返照':'月亮返照')})).click();true`);
 await Promise.all([ref.waitFor(`!!${state}&&!${state}.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return svg')`,{timeout:120000})]);
 await ref.evaluate(`${panel}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照相位容许度"]');e.value='3';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[1]`,35);
 await typeValue(ref,`${panel}.querySelectorAll('input[role="spinbutton"]')[2]`,139);
 await typeValue(local,`document.querySelector('[aria-label="返照纬度度数"]')`,35);
 await typeValue(local,`document.querySelector('[aria-label="返照经度度数"]')`,139);
 await ref.evaluate(`${panel}.querySelector('button[type=submit]').click();true`);
 await local.evaluate(`document.querySelector('[aria-label="提交返照设置"]').click();true`);
 await Promise.all([ref.waitFor(`!${state}.updating&&${state}.dirChart?.pos?.lat===35&&${state}.dirChart?.pos?.lon===139`,{timeout:120000}),local.waitFor(`document.querySelector('.direction-return-result')?.innerText.includes('35.0000°, 139.0000°')`,{timeout:120000})]);
 await ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="返照星盘视图"] [role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);
 await typeValue(ref,`${panel}.querySelector('input[placeholder="年"]')`,2031);
 await typeValue(local,`document.querySelector('[aria-label="返照纪元年份"]')`,2031);
 await Promise.all([ref.waitFor(`${state}?.params?.datetime?.year===2031&&!${state}.updating`,{timeout:120000}),local.waitFor(`document.querySelector('[aria-label="返照纪元年份"]')?.value==='2031'&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
 await snapshot('before');
 await rebase('1990-01-01 12:00:00',1);await snapshot('same-person-sidereal');
 await rebase('1991-01-01 12:00:00',1);await snapshot('new-birth');
 await rebase('1991-01-01 12:00:00',1,'40n00','74e00','+05:00');await snapshot('new-birth-location-zone');
 const width=kind==='solar'?320:390;
 await local.resize(width,844);
 const before=await local.evaluate(`document.querySelector('.direction-return-result')?.innerText.split('\\n')[0]`);
 await touch(`document.querySelector('[aria-label="星运工具（移动）"]')`);
 await pause(500);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled&&e.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true}))`);
 await touch(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled&&e.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true}))`);
 await local.waitFor(`!!document.querySelector('.pd-modal-dialog input[type="date"]')`);
 await local.evaluate(`(${set})(document.querySelector('.pd-modal-dialog input[type="date"]'),'1992-02-03');true`);
 await touch(`document.querySelector('.pd-modal-dialog .modal-footer button')`);
 await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await local.waitFor(`!!document.querySelector('.direction-return-result')&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')&&document.querySelector('.direction-return-result').innerText.split('\\n')[0]!==${JSON.stringify(before)}`,{timeout:120000});
 const mobile=await local.evaluate(`({width:innerWidth,page:document.documentElement.scrollWidth,view:document.querySelector('[aria-label="返照星盘视图"] [aria-selected="true"]')?.textContent.trim(),orb:document.querySelector('[aria-label="返照相位容许度"]')?.value,lat:document.querySelector('[aria-label="返照地点纬度"]')?.value,lon:document.querySelector('[aria-label="返照地点经度"]')?.value,zone:document.querySelector('[aria-label="返照地点时区"]')?.value,result:document.querySelector('.direction-return-result')?.innerText.split('\\n')[0],tool:document.querySelector('[aria-label="星运工具（移动）"]')?.getBoundingClientRect().toJSON()})`);
 report.push({stage:'mobile-rebase',...mobile});console.log(JSON.stringify({stage:'mobile-rebase',...mobile}));
 await local.screenshot(`${out}/${kind}-mobile-${width}.png`);
 if(mobile.page>width||mobile.tool.width<44||mobile.tool.height<44||mobile.view!=='对比盘'||mobile.orb!=='3'||mobile.lat!=='35n00'||mobile.lon!=='139e00'||mobile.zone!=='+05:00'||!mobile.result.includes('35.0000°, 139.0000°'))throw Error(`${width}px 重排后返照参数或布局异常`);
}finally{await writeFile(`${out}/${kind}.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local?.close()]);}
