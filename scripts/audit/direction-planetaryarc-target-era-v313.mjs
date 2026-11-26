// Compare cross-era target edits on the actual installed and production pages.
import {BrowserSession} from './lib/browser-session.mjs';
import {createReferenceClient, exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_AUDIT_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-target-era-v313';
const localOrigin=process.env.HOROSA_LOCAL_ORIGIN||'http://127.0.0.1:5396';
const nativeOrigin=process.env.HOROSA_NATIVE_ORIGIN||'http://127.0.0.1:18804';
await mkdir(out,{recursive:true});
const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-planetaryarc"]')`;
const panel=`(()=>{const e=${refPanel}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function')return f.stateNode;return null})()`;
const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__arcCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};const e=body?.method==='planetary_arc'?{params:body.params,done:false}:null;if(e)window.__arcCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const cases=[];

async function runProfile(date,birthAd){
 const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
 try{
  const profile={id:`target-era-${birthAd}`,name:`纪元对照${birthAd}`,gender:'male',date,time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
  await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
  await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`${frozen};if(location.origin===${JSON.stringify(localOrigin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});${trace}}`});
  await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
  await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(date+' 12:00:00')},ad:${birthAd},zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:${JSON.stringify(profile.name)}}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.name===${JSON.stringify(profile.name)}&&(${props})?.astro?.chartObj?.params?.ad===${birthAd}`,{timeout:120000});
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
  await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryarc"] [role="tab"]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role="tab"]').click();true`);
  await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
  await ref.evaluate(`(()=>{const p=${panel},orig=p.requestDirection.bind(p);window.__arcCalls=[];p.requestDirection=params=>{window.__arcCalls.push({...params});return orig(params)};p.requestData();return true})()`);
  await local.navigate(`${localOrigin}/#chart/direction`);
  await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='行星弧')).click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label^="行星弧双盘"] [data-chart="行星弧"][data-body="Sun"]')`,{timeout:120000});
  async function capture(label,ad,year){
   const refCall=`(window.__arcCalls||[]).filter(x=>x.ad===${ad}&&x.datetime.startsWith(${JSON.stringify(year)})).at(-1)`;
   const locCall=`(window.__arcCalls||[]).filter(x=>x.done&&x.params.ad===${ad}&&x.params.datetime.startsWith(${JSON.stringify(year)})).at(-1)`;
   await Promise.all([ref.waitFor(`!!(${refCall})&&${panel}?.state?.params?.ad===${ad}&&String(${panel}?.state?.dirChart?.date||'').startsWith(${JSON.stringify(year)})`,{timeout:120000,label:'reference '+label}),local.waitFor(`!!(${locCall})`,{timeout:120000,label:'local '+label})]);
   const [a,b,visible]=await Promise.all([ref.evaluate(refCall),local.evaluate(locCall),local.evaluate(`(()=>{const e=document.querySelector('[aria-label^="行星弧双盘"] [data-chart="本命"][data-body="Sun"]');return e?{longitude:e.getAttribute('data-longitude'),text:e.textContent}:null})()`)]);
   const expected=await reference('/predict/planetaryarc',a);
   const actual=b.response?.Result??b.response;
   const expectedResult=expected.data.Result??expected.data;
   const difference=exactDifferences(expectedResult,actual);
   const refSun=expectedResult?.natalChart?.chart?.objects?.find(o=>o.id==='Sun')?.lon;
   const localSun=actual?.natalChart?.chart?.objects?.find(o=>o.id==='Sun')?.lon;
   const refShownSun=await ref.evaluate(`${panel}.state.dirChart.natalChart.chart.objects.find(o=>o.id==='Sun').lon`);
   const entry={birth:date,label,referenceParams:a,localParams:b.params,status:[expected.status,b.status,b.response?.ResultCode],difference,refSun,localSun,refShownSun,localDisplayedSun:visible};
   cases.push(entry);
   await writeFile(out+'/report.json',JSON.stringify({cases},null,2));
   if(expected.status!==200||b.status!==200||Number(b.response?.ResultCode)!==0||difference.count||Math.abs(refShownSun-refSun)>1e-8||!visible||Math.abs(Number(visible.longitude)-refSun)>0.00000051)throw Error(`${date} ${label}: ${JSON.stringify({difference,refSun,localSun,refShownSun,visible})}`);
  }
  async function selectEra(text,value){
   await ref.evaluate(`(()=>{const e=${refPanel}.querySelectorAll('.horosa-direction-form .ant-select')[0];e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
   await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
   await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e)throw Error('missing era');e.click();return true})()`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="行星弧纪元"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  }
  await capture('initial',birthAd,'2026');
  await selectEra('BC',-1);await capture('AD-to-BC',-1,'-2026');
  await selectEra('AD',1);await capture('BC-to-AD',1,'2026');
 }finally{await ref.close();await local.close();}
}

const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
await runProfile('1990-01-01',1);
await runProfile('-0044-03-15',-1);
console.log(JSON.stringify(cases.map(({birth,label,difference,refSun,localSun,refShownSun,localDisplayedSun})=>({birth,label,difference:difference.count,refSun,localSun,refShownSun,localDisplayedSun}))));
