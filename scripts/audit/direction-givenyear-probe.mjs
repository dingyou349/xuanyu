import {BrowserSession} from './lib/browser-session.mjs';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-givenyear"]')`;
const state=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s.state}return null})()`;
const ref=await new BrowserSession().open();let local;
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,siderealAyanamsa:'lahiri'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 await ref.waitFor(`!!${state}&&!${state}.updating`,{timeout:120000});
 console.log('REFERENCE',JSON.stringify(await ref.evaluate(`({s:{date:${state}.dirChart.date,params:${state}.params,view:${state}.chartTab,inverse:${state}.inverse},controls:[...${panel}.querySelectorAll('input,select,button,[role=tab]')].map(e=>({tag:e.tagName,role:e.getAttribute('role'),label:e.getAttribute('aria-label'),placeholder:e.getAttribute('placeholder'),value:e.value,text:e.textContent.trim().slice(0,35)}))})`)));
 console.log('REFSELECTS',JSON.stringify(await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')].map((e,i)=>({i,text:e.innerText.trim(),id:e.querySelector('input')?.id,html:e.outerHTML.slice(0,350)})))`)));
 local=await new BrowserSession().open();await local.navigate('http://127.0.0.1:5205/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await local.waitFor(`!!document.querySelector('.direction-givenyear .direction-return-result')`,{timeout:120000});
 console.log('LOCAL',JSON.stringify(await local.evaluate(`({text:document.querySelector('.direction-givenyear').innerText.slice(0,1200),controls:[...document.querySelectorAll('.direction-givenyear input,.direction-givenyear select,.direction-givenyear button')].map(e=>({label:e.getAttribute('aria-label'),value:e.value,text:e.textContent.trim().slice(0,35)}))})`)));
}finally{await Promise.all([ref.close(),local?.close()]);}
