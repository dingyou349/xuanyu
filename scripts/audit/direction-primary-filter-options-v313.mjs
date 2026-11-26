// Exercise each primary-table column filter against installed 3.13.
// The reference uses ywastro font characters; compare semantic menu keys and
// ordered event dates rather than its private font's underlying text.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_FILTER_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-filter-options-v313';
await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5263',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'primary-filter-options-v313',name:'主限筛选对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sourceMenu=name=>`[...document.querySelectorAll('.ant-dropdown:not(.ant-dropdown-hidden) .ant-table-filter-dropdown')].find(e=>e.getBoundingClientRect().width>0&&e.querySelectorAll('li[data-menu-id]').length===${name==='迫星'?28:15})`;
const sourceSnapshot=`(()=>({total:document.querySelector('.ant-pagination-total-text')?.innerText||'共 0 条',dates:[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].map(e=>e.cells[5]?.innerText)}))()`;
const localSnapshot=`(()=>({total:document.querySelector('.horosa-pd-pagination-bar .total-counter')?.innerText,dates:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>5).map(e=>e.cells[5]?.innerText)}))()`;
const bodies=[['Sun','☉'],['Moon','☽'],['Mercury','☿'],['Venus','♀'],['Mars','♂'],['Jupiter','♃'],['Saturn','♄'],['Uranus','♅'],['Neptune','♆'],['Pluto','♇'],['North Node','☊'],['Pars Fortuna','⊗'],['Asc','ASC'],['MC','MC'],['Vertex','Vx']];
const extras=[['ASP:0','☌ 合相'],['ASP:60','✶ 六合 60°'],['ASP:90','□ 刑 90°'],['ASP:120','△ 拱 120°'],['ASP:180','☍ 冲 180°'],['HAND:dexter','右相位'],['HAND:sinister','左相位'],['TYPE:anti','映点/反映点'],['TYPE:par','平行族'],['TYPE:term','界分界'],['TYPE:cusp','宫始点'],['TYPE:star','恒星'],['TYPE:lot','阿拉伯点']];
const records=[];
async function open(name){
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-table thead th')].find(e=>e.innerText.includes(${JSON.stringify(name)})).querySelector('.ant-table-filter-trigger')).click();true`);
 await ref.waitFor(`!!(${sourceMenu(name)})`);
 await local.evaluate(`document.querySelector(${JSON.stringify(`[aria-label="${name}筛选"]`)}).click();true`);
 await local.waitFor(`!!document.querySelector(${JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`)})`);
}
async function apply(name,index){
 const target=JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`);
 // Clear the previously applied single item before selecting the next one.
 await ref.evaluate(`(()=>{const d=(${sourceMenu(name)});for(const e of d.querySelectorAll('li'))if(e.querySelector('input:checked'))e.click();return true})()`);
 await local.evaluate(`(()=>{const d=document.querySelector(${target});for(const e of d.querySelectorAll('label'))if(e.querySelector('input:checked'))e.querySelector('input').click();return true})()`);
 await pause(100);
 if(index!==null){
  await ref.evaluate(`(${sourceMenu(name)}).querySelectorAll('li[data-menu-id]')[${index}].click();true`);
  await local.evaluate(`document.querySelector(${target}).querySelectorAll('label')[${index}].querySelector('input').click();true`);
  await pause(100);
 }
 await ref.evaluate(`([...(${sourceMenu(name)}).querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='确定')).click();true`);
 await local.evaluate(`([...document.querySelector(${target}).querySelectorAll('button')].find(e=>e.innerText==='确定')).click();true`);
 await pause(180);
}
async function compare(name,key){
 let source=await ref.evaluate(sourceSnapshot),actual=await local.evaluate(localSnapshot);
 const total=Number(source.total.match(/\d+/)?.[0]||0),dates=[];
 for(let page=1;page<=Math.max(1,Math.ceil(total/200));page++){
  if(page>1){
   await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination-item-${page}').click();true`);
   await local.evaluate(`document.querySelector('[aria-label="第${page}页"]').click();true`);
   await pause(180);source=await ref.evaluate(sourceSnapshot);actual=await local.evaluate(localSnapshot);
  }
  if(source.total!==actual.total||JSON.stringify(source.dates)!==JSON.stringify(actual.dates)){
   records.push({name,key,page,source,actual});throw Error(`${name} ${key}: page ${page} differs`);
  }
  dates.push(...source.dates);
 }
 if(dates.length!==total)throw Error(`${name} ${key}: incomplete pagination`);
 records.push({name,key,total,dates});
 console.log(name,key,total);
}
try{
 const build=await(await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].some(e=>e.innerText.trim()==='200 条/页')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='200 条/页')).click();true`);
 await local.evaluate(`document.querySelector('[aria-label="每页显示条数"]').click();true`);
 await local.waitFor(`!!document.querySelector('[role="option"][data-value="200"]')`);
 await local.evaluate(`(()=>{const e=document.querySelector('[role="option"][data-value="200"]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));e.click();return true})()`);
 await local.waitFor(`document.querySelector('[aria-label="每页显示条数"]').getAttribute('data-value')==='200'`);
 for(const name of ['迫星','应星']){
  const options=name==='迫星'?[...bodies,...extras]:bodies;
  for(let index=0;index<options.length;index++){
   await open(name);
   if(index===0){
    const source=await ref.evaluate(`([...(${sourceMenu(name)}).querySelectorAll('li[data-menu-id]')].map(e=>e.dataset.menuId.replace(/^.*-\\d+-/,'')))`);
    const actual=await local.evaluate(`([...document.querySelectorAll(${JSON.stringify(`[role="dialog"][aria-label="${name}筛选"] label`)})].map(e=>e.innerText.trim()))`);
    if(JSON.stringify(source)!==JSON.stringify(options.map(x=>x[0]))||JSON.stringify(actual)!==JSON.stringify(options.map(x=>x[1])))throw Error(`${name}: menu options differ: ${JSON.stringify({source,actual})}`);
   }
   await apply(name,index);await compare(name,options[index][0]);
  }
  await open(name);await apply(name,null);
 }
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(records,null,2));
 await Promise.all([ref.close(),local.close()]);
}
