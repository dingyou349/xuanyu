// Compare the real v3.12 hover lens to the local native sky-point table.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/table-lens';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
async function hover(browser,selector){
 const point=await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+Math.min(30,r.width/2),y:r.top+r.height/2}})()`);
 await browser.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
}
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${instance})&&document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate('http://127.0.0.1:5199/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await hover(ref,'.horosa-primary-direction-table tbody tr[data-row-key] td:nth-child(4) span');
 await ref.waitFor(`(()=>{const e=document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner-content');return e&&e.innerText.includes('投影α=')})()`,{timeout:120000});
 const source=await ref.evaluate(`document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner-content').innerText`);
 await hover(local,'.horosa-pd-pixel-table tbody tr:first-child .promittor-cell-hoverable');
 await local.waitFor(`document.querySelector('.pd-lens-popover')?.innerText.includes('投影α=')`,{timeout:120000});
 const actual=await local.evaluate(`document.querySelector('.pd-lens-popover').innerText`);
 console.log(JSON.stringify({source,actual}));
 const coords=s=>[...s.matchAll(/λ=[^\n]+?投影α=[^\s]+\s*δ=[^\s]+/g)].map(m=>m[0].replace(/\s/g,''));
 if(JSON.stringify(coords(source))!==JSON.stringify(coords(actual))||coords(source).length!==2)throw Error('悬停坐标与原版不一致');
 await local.screenshot(`${out}/desktop.png`);
 await writeFile(`${out}/report.json`,JSON.stringify({source,actual},null,2));
}finally{await Promise.all([ref.close(),local.close()]);}
