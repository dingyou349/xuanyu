// Exercise the location dialog in Chromium touch viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5369';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-mobile-v313';
await mkdir(out,{recursive:true});
const profile={id:'location-mobile-v313',name:'地点手机视口',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report=[];
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await page.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000});
 // A retained desktop drag must never move the bottom sheet off a narrow viewport.
 await page.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);await pause(500);
 const original=await page.evaluate(`(()=>{const r=document.querySelector('.return-location-sheet').getBoundingClientRect(),t=document.querySelector('.return-location-header .picker-title').getBoundingClientRect();return {x:r.x,y:r.y,point:{x:t.x+30,y:t.y+t.height/2}}})()`);
 await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...original.point,button:'left',buttons:1,clickCount:1});
 await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:original.point.x+250,y:original.point.y+120,button:'left',buttons:1});
 await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:original.point.x+250,y:original.point.y+120,button:'left',buttons:0,clickCount:1});await pause(150);
 const dragged=await page.evaluate(`(()=>{const r=document.querySelector('.return-location-sheet').getBoundingClientRect();return {x:r.x,y:r.y}})()`);
 if(Math.abs(dragged.x-original.x-250)>1||Math.abs(dragged.y-original.y-120)>1)throw Error('desktop setup drag failed');
 await page.resize(320,800);await pause(300);
 const resized=await page.evaluate(`(()=>{const r=document.querySelector('.return-location-sheet').getBoundingClientRect();return {x:r.x,right:r.right,bottom:r.bottom}})()`);
 if(resized.x<0||resized.right>320||resized.bottom>800)throw Error(`desktop drag escaped mobile viewport: ${JSON.stringify(resized)}`);
 await page.evaluate(`document.querySelector('[aria-label="关闭地点选择"]').click();true`);await page.waitFor(`!document.querySelector('.return-location-sheet')`);
 for(const width of [320,360,390]){
  await page.resize(width,800);await page.waitFor(`!!document.querySelector('[aria-label="返照地点选择"]')`);
  await page.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);
  await page.waitFor(`!!document.querySelector('.return-location-sheet')`);await pause(350);
  const layout=await page.evaluate(`(()=>{const sheet=document.querySelector('.return-location-sheet'),body=document.querySelector('.return-location-content'),footer=document.querySelector('.return-location-footer');const r=e=>{const x=e.getBoundingClientRect();return {x:x.x,y:x.y,width:x.width,height:x.height,right:x.right,bottom:x.bottom}};return {page:{client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth},sheet:r(sheet),footer:r(footer),content:{client:body.clientWidth,scroll:body.scrollWidth},controls:[...document.querySelectorAll('.return-location-header button,.return-location-footer button,.return-location-zone button,.return-location-zone select,.return-city-search input,.return-location-manual input,.return-location-manual button,.return-map-consent button')].map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),...r(e)}))}})()`);
  if(layout.page.scroll>layout.page.client||layout.content.scroll>layout.content.client||layout.sheet.x<0||layout.sheet.right>width||layout.footer.bottom>800||layout.controls.some(c=>c.height<44))throw Error(`${width}: dialog overflow or small control ${JSON.stringify(layout)}`);
  await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="搜索城市地区"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'东京');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await page.waitFor(`(()=>{const options=[...document.querySelectorAll('.return-location-cities [role=option]')];return options.some(e=>e.innerText.includes('东京'))&&!options.some(e=>e.innerText.includes('北京'))})()`,{timeout:30000});
  const point=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('.return-location-cities [role=option]')].find(e=>e.innerText.includes('东京'));e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitFor(`Number(document.querySelector('[aria-label="手输纬度"]').value)>35&&Number(document.querySelector('[aria-label="手输经度"]').value)>139`);
  await page.evaluate(`document.querySelector('[aria-label="地图地址搜索"]').scrollIntoView({block:'nearest'});true`);await page.screenshot(`${out}/${width}.png`);
  const selected=await page.evaluate(`({latitude:document.querySelector('[aria-label="手输纬度"]').value,longitude:document.querySelector('[aria-label="手输经度"]').value,search:!!document.querySelector('[aria-label="地图地址搜索"]')})`);
  report.push({width,layout,selected});
  await page.evaluate(`document.querySelector('[aria-label="关闭地点选择"]').click();true`);await page.waitFor(`!document.querySelector('.return-location-sheet')`);
 }
 await writeFile(`${out}/report.json`,JSON.stringify({desktopToMobile:{original,dragged,resized},viewports:report},null,2));console.log(JSON.stringify(report.map(({width,layout,selected})=>({width,page:layout.page,sheet:layout.sheet,footer:layout.footer,selected}))));
}finally{await page.close();}
