// Compare desktop column content and the actual wheel center with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_GEOMETRY_OUT||'.artifacts/direction-zr-geometry-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
const refInstance=`(()=>{const e=${refPanel}?.querySelector('.ant-tree-treenode'),k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&typeof s.wholeSignChartSig==='function')return s}return null})()`;
const localWhole=`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)for(let h=f.memoizedState;h;h=h.next){const v=h.memoizedState;if(v?.key&&v?.chart&&String(v.chart?.result?.params?.hsys??v.chart?.params?.hsys)==='0')return v.chart}return null})()`;
const geometry=ref=>`(()=>{const panel=${ref?refPanel:`document.querySelector('.zr-panel')`},svg=panel.querySelector('svg');
 const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}};
 const texts=[...svg.querySelectorAll('text')],anchors='abcdefghijkl'.split('').map(t=>texts.find(e=>e.textContent.trim()===t));
 if(anchors.some(e=>!e))throw Error('Missing zodiac glyphs');
 const points=anchors.map(e=>new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(e.getScreenCTM()));
 return {wheel:box(svg),center:{x:points.reduce((s,p)=>s+p.x,0)/12,y:points.reduce((s,p)=>s+p.y,0)/12},
 tree:box(panel.querySelector(${JSON.stringify(ref?'.horosa-zodiacal-release-tree-scroll':'.zr-tree')}))}})()`;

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
 await ref.waitFor(`(()=>{const s=${refInstance};return !!s?.state?.wsChartObj&&s.state.wsChartObjSig===s.wholeSignChartSig(s.props.value)})()`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 try {await local.waitFor(`!!(${localWhole})`,{timeout:60000,label:'local whole-sign chart'});}
 catch(error){
  const debug=await local.evaluate(`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber')),charts=[];for(let f=e?.[k];f;f=f.return)for(let h=f.memoizedState;h;h=h.next){const v=h.memoizedState;if(v?.key&&v?.chart)charts.push({key:v.key,hsys:v.chart?.result?.params?.hsys??v.chart?.params?.hsys})}return {text:e?.innerText?.slice(0,1000),charts}})()`);
  await writeFile(`${out}/local-debug.json`,JSON.stringify(debug,null,2));throw error;
 }
 for(const width of [1024,1200,1440,1600,1920]) {
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
  const [a,b]=await Promise.all([ref.evaluate(geometry(true)),local.evaluate(geometry(false))]);
  const differences={wheelLeft:b.wheel.left-a.wheel.left,wheelWidth:b.wheel.width-a.wheel.width,
   centerX:b.center.x-a.center.x,centerY:b.center.y-a.center.y,
   treeLeft:b.tree.left-a.tree.left,treeWidth:b.tree.width-a.tree.width};
  const failed=Object.entries(differences).filter(([,delta])=>Math.abs(delta)>1.5);
  report.viewports[width]={reference:a,local:b,differences};
  if(failed.length)report.failures.push({width,failed:Object.fromEntries(failed)});
 }
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({failures:report.failures}));
 if(report.failures.length)process.exitCode=1;
} finally {await Promise.all([ref.close(),local.close()]);}
