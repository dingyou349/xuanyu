// Measure the reference and local Persian panel across desktop widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PERSIAN_LAYOUT_OUT||'.artifacts/direction-persian-v313/layout';
const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5245',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'persian-layout-v313',name:'波斯向运布局',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-persiandirected"]')`,lp=`document.querySelector('.direction-persian')`;
const instance=`(()=>{const t=${rp}?.querySelector('table');const k=Object.keys(t||{}).find(k=>k.startsWith('__reactFiber'));for(let f=t?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownDirChart&&s.changeRate&&s.changeDirection)return s}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const measure=isRef=>`(()=>{
 const p=${isRef?rp:lp},side=${isRef?`p.querySelector('.ant-col-7')`:`p.querySelector('.persian-side')`},svg=${isRef?`[...p.querySelectorAll('svg')].find(e=>e.clientWidth>200&&e.querySelectorAll('text').length>30)`:`p.querySelector('[aria-label^="波斯向运双盘"]')`};
 const info=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return{text:e.textContent.trim().slice(0,80),box:{x:r.x,y:r.y,w:r.width,h:r.height},font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,color:s.color,background:s.backgroundColor,border:s.borderTopColor,padding:s.padding,margin:s.margin,verticalAlign:s.verticalAlign,boxSizing:s.boxSizing,borderWidth:[s.borderTopWidth,s.borderBottomWidth],family:s.fontFamily,letterSpacing:s.letterSpacing,display:s.display}};
 const tables=[...side.querySelectorAll('table')].map(t=>({table:info(t),box:info(t.parentElement),heads:[...t.querySelectorAll('thead th')].map(info),rows:[...t.querySelectorAll('tbody tr')].slice(0,12).map(r=>({row:info(r),cells:[...r.children].map(info)}))}));
 const controls=${isRef?`[...side.querySelectorAll('.ant-select,input,button')].filter(e=>e.offsetWidth)`:`[...side.querySelectorAll('select,input,button')].filter(e=>e.offsetWidth)`}.map(info);
 const sideInner=${isRef?`side.firstElementChild`:`side`};
 const details=[...${isRef?`[...side.querySelectorAll('.ant-select-selector')].filter(e=>e.offsetWidth).slice(0,1)`:`[...side.querySelectorAll('select')].filter(e=>e.offsetWidth).slice(0,1)`},...[...side.querySelectorAll('button')].filter(e=>e.offsetWidth).slice(0,4)].map(e=>({info:info(e),outer:e.outerHTML.slice(0,1200)}));
 return{panel:info(p),side:info(side),sideInner:info(sideInner),sideChildren:[...sideInner.children].map(info),svg:info(svg),controls,details,tables,pageWidth:document.documentElement.scrollWidth,sideText:side.innerText.slice(0,500)};
})()`;
const report={},failures=[];await mkdir(out,{recursive:true});
const compareBox=(width,name,a,b,keys=['x','y','w','h'])=>{
 if(!a||!b){failures.push({width,name,error:'missing'});return;}
 for(const key of keys)if(Math.abs(a[key]-b[key])>2)failures.push({width,name,key,reference:a[key],local:b[key]});
};
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0,name:'波斯向运布局'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')`,{timeout:180000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference:a,local:b};
  compareBox(width,'wheel',a.svg?.box,b.svg?.box);
  compareBox(width,'settings',a.sideChildren[0]?.box,b.sideChildren[0]?.box,['y']);
  for(let i=2;i<8;i++)compareBox(width,`side-child-${i}`,a.sideChildren[i]?.box,b.sideChildren[i-1]?.box);
  for(let i=0;i<2;i++){
   const ta=a.tables[i],tb=b.tables[i];
   if(!ta||!tb||ta.heads.length!==tb.heads.length||ta.rows.length!==tb.rows.length){failures.push({width,name:`table-${i}`,error:'missing rows or headers'});continue;}
   for(let j=0;j<ta.heads.length;j++){
    if(ta.heads[j].text!==tb.heads[j].text)failures.push({width,name:`table-${i}-head-${j}`,error:'text mismatch'});
    compareBox(width,`table-${i}-head-${j}`,ta.heads[j].box,tb.heads[j].box);
   }
   for(let j=0;j<ta.rows.length;j++){
    const ar=ta.rows[j],br=tb.rows[j];compareBox(width,`table-${i}-row-${j}`,ar.row.box,br.row.box);
    if(ar.cells.map(x=>x.text).join('|')!==br.cells.map(x=>x.text).join('|'))failures.push({width,name:`table-${i}-row-${j}`,error:'cell mismatch'});
   }
  }
  if(b.pageWidth>width+1)failures.push({width,name:'page',error:'horizontal overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
  console.log(JSON.stringify({width,reference:{svg:a.svg?.box,side:a.side?.box,tables:a.tables.map(t=>t.box?.box)},local:{svg:b.svg?.box,side:b.side?.box,tables:b.tables.map(t=>t.box?.box)},page:b.pageWidth}));
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({failures}));if(failures.length)process.exitCode=1;
