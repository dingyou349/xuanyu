// Inspect the reference and local location dialogs with the same natal chart.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-probe-v313';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5367';
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'location-probe-v313',name:'地点对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const snapshot=`(()=>{const e=[...document.querySelectorAll('[role=dialog],.ant-modal')].find(x=>x.getBoundingClientRect().width&&x.innerText.includes('经纬度查找'));if(!e)return null;const rect=x=>{const r=x.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {text:e.innerText,rect:rect(e),inputs:[...e.querySelectorAll('input')].map(x=>({placeholder:x.placeholder,aria:x.getAttribute('aria-label'),value:x.value,rect:rect(x)})),buttons:[...e.querySelectorAll('button')].map(x=>({text:x.innerText,aria:x.getAttribute('aria-label'),rect:rect(x)})),html:e.outerHTML.slice(0,30000)}})()`;
const styleSnapshot=(reference)=>`(()=>{const dialog=[...document.querySelectorAll('[role=dialog],.ant-modal')].find(x=>x.getBoundingClientRect().width&&x.innerText.includes('经纬度查找'));const sel=${JSON.stringify(reference?{sheet:'.ant-modal-content',header:'.ant-modal-header',summary:'[class^="head___"]',zone:'[class^="tzInfo___"]',body:'[class^="body___"]',side:'[class^="side___"]',citySearch:'.ant-input-affix-wrapper',cities:'[class^="cityList___"]',city:'[class^="cityItem___"]',map:'[class^="mapWrap___"]',footer:'.ant-modal-footer'}:{sheet:'.return-location-sheet',header:'.return-location-header',summary:'.return-location-summary',zone:'.return-location-zone',body:'.return-location-body',side:'.return-location-side',citySearch:'.return-city-search',cities:'.return-location-cities',city:'.return-location-cities button',map:'.return-location-map',footer:'.return-location-footer'})};const result={};for(const [key,selector] of Object.entries(sel)){const e=dialog.querySelector(selector);if(!e){result[key]=null;continue}const r=e.getBoundingClientRect(),s=getComputedStyle(e);result[key]={rect:{x:r.x,y:r.y,width:r.width,height:r.height},color:s.color,background:s.backgroundColor,border:s.borderColor,font:s.fontSize,line:s.lineHeight,padding:s.padding,box:s.boxSizing}}for(const label of ['应用','同意并加载地图','确定']){const e=[...dialog.querySelectorAll('button')].find(x=>x.textContent.replace(/\\s/g,'')===label);if(!e)continue;const r=e.getBoundingClientRect(),s=getComputedStyle(e);result[label]={rect:{x:r.x,y:r.y,width:r.width,height:r.height},color:s.color,background:s.backgroundColor,border:s.borderColor,font:s.fontSize,line:s.lineHeight,padding:s.padding}}return result})()`;
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen})]);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="solarreturn"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await Promise.all([ref.waitFor(`!![...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000})]);
 await ref.evaluate(`([...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`);await local.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);
 await Promise.all([ref.waitFor(`!!${snapshot}`,{timeout:120000}),local.waitFor(`!!${snapshot}`,{timeout:120000})]);await pause(1200);
 const data={reference:await ref.evaluate(snapshot),local:await local.evaluate(snapshot)};
 data.styles={};
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  await pause(800);data.styles[theme]={reference:await ref.evaluate(styleSnapshot(true)),local:await local.evaluate(styleSnapshot(false))};
  const zoneMeasure=(reference)=>`(()=>{const e=document.querySelector(${JSON.stringify(reference?'[class*="tzSelect___"]':'[aria-label="地点时区"]')}),r=e.getBoundingClientRect(),s=getComputedStyle(e);return {rect:r.toJSON(),padding:s.padding,font:s.fontSize,line:s.lineHeight,appearance:s.appearance}})()`;
  data.styles[theme].zoneSelect={reference:await ref.evaluate(zoneMeasure(true)),local:await local.evaluate(zoneMeasure(false))};
  const {reference:a,local:b,zoneSelect}=data.styles[theme];
  for(const key of ['sheet','summary','body','citySearch','cities','city','map','footer','应用','同意并加载地图','确定']){
   for(const axis of ['x','y','width','height'])if(Math.abs(a[key].rect[axis]-b[key].rect[axis])>2.5)throw Error(`${theme} ${key}.${axis}: reference ${a[key].rect[axis]}, local ${b[key].rect[axis]}`);
  }
  for(const key of ['sheet','summary','cities','city','应用','同意并加载地图','确定'])for(const property of ['color','background'])if(a[key][property]!==b[key][property])throw Error(`${theme} ${key}.${property}: reference ${a[key][property]}, local ${b[key][property]}`);
  if(parseFloat(zoneSelect.local.padding)!==0||Math.abs(zoneSelect.reference.rect.height-zoneSelect.local.rect.height)>1)throw Error(`${theme}: location timezone select clips its text`);
  await Promise.all([ref.screenshot(`${out}/reference-${theme}.png`),local.screenshot(`${out}/local-${theme}.png`)]);
 }
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`),writeFile(`${out}/report.json`,JSON.stringify(data,null,2))]);
 console.log(JSON.stringify({reference:{text:data.reference.text,rect:data.reference.rect,inputs:data.reference.inputs,buttons:data.reference.buttons.slice(-4)},local:{text:data.local.text,rect:data.local.rect,inputs:data.local.inputs,buttons:data.local.buttons.slice(-4)}}));
}finally{await Promise.all([ref.close(),local.close()]);}
