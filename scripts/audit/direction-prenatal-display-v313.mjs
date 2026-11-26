// Compare the visible single-wheel text and positions under the reference display flags.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_PRENATAL_DISPLAY_OUT||'G:/CodexTemp/horosa-progressions-verify/prenatal-display-v313';
const width=Number(process.env.HOROSA_PRENATAL_WIDTH||1440);
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'prenatal-display-v313',name:'产前朔望盘面选项对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const base=[1,2,16,32,128,8192,256];
const states=[['default',base],['no-aspects',base.filter(x=>x!==2)],['no-planets',base.filter(x=>x!==1)],['no-cusp',base.filter(x=>x!==32)],['no-angles',base.filter(x=>x!==128)],['no-degrees',base.filter(x=>x!==8192)],['glyph-only',[...base,33554432]],['radial-text',base.filter(x=>x!==256)],['planet-colors',base.filter(x=>x!==16)],['bounds',[...base,1024]],['ticks',[...base,2048,4096]],['su27',[...base,4]],['su28',[...base,32768]],['angular-triad',[...base,4194304]],['center-hours',[...base,8388608]],['center-ramc',[...base,16777216]]];
const read=ref=>`(()=>{const root=${ref?`document.querySelector('[id$="-panel-prenatalsyzygy"] .ant-spin-container>.ant-row')`:`document.querySelector('.prenatal-panel')`},svg=root.querySelector('svg'),origin=root.getBoundingClientRect();
 return [...svg.querySelectorAll('text')].filter(e=>e.textContent.trim()).map(e=>{const s=getComputedStyle(e),m=e.getScreenCTM(),p=new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(m);return{text:e.textContent.trim(),x:p.x-origin.x,y:p.y-origin.y,size:parseFloat(s.fontSize)*Math.hypot(m.a,m.b),weight:s.fontWeight,angle:Math.atan2(m.b,m.a)*180/Math.PI,fill:s.fill,stroke:s.stroke,html:e.outerHTML.slice(0,500)}})})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={},failures=[];await mkdir(out,{recursive:true});
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="prenatalsyzygy"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="prenatalsyzygy"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='产前朔望')).click();true`);
 await Promise.all([ref.waitFor(`!!document.querySelector('[id$="-panel-prenatalsyzygy"] svg')`),local.waitFor(`!!document.querySelector('.prenatal-chart svg')`)]);
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  for(const [name,flags] of states){
   await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
   await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(700);
   const [a,b]=await Promise.all([ref.evaluate(read(true)),local.evaluate(read(false))]);
   const remaining=[...b],missing=[],different=[];
   for(const item of a){const candidates=remaining.map((v,i)=>({v,i,d:Math.hypot(v.x-item.x,v.y-item.y)})).filter(x=>x.v.text===item.text).sort((x,y)=>x.d-y.d);const match=candidates[0];if(!match){missing.push(item);continue;}remaining.splice(match.i,1);const other=match.v,angle=Math.abs(((item.angle-other.angle+540)%360)-180);if(match.d>2||Math.abs(item.size-other.size)>1||angle>1||item.fill!==other.fill||item.stroke!==other.stroke||item.weight!==other.weight)different.push({reference:item,local:other,distance:match.d,angle});}
   const result={reference:a,local:b,missing,different,extra:remaining};report[`${theme}-${name}`]=result;
   if(missing.length||different.length||remaining.length)failures.push({theme,name,missing:missing.length,different:different.length,extra:remaining.length});
   console.log(JSON.stringify({theme,name,reference:a.length,local:b.length,missing:missing.length,different:different.length,extra:remaining.length}));
  }
 }
}catch(e){failures.push(String(e));throw e;}
finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
