// Smoke the CSS-minified production bundle against the local Rust service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.HOROSA_BUILD_URL||'http://127.0.0.1:5224';
const out='.artifacts/direction-arc-build';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();
const profile={id:'arc-build-smoke',name:'弧法构建验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(base)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});for(const key of ['solararc','planetaryarc','profection'])localStorage.removeItem('horosa.ai.snapshot.module.v1.'+key);}`});
 await page.resize(1440,1000);await page.navigate(`${base}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 const report=[];
 for(const [sidebar,name,key] of [['小限法','小限','profection'],['太阳弧','太阳弧','solararc'],['行星弧','行星弧','planetaryarc']]){
  await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(sidebar)})).click();true`);
  await page.waitFor(`!!document.querySelector('[aria-label^="${name}双盘"] [data-chart="${name}"][data-body="Sun"]')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}')||'null')?.content`,{timeout:120000});
  const desktop=await page.evaluate(`(()=>{const r=document.querySelector('[aria-label^="${name}双盘"]').getBoundingClientRect();return {width:r.width,snapshot:JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${key}')).content.length}})()`);
  await page.resize(390,844);await pause(500);
  const mobile=await page.evaluate(`(()=>{const c=document.querySelector('[aria-label="${name}目标年份"]');return {viewport:innerWidth,document:document.documentElement.scrollWidth,yearVisible:!!c&&c.getBoundingClientRect().width>0}})()`);
  if(mobile.document>mobile.viewport||!mobile.yearVisible||!desktop.snapshot)throw Error(`${name} smoke failed: `+JSON.stringify({desktop,mobile}));
  await page.screenshot(`${out}/${key}-mobile.png`);report.push({name,desktop,mobile});
  await page.resize(1440,1000);
 }
 await writeFile(`${out}/report.json`,JSON.stringify({base,report},null,2));console.log(JSON.stringify(report));
}finally{await page.close()}
