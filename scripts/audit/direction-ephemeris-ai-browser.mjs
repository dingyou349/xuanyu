// Confirm the current eclipse result is the snapshot presented by the real AI page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-ephemeris/eclipse-ai';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
const setDate=(selector,value)=>`(()=>{const e=${selector};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
try{
 await page.navigate('http://127.0.0.1:5202/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"]')`,{timeout:120000});
 await page.evaluate(setDate(`document.querySelector('[aria-label="星历开始日期"]')`,'2026-03-01'));
 await page.evaluate(setDate(`document.querySelector('[aria-label="星历结束日期"]')`,'2026-03-05'));
 await page.waitFor(`document.querySelector('table[aria-label="食相"]')?.innerText.includes('2026-03-03 19:33:41')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await page.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await page.waitFor(`!!document.querySelector('[role=dialog][aria-label="星盘设置"] input[value=syzygy]')`);
 await page.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] input[value=syzygy]').click();true`);
 await page.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`);
 await page.waitFor(`document.querySelector('table[aria-label="食相"]')?.innerText.includes('2026-03-03 19:37:54')&&JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.ephemeris')||'null')?.content.includes('2026-03-03 19:37:54')`,{timeout:120000});
 report.stored=await page.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.ephemeris'))`);
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await page.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-星历'))).click();true`);
 await pause(300);
 report.ai=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-星历'));return {option:e.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent}})()`);
 console.log(JSON.stringify({hasSource:!!report.stored?.meta?.sourceSignature,option:report.ai.option,includesStored:report.ai.preview?.includes(report.stored.content),hasSyzygy:report.ai.preview?.includes('2026-03-03 19:37:54')}));
 await page.screenshot(`${out}/selection.png`);
 if(!report.stored?.meta?.sourceSignature||!report.ai.preview?.includes(report.stored.content)||!report.ai.option.includes('已就绪'))throw Error('AI 未注入当前真实星历');
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close()}
