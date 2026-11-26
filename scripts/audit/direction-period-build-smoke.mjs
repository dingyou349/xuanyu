// Smoke the production bundle with real natal data and both period panels.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.HOROSA_BUILD_URL||'http://127.0.0.1:5225';
const out='.artifacts/direction-period-build';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();
const profile={id:'period-build-smoke',name:'时限构建验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const panels=[
 {tab:'Balbillus',key:'balbillus',root:'[data-balbillus-level="1"]',select:'[aria-label="巴尔比卢斯子限铺法"]',value:'once'},
 {tab:'129年系统',key:'yearsystem129',root:'[data-year129-level="1"]',select:'[aria-label="129年系统子限铺法"]',value:'days'},
];
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(base)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1');for(const key of ['balbillus','yearsystem129'])localStorage.removeItem('horosa.ai.snapshot.module.v1.'+key);}`});
 await page.resize(1440,1000);await page.navigate(`${base}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 const report=[];
 for(const p of panels){
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(p.tab)})).click();true`);
  await page.waitFor(`!!document.querySelector(${JSON.stringify(p.root)})&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${p.key}')||'null')?.content`,{timeout:120000});
  const desktop=await page.evaluate(`(()=>{const detail={module:${JSON.stringify(p.key)}};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return {rows:document.querySelectorAll(${JSON.stringify(p.root)}).length,snapshotLength:detail.snapshotText?.length,rawEndsWithNewline:detail.snapshotText?.endsWith('\\n')}})()`);
  if(!desktop.rows||!desktop.snapshotLength||!desktop.rawEndsWithNewline)throw Error('desktop snapshot or rows missing '+JSON.stringify({panel:p.key,desktop}));
  const mobile=[];
  for(const width of [320,390]){
   await page.resize(width,844);await pause(400);
   await page.waitFor(`!!document.querySelector(${JSON.stringify(p.select)})`);
   await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(p.select)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(p.value)});e.dispatchEvent(new Event('change',{bubbles:true}));e.scrollIntoView({block:'center'});return true})()`);await pause(150);
   const state=await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(p.select)}),d=e.parentElement.querySelector('.balbillus-choice-description'),r=d?.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,option:e.options[e.selectedIndex].textContent,description:d?.textContent,descriptionDisplay:d?getComputedStyle(d).display:null,width:d?.clientWidth,scrollWidth:d?.scrollWidth,left:r?.left,right:r?.right}})()`);
   if(state.documentWidth>state.viewport||state.descriptionDisplay==='none'||state.description!==state.option||state.scrollWidth>state.width||state.left<0||state.right>width)throw Error('mobile option not visible '+JSON.stringify({panel:p.key,width,state}));
   await page.screenshot(`${out}/${p.key}-${width}.png`);mobile.push(state);
  }
  report.push({panel:p.key,desktop,mobile});await page.resize(1440,1000);await pause(300);
 }
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='法达星限')).click();true`);
 await page.waitFor(`document.querySelectorAll('.firdaria-periods table').length===9&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.firdaria')||'null')?.content`,{timeout:120000});
 const firdaria=await page.evaluate(`({tables:document.querySelectorAll('.firdaria-periods table').length,rows:document.querySelectorAll('.firdaria-periods tbody tr').length,snapshot:JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.firdaria')).content})`);
 if(firdaria.tables!==9||firdaria.rows!==51||!firdaria.snapshot.includes('经纬度：120e00 30n00'))throw Error('Firdaria production snapshot mismatch '+JSON.stringify(firdaria));
 report.push({panel:'firdaria',tables:firdaria.tables,rows:firdaria.rows,snapshotLength:firdaria.snapshot.length,coordinates:'120e00 30n00'});
 await writeFile(`${out}/report.json`,JSON.stringify({base,report},null,2));console.log(JSON.stringify(report));
}finally{await page.close()}
