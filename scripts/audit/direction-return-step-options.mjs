// Inspect the actual v3.12 return step controls and their state across tabs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-tabs';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=kind=>`document.querySelector('[id$="-panel-${kind}return"]')`;
const step=kind=>`[...${panel(kind)}.querySelectorAll('.ant-select')].find(e=>['年','月'].includes(e.innerText.trim()))`;
const state=kind=>`(()=>{const e=${panel(kind)}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const localDate=`document.querySelector('.direction-return-result')?.innerText.match(/-?\\d{4,5}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}/)?.[0]`;
let report=[];
async function stageYear(page,selector,value){
 await page.evaluate(`(${selector}).focus();true`);
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
 for(const ch of String(value))await page.send('Input.insertText',{text:ch});
}
try{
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
  await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
  await Promise.all([ref.waitFor(`!!(${step(kind)})`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="返照步长"]')`,{timeout:120000})]);
  const selected=await ref.evaluate(`(${step(kind)}).innerText.trim()`);
  const controls={reference:await ref.evaluate(`(()=>{const row=${panel(kind)}.querySelector('input[placeholder="年"]').closest('.ant-row');return {selects:[...row.querySelectorAll('.ant-select-selection-item')].map(e=>e.innerText.trim()),inputs:[...row.querySelectorAll('input[role="spinbutton"]')].length,buttons:[...(${step(kind)}).closest('.ant-row').querySelectorAll('button')].map(e=>e.innerText.replace(/\\s/g,''))}})()`),local:await local.evaluate(`(()=>{const visible=label=>{const e=document.querySelector('[aria-label="'+label+'"]');return !!e&&e.checkVisibility({checkVisibilityCSS:true,contentVisibilityAuto:true})};return {month:visible('返照日期月份'),day:visible('返照日期日'),hour:visible('返照小时'),minute:visible('返照分钟'),second:visible('返照秒'),now:visible('返照此刻'),confirm:visible('确认返照时间')}})()`)};
  report.push({kind,stage:'controls',...controls});console.log(JSON.stringify({kind,stage:'controls',...controls}));
  if(controls.local.month!==(kind==='lunar')||controls.local.day||controls.local.hour||controls.local.minute||controls.local.second||controls.local.now||!controls.local.confirm||!controls.reference.buttons.includes('确定'))throw Error(`${kind} 默认日期控件可见性不符合参考端`);
  await ref.evaluate(`(${step(kind)}).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
  await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
  const options=await ref.evaluate(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].filter(e=>e.offsetWidth).map(e=>e.innerText.trim())`);
  const localOptions=await local.evaluate(`[...document.querySelector('[aria-label="返照步长"]').options].map(e=>e.textContent.trim())`);
  const localSelected=await local.evaluate(`document.querySelector('[aria-label="返照步长"]').selectedOptions[0].textContent.trim()`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='年')).click();true`);
  if(kind==='lunar'){
   await ref.waitFor(`(${step(kind)}).innerText.trim()==='年'`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照步长"]');e.value='1y';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  }
  const changed=await ref.evaluate(`(${step(kind)}).innerText.trim()`);
  await pause(500);
  await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星弧')).click();true`);
  await pause(500);
  await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
  await Promise.all([ref.waitFor(`!!(${step(kind)})`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="返照步长"]')`,{timeout:120000})]);
  const after=await ref.evaluate(`(${step(kind)}).innerText.trim()`);
  const localAfter=await local.evaluate(`document.querySelector('[aria-label="返照步长"]').selectedOptions[0].textContent.trim()`);
  const item={kind,selected,options,localSelected,localOptions,changed,after,localAfter};report.push(item);console.log(JSON.stringify(item));
  if(JSON.stringify(options)!==JSON.stringify(localOptions)||selected!==localSelected||changed!==after||after!==localAfter)throw Error(`${kind} 返照步长选项或往返状态不一致`);
  await Promise.all([ref.waitFor(`!!${state(kind)}?.dirChart?.date&&!${state(kind)}.updating`,{timeout:120000}),local.waitFor(`!!(${localDate})&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
  for(const mode of kind==='solar'?['年']:['年','月']){
   if(mode==='月'){
    await ref.evaluate(`(${step(kind)}).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
    await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='月')`);
    await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='月')).click();true`);
    await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照步长"]');e.value='1mo';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   }
   const before={reference:await ref.evaluate(`${state(kind)}.dirChart.date`),local:await local.evaluate(localDate)};
   if(before.reference!==before.local)throw Error(`${kind} ${mode} 初始返照时间不一致：${JSON.stringify(before)}`);
   let steps=[];
   for(const [direction,index] of [['后',1],['前',0]]){
    await ref.evaluate(`(${step(kind)}).closest('.ant-row').querySelectorAll('button.ant-btn-icon-only')[${index}].click();true`);
    await local.evaluate(`document.querySelector('[aria-label="返照向${direction}一步"]').click();true`);
    if(direction==='后')await Promise.all([ref.waitFor(`!${state(kind)}.updating&&${state(kind)}.dirChart.date!==${JSON.stringify(before.reference)}`,{timeout:120000}),local.waitFor(`!!(${localDate})&&(${localDate})!==${JSON.stringify(before.local)}&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
    else await Promise.all([ref.waitFor(`!${state(kind)}.updating&&${state(kind)}.dirChart.date===${JSON.stringify(before.reference)}`,{timeout:120000}),local.waitFor(`(${localDate})===${JSON.stringify(before.local)}&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
    const current={direction,reference:await ref.evaluate(`${state(kind)}.dirChart.date`),local:await local.evaluate(localDate)};
    steps.push(current);if(current.reference!==current.local)throw Error(`${kind} ${mode} ${direction}步返照时间不一致：${JSON.stringify(current)}`);
   }
   const audit={kind,mode,before,steps};report.push(audit);console.log(JSON.stringify(audit));
  }
  await ref.evaluate(`${panel(kind)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')).click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照相位容许度"]');e.value='3';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const prior=await local.evaluate(localDate);
  await stageYear(ref,`${panel(kind)}.querySelector('input[placeholder="年"]')`,2031);
  await stageYear(local,`document.querySelector('[aria-label="返照纪元年份"]')`,2031);
  await ref.evaluate(`([...(${step(kind)}).closest('.ant-row').querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='确定')).click();true`);
  await local.evaluate(`document.querySelector('[aria-label="确认返照时间"]').click();true`);
  await Promise.all([ref.waitFor(`${state(kind)}?.params?.datetime?.year===2031&&${state(kind)}?.params?.asporb===3&&!${state(kind)}.updating&&${state(kind)}.dirChart.date!==${JSON.stringify(prior)}`,{timeout:120000}),local.waitFor(`!!(${localDate})&&(${localDate})!==${JSON.stringify(prior)}&&!document.querySelector('.direction-return [role=status]')?.textContent.includes('正在求')`,{timeout:120000})]);
  const confirm={kind,stage:'confirm',reference:await ref.evaluate(`${state(kind)}.dirChart.date`),local:await local.evaluate(localDate),year:await local.evaluate(`document.querySelector('[aria-label="返照纪元年份"]').value`),orb:await local.evaluate(`document.querySelector('[aria-label="返照相位容许度"]').value`)};
  report.push(confirm);console.log(JSON.stringify(confirm));
  if(confirm.reference!==confirm.local||confirm.year!=='2031'||confirm.orb!=='3')throw Error(`${kind} 确认后的结果不一致`);
 }
}finally{await writeFile(`${out}/step-options.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
