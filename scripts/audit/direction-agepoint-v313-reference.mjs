// Compare the rendered 3.13 reference and local desktop pages on the same natal chart.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const output='.artifacts/direction-agepoint-v313-reference';await mkdir(output,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-agepoint"]')`;
const profile={id:'agepoint-ref',name:'年龄点对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const report={};
try{
 const build=await (await fetch('http://127.0.0.1:8002/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error(`Unexpected installed reference build ${build.commit}`);
 report.referenceBuild=build;
 await ref.navigate('http://127.0.0.1:8002/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="agepoint"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="agepoint"] [role="tab"]').click();true`);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5208'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate('http://127.0.0.1:5208/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='年龄推进点')).click();true`);
 await Promise.all([
  ref.waitFor(`${rp}?.querySelectorAll('tbody tr').length===73`,{timeout:120000,label:'reference agepoint table'}),
  local.waitFor(`document.querySelectorAll('.direction-agepoint tbody tr').length===73`,{timeout:120000,label:'local agepoint table'}),
 ]);await pause(500);
 const readRef=`(()=>({rows:[...${rp}.querySelectorAll('tbody tr')].map(r=>[...r.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,''))),text:${rp}.innerText.slice(0,1000)}))()`;
 const readLocal=`(()=>({rows:[...document.querySelectorAll('.direction-agepoint tbody tr')].map(r=>[...r.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,''))),text:document.querySelector('.direction-agepoint').innerText.slice(0,1000)}))()`;
 const [a,b]=await Promise.all([ref.evaluate(readRef),local.evaluate(readLocal)]);
 report.referenceRows=a.rows;report.localRows=b.rows;report.referenceText=a.text;report.localText=b.text;
 report.firstDifference=a.rows.findIndex((r,i)=>JSON.stringify(r)!==JSON.stringify(b.rows[i]));
 await Promise.all([ref.screenshot(output+'/reference.png'),local.screenshot(output+'/local.png')]);
 console.log(JSON.stringify({referenceCount:a.rows.length,localCount:b.rows.length,firstDifference:report.firstDifference,reference:a.rows[report.firstDifference],local:b.rows[report.firstDifference]}));
 if(report.firstDifference!==-1||a.rows.length!==b.rows.length)throw Error('reference and local rows differ');
}catch(error){report.failure=String(error);console.error(report.failure);throw error;}
finally{await writeFile(output+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
