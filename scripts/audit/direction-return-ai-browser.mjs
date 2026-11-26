import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const type=process.argv[2]||'solar';
if(!['solar','lunar'].includes(type))throw Error('expected solar or lunar');
const key=`${type}return`, label=type==='solar'?'太阳返照':'月亮返照';
const aiLabel=type==='solar'?'太阳回归日返照 (Solar Return)':'星运-月亮返照';
const out=`.artifacts/direction-return-ai/${type}`;await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
try{
 await page.navigate('http://127.0.0.1:5202/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);
 await page.waitFor(`!!document.querySelector('.direction-return svg')&&!!localStorage.getItem('horosa.ai.snapshot.module.v1.${key}')`,{timeout:120000});
 report.states=[];
 const capture=async()=>{
  const state=await page.evaluate(`(()=>{const stored=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}'));const heading=[...document.querySelectorAll('.direction-return h4')].find(e=>e.textContent.includes('返照星与本命星黄经交角'))?.textContent||'';return {meta:stored.meta,invalidated:!!stored.invalidated,shownAspects:Number(heading.match(/·\\s*(\\d+)\\s*条/)?.[1]),snapshotAspects:(stored.content.match(/行运[^\\n]*误差/g)||[]).length,hasOrb:stored.content.includes('相位容许度：')};})()`);
  if(state.invalidated||!state.meta.sourceSignature||!state.hasOrb||state.shownAspects!==state.snapshotAspects)throw Error(`返照页面与快照不一致: ${JSON.stringify(state)}`);
  report.states.push(state);
 };
 await capture();
 if(type==='solar')for(const [variant,latitude] of [['precise','withLatitude'],['hellenistic','ecliptic'],['hellenistic','withLatitude']]){
  await page.evaluate(`(()=>{for(const [label,value] of [['太阳返照流派',${JSON.stringify(variant)}],['返照落宫投影',${JSON.stringify(latitude)}]]){const e=document.querySelector('[aria-label="'+label+'"]');if(e.value!==value){e.value=value;e.dispatchEvent(new Event('change',{bubbles:true}));}}return true})()`);
  await page.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}')||'null');return !!s&&!s.invalidated&&s.meta.variant===${JSON.stringify(variant)}&&s.meta.latitudeMode===${JSON.stringify(latitude)}})()`,{timeout:120000});
  await capture();
 }
 report.stored=await page.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}'))`);
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await page.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes(${JSON.stringify(aiLabel)}))).click();true`);
 await pause(300);
 report.ai=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes(${JSON.stringify(aiLabel)}));return {option:e.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent,chart:document.querySelector('.ai-chart-badge-row')?.innerText||''}})()`);
 console.log(JSON.stringify({type,states:report.states.map(({meta,shownAspects,snapshotAspects})=>({variant:meta.variant,latitudeMode:meta.latitudeMode,shownAspects,snapshotAspects})),option:report.ai.option,includesStored:report.ai.preview?.includes(report.stored.content)}));
 await page.screenshot(`${out}/selection.png`);
 if(!report.ai.preview?.includes(report.stored.content)||!report.ai.option.includes('已就绪'))throw Error('AI 未注入当前真实返照盘快照');
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
