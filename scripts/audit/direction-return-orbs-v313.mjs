// Compare all reference and local return orb options after real UI submission.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5224';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=kind=>`document.querySelector('[id$="-panel-${kind}return"]')`;
const instance=kind=>`(()=>{const e=${panel(kind)}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
const profile={id:'return-orbs-v313',name:'返照容许度对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__returnRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const entry=b?.method==='solar_lunar_return'?{body:b,done:false}:null;if(entry)window.__returnRequests.push(entry);const r=await f(...a);if(entry){entry.status=r.status;entry.result=await r.clone().json();entry.done=true}return r}})()`;
const cases=[[-1,'双星容许度相加除以2'],...[0.5,1,1.5,2,2.5,3,4,5].map(x=>[x,`${x}度`])],report=[];
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})} ${trace}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const kind of ['solar','lunar']){
  await ref.evaluate(`document.querySelector('[data-node-key="${kind}return"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(kind==='solar'?'太阳返照':'月亮返照')})).click();true`);
  await Promise.all([ref.waitFor(`!!${instance(kind)}?.state?.dirChart&&!${instance(kind)}.state.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result svg')&&window.__returnRequests.at(-1)?.done`,{timeout:120000})]);
  for(const [orb,label] of cases){
   await ref.evaluate(`${panel(kind)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照相位容许度"]');e.value=${JSON.stringify(String(orb))};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await ref.waitFor(`${instance(kind)}?.state?.params?.asporb===${orb}`);
   await ref.evaluate(`window.__previousReturn=${instance(kind)}.state.dirChart;true`);
   const before=await local.evaluate(`window.__returnRequests.length`);
   await ref.evaluate(`${panel(kind)}.querySelector('button[type=submit]').click();true`);
   await local.evaluate(`document.querySelector('[aria-label="提交返照设置"]').click();true`);
   await Promise.all([
    ref.waitFor(`!${instance(kind)}?.state?.updating&&${instance(kind)}?.state?.dirChart!==window.__previousReturn`,{timeout:120000}),
    local.waitFor(`window.__returnRequests.length>${before}&&window.__returnRequests.at(-1)?.done`,{timeout:120000})
   ]);
   const [a,b,rendered]=await Promise.all([ref.evaluate(`${instance(kind)}.state.dirChart`),local.evaluate(`window.__returnRequests.at(-1).result.Result`),local.evaluate(`[...document.querySelectorAll('.direction-return-side [data-direct]')].map(e=>({direct:e.dataset.direct,natal:e.dataset.natal,aspect:Number(e.dataset.aspect),delta:Number(e.dataset.delta)}))`)]);
   for(const result of [a,b])for(const part of [result,result?.secLuneReturn]){
    if(part?.dirChart){delete part.dirChart.houseMap;delete part.dirChart.objectMap;for(const p of part.dirChart.chart?.objects||[])delete p.poslon;}
    if(part?.dirParams?.zodiacal===0)part.dirParams.zodiacal='Tropical';if(part?.dirParams?.zodiacal===1)part.dirParams.zodiacal='Sidereal';
   }
   const diff=exactDifferences(a,b,20);
   const rows=(b.chart?.aspects||[]).flatMap(g=>(g.objects||[]).map(x=>({direct:g.directId,natal:x.natalId,aspect:x.aspect,delta:x.delta})));
   const visibleDiff=exactDifferences(rows,rendered,10);
   const item={kind,orb,date:a?.date,rows:rows.length,responseDifferences:diff.count,visibleDifferences:visibleDiff.count,examples:diff.examples};report.push(item);console.log(JSON.stringify(item));
   if(diff.count||visibleDiff.count)throw Error(`${kind} orb ${orb} differs: ${JSON.stringify({diff,visibleDiff})}`);
  }
 }
}finally{await writeFile(`${out}/orbs.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
