// Capture equivalent desktop panels and exercise mobile location submission.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-givenyear/layout';await mkdir(out,{recursive:true});
const origin=process.env.HOROSA_GIVENYEAR_WEB||'http://127.0.0.1:5206';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-givenyear"]')`;
const state=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const set=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const ref=await new BrowserSession().open();let local;const report={desktop:{},mobile:[]};
async function touch(selector){
 const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,siderealAyanamsa:'lahiri'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 local=await new BrowserSession().open();await local.navigate(`${origin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await Promise.all([ref.waitFor(`!!${state}?.dirChart&&!${state}.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.givenyear-moment')`,{timeout:120000})]);await pause(400);
 report.desktop.reference=await ref.evaluate(`({size:[innerWidth,innerHeight],date:${state}.dirChart.date,layout:${panel}.getBoundingClientRect().toJSON(),wheel:[...${panel}.querySelectorAll('svg')].sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0]?.getBoundingClientRect().toJSON()})`);
 report.desktop.local=await local.evaluate(`({size:[innerWidth,innerHeight],moment:document.querySelector('.givenyear-moment')?.innerText,layout:document.querySelector('.direction-givenyear').getBoundingClientRect().toJSON(),wheel:document.querySelector('.direction-givenyear svg')?.getBoundingClientRect().toJSON()})`);
 await Promise.all([ref.screenshot(`${out}/desktop-reference.png`),local.screenshot(`${out}/desktop-local.png`)]);
 for(const width of [320,390]){
  await local.resize(width,844);await pause(300);
  const details=await local.evaluate(`(()=>{const selectors=['[aria-label="提交流年设置"]','[aria-label="流年地点选择"]','[aria-label="流年星盘视图"] [role=tab]'];return {width:innerWidth,page:document.documentElement.scrollWidth,controls:selectors.flatMap(s=>[...document.querySelectorAll(s)].map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})))} })()`);
  report.mobile.push(details);console.log(JSON.stringify(details));
  await local.evaluate(`document.querySelector('[aria-label="提交流年设置"]').scrollIntoView({block:'center'});true`);await local.screenshot(`${out}/mobile-${width}.png`);
  if(details.page>width||details.controls.some(c=>c.width<44||c.height<44))throw Error(`${width}px: 提交、地点或视图控件尺寸不足`);
  const latitude=width===320?'35':'36';
  await local.evaluate(`(${set})(document.querySelector('[aria-label="流年纬度度数"]'),${JSON.stringify(latitude)});true`);
  await touch(`document.querySelector('[aria-label="提交流年设置"]')`);
  await local.waitFor(`document.querySelector('.givenyear-moment')?.innerText.includes(${JSON.stringify(`${latitude}.0000°`)})&&!document.querySelector('.direction-givenyear [role=status]')?.textContent.includes('正在计算')`,{timeout:120000});
 }
 await local.resize(1440,1000);await pause(300);
 await local.evaluate(`document.querySelector('[aria-label="打开主导航"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="侧栏导航"]')`);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="主导航"] button')].find(e=>e.textContent.trim()==='AI')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 report.navigation={opened:true,aiPage:true};console.log(JSON.stringify(report.navigation));
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local?.close()]);}
