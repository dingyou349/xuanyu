// Compare the zodiacal-release AI selectors with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_SELECT_OUT||'.artifacts/direction-zr-select-visual-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={viewports:{},mobile:{},failures:[]};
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
 try {
  await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"]')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:'local complete release data'});
 } catch(error) {
  const state=await local.evaluate(`({status:document.querySelector('.zr-periods [role="status"]')?.textContent,alert:document.querySelector('.zr-periods [role="alert"]')?.textContent,rows:document.querySelectorAll('.zr-tree [data-zr-level="1"]').length})`);
  throw Error(`${error.message}: ${JSON.stringify(state)}`);
 }
 await Promise.all([ref.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('reference font unavailable');return true})`),local.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('local font unavailable');return true})`)]);



 const capture=reference=>`(()=>{
  const panel=${reference?refPanel:"document.querySelector('.zr-panel')"};
  const selectors=[...panel.querySelectorAll(${JSON.stringify(reference?'.ant-select-selector':'.zr-settings select')})];
  const node=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {text:${reference?"e.querySelector('.ant-select-selection-item')?.textContent.trim()":"e.selectedOptions[0]?.textContent.trim()"},box:{x:r.x,y:r.y,w:r.width,h:r.height},fontSize:s.fontSize,fontWeight:s.fontWeight,fontFamily:s.fontFamily,lineHeight:s.lineHeight,color:s.color,background:s.backgroundColor,borderColor:s.borderColor,borderWidth:s.borderWidth,borderRadius:s.borderRadius}};
  return {selectors:selectors.map(node),visibleDuplicates:${reference?'0':"[...panel.querySelectorAll('.zr-selected-label')].filter(e=>getComputedStyle(e).display!=='none').length"}};
 })()`;
 const modes=['l1_all','l2_in_l1','l3_in_l2','l4_in_l3'];
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const width of [1024,1100,1200,1440,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(400);
   for(let n=0;n<4;n++){
    await ref.evaluate(`${refPanel}.querySelectorAll('.ant-select-selector')[0].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
    await ref.evaluate(`document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')[${n}].click();true`);
    await local.evaluate(`(()=>{const e=document.querySelector('.zr-settings select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(modes[n])});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    await local.waitFor(`document.querySelectorAll('.zr-settings select').length===${n+1} && [...document.querySelectorAll('.zr-settings select')].every(e=>e.options.length>0)`,{timeout:120000,label:'local AI selector data'});
    await pause(250);
    const [a,b]=await Promise.all([ref.evaluate(capture(true)),local.evaluate(capture(false))]);const bad=[];
    if(a.selectors.length!==n+1||b.selectors.length!==a.selectors.length)bad.push('control count');
    if(b.visibleDuplicates)bad.push('duplicate selected text');
    for(let i=0;i<Math.min(a.selectors.length,b.selectors.length);i++){
     const x=a.selectors[i],y=b.selectors[i];if(x.text!==y.text)bad.push(`${i}:selected text`);
     for(const k of ['x','y','w','h'])if(Math.abs(x.box[k]-y.box[k])>(k==='y'?3:2))bad.push(`${i}:${k}`);
     for(const k of ['fontSize','fontWeight','fontFamily','color','background','borderColor','borderWidth','borderRadius'])if(x[k]!==y[k])bad.push(`${i}:${k}`);
    }
    const key=`${theme}-${width}-${modes[n]}`;report.viewports[key]={reference:a,local:b,bad};if(bad.length)report.failures.push({key,bad});
    if(width===1440&&n===3)await Promise.all([ref.screenshot(`${out}/${theme}-reference.png`),local.screenshot(`${out}/${theme}-local.png`)]);
   }
  }
 }
 // On narrow screens the native selector can truncate its chosen value. The
 // companion label must stay visible, wrap and track each dependent selection.
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const width of [320,390,700]){
   await local.resize(width,844);await pause(250);
   for(const [level,value] of [[1,'1'],[2,'2'],[3,'3']]){
    const sel=`[aria-label="黄道星释 AI L${level} 选择"]`;
    await local.waitFor(`document.querySelector(${JSON.stringify(sel)})?.options.length>${value}`,{timeout:120000,label:`mobile L${level} options`});
    await local.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   }
   await local.waitFor(`(()=>{const x=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.zodialrelease')||'null');return x?.meta?.mode==='l4_in_l3'&&x.meta.l1===1&&x.meta.l2===2&&x.meta.l3===3&&x.content?.includes('L3-4：')})()`,{timeout:120000,label:'mobile AI snapshot'});
   const m=await local.evaluate(`(()=>{const p=document.querySelector('.zr-settings'),labels=[...p.querySelectorAll(':scope > label')];return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,fields:labels.map(e=>{const s=e.querySelector('select'),t=e.querySelector('.zr-selected-label'),r=t.getBoundingClientRect(),cs=getComputedStyle(t),sr=s.getBoundingClientRect();return {value:s.value,selected:s.selectedOptions[0]?.textContent.trim(),text:t.textContent.trim(),display:cs.display,client:t.clientWidth,scroll:t.scrollWidth,left:r.left,right:r.right,selectHeight:sr.height}})}})()`);
   const bad=[];
   if(m.pageWidth>width)bad.push('page overflow');
   if(m.fields.length!==4)bad.push('control count');
   for(const [i,f] of m.fields.entries()){
    if(f.display==='none'||f.text!==f.selected)bad.push(`${i}:selected text`);
    if(f.scroll>f.client+1||f.left<0||f.right>width+1)bad.push(`${i}:clipped text`);
    if(f.selectHeight<44)bad.push(`${i}:touch target`);
   }
   const key=`${theme}-${width}`;report.mobile[key]={...m,bad};if(bad.length)report.failures.push({key,bad});
   if(width===320){await local.evaluate(`document.querySelector('.zr-settings').scrollIntoView({block:'start'});true`);await local.screenshot(`${out}/${theme}-mobile.png`)}
  }
 }
 await writeFile(`${out}/select-report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({desktopCases:Object.keys(report.viewports).length,mobileCases:Object.keys(report.mobile).length,failures:report.failures.length,examples:report.failures.slice(0,4)}));if(report.failures.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
