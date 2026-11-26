// Compare real return controls before and after switching to another technique.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-tabs';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=kind=>`document.querySelector('[id$="-panel-${kind}return"]')`;
const state=kind=>`(()=>{const e=${panel(kind)}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
let report=[];
async function typeYear(page,selector,year){
 await page.evaluate(`(${selector}).focus();true`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 for(const ch of String(year))await page.send('Input.insertText',{text:ch});
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
}
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
try{
 console.log('Opening reference and local pages');
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);
 await local.navigate(process.env.HOROSA_AUDIT_LOCAL_URL||'http://127.0.0.1:5203/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 for(const kind of ['solar','lunar']){
  const label=kind==='solar'?'太阳返照':'月亮返照';
  const year=kind==='solar'?2031:2032;
  console.log(`Opening ${kind}`);
  await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
  await Promise.all([ref.waitFor(`!!${state(kind)}&&!${state(kind)}.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return svg')`,{timeout:120000})]);
  await typeYear(ref,`${panel(kind)}.querySelector('input[placeholder="年"]')`,year);
  await typeYear(local,`document.querySelector('[aria-label="返照纪元年份"]')`,year);
  await Promise.all([ref.waitFor(`${state(kind)}?.params?.datetime?.year===${year}&&!${state(kind)}.updating`,{timeout:120000}),local.waitFor(`document.querySelector('[aria-label="返照纪元年份"]')?.value===${JSON.stringify(String(year))}&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
  console.log(`Editing ${kind} location and orb`);
  await ref.evaluate(`${panel(kind)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')).click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照相位容许度"]');e.value='3';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await typeYear(ref,`${panel(kind)}.querySelectorAll('input[role="spinbutton"]')[1]`,35);
  await typeYear(ref,`${panel(kind)}.querySelectorAll('input[role="spinbutton"]')[2]`,139);
  await typeYear(local,`document.querySelector('[aria-label="返照纬度度数"]')`,35);
  await typeYear(local,`document.querySelector('[aria-label="返照经度度数"]')`,139);
  try{await Promise.all([ref.waitFor(`${state(kind)}?.params?.asporb===3&&${state(kind)}?.params?.dirLat==='35n00'&&${state(kind)}?.params?.dirLon==='139e00'`,{timeout:15000}),local.waitFor(`document.querySelector('[aria-label="返照地点不同于本命地"]')?.checked&&document.querySelector('[aria-label="返照相位容许度"]')?.value==='3'`,{timeout:15000})]);}
  catch(error){console.log(JSON.stringify({stage:'edit',kind,ref:await ref.evaluate(`(${state(kind)}?.params)`),local:await local.evaluate(`({orb:document.querySelector('[aria-label="返照相位容许度"]')?.value,other:document.querySelector('[aria-label="返照地点不同于本命地"]')?.checked,lat:document.querySelector('[aria-label="返照地点纬度"]')?.value,lon:document.querySelector('[aria-label="返照地点经度"]')?.value})`)}));throw error;}
  await ref.evaluate(`${panel(kind)}.querySelector('button[type=submit]').click();true`);
  await local.evaluate(`document.querySelector('[aria-label="提交返照设置"]').click();true`);
  await Promise.all([ref.waitFor(`!${state(kind)}.updating&&${state(kind)}.dirChart?.pos?.lat===35&&${state(kind)}.dirChart?.pos?.lon===139`,{timeout:120000}),local.waitFor(`document.querySelector('.direction-return-result')?.innerText.includes('35.0000°, 139.0000°')`,{timeout:120000})]);
  await ref.evaluate(`([...${panel(kind)}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);
  await local.evaluate(`([...document.querySelectorAll('[aria-label="返照星盘视图"] [role=tab]')].find(e=>e.textContent.trim()==='对比盘')).click();true`);
  const capture=async()=>({reference:await ref.evaluate(`({year:${state(kind)}?.params?.datetime?.year,view:${state(kind)}?.chartTab,orb:${state(kind)}?.params?.asporb,lat:${state(kind)}?.params?.dirLat,lon:${state(kind)}?.params?.dirLon})`),local:await local.evaluate(`({year:Number(document.querySelector('[aria-label="返照纪元年份"]')?.value),view:document.querySelector('[aria-label="返照星盘视图"] [aria-selected="true"]')?.textContent.trim(),orb:Number(document.querySelector('[aria-label="返照相位容许度"]')?.value),lat:document.querySelector('[aria-label="返照地点纬度"]')?.value,lon:document.querySelector('[aria-label="返照地点经度"]')?.value})`)});
  const before=await capture();
  await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星弧')).click();true`);
  await pause(500);
  await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
  await Promise.all([ref.waitFor(`!!${state(kind)}&&!${state(kind)}.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="返照星盘视图"]')`,{timeout:120000})]);
  const after=await capture();
  const item={kind,before,after};report.push(item);console.log(JSON.stringify(item));
 }
 if(report.some(({after})=>after.reference.year!==after.local.year||after.reference.orb!==after.local.orb||after.reference.lat!==after.local.lat||after.reference.lon!==after.local.lon||after.reference.view==='doublechart'&&after.local.view!=='对比盘'))throw Error('切换技法后返照页面状态与参考端不一致');
 for(const [width,kind,label] of [[320,'lunar','月亮返照'],[390,'solar','太阳返照']]){
  await local.resize(width,844);
  const ribbon=name=>`[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`;
  await local.waitFor(`!!(${ribbon(label)})`);await touch(ribbon(label));
  await local.waitFor(`!!document.querySelector('[aria-label="返照星盘视图"]')`,{timeout:120000});
  const natalTab=`[...document.querySelectorAll('[aria-label="返照星盘视图"] [role=tab]')].find(e=>e.textContent.trim()==='原命盘')`;
  await touch(natalTab);await touch(ribbon('行星弧'));await touch(ribbon(label));
  await local.waitFor(`!!document.querySelector('[aria-label="返照星盘视图"]')`,{timeout:120000});
  const mobile=await local.evaluate(`({width:innerWidth,page:document.documentElement.scrollWidth,view:document.querySelector('[aria-label="返照星盘视图"] [aria-selected="true"]')?.textContent.trim(),orb:document.querySelector('[aria-label="返照相位容许度"]')?.value,lat:document.querySelector('[aria-label="返照地点纬度"]')?.value,lon:document.querySelector('[aria-label="返照地点经度"]')?.value})`);
  report.push({kind,stage:'mobile',...mobile});console.log(JSON.stringify({kind,stage:'mobile',...mobile}));
  await local.screenshot(`${out}/mobile-${width}.png`);
  if(mobile.page>width||mobile.view!=='原命盘'||mobile.orb!=='3'||mobile.lat!=='35n00'||mobile.lon!=='139e00')throw Error(`${width}px 切换后返照页面状态或布局异常`);
  const resultDate=`document.querySelector('.direction-return-result')?.innerText.match(/-?\\d{4,5}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}/)?.[0]`;
  await local.waitFor(`!!(${resultDate})&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000});
  const beforeDate=await local.evaluate(resultDate);
  await typeYear(local,`document.querySelector('[aria-label="返照纪元年份"]')`,2031);
  await touch(`document.querySelector('[aria-label="确认返照时间"]')`);
  await local.waitFor(`document.querySelector('[aria-label="返照纪元年份"]')?.value==='2031'&&!!(${resultDate})&&(${resultDate})!==${JSON.stringify(beforeDate)}&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000});
  const controls=await local.evaluate(`(()=>{const labels=['返照纪元','返照纪元年份','返照步长','返照向前一步','返照向后一步','确认返照时间'];return labels.map(label=>{const e=document.querySelector('[aria-label="'+label+'"]'),r=e.getBoundingClientRect();return {label,width:r.width,height:r.height,left:r.left,right:r.right,visible:e.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true})}})})()`);
  const mobileConfirm={kind,stage:'mobile-confirm',width,before:beforeDate,after:await local.evaluate(resultDate),year:await local.evaluate(`document.querySelector('[aria-label="返照纪元年份"]').value`),controls};
  report.push(mobileConfirm);console.log(JSON.stringify(mobileConfirm));
  await local.screenshot(`${out}/mobile-controls-${width}.png`);
  if(controls.some(c=>!c.visible||c.width<44||c.height<44||c.left<0||c.right>width))throw Error(`${width}px 日期操作控件不可用或超出视口`);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
