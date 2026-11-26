// Compare five global wheel-art options on the installed reference and the age page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_AGES_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_AGES_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-ages-wheel-art-v313';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'planetary-ages-wheel-art-v313',name:'行星年龄盘面样式对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const choices=[['classic','经典圆盘'],['hellenistic','希腊盘'],['medieval','中世纪盘'],['northIndian','北印度盘'],['southIndian','南印度盘']];
const read=(reference)=>`(()=>{const root=${reference?`document.querySelector('[id$="-panel-planetaryages"]')`:`document.querySelector('.planetary-ages')`};const board=root.querySelector('${reference?'.horosa-wheelart-board,.horosa-wheelart-south-board':'.wheelart-board'}');const origin=root.getBoundingClientRect();const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x-origin.x,y:r.y-origin.y,w:r.width,h:r.height}};const collect=selector=>[...board.querySelectorAll(selector)].map(e=>({text:e.innerText,title:e.title,box:box(e)}));const style=e=>{if(!e)return null;const s=getComputedStyle(e);return Object.fromEntries(['color','backgroundColor','backgroundImage','borderTopColor','borderRadius','textShadow','fontFamily','fontSize','fontWeight'].map(k=>[k,s[k]]))};return {board:box(board),houses:collect('${reference?'.horosa-india-square-roman':'.wheelart-roman-num,.south-house-roman'}'),signs:collect('${reference?'.horosa-india-diagram-sign,.horosa-india-square-sign':'.wheelart-sign-badge,.south-sign-sym'}'),objects:collect('${reference?'.horosa-india-square-object':'.wheelart-obj-item'}'),center:board.innerText,styles:{board:style(board),angle:style(board.querySelector('${reference?'.horosa-wheelart-angle .horosa-india-square-object-name':'.wheelart-obj-item.is-angle .wheelart-obj-glyph'}')),retro:style(board.querySelector('${reference?'.horosa-india-square-retro':'.wheelart-obj-retro'}')),center:style(board.querySelector('${reference?'.horosa-india-square-center':'.south-center-box'}'))}}})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();const report={},failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryages"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryages"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星年龄')).click();true`);await local.waitFor(`!!document.querySelector('.planetary-ages-chart svg')`,{timeout:120000});
 const openSettings=async()=>{await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"] select[aria-label="盘面美术"]')`);};
 const closeSettings=async()=>{await local.evaluate(`document.querySelector('[aria-label="星盘设置"] [aria-label="关闭抽屉"]').click();true`);await pause(100);};
 const compare=(reference,actual,context)=>{
  for(const k of ['x','y','w','h'])if(Math.abs(reference.board[k]-actual.board[k])>2)failures.push({...context,error:`board ${k}`});
  for(const group of ['houses','signs','objects']){
   if(reference[group].length!==actual[group].length){failures.push({...context,error:`${group} count`});continue;}
   reference[group].forEach((item,i)=>{const other=actual[group][i];if(item.text!==other.text||item.title!==other.title||['x','y','w','h'].some(k=>Math.abs(item.box[k]-other.box[k])>2))failures.push({...context,error:`${group} mismatch`,item,other});});
  }
  for(const [group,keys] of Object.entries({board:['backgroundColor','backgroundImage','borderTopColor','borderRadius'],angle:['color','fontSize','fontWeight'],retro:['color','fontSize'],center:['backgroundColor','backgroundImage','borderTopColor']})){
   const a=reference.styles[group],b=actual.styles[group];if((!a)!==(!b))failures.push({...context,error:`${group} style missing`});else if(a)for(const key of keys)if(a[key]!==b[key])failures.push({...context,error:`${group} ${key}`,reference:a[key],local:b[key]});
  }
 };
 const defaultStars=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','North Node','South Node','Pars Fortuna','Asc','MC'];
 const base=[1,2,16,32,128,8192,256];
 const states=[['default',base,defaultStars,[]],['no-planets',base.filter(x=>x!==1),defaultStars,[]],['no-degrees',base.filter(x=>x!==8192),defaultStars,[]],['selected',base,['Sun','Moon'],['Pars Spirit']],['empty',base,[],[]]];
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(300);}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  await openSettings();
 for(const [art,label] of choices){
  await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{wheelArt:${JSON.stringify(art)}}});true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="星盘设置"] select[aria-label="盘面美术"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(art)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(700);
  if(art==='classic'){
   const [a,b]=await Promise.all([ref.evaluate(`!!document.querySelector('[id$="-panel-planetaryages"] svg')`),local.evaluate(`!!document.querySelector('.planetary-ages-chart svg.pc-astro-svg')`)]);
   report[`${theme}-${art}`]={reference:a,local:b};if(!a||!b)failures.push({theme,art,error:'classic wheel missing'});continue;
  }
  await Promise.all([ref.waitFor(`!!document.querySelector('[id$="-panel-planetaryages"] .horosa-wheelart-board,[id$="-panel-planetaryages"] .horosa-wheelart-south-board')`),local.waitFor(`!!document.querySelector('.planetary-ages-chart [data-art="${art}"] .wheelart-board')`)]);
  for(const [state,flags,stars,lots] of states){
   await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)},planetDisplay:${JSON.stringify(stars)},lotsDisplay:${JSON.stringify(lots)}}});true`);
   await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});localStorage.setItem('horosa.astro.visibleStars',${JSON.stringify(JSON.stringify(stars))});localStorage.setItem('horosa.astro.visibleLots',${JSON.stringify(JSON.stringify(lots))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));true`);await pause(350);
   const [reference,actual]=await Promise.all([ref.evaluate(read(true)),local.evaluate(read(false))]);report[`${theme}-${art}-${state}`]={reference,local:actual};compare(reference,actual,{theme,art,state});
   if(state==='default'){
    await closeSettings();await Promise.all([ref.screenshot(`${out}/reference-${theme}-${art}.png`),local.screenshot(`${out}/local-${theme}-${art}.png`)]);await openSettings();
   }
   console.log(JSON.stringify({theme,art,state,referenceObjects:reference.objects.length,localObjects:actual.objects.length,failures:failures.length}));
  }
 }
 await closeSettings();
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
