// Compare the point radio layout, container threshold and click targets with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_POINT_OUT||'.artifacts/direction-zr-point-layout-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={viewports:{},failures:[]};
try {
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await ref.waitFor(`${refPanel}?.querySelectorAll('.horosa-zr-base-radio').length===23`,{timeout:120000,label:'reference point radios'});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await local.waitFor(`document.querySelectorAll('.zr-radio').length===23`,{timeout:120000,label:'local point radios'});
 await Promise.all([ref.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('reference font unavailable');return true})`),local.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('local font unavailable');return true})`)]);

 const measure=reference=>`(()=>{
  const panel=${reference?refPanel:"document.querySelector('.zr-panel')"};
  const group=panel.querySelector(${JSON.stringify(reference?'.ant-radio-group':'.zr-point-grid')});
  const rows=[...panel.querySelectorAll(${JSON.stringify(reference?'.horosa-zr-base-radio':'.zr-radio')})].map(e=>{
   const parts=${reference?"e.querySelectorAll(':scope > span:last-child > span')":"[e.querySelector('.zr-glyph'),e.querySelector('.zr-glyph')?.nextElementSibling]"};
   const box=x=>{if(!x)return null;const r=x.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,rects:[...x.getClientRects()].map(q=>({x:q.x,y:q.y,w:q.width,h:q.height}))}};
   const range=document.createRange();range.selectNodeContents(parts[1]);
   const wordText=[...range.getClientRects()].map(q=>({x:q.x,y:q.y,w:q.width,h:q.height}));
   const s=getComputedStyle(e);return {value:e.querySelector('input')?.value,box:box(e),glyph:box(parts[0]),word:box(parts[1]),wordText,style:{display:s.display,whiteSpace:s.whiteSpace,lineHeight:s.lineHeight,padding:s.padding}};
  });
  const r=group.getBoundingClientRect();return {group:{x:r.x,y:r.y,w:r.width,h:r.height,narrow:group.hasAttribute('data-zr-narrow')},rows};
 })()`;

 const compareRows=(key,a,b)=>{
  if(a.rows.length!==23||b.rows.length!==23)report.failures.push({key,reason:'missing point radios',reference:a.rows.length,local:b.rows.length});
  for(let i=0;i<Math.min(a.rows.length,b.rows.length);i++){
   const x=a.rows[i],y=b.rows[i], problems={};
   if(x.value!==y.value)problems.value=[x.value,y.value];
   if(Math.abs(x.box.h-y.box.h)>2)problems.height=[x.box.h,y.box.h];
   if(Math.abs(x.box.y-y.box.y)>2)problems.top=[x.box.y,y.box.y];
   if(x.word?.rects.length!==y.word?.rects.length)problems.wordLines=[x.word?.rects.length,y.word?.rects.length];
   if(a.group.narrow){
    if(x.wordText.length!==y.wordText.length)problems.textLines=[x.wordText.length,y.wordText.length];
    else for(let j=0;j<x.wordText.length;j++)for(const axis of ['x','y'])
     if(Math.abs(x.wordText[j][axis]-y.wordText[j][axis])>3)problems[`text${j}${axis}`]=[x.wordText[j][axis],y.wordText[j][axis]];
   }
   if(Object.keys(problems).length)report.failures.push({key,point:x.value,problems});
  }
 };
 const run=async(key)=>{
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);
  report.viewports[key]={reference:a,local:b};compareRows(key,a,b);
 };
 for(const width of [1024,1080,1100,1120,1132,1200,1440,1600,1920]) {
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(600);await run(String(width));
  if(width===1024)await Promise.all([ref.screenshot(`${out}/reference-1024.png`),local.screenshot(`${out}/local-1024.png`)]);
 }
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);await pause(400);
 for(const width of [130,135,140,145,150,155,157,158,159,160,161]) {
  await ref.evaluate(`${refPanel}.querySelector('.ant-radio-group').style.width='${width}px';true`);
  await local.evaluate(`document.querySelector('.zr-point-grid').style.width='${width}px';true`);
  await pause(800);await run('group-'+width);
  if(report.viewports['group-'+width].reference.group.narrow!==(width<160))report.failures.push({key:'group-'+width,reason:'reference width threshold was not applied'});
 }
 // Click the second line of the Aries label while the group is narrow.
 await ref.evaluate(`${refPanel}.querySelector('.ant-radio-group').style.width='159px';true`);
 await local.evaluate(`document.querySelector('.zr-point-grid').style.width='159px';true`);
 await pause(500);
 for(const [browser,reference] of [[ref,true],[local,false]]){
  const selector=reference?`${refPanel}.querySelector('input[value="Aries"]').closest('label').querySelector(':scope > span:last-child > span:last-child')`:`document.querySelector('.zr-radio input[value="Aries"]').closest('label').querySelector('.zr-glyph').nextElementSibling`;
  const point=await browser.evaluate(`(()=>{const r=document.createRange();r.selectNodeContents(${selector});const boxes=[...r.getClientRects()];if(boxes.length<2)throw Error('Aries label did not wrap');const b=boxes[boxes.length-1];return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
  await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
  const checked=reference?`${refPanel}.querySelector('input[value="Aries"]')?.checked`:`document.querySelector('.zr-radio input[value="Aries"]')?.checked`;
  await browser.waitFor(checked,{timeout:10000,label:'Aries second-line click'});
 }
 report.pointer='Aries second line selected in both pages';
 await writeFile(`${out}/point-layout-report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({cases:Object.keys(report.viewports),failures:report.failures.length,examples:report.failures.slice(0,6)}));
 if(report.failures.length)process.exitCode=1;
} finally {await Promise.all([ref.close(),local.close()]);}
