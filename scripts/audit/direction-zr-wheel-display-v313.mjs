// Compare zodiacal-release whole-sign wheel text in both themes under display flags.
// Coordinates are normalized to a 600-unit SVG width to compare differing column sizes.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5318';
const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_ZR_DISPLAY_OUT||'G:/CodexTemp/horosa-progressions-verify/zodiacal-release-wheel-display-v313';
const width=Number(process.env.HOROSA_ZR_DISPLAY_WIDTH||1440);
const positionTolerance=Number(process.env.HOROSA_ZR_POSITION_TOLERANCE||2);
if(!Number.isFinite(positionTolerance)||positionTolerance<=0)throw Error('Invalid position tolerance');
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'zodiacal-release-wheel-display-v313',name:'黄道星释盘面选项对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const base=[1,2,16,32,128,8192,256];
const states=[['default',base],['no-aspects',base.filter(x=>x!==2)],['no-planets',base.filter(x=>x!==1)],['no-cusp',base.filter(x=>x!==32)],['no-angles',base.filter(x=>x!==128)],['no-degrees',base.filter(x=>x!==8192)],['glyph-only',[...base,33554432]],['radial-text',base.filter(x=>x!==256)],['planet-colors',base.filter(x=>x!==16)],['bounds',[...base,1024]],['ticks',[...base,2048,4096]],['su27',[...base,4]],['su28',[...base,32768]],['angular-triad',[...base,4194304]],['center-hours',[...base,8388608]],['center-ramc',[...base,16777216]],['sign-rulers',[...base,512]],['triplicity',[...base,8]]] ;
const read=ref=>`(()=>{const root=${ref?`document.querySelector('[id$="-panel-zodialrelease"]')`:`document.querySelector('.zr-chart')`},svg=root.querySelector('svg'),origin=svg.getBoundingClientRect(),scale=600/origin.width;
 return [...svg.querySelectorAll('text')].filter(e=>e.textContent.trim()).map(e=>{const s=getComputedStyle(e),m=e.getScreenCTM(),p=new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(m);return{text:e.textContent.trim(),x:(p.x-origin.x-origin.width/2)*scale,y:(p.y-origin.y-origin.height/2)*scale,size:parseFloat(s.fontSize)*Math.hypot(m.a,m.b)*scale,weight:s.fontWeight,angle:Math.atan2(m.b,m.a)*180/Math.PI,fill:s.fill,stroke:s.stroke,html:e.outerHTML.slice(0,500)}})})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={},failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await Promise.all([ref.waitFor(`!!document.querySelector('[id$="-panel-zodialrelease"] svg')`),local.waitFor(`!!document.querySelector('.zr-chart svg')`)]);
 const referenceInstance=`(()=>{const e=document.querySelector('[id$=\"-panel-zodialrelease\"] .ant-tree-treenode');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&typeof s.wholeSignChartSig==='function')return s}return null})()`;
 const localWhole=`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)for(let h=f.memoizedState;h;h=h.next){const v=h.memoizedState;if(v?.key&&v?.chart&&String(v.chart?.result?.params?.hsys??v.chart?.params?.hsys)==='0')return v.chart}return null})()`;
 await Promise.all([ref.waitFor(`(()=>{const s=${referenceInstance};return !!s?.state?.wsChartObj&&s.state.wsChartObjSig===s.wholeSignChartSig(s.props.value)})()`,{timeout:120000}),local.waitFor(`!!(${localWhole})`,{timeout:120000})]);

 await pause(1500);
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']].filter(([n])=>!process.env.ZR_DISPLAY_THEMES||process.env.ZR_DISPLAY_THEMES.split(',').includes(n))){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  for(const [name,flags] of states.filter(([n])=>!process.env.ZR_DISPLAY_STATES||process.env.ZR_DISPLAY_STATES.split(',').includes(n))){
   await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
   await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(700);
   const [a,b]=await Promise.all([ref.evaluate(read(true)),local.evaluate(read(false))]);
   // Center from the twelve zodiac glyphs so CSS viewport padding does not
   // masquerade as a difference in the wheel's internal positions.
   const zodiac='abcdefghijkl'.split('');
   const anchor=items=>zodiac.map(t=>items.find(v=>v.text===t));
   const ra=anchor(a),la=anchor(b);if(ra.some(x=>!x)||la.some(x=>!x))throw Error('Zodiac anchors missing');
   const offset={x:la.reduce((n,v,i)=>n+v.x-ra[i].x,0)/12,y:la.reduce((n,v,i)=>n+v.y-ra[i].y,0)/12};
   const centered=b.map(v=>({...v,x:v.x-offset.x,y:v.y-offset.y}));
   const remaining=[...centered],missing=[],different=[];
   for(const item of a){const candidates=remaining.map((v,i)=>({v,i,d:Math.hypot(v.x-item.x,v.y-item.y)})).filter(x=>x.v.text===item.text).sort((x,y)=>x.d-y.d);const match=candidates[0];if(!match){missing.push(item);continue;}remaining.splice(match.i,1);const other=match.v,angle=Math.abs(((item.angle-other.angle+540)%360)-180);if(match.d>positionTolerance||Math.abs(item.size-other.size)>1||angle>1||item.fill!==other.fill||item.stroke!==other.stroke||item.weight!==other.weight)different.push({reference:item,local:other,distance:match.d,angle});}
   const result={reference:a,local:b,offset,positionTolerance,missing,different,extra:remaining};report[`${theme}-${name}`]=result;
   if(missing.length||different.length||remaining.length)failures.push({theme,name,missing:missing.length,different:different.length,extra:remaining.length});
   console.log(JSON.stringify({theme,name,reference:a.length,local:b.length,missing:missing.length,different:different.length,extra:remaining.length}));
  }
 }
}catch(e){failures.push(String(e));throw e;}
finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
