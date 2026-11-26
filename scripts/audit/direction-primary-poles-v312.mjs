// Compare the original and local table with the native optional pole column.
// Prerequisites: reference services on 8000/18899/19994; run the isolated
// `horosa-service --example poles_audit` on 28765 and a Vite instance on 5202
// with HOROSA_API_TARGET=http://127.0.0.1:28765.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/table-poles';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${instance})&&document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 await ref.waitFor(`[...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].some(e=>e.innerText.includes('极点'))`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].find(e=>e.innerText.includes('极点'))).click();true`);
 await ref.waitFor(`[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].some(e=>e.cells[6]?.innerText.includes('°'))`,{timeout:90000});
 await local.navigate('http://127.0.0.1:5202/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim()==='列')).click();true`);
 await local.waitFor(`!!document.querySelector('.pd-modal-dialog')`);
 await local.evaluate(`([...document.querySelectorAll('.pd-modal-dialog label')].find(e=>e.innerText.includes('极点'))).click();true`);
 await local.waitFor(`[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(e=>e.cells[6]?.innerText.includes('°'))`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.pd-modal-dialog button')].find(e=>e.innerText.trim()==='✕')).click();true`);
 const source=await ref.evaluate(`[...document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]')].map(e=>({date:e.cells[5].innerText,pole:e.cells[6].innerText}))`);
 const actual=await local.evaluate(`[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.cells.length>6).map(e=>({date:e.cells[5].innerText,pole:e.cells[6].innerText}))`);
 console.log(JSON.stringify({source,actual}));
 if(source.length!==50||JSON.stringify(source)!==JSON.stringify(actual))throw Error('首 50 行日期或极点与原版不一致');
 await local.screenshot(`${out}/desktop.png`);
 await writeFile(`${out}/report.json`,JSON.stringify({source,actual},null,2));
}finally{await Promise.all([ref.close(),local.close()]);}
