// Compare rendered declination geometry, chart shapes, table cells and themes.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_DECLINATION_LAYOUT_OUT||'.artifacts/direction-declination-v313/layout';
const web=process.env.HOROSA_DECLINATION_WEB||'http://127.0.0.1:5224',referenceWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'declination-layout-v313',name:'赤纬布局对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const navigate=async(page,url)=>{const r=await page.send('Page.navigate',{url},120000);if(r.errorText)throw Error(r.errorText);await page.waitFor(`document.readyState!=='loading'&&document.body&&document.body.innerText.trim().length>40`,{timeout:120000,label:url})};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-jaynesprog"]')`,lp=`document.querySelector('.declination-panel')`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const measure=isRef=>`(()=>{
 const p=${isRef?rp:lp},graph=${isRef?`p.querySelector('.ant-col-17 svg').parentElement`:`p.querySelector('.declination-ladder')`},svg=graph.querySelector('svg');
 const toolbar=${isRef?`[...p.querySelectorAll('span')].find(e=>e.textContent.trim()==='赤纬推运（平行 / 反平行）').parentElement`:`p.querySelector('.declination-toolbar')`};
 const nav=${isRef?`p.querySelector('.ant-tabs-nav')`:`p.querySelector('.declination-tabs')`},right=${isRef?`p.querySelector('.ant-col-7')`:`p.querySelector('.declination-side')`};
 const info=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent.trim(),box:{x:r.x,y:r.y,w:r.width,h:r.height},style:{font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,color:s.color,background:s.backgroundColor,border:s.borderTopColor}}};
 const shapes=[...svg.querySelectorAll('line,circle,text')].map(e=>{const s=getComputedStyle(e),attrs={};for(const k of ['x','y','x1','x2','y1','y2','cx','cy','r'])if(e.hasAttribute(k))attrs[k]=Number(e.getAttribute(k));return{tag:e.tagName,text:e.textContent.trim(),attrs,fill:s.fill,stroke:s.stroke}});
 const labels=[...graph.children].slice(5).map(info);
 const tables=[...p.querySelectorAll('table')].filter(e=>e.getClientRects().length).map(t=>({box:info(t).box,card:info(t.parentElement.parentElement),heads:[...t.querySelectorAll('th')].map(info),rows:[...t.querySelectorAll('tbody tr')].map(r=>({box:info(r).box,cells:[...r.children].map(info)}))}));
 return{toolbar:info(toolbar),nav:info(nav),graph:info(graph),right:info(right),labels,shapes,tables,page:document.documentElement.scrollWidth};
})()`;
const near=(a,b,n=2)=>!!a&&!!b&&['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=n);
const report={},failures=[];await mkdir(out,{recursive:true});
function compare(a,b,label){
 const bad=(what,extra={})=>failures.push({case:label,error:what,...extra});
 for(const k of ['toolbar','nav','graph','right'])if(!near(a[k].box,b[k].box))bad(k,{reference:a[k].box,local:b[k].box});
 for(const k of ['toolbar','graph'])for(const f of ['font','line','weight','color','background','border'])if(a[k].style[f]!==b[k].style[f])bad(`${k}.${f}`,{reference:a[k].style[f],local:b[k].style[f]});
 if(a.labels.length!==b.labels.length||a.labels.some((v,i)=>v.text!==b.labels[i]?.text||!near(v.box,b.labels[i]?.box)))bad('chart labels');
 if(a.shapes.length!==b.shapes.length)bad('chart shape count');else for(let i=0;i<a.shapes.length;i++){
  const x=a.shapes[i],y=b.shapes[i];if(x.tag!==y.tag||x.text!==y.text||Object.keys(x.attrs).some(k=>Math.abs(x.attrs[k]-y.attrs[k])>2)||x.fill!==y.fill||x.stroke!==y.stroke){bad('chart shape',{index:i,reference:x,local:y});break;}
 }
 if(a.tables.length!==2||b.tables.length!==2)bad('table count');else a.tables.forEach((t,i)=>{
  const u=b.tables[i];if(!near(t.box,u.box)||!near(t.card.box,u.card.box))bad(`table ${i} geometry`);
  for(const f of ['font','line','weight','color','background','border'])if(t.card.style[f]!==u.card.style[f])bad(`card ${i}.${f}`);
  if(t.heads.length!==u.heads.length||t.heads.some((v,j)=>v.text!==u.heads[j]?.text||!near(v.box,u.heads[j]?.box)))bad(`table ${i} headers`);
  if(t.rows.length!==u.rows.length||t.rows.some((v,j)=>!near(v.box,u.rows[j]?.box)||v.cells.some((c,k)=>c.text!==u.rows[j]?.cells[k]?.text||!near(c.box,u.rows[j]?.cells[k]?.box))))bad(`table ${i} rows`);
 });
}
try{
 const build=await(await fetch(`${referenceWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await navigate(ref,`${referenceWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="jaynesprog"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="jaynesprog"] [role=tab]').click();true`);
 await navigate(local,`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='赤纬推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${rp}?.querySelector('tbody tr')`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:120000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(700);
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference:a,local:b};compare(a,b,String(width));if(b.page>width)failures.push({case:width,error:'page overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
 }
 for(const [rTheme,lTheme] of [['dark','ink'],['light','paper']]){
  await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==rTheme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==rTheme)throw Error(`Cannot select ${rTheme}`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==lTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${lTheme}'`);}
  await pause(500);const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[`theme-${rTheme}`]={reference:a,local:b};compare(a,b,`theme-${rTheme}`);
  await Promise.all([ref.screenshot(`${out}/reference-${rTheme}.png`),local.screenshot(`${out}/local-${rTheme}.png`)]);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
