// Compare zodiacal-release tree rendering and selection with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_INTERACTION_OUT||'.artifacts/direction-zr-tree-visual-v313';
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


 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);await pause(400);
 const get=reference=>`(()=>{const p=${reference?refPanel:"document.querySelector('.zr-panel')"},tree=${reference?"p.querySelector('.horosa-zodiacal-release-tree-scroll')":"p.querySelector('.zr-tree')"},row=${reference?"tree.querySelector('.ant-tree-treenode:not([aria-hidden])')":"tree.querySelector('.zr-row')"},node=row.querySelector(${JSON.stringify(reference?'.ant-tree-node-content-wrapper':'.zr-node')}),toggle=row.querySelector(${JSON.stringify(reference?'.ant-tree-switcher':'.zr-toggle')});const b=(e,pseudo)=>{let s=getComputedStyle(e,pseudo),r=e.getBoundingClientRect();return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},css:Object.fromEntries(['backgroundColor','borderRadius','boxShadow','width','height','color','outline','opacity'].map(k=>[k,s[k]]))}};return {tree:b(tree),scrollbar:b(tree,'::-webkit-scrollbar'),track:b(tree,'::-webkit-scrollbar-track'),thumb:b(tree,'::-webkit-scrollbar-thumb'),node:b(node),toggle:b(toggle),icon:b(toggle.querySelector('svg'))}})()`;
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  const capture=async name=>{const [a,b]=await Promise.all([ref.evaluate(get(true)),local.evaluate(get(false))]);report.viewports[`${theme}-${name}`]={reference:a,local:b}};
  const hover=async part=>{const [a,b]=await Promise.all([ref.evaluate(get(true)),local.evaluate(get(false))]);for(const [session,data] of [[ref,a],[local,b]]){const r=data[part].rect;await session.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:r.x+r.w/2,y:r.y+Math.min(r.h/2,12)})}await pause(400)};
  await capture('base');await hover('node');await capture('hover-node');await hover('toggle');await capture('hover-toggle');
 }
 await writeFile(`${out}/interaction-diagnostic.json`,JSON.stringify(report,null,2));console.log('done');
}finally{await Promise.all([ref.close(),local.close()]);}
