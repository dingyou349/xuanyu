// Compare the right-hand technique rail with the installed 3.13 workbench.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_RAIL_OUT||'.artifacts/direction-technique-rail-v313';
const web=process.env.HOROSA_RAIL_WEB||'http://127.0.0.1:5224';
const referenceWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'rail-v313',name:'技法栏对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const navigate=async(page,url)=>{const response=await page.send('Page.navigate',{url},120000);if(response.errorText)throw Error(response.errorText);await page.waitFor(`document.readyState!=='loading'&&document.body?.innerText.trim().length>40`,{timeout:120000,label:url})};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const measure=isRef=>`(()=>{const nav=${isRef?`document.querySelector('.horosa-direction-page > .ant-tabs > .ant-tabs-nav')`:`document.querySelector('.desktop-direction-tabs-sidebar')`},scroll=${isRef?`nav.querySelector('.ant-tabs-nav-wrap')`:`nav.querySelector('.tabs-list-vertical')`},els=${isRef?`[...nav.querySelectorAll('.ant-tabs-tab')]`:`[...nav.querySelectorAll('.sidebar-tab-item')]`};const info=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e),t=getComputedStyle(e.querySelector(${isRef?`'.ant-tabs-tab-btn'`:`'.tab-name'`})||e);return{text:e.textContent.trim(),box:{x:b.x,y:b.y,w:b.width,h:b.height},style:{font:s.fontSize,weight:s.fontWeight,color:t.color,background:s.backgroundColor,border:s.borderTopColor,borderWidth:s.borderTopWidth,radius:s.borderRadius,shadow:s.boxShadow},active:${isRef?`e.classList.contains('ant-tabs-tab-active')`:`e.classList.contains('active')`}}};const b=nav.getBoundingClientRect(),sb=scroll.getBoundingClientRect();return{nav:{x:b.x,y:b.y,w:b.width,h:b.height},scroll:{x:sb.x,y:sb.y,w:sb.width,h:sb.height,top:scroll.scrollTop,height:scroll.scrollHeight,client:scroll.clientHeight},tabs:els.map(info)}})()`;
const setScroll=isRef=>`(()=>{const s=document.querySelector(${isRef?`'.horosa-direction-page > .ant-tabs > .ant-tabs-nav .ant-tabs-nav-wrap'`:`'.desktop-direction-tabs-sidebar .tabs-list-vertical'`});s.scrollTop=s.scrollHeight;return s.scrollTop})()`;
const failures=[],report={};await mkdir(out,{recursive:true});
const near=(a,b,limit=2)=>['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=limit);
const compare=(label,a,b)=>{
 if(!near(a.nav,b.nav)||!near(a.scroll,b.scroll)||Math.abs(a.scroll.top-b.scroll.top)>2)failures.push({label,error:'rail geometry',reference:a.nav,local:b.nav,referenceScroll:a.scroll,localScroll:b.scroll});
 if(a.tabs.length!==28||b.tabs.length!==28)failures.push({label,error:'tab count'});
 for(let i=0;i<Math.min(a.tabs.length,b.tabs.length);i++){
  const x=a.tabs[i],y=b.tabs[i];
  if(x.text!==y.text||x.active!==y.active||!near(x.box,y.box))failures.push({label,error:'tab',index:i,reference:x,local:y});
  for(const field of ['font','weight','color','background','border','borderWidth','radius','shadow'])if(x.style[field]!==y.style[field])failures.push({label,error:`tab ${i} ${field}`,reference:x.style[field],local:y.style[field]});
 }
};
try{
 const build=await(await fetch(`${referenceWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await navigate(ref,`${referenceWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="lunationphase"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="lunationphase"] [role=tab]').click();true`);
 await navigate(local,`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='月相推运')).click();true`);await local.waitFor(`!!document.querySelector('[data-testid="lunation-timeline"]')`,{timeout:120000});
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme)throw Error(`Reference could not switch to ${theme}`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
  await Promise.all([ref.evaluate(`document.querySelector('[data-node-key="jaynesprog"] [role=tab]').click();true`),local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='赤纬推运')).click();true`)]);await pause(600);
  for(const [w,h] of [[1024,1000],[1200,1000],[1440,1000],[1920,1000],[1440,768],[1440,600]]){
   await Promise.all([ref.resize(w,h),local.resize(w,h)]);
   for(const position of ['top','bottom']){
    if(position==='top')await Promise.all([ref.evaluate(`document.querySelector('.horosa-direction-page > .ant-tabs > .ant-tabs-nav .ant-tabs-nav-wrap').scrollTop=0;true`),local.evaluate(`document.querySelector('.tabs-list-vertical').scrollTop=0;true`)]);
    else await Promise.all([ref.evaluate(setScroll(true)),local.evaluate(setScroll(false))]);
    await pause(150);const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);const label=`${theme}-${w}x${h}-${position}`;report[label]={reference:a,local:b};compare(label,a,b);
   }
   if(w===1440&&(h===1000||h===600))await Promise.all([ref.screenshot(`${out}/reference-${theme}-${h}.png`),local.screenshot(`${out}/local-${theme}-${h}.png`)]);
   if(w===1440&&h===600)report[`inspect-${theme}`]=await ref.evaluate(`(()=>{const n=document.querySelector('.horosa-direction-page > .ant-tabs > .ant-tabs-nav'),s=n.querySelector('.ant-tabs-nav-wrap'),list=n.querySelector('.ant-tabs-nav-list'),more=n.querySelector('.ant-tabs-nav-operations');return{nav:n.outerHTML.slice(-1600),listStyle:list?.getAttribute('style'),listBox:list?.getBoundingClientRect().toJSON(),scrollStyle:s.getAttribute('style'),more:more?.outerHTML}})()`);
  }
 }
 const click=async(page,selector)=>{const b=await page.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();return r&&{x:r.x+r.width/2,y:r.y+r.height/2}})()`);if(!b||b.x<0||b.y<0)throw Error(`Unavailable click target ${selector}`);await page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x:b.x,y:b.y});await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:b.x,y:b.y})};
 await Promise.all([click(ref,'[data-node-key="extrareturns"] [role=tab]'),click(local,'.sidebar-tab-item:last-child')]);
 await Promise.all([ref.waitFor(`!!document.querySelector('[data-node-key="extrareturns"].ant-tabs-tab-active')`),local.waitFor(`!!document.querySelector('.sidebar-tab-item:last-child.active')`)]);
 report.actualSelection=await Promise.all([ref.evaluate(`document.querySelector('[data-node-key="extrareturns"].ant-tabs-tab-active')?.textContent.trim()`),local.evaluate(`document.querySelector('.sidebar-tab-item.active')?.textContent.trim()`)]);
 if(report.actualSelection.some(x=>x!=='多重回归'))failures.push({error:'actual last-tab click'});
 await click(local,'.direction-rail-more');await local.waitFor(`document.querySelectorAll('.tech-grid-card').length===28`);
 report.moreCount=await local.evaluate(`document.querySelectorAll('.tech-grid-card').length`);
 await local.evaluate(`([...document.querySelectorAll('.tech-grid-card')].find(e=>e.textContent.includes('月相推运'))).click();true`);await local.waitFor(`!!document.querySelector('.lunation-panel')&&!document.querySelector('.tech-grid-card')`);
 await local.resize(390,844);await local.waitFor(`getComputedStyle(document.querySelector('.desktop-direction-tabs-sidebar')).display==='none'`);
 const mobileTool=await local.evaluate(`(()=>{const b=document.querySelector('[aria-label="星运工具（移动）"]'),r=b.getBoundingClientRect();return{w:r.width,h:r.height}})()`);report.mobileTool=mobileTool;
 if(mobileTool.w<44||mobileTool.h<44)failures.push({error:'mobile tool size'});
 await local.resize(1440,1000);await local.waitFor(`!!document.querySelector('.xy-direction-tools-slot [aria-label="星运工具（桌面）"]')`);
 const tool=await local.evaluate(`(()=>{const b=document.querySelector('[aria-label="星运工具（桌面）"]');return{exists:!!b,inside:!!b?.closest('.desktop-direction-tabs-sidebar')}})()`);await click(local,'[aria-label="星运工具（桌面）"]');await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')`);tool.opened=true;report.tool=tool;if(!tool.exists||tool.inside||!tool.opened)failures.push({error:'desktop tool entry'});
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:Object.keys(report),failureCount:failures.length,first:failures.slice(0,3)}));if(failures.length)process.exitCode=1;
