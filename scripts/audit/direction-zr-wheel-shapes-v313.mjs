// Compare visible whole-sign wheel geometry and paint against installed 3.13.
// Sampled outlines are normalized to a 600-unit SVG width; this is not a pixel diff.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5330';
const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8004';
const out=process.env.HOROSA_ZR_SHAPES_OUT||'.artifacts/direction-zr-wheel-shapes-v313';
const width=Number(process.env.HOROSA_ZR_SHAPES_WIDTH||1440);
const tolerance=2;
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'zr-wheel-shapes-v313',name:'黄道星释图形对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const base=[1,2,16,32,128,8192,256];
const states=[['default',base],['no-aspects',base.filter(x=>x!==2)],['no-planets',base.filter(x=>x!==1)],['no-cusp',base.filter(x=>x!==32)],['no-angles',base.filter(x=>x!==128)],['no-degrees',base.filter(x=>x!==8192)],['glyph-only',[...base,33554432]],['radial-text',base.filter(x=>x!==256)],['planet-colors',base.filter(x=>x!==16)],['bounds',[...base,1024]],['ticks',[...base,2048,4096]],['su27',[...base,4]],['su28',[...base,32768]],['angular-triad',[...base,4194304]],['center-hours',[...base,8388608]],['center-ramc',[...base,16777216]],['sign-rulers',[...base,512]],['triplicity',[...base,8]]];
const filterRequested=(all,raw,label)=>{
 if(!raw)return all;
 const names=raw.split(','),known=new Set(all.map(([name])=>name));
 if(names.some(name=>!known.has(name)))throw Error(`Unknown ${label}: ${raw}`);
 return all.filter(([name])=>names.includes(name));
};
const selectedStates=filterRequested(states,process.env.ZR_SHAPES_STATES,'state');
const selectedThemes=filterRequested([['dark','ink'],['light','paper']],process.env.ZR_SHAPES_THEMES,'theme');
const capture=reference=>`(()=>{
 const root=${reference?`document.querySelector('[id$="-panel-zodialrelease"]')`:`document.querySelector('.zr-chart')`};
 const svg=root.querySelector('svg'),box=svg.getBoundingClientRect(),scale=600/box.width;
 const xy=p=>[(p.x-box.x-box.width/2)*scale,(p.y-box.y-box.height/2)*scale];
 const zodiac='abcdefghijkl'.split('').map(t=>{
  const e=[...svg.querySelectorAll('text')].find(e=>e.textContent.trim()===t);
  if(!e)throw Error('Missing zodiac anchor '+t);
  return xy(new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(e.getScreenCTM()));
 });
 const skipped=[],shapes=[];
 for(const e of svg.querySelectorAll('line,circle,path,rect,ellipse,polyline,polygon')){
  if(e.closest('defs'))continue;
  const s=getComputedStyle(e),m=e.getScreenCTM();let opacity=1,visible=!!m;
  for(let p=e;p&&p!==svg.parentElement;p=p.parentElement){const style=getComputedStyle(p);if(style.display==='none'||style.visibility==='hidden')visible=false;opacity*=Number(style.opacity)}
  const painted=color=>color!=='none'&&color!=='transparent'&&color!=='rgba(0, 0, 0, 0)';
  const stroke=visible&&painted(s.stroke)&&Number(s.strokeOpacity)*opacity>0;
  const fill=visible&&e.tagName!=='line'&&painted(s.fill)&&Number(s.fillOpacity)*opacity>0;
  if(!stroke&&!fill)continue;
  let len;try{len=e.getTotalLength()}catch(error){skipped.push({html:e.outerHTML.slice(0,500),error:String(error)});continue}
  if(!Number.isFinite(len)||len<=0){skipped.push({html:e.outerHTML.slice(0,500),length:len});continue}
  const points=Array.from({length:73},(_,i)=>xy(e.getPointAtLength(len*i/72).matrixTransform(m)));
  shapes.push({tag:e.tagName,points,stroke:stroke?s.stroke:'none',strokeWidth:stroke?parseFloat(s.strokeWidth)*Math.hypot(m.a,m.b)*scale:0,strokeOpacity:stroke?Number(s.strokeOpacity)*opacity:0,fill:fill?s.fill:'none',fillOpacity:fill?Number(s.fillOpacity)*opacity:0,html:e.outerHTML.slice(0,600)});
 }
 return {zodiac,shapes,skipped};
})()`;

const bounds=shape=>{
 const x=shape.points.map(p=>p[0]),y=shape.points.map(p=>p[1]);
 return [Math.min(...x),Math.max(...x),Math.min(...y),Math.max(...y)];
};
const distance=(a,b)=>{
 const pointToSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
 const one=(x,y)=>Math.max(...x.map(p=>Math.min(...y.slice(1).map((q,i)=>pointToSegment(p,y[i],q)))));
 return Math.max(one(a.points,b.points),one(b.points,a.points));
};
const paintMatches=(a,b)=>a.stroke===b.stroke&&Math.abs(a.strokeWidth-b.strokeWidth)<=0.15&&Math.abs(a.strokeOpacity-b.strokeOpacity)<=0.05&&a.fill===b.fill&&Math.abs(a.fillOpacity-b.fillOpacity)<=0.05;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={states:{},failures:[]};await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 const referenceInstance=`(()=>{const e=document.querySelector('[id$="-panel-zodialrelease"] .ant-tree-treenode');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&typeof s.wholeSignChartSig==='function')return s}return null})()`;
 const localWhole=`(()=>{const e=document.querySelector('.zr-panel'),k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)for(let h=f.memoizedState;h;h=h.next){const v=h.memoizedState;if(v?.key&&v?.chart&&String(v.chart?.result?.params?.hsys??v.chart?.params?.hsys)==='0')return v.chart}return null})()`;
 await Promise.all([ref.waitFor(`(()=>{const s=${referenceInstance};return !!s?.state?.wsChartObj&&s.state.wsChartObjSig===s.wholeSignChartSig(s.props.value)})()`,{timeout:120000,label:'reference whole-sign chart'}),local.waitFor(`!!(${localWhole})`,{timeout:120000,label:'local whole-sign chart'})]);await pause(1500);
 if(process.env.ZR_SHAPES_SELECTED==='1'){
  const panel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
  await ref.evaluate(`${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')[1].click();true`);
  await local.evaluate(`document.querySelectorAll('[data-zr-level="1"] > .zr-row .zr-node')[1].click();true`);
  await Promise.all([ref.waitFor(`[...${panel}.querySelectorAll('svg path')].filter(p=>['0.26','0.13'].includes(p.getAttribute('fill-opacity'))).length===4`,{label:'reference period highlights'}),local.waitFor(`document.querySelectorAll('[data-zr-highlight]').length===4`,{label:'local period highlights'})]);
  const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
  const a=await ref.evaluate(`(()=>{let g=${panel}.querySelector('svg > g > g');return [...g.children].map((n,i)=>({index:i,hl:[...n.querySelectorAll(':scope > path')].map(p=>p.getAttribute('fill-opacity')).find(v=>v==='0.26'||v==='0.13')})).filter(x=>x.hl)})()`);
  const b=await local.evaluate(`([...document.querySelectorAll('[data-zr-highlight]')].map(e=>({index:${JSON.stringify(signs)}.indexOf(e.getAttribute('data-zr-sign')),hl:e.getAttribute('fill-opacity')})))`);
  if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Selected period highlights differ');
  report.selection=a;
 }
 for(const [theme,localTheme] of selectedThemes){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const [name,flags] of selectedStates){
   await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
   await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(900);
   const [a,b]=await Promise.all([ref.evaluate(capture(true)),local.evaluate(capture(false))]);
   const offset=[0,1].map(axis=>b.zodiac.reduce((sum,p,i)=>sum+p[axis]-a.zodiac[i][axis],0)/12);
   const remaining=b.shapes.map(s=>{const shape={...s,points:s.points.map(p=>[p[0]-offset[0],p[1]-offset[1]])};return {shape,box:bounds(shape)}});
   const missing=[],different=[];let matched=0,maxDistance=0;
   for(const item of a.shapes){
    const box=bounds(item),candidates=remaining.map((v,i)=>({v:v.shape,i,box:v.box})).filter(c=>c.box.every((x,i)=>Math.abs(x-box[i])<4)).map(c=>({...c,d:distance(item,c.v)})).sort((x,y)=>x.d-y.d);
    const match=candidates.filter(c=>c.d<=tolerance).sort((x,y)=>Number(paintMatches(item,y.v))-Number(paintMatches(item,x.v))||x.d-y.d)[0];
    if(!match){missing.push({reference:item,nearest:candidates[0]});continue}
    remaining.splice(match.i,1);matched++;maxDistance=Math.max(maxDistance,match.d);
    const other=match.v;
    if(!paintMatches(item,other))different.push({reference:item,local:other,distance:match.d});
   }
   const key=`${theme}-${name}`;report.states[key]={reference:a.shapes.length,local:b.shapes.length,offset,matched,maxDistance,skipped:{reference:a.skipped,local:b.skipped},missing,different,extra:remaining.map(x=>x.shape)};
   if(a.skipped.length||b.skipped.length||missing.length||different.length||remaining.length)report.failures.push({key,skipped:a.skipped.length+b.skipped.length,missing:missing.length,different:different.length,extra:remaining.length});
   console.log(JSON.stringify({key,reference:a.shapes.length,local:b.shapes.length,matched,maxDistance,skipped:a.skipped.length+b.skipped.length,missing:missing.length,different:different.length,extra:remaining.length}));
  }
 }
}catch(error){
 report.failures.push({error:String(error)});
 report.diagnostic=await local.evaluate(`(()=>({url:location.href,panel:document.querySelector('.zr-panel')?.innerText.slice(0,1200),alerts:[...document.querySelectorAll('[role="alert"],[role="status"]')].map(e=>e.innerText)}))()`).catch(()=>null);
 report.network=local.events.filter(e=>e.method==='Network.responseReceived'&&e.params.response.status>=400).map(e=>({url:e.params.response.url,status:e.params.response.status}));
 throw error;
}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()])}
if(report.failures.length)process.exitCode=1;
