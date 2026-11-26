// Measure the prenatal wheel and summary against the installed reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRENATAL_LAYOUT_OUT||'.artifacts/direction-prenatal-v313/layout';
const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'prenatal-layout-v313',name:'产前朔望对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-prenatalsyzygy"]')`,lp=`document.querySelector('.prenatal-panel')`;
const inst=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownSyzygy&&s.shownChart)return s}return null})()`;
const measure=isRef=>`(()=>{
 const root=${isRef?`${rp}.querySelector('.ant-spin-container>.ant-row')`:lp};
 const cards=${isRef?`[...root.children[1].children]`:`[...root.querySelectorAll('.prenatal-card')]`};
 const svg=${isRef?`root.children[0].querySelector('svg')`:`root.querySelector('.prenatal-chart svg')`};
 const table=cards[0].querySelector('table');
 const box=e=>{const r=e.getBoundingClientRect(),b=root.getBoundingClientRect();return{x:r.x-b.x,y:r.y-b.y,w:r.width,h:r.height}};
 const style=e=>{const s=getComputedStyle(e);return{font:s.fontSize,family:s.fontFamily,weight:s.fontWeight,line:s.lineHeight,padding:s.padding,margin:s.margin,background:s.backgroundColor,border:s.borderColor,layout:s.tableLayout,white:s.whiteSpace,wordBreak:s.wordBreak,wrap:s.overflowWrap,width:s.width,minWidth:s.minWidth,maxWidth:s.maxWidth,letterSpacing:s.letterSpacing,vertical:s.verticalAlign}};
 const circles=[...svg.querySelectorAll('circle')].map(e=>({r:Number(e.getAttribute('r')),box:box(e)})).sort((a,b)=>b.box.w-a.box.w).slice(0,3);
 const texts=[...svg.querySelectorAll('text')].map(e=>{const s=getComputedStyle(e);return {text:e.textContent.trim(),box:box(e),font:style(e).font,family:style(e).family,weight:s.fontWeight,fill:s.fill,stroke:s.stroke,strokeWidth:s.strokeWidth}}).filter(e=>e.text);
 const label=e=>{const s=getComputedStyle(e);return{text:e.textContent.trim(),box:box(e),weight:s.fontWeight,stroke:s.stroke}};
 const cusp=${isRef?`[...svg.querySelectorAll('text')].slice(0,36)`:`[...svg.querySelectorAll('.cusp-outer-label text')]`}.map(label);
 const houses=${isRef?`[...svg.querySelectorAll('text')].filter(e=>getComputedStyle(e).fontSize==='17px'&&/^(?:[1-9]|1[0-2])$/.test(e.textContent.trim()))`:`[...svg.querySelectorAll('[data-meaning-house]')]`}.map(label);
 const rr=root.getBoundingClientRect();return {absolute:{x:rr.x,y:rr.y,w:rr.width,h:rr.height},root:box(root),svg:box(svg),svgInfo:{viewBox:svg.getAttribute('viewBox'),width:svg.getAttribute('width'),height:svg.getAttribute('height')},circles,cards:cards.map(box),titles:cards.map(c=>box(c.firstElementChild)),table:box(table),rows:[...table.rows].map(e=>({box:box(e),cells:[...e.cells].map(box)})),
  texts,cusp,houses,styles:{root:style(root),card:style(cards[0]),title:style(cards[0].firstElementChild),table:style(table),cell:style(table.rows[0].cells[0]),bodyCells:[...table.rows].slice(1).map(r=>[...r.cells].map(style))},tableHtml:table.outerHTML,page:document.documentElement.scrollWidth};
})()`;
const report={},failures=[];await mkdir(out,{recursive:true});
const near=(a,b,limit=1)=>['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=limit);
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='产前朔望')).click();true`);
 await Promise.all([ref.waitFor(`!!${inst}?.shownChart()?.chart&&!${inst}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('.prenatal-chart svg')`,{timeout:180000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(1000);
  const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference,local:actual};
  if(!near(reference.absolute,actual.absolute)||reference.cards.some((x,i)=>!near(x,actual.cards[i]))||
    !near(reference.table,actual.table)||reference.rows.some((row,i)=>!near(row.box,actual.rows[i].box)||row.cells.some((cell,j)=>!near(cell,actual.rows[i].cells[j],2))))failures.push({width,error:'panel, card or table geometry'});
  for(const key of ['cusp','houses'])if(reference[key].length!==actual[key].length||reference[key].some((x,i)=>x.text!==actual[key][i]?.text||x.weight!==actual[key][i]?.weight||x.stroke!==actual[key][i]?.stroke||!near(x.box,actual[key][i]?.box||{},3)))failures.push({width,error:`wheel ${key} labels`});
  if(actual.page>width)failures.push({width,error:'page overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({widths:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
