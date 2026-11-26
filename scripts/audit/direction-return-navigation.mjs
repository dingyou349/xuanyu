// Exercise return settings across an actual direction → AI → browser-back trip.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-global';await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
const localUrl=process.env.HOROSA_AUDIT_LOCAL_URL||'http://127.0.0.1:5203/#chart/direction';
const option=(title,value)=>`document.querySelector('[role=dialog][aria-label="星盘设置"] [role=radiogroup][aria-label="${title}"] input[value=${value}]')`;
async function openSettings(){
 await page.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await page.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await page.waitFor(`!!(${option('太阳返照法','hellenistic')})`);
}
try{
 await page.navigate(localUrl);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await page.waitFor(`!!document.querySelector('.direction-return svg')`,{timeout:120000});
 await openSettings();
 for(const [title,value] of [['太阳返照法','hellenistic'],['返照落宫投影','withLatitude']]){
  const selector=option(title,value);
  await page.evaluate(`(${selector}).click();true`);await page.waitFor(`(${selector}).checked`);
 }
 await page.evaluate(`document.querySelector('[role=dialog][aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`);
 await page.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.solarreturn')||'null');return s&&!s.invalidated&&s.meta.variant==='hellenistic'&&s.meta.latitudeMode==='withLatitude'})()`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await page.evaluate(`history.back();true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await page.waitFor(`document.querySelector('select[aria-label="太阳返照流派"]')?.value==='hellenistic'&&document.querySelector('select[aria-label="返照落宫投影"]')?.value==='withLatitude'`,{timeout:120000});
 await openSettings();await pause(400);
 report=await page.evaluate(`({url:location.href,variant:(${option('太阳返照法','hellenistic')}).checked,latitude:(${option('返照落宫投影','withLatitude')}).checked})`);
 await page.screenshot(`${out}/navigation.png`);
 if(!report.variant||!report.latitude)throw Error('往返 AI 后返照设置未保留');
 console.log(JSON.stringify(report));
}finally{await writeFile(`${out}/navigation.json`,JSON.stringify(report,null,2));await page.close();}
