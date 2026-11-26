// Check reference geometry, table rows, option labels and actual desktop scrolling.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_DISTRIBUTIONS_LAYOUT_OUT||'.artifacts/direction-distributions-v313-layout';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={},failures=[];
const web=process.env.HOROSA_DISTRIBUTIONS_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-distributions"]')`;
const profile={id:'dist-layout',name:'界推运布局对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="distributions"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="distributions"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
 await Promise.all([ref.waitFor(`${rp}?.querySelectorAll('table').length===2`,{timeout:120000}),local.waitFor(`document.querySelectorAll('.direction-distributions table').length===2`,{timeout:120000})]);
 for(const width of (process.env.HOROSA_AUDIT_DESKTOP_WIDTHS||'1024,1200,1440,1600,1920').split(',').map(Number)){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(200);
  const expr=(root,header,isRef)=>`(()=>{const p=${root},h=p.querySelector('${header}'),ts=[...p.querySelectorAll('table')],box=e=>{const r=e.getBoundingClientRect(),q=p.getBoundingClientRect();return {x:r.x-q.x,y:r.y-q.y,w:r.width,h:r.height}},style=e=>{const s=getComputedStyle(e);return {font:s.fontSize,line:s.lineHeight,padding:s.padding,bg:s.backgroundColor,color:s.color}},r=p.getBoundingClientRect();return {panel:box(p),head:box(h),wheel:{x:r.left+Math.min(400,r.width/2),y:r.top+Math.min(400,r.height/2)},tables:ts.map(t=>({card:box(${isRef?'t.parentElement.parentElement':"t.closest('.direction-distributions-card')||t.parentElement"}),table:box(t),row:box(t.querySelector('tbody tr')),rows:[...t.querySelectorAll('tbody tr')].map(e=>e.getBoundingClientRect().height),cells:[...t.querySelector('tbody tr').children].map(box),style:style(t.querySelector('tbody tr td'))})),page:document.documentElement.scrollWidth}})()`;
  const [a,b]=await Promise.all([ref.evaluate(expr(`${rp}.querySelector('.horosa-balbillus-shell')`,'.horosa-balbillus-head',true)),local.evaluate(expr(`document.querySelector('.direction-distributions')`,'.balbillus-head',false))]);
  report[width]={reference:a,local:b};await Promise.all([ref.screenshot(`${out}/ref-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
  if(b.page>width)failures.push({width,error:'page overflow'});
  for(let i=0;i<a.tables.length;i++){
   const r=a.tables[i],l=b.tables[i];
   for(const key of ['card','table'])if(Math.abs(r[key].x-l[key].x)>8||Math.abs(r[key].y-l[key].y)>12)failures.push({width,table:i,error:`${key} position`,reference:r[key],local:l[key]});
   if(r.rows.length!==l.rows.length||r.rows.some((v,j)=>Math.abs(v-l.rows[j])>.25))failures.push({width,table:i,error:'row heights',reference:r.rows,local:l.rows});
   if(l.cells.some((c,j)=>Math.abs((c.x-l.table.x)-(r.cells[j].x-r.table.x))>25))failures.push({width,table:i,error:'columns',reference:r.cells,local:l.cells});
  }
  report[width].controls=await local.evaluate(`(()=>{const ctx=document.createElement('canvas').getContext('2d');return [...document.querySelectorAll('.direction-distributions select')].map(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {label:e.getAttribute('aria-label'),width:r.width,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),options:[...e.options].map(o=>({value:o.value,label:o.textContent,textWidth:ctx.measureText(o.textContent).width}))}})})()`);
  for(const control of report[width].controls)for(const option of control.options)if(option.textWidth>control.available)failures.push({width,error:'desktop option truncated',control:control.label,option,available:control.available});
  await Promise.all([ref.send('Input.dispatchMouseEvent',{type:'mouseWheel',...a.wheel,deltaX:0,deltaY:500}),local.send('Input.dispatchMouseEvent',{type:'mouseWheel',...b.wheel,deltaX:0,deltaY:500})]);await pause(200);
  const [rs,ls]=await Promise.all([ref.evaluate(`${rp}.querySelector('.horosa-balbillus-shell').scrollTop`),local.evaluate(`document.querySelector('.direction-distributions').scrollTop`)]);
  report[width].scroll={reference:rs,local:ls};if(rs<=0||ls<=0)failures.push({width,error:'wheel scroll',reference:rs,local:ls});
  await Promise.all([ref.evaluate(`${rp}.querySelector('.horosa-balbillus-shell').scrollTop=0;true`),local.evaluate(`document.querySelector('.direction-distributions').scrollTop=0;true`)]);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({widths:Object.keys(report),failures}));if(failures.length)process.exitCode=1;
