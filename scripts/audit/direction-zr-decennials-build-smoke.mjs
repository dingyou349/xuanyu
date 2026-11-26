// Verify the production bundle with the real local natal and timing services.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.HOROSA_BUILD_URL||'http://127.0.0.1:5227',out='.artifacts/direction-zr-decennials-build';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();
const profile={id:'zr-decennials-build',name:'星运构建验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
async function tab(label){await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`);}
async function select(selector,value){
 await page.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`);
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await page.waitFor(`document.querySelector(${JSON.stringify(selector)}).value===${JSON.stringify(value)}`);await pause(200);
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(base)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1');for(const key of ['zodialrelease','decennials'])localStorage.removeItem('horosa.ai.snapshot.module.v1.'+key)}`});
 await page.resize(1440,1000);await page.navigate(`${base}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await tab('黄道星释');
 await page.waitFor(`document.querySelectorAll('.zr-radio input').length===23&&!!document.querySelector('[data-zr-level="1"]')&&!document.querySelector('.zr-periods [role="status"]')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease')||'null')?.content`,{timeout:120000});
 const zr={points:23,levels:[],desktop:[],mobile:[]};
 for(const width of [1024,1440]){
  await page.resize(width,1000);await pause(250);
  const m=await page.evaluate(`(()=>{const p=document.querySelector('.zr-panel'),box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}},radios=[...p.querySelectorAll('.zr-radio')];return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,columns:['.zr-wheel','.zr-periods','.zr-settings'].map(s=>box(p.querySelector(s))),chart:box(p.querySelector('.zr-chart')),svg:box(p.querySelector('.zr-chart svg')),pointGroupWidth:p.querySelector('.zr-point-grid').getBoundingClientRect().width,radioStep:radios[1].getBoundingClientRect().top-radios[0].getBoundingClientRect().top}})()`);
  const chartCenter=m.chart.top+m.chart.height/2,svgCenter=m.svg.top+m.svg.height/2;
  // The reference wraps the point labels below a 160px group width.
  const expectedRadioStep=m.pointGroupWidth<160?53:28;
  // The reference stage deliberately offsets its wheel upward by 10px.
  if(m.pageWidth>width||m.columns.some(c=>Math.abs(c.top-m.columns[0].top)>3)||Math.abs(chartCenter-svgCenter-10)>3||Math.abs(m.radioStep-expectedRadioStep)>1)throw Error('ZR desktop layout mismatch '+JSON.stringify(m));
  await page.screenshot(`${out}/zr-desktop-${width}.png`);zr.desktop.push(m);
 }
 for(let level=1;level<=3;level++){
  await page.evaluate(`document.querySelector('[data-zr-level="${level}"] > .zr-row .zr-toggle').click();true`);
  await page.waitFor(`!!document.querySelector('[data-zr-level="${level+1}"]')`);
 }
 zr.levels=await page.evaluate(`[1,2,3,4].map(n=>document.querySelectorAll('[data-zr-level="'+n+'"]').length)`);
 await select('[aria-label="黄道星释 AI 输出范围"]','l4_in_l3');
 for(const [level,value] of [[1,'1'],[2,'2'],[3,'3']])await select(`[aria-label="黄道星释 AI L${level} 选择"]`,value);
 await page.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease')||'null')?.content?.includes('L3-4：')`);
 zr.snapshot=await page.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease')).content`);
 if(!zr.snapshot.includes('经纬度：120e00 30n00')||!zr.snapshot.includes('L1-2：')||!zr.snapshot.includes('L2-3：')||!zr.snapshot.includes('L3-4：')||zr.levels.some(n=>!n))throw Error('ZR production data or snapshot mismatch');
 for(const width of [320,390]){
  await page.resize(width,844);await pause(250);
  const m=await page.evaluate(`(()=>{const labels=[...document.querySelectorAll('.zr-settings .zr-selected-label')].map(e=>{const r=e.getBoundingClientRect();return {width:e.clientWidth,scrollWidth:e.scrollWidth,left:r.left,right:r.right}});return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,labels}})()`);
  if(m.pageWidth>width||m.labels.length!==4||m.labels.some(x=>x.scrollWidth>x.width+1||x.left<0||x.right>width+1))throw Error('ZR mobile content clipped '+JSON.stringify(m));
  await page.evaluate(`document.querySelector('.zr-settings').scrollIntoView({block:'start'});true`);await page.screenshot(`${out}/zr-${width}.png`);zr.mobile.push(m);
 }
 delete zr.snapshot;await page.resize(1440,1000);await tab('十年大运');
 await page.waitFor(`!!document.querySelector('[data-decennial-level="1"]')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.decennials')||'null')?.content`,{timeout:120000});
 const decennials={desktop:await page.evaluate(`({roots:document.querySelectorAll('[data-decennial-level="1"]').length,children:document.querySelectorAll('[data-decennial-level="2"]').length,snapshot:JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.decennials')).content})`),mobile:[]};
 if(!decennials.desktop.roots||!decennials.desktop.children||!decennials.desktop.snapshot.includes('经纬度：120e00 30n00'))throw Error('Decennials production data or snapshot mismatch');
 delete decennials.desktop.snapshot;
 for(const width of [320,390]){
  await page.resize(width,844);await pause(250);await select('[aria-label="十年大运历法长度"]','calendar_365_25');
  const m=await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="十年大运历法长度"]'),d=e.parentElement.nextElementSibling,r=d.getBoundingClientRect();return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,option:e.selectedOptions[0].textContent,description:d.textContent,client:d.clientWidth,scroll:d.scrollWidth,left:r.left,right:r.right}})()`);
  if(m.pageWidth>width||!m.description.endsWith(m.option)||m.scroll>m.client+1||m.left<0||m.right>width+1)throw Error('Decennials mobile choice clipped '+JSON.stringify(m));
  await page.evaluate(`document.querySelector('[aria-label="十年大运历法长度"]').scrollIntoView({block:'center'});true`);await page.screenshot(`${out}/decennials-${width}.png`);decennials.mobile.push(m);
 }
 await writeFile(`${out}/report.json`,JSON.stringify({base,zr,decennials},null,2));console.log(JSON.stringify({zr,decennials}));
}finally{await page.close();}
