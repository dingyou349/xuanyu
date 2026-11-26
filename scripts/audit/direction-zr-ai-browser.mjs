import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-zr/ai';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
try{
 await page.navigate('http://127.0.0.1:5202/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await page.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role=status]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('.zr-radio input[value="Aries"]').click();true`);
 await page.waitFor(`document.querySelector('[data-zr-level="1"]')?.getAttribute('data-zr-sign')==='Aries'&&!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role=status]')`,{timeout:120000});
 const select=async(label,value)=>{
  const selector=`select[aria-label="${label}"]`;
  await page.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`);
  await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`document.querySelector(${JSON.stringify(selector)})?.value===${JSON.stringify(value)}`);
 };
 report.modes=[];
 for(const [mode,levels] of [['l1_all',0],['l2_in_l1',1],['l3_in_l2',2],['l4_in_l3',3]]){
  await select('黄道星释 AI 输出范围',mode);
  for(let level=1;level<=levels;level++)await select(`黄道星释 AI L${level} 选择`,String(level));
  await page.waitFor(`(()=>{const x=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease'));return x?.meta?.mode===${JSON.stringify(mode)}&&x?.meta?.l1===${levels?1:0}&&x?.meta?.l2===${levels>1?2:0}&&x?.meta?.l3===${levels>2?3:0}})()`);
  const state=await page.evaluate(`(()=>{const x=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease'));return {mode:x.meta.mode,basePoint:x.meta.basePoint,l1:x.meta.l1,l2:x.meta.l2,l3:x.meta.l3,hasL1:x.content.includes('L1-2：'),hasL2:x.content.includes('L2-3：'),hasL3:x.content.includes('L3-4：'),hasL4:x.content.includes('L4-1：')}})()`);
  report.modes.push(state);
  if(state.basePoint!=='Aries'||(levels>0&&!state.hasL1)||(levels>1&&!state.hasL2)||(levels>2&&(!state.hasL3||!state.hasL4)))throw Error(`AI ${mode} 层级选择未进入快照`);
 }
 report.stored=await page.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease'))`);
 report.navigation=await page.evaluate(`[...document.querySelectorAll('button')].filter(e=>e.textContent.includes('AI 解读')).map(e=>({text:e.textContent.trim(),title:e.title,aria:e.getAttribute('aria-label')}))`);
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='AI 解读')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await page.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('黄道释放'))).click();true`);
 await pause(500);
 report.ai=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('黄道释放'));return {option:e.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent,chart:document.querySelector('.ai-chart-badge-row')?.innerText||''}})()`);
 await page.screenshot(`${out}/selection.png`);
 console.log(JSON.stringify({modes:report.modes,stored:{invalidated:report.stored?.invalidated,meta:report.stored?.meta},navigation:report.navigation,ai:{option:report.ai.option,chart:report.ai.chart,containsSnapshot:report.ai.preview?.includes(report.stored.content)}}));
 if(!report.ai.preview?.includes(report.stored.content)||!report.ai.option.includes('已就绪'))throw Error('AI 页面未挂载刚生成的黄道星释快照');
 await page.evaluate(`document.querySelector('[aria-label="玄语首页"]').click();true`);
 await page.waitFor(`location.hash==='#home'`);
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('pre.ai-context-preview-pre')`);
 report.aiFromHome=await page.evaluate(`({chart:document.querySelector('.ai-chart-badge-row')?.innerText||'',preview:document.querySelector('pre.ai-context-preview-pre')?.textContent})`);
 if(report.aiFromHome.chart||!report.aiFromHome.preview.includes('未绑定具体生辰盘面'))throw Error('从首页进入 AI 时错误沿用了星运基准盘');
 await page.evaluate(`history.back();true`);await page.waitFor(`location.hash==='#home'`);
 await page.evaluate(`history.back();true`);await page.waitFor(`location.hash==='#ai'&&!!document.querySelector('.ai-chart-badge-row')`);
 report.aiFromHistory=await page.evaluate(`document.querySelector('.ai-chart-badge-row').innerText`);
 console.log(JSON.stringify({aiFromHome:report.aiFromHome.chart||'无命盘',aiFromHistory:report.aiFromHistory}));
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
