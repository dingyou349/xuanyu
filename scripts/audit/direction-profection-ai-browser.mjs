import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-profection-ai';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
try{
 await page.navigate('http://127.0.0.1:5202/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='小限法')).click();true`);
 await page.waitFor(`!!document.querySelector('.direction-profection svg')&&!!localStorage.getItem('horosa.ai.snapshot.module.v1.profection')`,{timeout:120000});
 report.stored=await page.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.profection'))`);
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await page.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('年限法 (Profection)'))).click();true`);
 await pause(300);
 report.ai=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('年限法 (Profection)'));return {option:e.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent,chart:document.querySelector('.ai-chart-badge-row')?.innerText||''}})()`);
 console.log(JSON.stringify({meta:report.stored?.meta,option:report.ai.option,chart:report.ai.chart,includesStored:report.ai.preview?.includes(report.stored.content)}));
 await page.screenshot(`${out}/selection.png`);
 if(!report.ai.preview?.includes(report.stored.content)||!report.ai.option.includes('已就绪'))throw Error('AI 未注入真实小限盘快照');
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
