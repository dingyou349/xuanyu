// Compare the visible stroked SVG geometry on the installed and local prenatal wheels.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5398';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PRENATAL_SHAPES_OUT||'G:/CodexTemp/horosa-progressions-verify/prenatal-shapes-v313';
const width=Number(process.env.HOROSA_PRENATAL_WIDTH||1440);
const ages=process.env.HOROSA_PRENATAL_TECHNIQUE==='planetaryages';
const birth=ages?'1990-01-01 12:00:00':'1990-05-18 10:00:00';
const profile={id:'reference-wheel-shapes-v313',name:'单盘线条对照',gender:'male',date:birth.slice(0,10),time:birth.slice(11),zone:'+08:00',latitude:ages?30:30.25,longitude:ages?120:120.16666666666667,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-${ages?'planetaryages':'prenatalsyzygy'}"]')`,lp=`document.querySelector('${ages?'.planetary-ages':'.prenatal-panel'}')`;
const inst=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownSyzygy&&s.shownChart)return s}return null})()`;
const capture=reference=>`(()=>{
 const root=${reference?(ages?rp:`${rp}.querySelector('.ant-spin-container>.ant-row')`):lp},svg=root.querySelector('svg'),origin=root.getBoundingClientRect();
 return [...svg.querySelectorAll('line,circle,path,rect,ellipse,polyline,polygon')].filter(e=>!e.closest('defs')).map(e=>{
  const s=getComputedStyle(e),m=e.getScreenCTM();if(!m||s.display==='none'||s.visibility==='hidden'||s.stroke==='none'||s.strokeOpacity==='0')return null;
  let opacity=1;for(let p=e;p&&p!==svg.parentElement;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
  const len=e.getTotalLength();if(!Number.isFinite(len)||len<=0||opacity===0)return null;
  const points=Array.from({length:73},(_,i)=>{const q=e.getPointAtLength(len*i/72).matrixTransform(m);return [q.x-origin.x,q.y-origin.y]});
  const bbox=e.getBoundingClientRect();
  return {tag:e.tagName,points,box:{x:bbox.x-origin.x,y:bbox.y-origin.y,w:bbox.width,h:bbox.height},stroke:s.stroke,strokeWidth:parseFloat(s.strokeWidth)*Math.hypot(m.a,m.b),strokeOpacity:Number(s.strokeOpacity),opacity,fill:s.fill,fillOpacity:Number(s.fillOpacity),html:e.outerHTML.slice(0,600)};
 }).filter(Boolean)
})()`;
const flags=[1,2,16,32,128,8192,256];
const states=[['default',flags],['no-planets',flags.filter(x=>x!==1)],['no-angles',flags.filter(x=>x!==128)],['no-aspects',flags.filter(x=>x!==2)],['bounds',[...flags,1024]],['ticks',[...flags,2048,4096]],['su27',[...flags,4]]];
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={states:{},failures:[]};
await mkdir(out,{recursive:true});
const distance=(a,b)=>{
 const pointToSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
 const one=(x,y)=>Math.max(...x.map(p=>Math.min(...y.slice(1).map((q,i)=>pointToSegment(p,y[i],q)))));
 return Math.max(one(a.points,b.points),one(b.points,a.points));
};
const pointBounds=shape=>{
 const x=shape.points.map(p=>p[0]),y=shape.points.map(p=>p[1]);
 return [Math.min(...x),Math.max(...x),Math.min(...y),Math.max(...y)];
};
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:1,zone:'+08:00',lat:${JSON.stringify(ages?'30n00':'30n15')},lon:${JSON.stringify(ages?'120e00':'120e10')},gpsLat:${profile.latitude},gpsLon:${profile.longitude},gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="${ages?'planetaryages':'prenatalsyzygy'}"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="${ages?'planetaryages':'prenatalsyzygy'}"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(ages?'行星年龄':'产前朔望')})).click();true`);
 await Promise.all([ref.waitFor(ages?`!!${rp}?.querySelector('svg')`:`!!${inst}?.shownChart()?.chart&&!${inst}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('[data-single-aspect]')`,{timeout:180000})]);
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(500)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const [name,flags] of states){
  await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
  await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(1000);
  const [a,b]=await Promise.all([ref.evaluate(capture(true)),local.evaluate(capture(false))]);const remaining=[...b],matched=[],missing=[],different=[];
  for(const item of a){const bounds=pointBounds(item),candidates=remaining.map((v,i)=>({v,i,b:pointBounds(v)})).filter(c=>c.b.every((x,i)=>Math.abs(x-bounds[i])<4)).map(c=>({...c,d:distance(item,c.v)})).sort((x,y)=>x.d-y.d),match=candidates[0];
   if(!match||match.d>2){missing.push({reference:item,nearest:match});continue}remaining.splice(match.i,1);
   const other=match.v,record={reference:item,local:other,distance:match.d};matched.push(record);
   const emptyFill=f=>f==='none'||f==='rgba(0, 0, 0, 0)';
   const areaFill=(item.tag==='line'||other.tag==='line')||(emptyFill(item.fill)&&emptyFill(other.fill))||(item.fill===other.fill&&Math.abs(item.fillOpacity*item.opacity-other.fillOpacity*other.opacity)<=0.05);
   if(item.stroke!==other.stroke||Math.abs(item.strokeWidth-other.strokeWidth)>0.15||Math.abs(item.strokeOpacity*item.opacity-other.strokeOpacity*other.opacity)>0.05||!areaFill)different.push(record);
  }
  const key=`${theme}-${name}`;report.states[key]={reference:a,local:b,matched,missing,different,extra:remaining};
  if(missing.length||different.length||remaining.length)report.failures.push({theme,name,missing:missing.length,different:different.length,extra:remaining.length});
  console.log(JSON.stringify({theme,name,reference:a.length,local:b.length,matched:matched.length,missing:missing.length,different:different.length,extra:remaining.length}));
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
if(report.failures.length)process.exitCode=1;
