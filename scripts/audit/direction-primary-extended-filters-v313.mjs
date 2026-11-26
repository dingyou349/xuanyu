// Compare nonempty extended-event filters against the installed 3.13 table.
// Row identity is checked using the actual backend rows selected by each UI;
// this catches equal timestamps belonging to different events.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PRIMARY_FILTER_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-extended-filters-v313';
await mkdir(out,{recursive:true});
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5263',reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const mundane=process.env.HOROSA_PRIMARY_FILTER_MUNDANE==='1';
const profile={id:'primary-filter-options-v313',name:'主限筛选对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const sourceMenu=name=>`[...document.querySelectorAll('.ant-dropdown:not(.ant-dropdown-hidden) .ant-table-filter-dropdown')].find(e=>e.getBoundingClientRect().width>0&&!!e.querySelector('li[data-menu-id$="-TYPE:anti"]'))`;
const sourceSnapshot=`(()=>({total:document.querySelector('.ant-pagination-total-text')?.innerText||'共 0 条',rows:[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].map(e=>({raw:(${instance}).props.value.predictives.primaryDirection[Number(e.dataset.rowKey)],cells:[...e.cells].slice(0,6).map(c=>c.innerText.trim())}))}))()`;
const localSnapshot=`(()=>({total:document.querySelector('.horosa-pd-pagination-bar .total-counter')?.innerText,rows:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>5).map(e=>({raw:window.__pdRows[Number(e.querySelector('button.pd-event-action')?.getAttribute('aria-label').match(/第(\\d+)条/)[1])-1],cells:[...e.cells].slice(0,6).map(c=>(c.querySelector('.pd-source-readable')?.textContent||c.innerText).replace('查看事件法盘','').trim())}))}))()`;
const bodies=[['Sun','☉'],['Moon','☽'],['Mercury','☿'],['Venus','♀'],['Mars','♂'],['Jupiter','♃'],['Saturn','♄'],['Uranus','♅'],['Neptune','♆'],['Pluto','♇'],['North Node','☊'],['Pars Fortuna','⊗'],['Asc','ASC'],['MC','MC'],['Vertex','Vx']];
const extras=[['ASP:0','☌ 合相'],['ASP:60','✶ 六合 60°'],['ASP:90','□ 刑 90°'],['ASP:120','△ 拱 120°'],['ASP:180','☍ 冲 180°'],['HAND:dexter','右相位'],['HAND:sinister','左相位'],['TYPE:anti','映点/反映点'],['TYPE:par','平行族'],['TYPE:term','界分界'],['TYPE:cusp','宫始点'],['TYPE:star','恒星'],['TYPE:lot','阿拉伯点']];
// Reference glyphs use private-font ASCII slots; normalize only standalone
// planet symbols, retaining fixed-star and Arabic-point names verbatim.
const glyphs={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const signs={a:'♈',b:'♉',c:'♊',d:'♋',e:'♌',f:'♍',g:'♎',h:'♏',i:'♐',j:'♑',k:'♒',l:'♓'};
function semantic(text,reference){
 let s=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');
 if(!reference)return s;
 if(Object.hasOwn(glyphs,s))return glyphs[s];
 s=s.replace(/^([a-l])(?=的)/,v=>signs[v]);
 s=s.replace(/^([ABCDEFGHIJKp])(?=的)/,v=>glyphs[v]);
 return s.replace(/的([ABCDEFGHIJKp])(?=界$)/,(_,v)=>`的${glyphs[v]}`);
}
const records=[];
async function open(name){
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-table thead th')].find(e=>e.innerText.includes(${JSON.stringify(name)})).querySelector('.ant-table-filter-trigger')).click();true`);
 await ref.waitFor(`!!(${sourceMenu(name)})`);
 await local.evaluate(`document.querySelector(${JSON.stringify(`[aria-label="${name}筛选"]`)}).click();true`);
 await local.waitFor(`!!document.querySelector(${JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`)})`);
}
async function apply(name,key,label){
 const target=JSON.stringify(`[role="dialog"][aria-label="${name}筛选"]`);
 // Clear the previously applied single item before selecting the next one.
 await ref.evaluate(`(()=>{const d=(${sourceMenu(name)});for(const e of d.querySelectorAll('li'))if(e.querySelector('input:checked'))e.click();return true})()`);
 await local.evaluate(`(()=>{const d=document.querySelector(${target});for(const e of d.querySelectorAll('label'))if(e.querySelector('input:checked'))e.querySelector('input').click();return true})()`);
 await pause(100);
 if(key!==null){
  await ref.evaluate(`(()=>{const e=(${sourceMenu(name)}).querySelector(${JSON.stringify('li[data-menu-id$="-'+key+'"]')});if(!e)throw Error('Missing reference filter '+${JSON.stringify(key)});e.click();return true})()`);
  await local.evaluate(`(()=>{const e=[...document.querySelector(${target}).querySelectorAll('label')].find(e=>e.querySelector('input')?.getAttribute('aria-label')===${JSON.stringify(label)});if(!e)throw Error('Missing local filter '+${JSON.stringify(label)});e.querySelector('input').click();return true})()`);
  await pause(100);
 }
 await ref.evaluate(`([...(${sourceMenu(name)}).querySelectorAll('button')].find(e=>e.innerText.replace(/\\s/g,'')==='确定')).click();true`);
 await local.evaluate(`([...document.querySelector(${target}).querySelectorAll('button')].find(e=>e.innerText==='确定')).click();true`);
 await pause(180);
}
async function compare(name,key){
 let source=await ref.evaluate(sourceSnapshot),actual=await local.evaluate(localSnapshot);
 const total=Number(source.total.match(/\d+/)?.[0]||0),rows=[];
 if(!total)throw Error(`${name} ${key}: no events; extension is not exercised`);
 for(let page=1;page<=Math.max(1,Math.ceil(total/200));page++){
  if(page>1){
   await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination-item-${page}').click();true`);
   await local.evaluate(`document.querySelector('[aria-label="第${page}页"]').click();true`);
   await pause(180);source=await ref.evaluate(sourceSnapshot);actual=await local.evaluate(localSnapshot);
  }
  const same=source.rows.length===actual.rows.length&&source.rows.every((item,i)=>{
   const a=item.raw,b=actual.rows[i].raw;
   return a&&b&&Math.abs(a[0]-b[0])<0.0001&&JSON.stringify(a.slice(1))===JSON.stringify(b.slice(1))&&
    item.cells.every((cell,col)=>semantic(cell,col===3||col===4)===semantic(actual.rows[i].cells[col],false));
  });
  if(source.total!==actual.total||!same){
   records.push({name,key,page,source,actual});throw Error(`${name} ${key}: page ${page} differs`);
  }
  rows.push(...source.rows);
 }
 if(rows.length!==total)throw Error(`${name} ${key}: incomplete pagination`);
 if(mundane&&key==='TYPE:par'){
  const kinds=new Set(rows.map(row=>row.raw[1].split('_')[0]));
  for(const type of ['MP','RP'])if(!kinds.has(type))throw Error(`Missing nonempty ${type} parallel rows`);
 }
 records.push({name,key,total,rows});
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
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdRows=[];window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'{}')}catch{}const res=await f.apply(this,arguments);if(p.method==='primary_direction')res.clone().json().then(data=>{window.__pdRows=data.Result?.pd||data.Result?.pdlist||[]});return res};return true})()`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 if(mundane){
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim()==='In Zodiaco');if(!e)throw Error('Missing reference direction');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')).click();true`);
  await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.textContent.trim()==='In Mundo'));if(!e)throw Error('Missing native direction');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 }
 // Use 20 years to keep the expanded dataset navigable, and activate each
 // category through the two visible extension menus.
 for(const [browser,toolbar,panel] of [[ref,'.horosa-primary-direction-toolbar','.ant-popover:not(.ant-popover-hidden) .ant-popover-inner'],[local,'.horosa-pd-toolbar','.pd-extension-dialog']]){
  await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
  await browser.waitFor(`!!document.querySelector(${JSON.stringify(panel)})`);
  const state=await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(panel)});return [...root.querySelectorAll('label')].map(e=>({text:e.innerText.trim(),checked:e.querySelector('input')?.checked,disabled:e.querySelector('input')?.disabled}))})()`);
  console.log('extension controls',JSON.stringify(state));
  for(const label of mundane?['世界平行','急动']:['宫始点','恒星','阿拉伯点','映点','界','平行']){
   await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(panel)});const e=[...root.querySelectorAll('label')].find(e=>e.innerText.trim()===${JSON.stringify(label)});const input=e?.querySelector('input');if(!input||input.disabled)throw Error('Missing or disabled extension '+${JSON.stringify(label)});if(!input.checked)input.click();return true})()`);
  }
  await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 }
 for(const [browser,selector] of [[ref,'.horosa-primary-direction-toolbar input.ant-input-number-input'],[local,'.horosa-pd-toolbar input.pd-number-input']]){
  await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing years input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'20');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur();return true})()`);
 }
 await Promise.all([ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`),local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`)]);
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&window.__pdRows.length>100`,{timeout:180000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')&&(${instance}).getAppliedPdState().${mundane?'pdRaptParallel':'pdAntiscia'}===1`,{timeout:180000});
 await pause(800);
 console.log('applied',JSON.stringify(await ref.evaluate(`(${instance}).getAppliedPdState()`)), 'rows',await local.evaluate('window.__pdRows.length'));
 await ref.evaluate(`document.querySelector('.horosa-primary-direction-table .ant-pagination .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].some(e=>e.innerText.trim()==='200 条/页')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='200 条/页')).click();true`);
 await local.evaluate(`document.querySelector('[aria-label="每页显示条数"]').click();true`);
 await local.waitFor(`!!document.querySelector('[role="option"][data-value="200"]')`);
 await local.evaluate(`(()=>{const e=document.querySelector('[role="option"][data-value="200"]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));e.click();return true})()`);
 await local.waitFor(`document.querySelector('[aria-label="每页显示条数"]').getAttribute('data-value')==='200'`);
 for(const [key,label] of mundane?[extras.find(x=>x[0]==='TYPE:par')]:extras){
  await open('迫星');await apply('迫星',key,label);await compare('迫星',key);
 }
 if(!mundane){
  // Reopen the term filter on a phone-size viewport and verify the same
  // event text appears in both the scrollable table and the card stream.
  await local.resize(320,900);
  await local.evaluate(`([...document.querySelectorAll('.mobile-view-toggle-bar button')].find(e=>e.innerText.includes('数据表'))).click();true`);
  await local.evaluate(`document.querySelector('[aria-label="迫星筛选"]').click();true`);
  await local.waitFor(`!!document.querySelector('[role="dialog"][aria-label="迫星筛选"]')`);
  await local.evaluate(`(()=>{const d=document.querySelector('[role="dialog"][aria-label="迫星筛选"]');for(const l of d.querySelectorAll('label')){const i=l.querySelector('input');if(i.checked)i.click()}const e=[...d.querySelectorAll('label')].find(l=>l.innerText.trim()==='界分界');e.querySelector('input').click();[...d.querySelectorAll('button')].find(b=>b.innerText==='确定').click();return true})()`);
  await pause(200);
  const term=records.find(r=>r.key==='TYPE:term');
  for(const width of [320,360,390]){
   await local.resize(width,900);
   await local.evaluate(`([...document.querySelectorAll('.mobile-view-toggle-bar button')].find(e=>e.innerText.includes('数据表'))).click();true`);
   await pause(150);
   const table=await local.evaluate(`(()=>({width:document.documentElement.scrollWidth,rows:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>5).map(e=>({date:e.cells[5].innerText,text:e.cells[3].querySelector('.pd-source-readable')?.textContent||e.cells[3].innerText}))}))()`);
   const mismatch=table.rows.findIndex((row,i)=>row.date!==term.rows[i]?.raw[4]||!/[♈♉♊♋♌♍♎♏♐♑♒♓]/u.test(row.text));
   if(table.width>width||table.rows.length!==term.total||mismatch>=0){
    records.push({name:'mobile-debug',width:table.width,viewport:width,count:table.rows.length,expected:term.total,mismatch,actual:table.rows[mismatch],source:term.rows[mismatch]});
    await local.screenshot(`${out}/mobile-overflow-${width}.png`);
    throw Error('mobile term table mismatch');
   }
   await local.evaluate(`([...document.querySelectorAll('.mobile-view-toggle-bar button')].find(e=>e.innerText.includes('卡片流'))).click();true`);
   const cards=await local.evaluate(`(()=>({width:document.documentElement.scrollWidth,rows:[...document.querySelectorAll('.pd-event-stream-card')].map(e=>e.innerText)}))()`);
   if(cards.width>width||cards.rows.length!==term.total||cards.rows.some(text=>!/[♈♉♊♋♌♍♎♏♐♑♒♓]/u.test(text)))throw Error('mobile term cards mismatch');
   await local.screenshot(`${out}/mobile-term-cards-${width}.png`);
   records.push({name:'mobile',key:'TYPE:term',width,tableRows:table.rows.length,cardRows:cards.rows.length});
  }
  await local.resize(1440,1000);
 }
 await open('迫星');await apply('迫星',null,null);
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(records,null,2));
 await Promise.all([ref.close(),local.close()]);
}
