// Exercise the date controls around real solar-return boundaries in both UIs.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const localWeb=process.env.HOROSA_PROFECTION_WEB||'http://127.0.0.1:5334';
const output=process.env.HOROSA_PROFECTION_BOUNDARY_UI_OUT||'G:/CodexTemp/horosa-progressions-verify/profection-boundary-ui-v313';
const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ref=await new BrowserSession().open({width:1440,height:1000});
const loc=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panelRoot=`document.querySelector('[id$="-panel-profection"]')`;
const panel=`(()=>{const e=${panelRoot}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function')return f.stateNode;return null})()`;
const localField=label=>`document.querySelector('[aria-label="小限${label}"]')`;
const report=[];
await mkdir(output,{recursive:true});

async function selectReference(index, text, prefix=false){
 await ref.evaluate(`(()=>{const e=${panelRoot}.querySelectorAll('.horosa-direction-form .ant-select')[${index}];e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>${prefix?`x.textContent.trim().startsWith(${JSON.stringify(text)})`:`x.textContent.trim()===${JSON.stringify(text)}`});if(!e)throw Error('missing option '+${JSON.stringify(text)});e.click();return true})()`);
}
async function selectLocal(label,value){await loc.evaluate(`(()=>{const e=${localField(label)};Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);}
async function setYear(page,year){
 const q=page===ref?`${panelRoot}.querySelector('input[placeholder="年"]')`:localField('目标年份');
 await page.evaluate(`(()=>{const e=${q};e.focus();e.select();return true})()`);
 await page.send('Input.insertText',{text:String(year)});await pause(250);await page.evaluate(`${q}.blur();true`);await pause(300);
}

try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'profection-boundary-v313',name:'小限边界对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localWeb)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__boundaryCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{}const e=b?.method==='profection'?{params:b.params,done:false}:null;if(e)window.__boundaryCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0,name:'小限边界对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="profection"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role=tab]').click();true`);
 await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=${panel},original=p.requestDirection.bind(p);window.__boundaryCalls=[];p.requestDirection=params=>{const e={params:{...params},done:false};window.__boundaryCalls.push(e);return Promise.resolve(original(params)).finally(()=>e.done=true)};return true})()`);
 await loc.navigate(`${localWeb}/#chart/direction`);
 await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);
 await loc.waitFor(`!!document.querySelector('[data-chart="小限"][data-body="Sun"]')`,{timeout:120000});

 for(const c of [
  {year:1991,month:5,day:18,hour:15,minute:45,second:33},
  {year:2000,month:5,day:17,hour:20,minute:8,second:35},
 ]){
  await setYear(ref,c.year);await setYear(loc,c.year);
  for(const [index,label,value,text,prefix] of [[1,'目标月',c.month,`${c.month}月`,false],[2,'目标日',c.day,String(c.day),false],
   [4,'目标小时',c.hour,`${c.hour}点`,true],[5,'目标分钟',c.minute,`${c.minute}分`,false],[6,'目标秒',c.second,`${c.second}秒`,false]]){
   await selectReference(index,text,prefix);await selectLocal(label,value);
  }
  const pad=x=>String(x).padStart(2,'0');
  const target=`${c.year}-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}:${pad(c.second)}`;
  await ref.evaluate(`([...${panelRoot}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);
  await loc.evaluate(`([...document.querySelectorAll('.direction-profection button')].find(e=>e.textContent.trim()==='提交')).click();true`);
  await Promise.all([
   ref.waitFor(`window.__boundaryCalls.some(e=>e.done&&e.params.datetime===${JSON.stringify(target)})&&${panel}.state.dirChart?.date===${JSON.stringify(target)}&&!${panel}.state.updating`,{timeout:120000}),
   loc.waitFor(`window.__boundaryCalls.some(e=>e.done&&e.params.datetime===${JSON.stringify(target)})`,{timeout:120000})
  ]);
  const a=await ref.evaluate(`window.__boundaryCalls.findLast(e=>e.done&&e.params.datetime===${JSON.stringify(target)})`);
  const b=await loc.evaluate(`window.__boundaryCalls.findLast(e=>e.done&&e.params.datetime===${JSON.stringify(target)})`);
  const expected=await reference('/predict/profection',a.params);
  const result=expected.data.Result??expected.data;
  const diff=exactDifferences(result,b.response?.Result);
  const sun=result.chart.objects.find(x=>x.id==='Sun').lon;
  await loc.waitFor(`Math.abs(Number(document.querySelector('[data-chart="小限"][data-body="Sun"]')?.dataset.longitude)-${sun})<0.000001`,{timeout:120000,label:'rendered solar longitude'});
  const referenceSun=await ref.evaluate(`${panel}.state.dirChart.chart.objects.find(x=>x.id==='Sun').lon`);
  const renderedSun=await loc.evaluate(`Number(document.querySelector('[data-chart="小限"][data-body="Sun"]').dataset.longitude)`);
  const item={target,referenceParams:a.params,localParams:b.params,status:b.status,diff,referenceSun,renderedSun,expectedSun:sun};
  report.push(item);console.log(JSON.stringify({target,differences:diff.count,referenceSun,renderedSun}));
  if(expected.status!==200||b.status!==200||b.response?.ResultCode!==0||diff.count||referenceSun!==sun)throw Error(`boundary UI mismatch ${target}`);
 }
}finally{
 await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));
 await Promise.all([ref.close(),loc.close()]);
}
