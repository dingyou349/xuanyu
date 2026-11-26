// Real-browser check of primary-table/event snapshot handoff on the local service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5174';
const out='.artifacts/direction-primary-ai-source';
await mkdir(out,{recursive:true});
const page=await new BrowserSession().open({width:1440,height:900});
const profile={id:'primary-ai-source-audit',name:'主限来源验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={};
const tableKey='horosa.ai.snapshot.module.v1.primarydirect';
const chartKey='horosa.ai.snapshot.module.v1.primarydirchart';
const read=key=>`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')`;
const tab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
async function selectEvent(){
 await page.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&!!document.querySelector('.horosa-pd-pixel-table tbody tr button')`,{timeout:120000});
 await page.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="主限事件弧参数"]')&&!!${read(chartKey)}?.meta?.sourceSignature&&!${read(chartKey)}?.invalidated`,{timeout:120000});
}
async function openAi(){
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-主限法盘'));if(!e)throw Error('主限法盘 AI 项缺失');e.click();return true})()`);
 await pause(300);
 return page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-主限法盘'));return {option:e?.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent||''}})()`);
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await page.navigate(origin+'/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(tab('主限法'));
 await selectEvent();
 const event=await page.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 const first=await page.evaluate(read(chartKey));
 const table=await page.evaluate(read(tableKey));
 if(!table?.meta?.sourceSignature||!first?.meta?.sourceSignature||first.meta.eventDate!==event.date||!first.content.includes('[本命盘配置]'))throw Error('真实事件快照缺少来源或法盘内容');
 let ai=await openAi();
 report.ready={eventDate:event.date,tableRows:table.meta.rows,option:ai.option,containsEventChart:ai.preview.includes(first.content)};
 if(!ai.option?.includes('已就绪')||!report.ready.containsEventChart)throw Error('AI 未挂载真实事件法盘');

 await page.evaluate('history.back();true');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(tab('主限法'));
 await selectEvent();
 const prior=await page.evaluate(read(chartKey));
 await page.evaluate(`document.querySelector('.pd-extension-trigger').click();true`);
 await page.waitFor(`!!document.querySelector('[role="dialog"][aria-label="主限应星与迫星扩展"]')`);
 await page.evaluate(`(()=>{const e=[...document.querySelectorAll('.pd-modal-dialog label')].find(e=>e.textContent.trim()==='下降 DSC')?.querySelector('input');if(!e)throw Error('DSC 控件缺失');e.click();return true})()`);
 await page.waitFor(`${read(chartKey)}?.invalidated===true&&${read(tableKey)}?.invalidated===true`);
 const invalidated=await page.evaluate(`({chart:${read(chartKey)},table:${read(tableKey)},event:sessionStorage.getItem('horosa.primary.original.event.v1')})`);
 if(invalidated.chart.content!==prior.content||invalidated.event!==null)throw Error('清除事件未保留历史或未清除事件选择');
 ai=await openAi();
 report.cleared={eventDate:prior.meta.eventDate,chartInvalidated:invalidated.chart.invalidated,tableInvalidated:invalidated.table.invalidated,option:ai.option,containsOldChart:ai.preview.includes(prior.content)};
 if(report.cleared.containsOldChart||!ai.option?.includes('未成盘'))throw Error('AI 仍可读取已清除的事件法盘');
 await page.screenshot(`${out}/cleared-ai.png`);
 console.log(JSON.stringify(report));
}catch(error){
 report.failure={message:String(error),body:await page.evaluate(`document.body?.innerText?.slice(0,3500)`).catch(()=>null)};
 console.error(JSON.stringify(report.failure));
 throw error;
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 await page.close();
}
