import {BrowserSession,pause} from './lib/browser-session.mjs';
const page=await new BrowserSession().open();
try{
 await page.navigate('http://127.0.0.1:5205/#chart/direction');
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await pause(4000);
 console.log(JSON.stringify(await page.evaluate(`({text:document.querySelector('.direction-givenyear')?.innerText,body:document.body.innerText.slice(0,1000),inputs:[...document.querySelectorAll('.direction-givenyear input,.direction-givenyear select')].map(e=>({name:e.getAttribute('aria-label'),value:e.value}))})`)));
 console.log('FIBER',JSON.stringify(await page.evaluate(`(()=>{let e=document.querySelector('.direction-givenyear');let k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.memoizedProps?.chartParams){let hooks=[];for(let h=f.memoizedState;h;h=h.next)hooks.push(h.memoizedState);return {params:f.memoizedProps.chartParams,chartParams:f.memoizedProps.chart?.params,saved:f.memoizedProps.savedSession,hooks:hooks.slice(0,16)}}}return null})()`)));
 console.log(JSON.stringify(page.events.filter(e=>['Runtime.exceptionThrown','Network.responseReceived','Network.loadingFailed'].includes(e.method)).slice(-20)));
}finally{await page.close();}
