// Compare automatic and manually overridden non-whole-hour timezone previews.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5368';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-quarter-zone-v313';
await mkdir(out,{recursive:true});
const profile={id:'location-quarter-zone-v313',name:'非整点时区对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const refSummary=`(()=>{const e=document.querySelector('[class*="tzInfo___"]');return {text:e.innerText.replace(/\\s+/g,' ').trim(),selected:e.querySelector('.ant-select-selection-item')?.innerText}})()`;
const localSummary=`(()=>{const e=document.querySelector('.return-location-zone'),s=e.querySelector('[aria-label="地点时区"]');return {text:e.innerText.replace(/\\s+/g,' ').trim(),selected:s?.innerText,value:s?.getAttribute('data-value')}})()`;
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen})]);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="solarreturn"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳返照')).click();true`);
 await Promise.all([ref.waitFor(`!![...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000})]);
 await ref.evaluate(`([...document.querySelectorAll('[id$="-panel-solarreturn"] button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`);await local.evaluate(`document.querySelector('[aria-label="返照地点选择"]').click();true`);await pause(600);
 const setManual=(reference)=>`(()=>{const root=document.querySelector(${JSON.stringify(reference?'.ant-modal-content':'.return-location-sheet')});const inputs=[...root.querySelectorAll('input')];for(const [placeholder,value] of [['经度','85.324'],['纬度','27.7172']]){const e=inputs.find(x=>x.placeholder===placeholder);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}))}([...root.querySelectorAll('button')].find(x=>x.innerText.replace(/\\s/g,'')==='应用')).click();return true})()`;
 await Promise.all([ref.evaluate(setManual(true)),local.evaluate(setManual(false))]);await pause(500);
 const auto={reference:await ref.evaluate(refSummary),local:await local.evaluate(localSummary)};
 await ref.evaluate(`document.querySelector('[class*="tzSelect___"] .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);await pause(400);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.title.includes('UTC+01:00'))).click();true`);
 await chooseXQSelect(local,'地点时区','+01:00');await pause(300);
 const manual={reference:await ref.evaluate(refSummary),local:await local.evaluate(localSummary)};
 await ref.evaluate(`([...document.querySelectorAll('.ant-modal-content button')].find(e=>e.innerText.replace(/\\s/g,'')==='自动')).click();true`);await local.evaluate(`([...document.querySelectorAll('.return-location-sheet button')].find(e=>e.innerText.replace(/\\s/g,'')==='自动')).click();true`);await pause(300);
 const restored={reference:await ref.evaluate(refSummary),local:await local.evaluate(localSummary)};
 const result={auto,manual,restored};await writeFile(`${out}/report.json`,JSON.stringify(result,null,2));
 for(const phase of ['auto','manual','restored']){const expected=phase==='manual'?'+01:00':'+05:45';if(!result[phase].reference.selected.includes(expected)||!result[phase].local.selected.includes(expected))throw Error(`${phase} differs: ${JSON.stringify(result)}`);}
 console.log(JSON.stringify(result));
}finally{await Promise.all([ref.close(),local.close()]);}
