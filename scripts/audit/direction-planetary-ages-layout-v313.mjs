// Compare the installed 3.13 planetary ages page against the local page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_AGES_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_AGES_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-ages-layout-v313';
const profile={id:'planetary-ages-layout-v313',name:'行星年龄对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={},failures=[];await mkdir(out,{recursive:true});
const measure=isRef=>`(()=>{
 const root=${isRef?`document.querySelector('[id$="-panel-planetaryages"]')`:`document.querySelector('.planetary-ages')`};
 const svg=root.querySelector('svg'),bands=[...root.querySelectorAll('${isRef?'.horosa-age-band':'.planetary-ages-bands li'}')];
 const table=${isRef?`[...root.querySelectorAll('table')].find(t=>t.innerText.includes('极大年'))`:`root.querySelector('.planetary-year-table table')`};
 const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect(),b=root.getBoundingClientRect();return{x:r.x-b.x,y:r.y-b.y,w:r.width,h:r.height}};
 const styles=e=>{if(!e)return null;const s=getComputedStyle(e);return{font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,padding:s.padding,margin:s.margin,color:s.color,background:s.backgroundColor,border:s.borderColor,radius:s.borderRadius}};
 const headings=[...root.querySelectorAll('${isRef?'.ant-divider':'h3'}')],options=${isRef?`root.querySelector('input[value="least"]')?.closest('.ant-radio-group')`:`root.querySelector('.planetary-year-options')`};
 const cells=[...table.rows].map(r=>[...r.cells].map(c=>({text:c.innerText.trim(),box:rect(c),style:styles(c)})));
 const circles=[...svg.querySelectorAll('circle')].map(e=>({box:rect(e),r:e.getAttribute('r')})).sort((a,b)=>b.box.w-a.box.w).slice(0,4);
 const wheel=(()=>{const e=svg.querySelector('circle'),m=e.getScreenCTM(),cx=Number(e.getAttribute('cx')||0),cy=Number(e.getAttribute('cy')||0),base=root.getBoundingClientRect();return{x:m.a*cx+m.c*cy+m.e-base.x,y:m.b*cx+m.d*cy+m.f-base.y,r:Number(e.getAttribute('r'))*Math.hypot(m.a,m.b),stroke:getComputedStyle(e).stroke}})();
 const groups=${isRef?`[...svg.querySelectorAll('g')].filter(g=>g.querySelector(':scope > path')&&g.querySelector(':scope > text[font-family="ywastrochart"]'))`:`[...svg.querySelectorAll('.aspect-chord-group')]`};
 const aspects=groups.map(g=>{const t=g.querySelector('text'),m=t.getScreenCTM(),b=root.getBoundingClientRect(),s=getComputedStyle(t);return{glyph:t.textContent,x:m.e-b.x,y:m.f-b.y,angle:Math.atan2(m.b,m.a)*180/Math.PI,size:parseFloat(s.fontSize)*Math.hypot(m.a,m.b),fill:s.fill,stroke:s.stroke,opacity:getComputedStyle(g).opacity}});
 const textColors=Object.entries([...svg.querySelectorAll('text')].reduce((m,e)=>{const s=getComputedStyle(e),k=s.fill+'|'+s.stroke;m[k]=(m[k]||0)+1;return m},{})).sort((a,b)=>b[1]-a[1]);
 return {root:rect(root),absolute:(()=>{const r=root.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}})(),svg:rect(svg),circles,wheel,aspects,textColors,
  headings:headings.map(e=>({text:e.innerText.trim(),box:rect(e),style:styles(e)})),bands:bands.map(e=>({text:e.innerText.trim(),box:rect(e),style:styles(e),children:[...e.children].map(x=>({text:x.innerText.trim(),box:rect(x),style:styles(x)}))})),
  table:rect(table),cells,options:rect(options),optionItems:[...options.children].map(e=>({text:e.innerText.trim(),box:rect(e),style:styles(e)})),
  rootHtml:root.outerHTML.slice(0,2200),width:innerWidth,pageWidth:document.documentElement.scrollWidth};
})()`;
try{
 const build=await(await fetch(`${source}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${source}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryages"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryages"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星年龄')).click();true`);
 await Promise.all([ref.waitFor(`document.querySelectorAll('[id$="-panel-planetaryages"] .horosa-age-band').length===7`,{timeout:120000}),local.waitFor(`!!document.querySelector('.planetary-ages-chart svg')`,{timeout:120000})]);
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(800);
  const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[width]={reference,local:actual};
  const near=(a,b,tolerance=2)=>a&&b&&['x','y','w','h'].every(k=>Math.abs(a[k]-b[k])<=tolerance);
  if(!near(reference.absolute,actual.absolute)||!near(reference.bands[0].box,actual.bands[0].box)||
   !near(reference.options,actual.options)||!near(reference.table,actual.table)||
   reference.cells.some((row,i)=>row.some((cell,j)=>!near(cell.box,actual.cells[i]?.[j]?.box,4))))failures.push({width,error:'layout mismatch'});
  if(['x','y','r'].some(k=>Math.abs(reference.wheel[k]-actual.wheel[k])>1))failures.push({width,error:'wheel geometry mismatch',reference:reference.wheel,local:actual.wheel});
  if(reference.aspects.length!==actual.aspects.length||reference.aspects.some((a,i)=>{
   const b=actual.aspects[i];return !b||a.glyph!==b.glyph||a.fill!==b.fill||a.stroke!==b.stroke||a.opacity!==b.opacity||
    ['x','y','angle','size'].some(k=>Math.abs(a[k]-b[k])>1);
  }))failures.push({width,error:'aspect glyph mismatch',reference:reference.aspects,local:actual.aspects});
  if(actual.pageWidth>width)failures.push({width,error:'page overflow'});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
  console.log(JSON.stringify({width,reference:{root:reference.absolute,svg:reference.svg,bands:reference.bands[0].box,table:reference.table,options:reference.options},local:{root:actual.absolute,svg:actual.svg,bands:actual.bands[0].box,table:actual.table,options:actual.options}}));
 }
 for(const [referenceTheme,localTheme] of [['dark','ink'],['light','paper']]){
  await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme)throw Error('Cannot select reference theme');
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  await pause(500);
  const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[`theme-${referenceTheme}`]={reference,local:actual};
  if(reference.wheel.stroke!==actual.wheel.stroke)failures.push({theme:referenceTheme,error:'wheel stroke mismatch',reference:reference.wheel.stroke,local:actual.wheel.stroke});
  const colors=x=>JSON.stringify(x.textColors.map(a=>a[0]).sort());
  if(colors(reference)!==colors(actual))failures.push({theme:referenceTheme,error:'wheel text colors mismatch',reference:reference.textColors,local:actual.textColors});
  if(reference.aspects.some((a,i)=>a.fill!==actual.aspects[i]?.fill))failures.push({theme:referenceTheme,error:'aspect colors mismatch'});
  if(reference.bands[3].style.background!==actual.bands[3].style.background||reference.optionItems[0].style.background!==actual.optionItems[0].style.background)failures.push({theme:referenceTheme,error:'active controls background mismatch'});
  await Promise.all([ref.screenshot(`${out}/reference-${referenceTheme}.png`),local.screenshot(`${out}/local-${referenceTheme}.png`)]);
 }
 // Change the actual display control on both pages; this uses planet colors instead of sign colors.
 await ref.evaluate(`([...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='设置')).click();true`);
 await ref.waitFor(`!!document.querySelector('[data-menu-id$="selectchartdisplay"]')`);
 await ref.evaluate(`document.querySelector('[data-menu-id$="selectchartdisplay"]').click();true`);
 await ref.waitFor(`!![...document.querySelectorAll('.horosa-selector-label')].find(e=>e.textContent.replace(/※/g,'').trim()==='行星与落座同色')`);
 await ref.evaluate(`([...document.querySelectorAll('.horosa-selector-label')].find(e=>e.textContent.replace(/※/g,'').trim()==='行星与落座同色')).closest('button').click();true`);
 await ref.evaluate(`document.querySelector('.ant-drawer-close')?.click();true`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);
 await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"][role="dialog"]')`);
 await local.evaluate(`(()=>{const e=[...document.querySelector('[aria-label="星盘设置"][role="dialog"]').querySelectorAll('label')].find(x=>x.textContent.trim()==='行星与落座同色');if(e.querySelector('input').checked)e.querySelector('input').click();return true})()`);
 await local.evaluate(`document.querySelector('[aria-label="星盘设置"][role="dialog"] [aria-label="关闭抽屉"]').click();true`);
 for(const [referenceTheme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==referenceTheme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400);}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  await pause(500);
  const [reference,actual]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report[`planet-colors-${referenceTheme}`]={reference,local:actual};
  const colors=x=>JSON.stringify(x.textColors.map(a=>a[0]).sort());
  if(JSON.stringify(reference.textColors)===JSON.stringify(report[`theme-${referenceTheme}`].reference.textColors)||JSON.stringify(actual.textColors)===JSON.stringify(report[`theme-${referenceTheme}`].local.textColors))failures.push({theme:referenceTheme,error:'planet color option did not change both pages'});
  if(colors(reference)!==colors(actual))failures.push({theme:referenceTheme,error:'planet color option mismatch',reference:reference.textColors,local:actual.textColors});
  await Promise.all([ref.screenshot(`${out}/reference-planet-colors-${referenceTheme}.png`),local.screenshot(`${out}/local-planet-colors-${referenceTheme}.png`)]);
 }
}catch(e){
 failures.push(String(e));
 report.diagnostics=await ref.evaluate(`({ready:document.readyState,url:location.href,text:document.body?.innerText?.slice(0,1000),html:document.body?.innerHTML?.slice(0,800)})`).catch(()=>null);
 report.browserErrors=ref.events.filter(x=>x.method==='Runtime.exceptionThrown'||x.method==='Log.entryAdded'||x.method==='Network.loadingFailed').slice(-12);
 throw e;
}
finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length){console.error(JSON.stringify(failures));process.exitCode=1;}
