import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const profiles={
 default:{date:'1990-01-01',time:'12:00:00'},
 water_day:{date:'1990-07-01',time:'12:00:00',expectedSect:'昼',expectedSign:'巨蟹'},
 water_night:{date:'1990-01-01',time:'23:00:00',expectedSect:'夜',expectedSign:'双鱼'},
};
const profileName=process.argv[2]||'default',profileData=profiles[profileName];
if(!profileData)throw Error('Unknown audit profile');
const birth=`${profileData.date} ${profileData.time}`;
const out=profileName==='default'?'.artifacts/direction-triplicity-v313':`.artifacts/direction-triplicity-v313-${profileName}`;await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-triplicityrulers"]')`;
const localTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const refRead=`(()=>{const p=${refPanel};const cards=[...p.querySelectorAll('div')].filter(e=>e.style.borderLeft?.startsWith('3px solid'));const house=[...p.querySelectorAll('div')].find(e=>e.children.length===12&&e.firstElementChild?.textContent.startsWith('1宫'));return {cards:cards.map(e=>({head:[...e.children[0].children[0].children].slice(1).map(x=>x.textContent.trim()),age:e.children[0].children[1].textContent.trim(),details:[...e.children[1].children].map(x=>x.textContent.trim())})),houses:[...house.children].map(e=>[...e.children].map(x=>x.textContent.trim()))}})()`;
const localRead=`(()=>{const p=document.querySelector('.triplicity-panel');return {cards:[...p.querySelectorAll('.triplicity-period')].map(e=>({head:[...e.querySelector('.triplicity-ruler').children].slice(1).map(x=>x.textContent.trim()),age:e.querySelector('.triplicity-age').textContent.trim(),details:[...e.querySelector('.triplicity-period-detail').children].map(x=>x.textContent.trim())})),houses:[...p.querySelectorAll('.triplicity-house-significations > div')].map(e=>[...e.children].map(x=>x.textContent.trim()))}})()`;
const refreshSnapshot=`(()=>{const detail={module:'triplicityrulers'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const equal=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(`${label}: ${JSON.stringify({reference:a,local:b})}`)};
async function typeValue(browser,selector,value){
 await browser.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'center'});e.focus();e.select();return true})()`);
 await browser.send('Input.insertText',{text:String(value)});await pause(200);
 await browser.evaluate(`(${selector}).blur();true`);await pause(300);
}
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:`triplicity-v313-${profileName}`,name:'三分主星对照',gender:'male',date:profileData.date,time:profileData.time,zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss')===${JSON.stringify(birth)}`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="triplicityrulers"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="triplicityrulers"] [role="tab"]').click();true`);
 await ref.waitFor(`${refPanel}?.innerText.includes('逐宫三分主星象征')&&(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}`,{timeout:90000});
 await local.navigate('http://127.0.0.1:5223/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(localTab('三分主星'));await local.waitFor(`!!document.querySelector('.triplicity-period')`,{timeout:90000});
 if(profileData.expectedSign){
  const sects=await Promise.all([ref.evaluate(`${refPanel}.innerText`),local.evaluate(`document.querySelector('.triplicity-sect').innerText`)]);
  if(sects.some(s=>!s.includes(profileData.expectedSect+'生盘')||!s.includes(profileData.expectedSign)))throw Error(`Expected water luminary on both pages: ${JSON.stringify(sects)}`);
 }
 await pause(300);await ref.screenshot(out+'/reference-1440.png');await local.screenshot(out+'/local-1440.png');
 const combinations=[];
 for(const [i,system] of ['Dorothean','Ptolemaic','PtolemaicWaterVariant'].entries())for(const [j,division] of ['thirds','halves'].entries()){
  await ref.evaluate(`${refPanel}.querySelector('input[value="${system}"]').click();true`);
  await local.evaluate(`document.querySelectorAll('.triplicity-system-options button')[${i}].click();true`);
  const current=await ref.evaluate(`${refPanel}.querySelector('.ant-select-selection-item').textContent`);
  if((j===0&&!current.startsWith('三分'))||(j===1&&!current.startsWith('两分'))){
   await ref.evaluate(`${refPanel}.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);await pause(100);
   await ref.evaluate(`document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')[${j}].click();true`);
  }
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="三分主星人生划分"]');e.value='${division}';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(200);
  const r=await ref.evaluate(refRead),l=await local.evaluate(localRead);equal(r,l,`${system} ${division}`);
  const [referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate(refreshSnapshot),local.evaluate(refreshSnapshot)]);
  if(!referenceSnapshot||!localSnapshot)throw Error(`${system} ${division}: snapshot missing`);
  equal(referenceSnapshot,localSnapshot,`${system} ${division} snapshot`);
  combinations.push({system,division,cards:r.cards,snapshot:referenceSnapshot});
 }
 if(profileData.expectedSign){
  const standard=combinations.find(c=>c.system==='Ptolemaic'&&c.division==='halves');
  const variant=combinations.find(c=>c.system==='PtolemaicWaterVariant'&&c.division==='halves');
  if(JSON.stringify(standard.cards)===JSON.stringify(variant.cards))throw Error('Water variant did not change the displayed periods');
 }
 await typeValue(ref,`${refPanel}.querySelector('input[role="spinbutton"]')`,75.5);
 await typeValue(local,`document.querySelector('[aria-label="三分主星年限"]')`,75.5);
 const fraction={reference:await ref.evaluate(refRead),local:await local.evaluate(localRead)};equal(fraction.reference,fraction.local,'fractional lifespan');
 const stored={reference:await ref.evaluate(`JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values`),local:await local.evaluate(`JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values`)};
 if(stored.reference.triplicityDivision!=='halves'||stored.local.triplicityDivision!=='halves'||stored.reference.triplicityLifespan!==75.5||stored.local.triplicityLifespan!==75.5||stored.local.triplicitySystem)throw Error('Persistence values differ');
 await local.evaluate(localTab('129年系统'));await local.evaluate(localTab('三分主星'));await local.waitFor(`!!document.querySelector('.triplicity-period')`);
 const restored=await local.evaluate(`({system:document.querySelector('.triplicity-system-options button[aria-pressed=true]').textContent,division:document.querySelector('[aria-label="三分主星人生划分"]').value,lifespan:document.querySelector('[aria-label="三分主星年限"]').value})`);
 if(restored.system!=='多罗特三主（昼/夜/共同）'||restored.division!=='halves'||restored.lifespan!=='75.5')throw Error(`Reopen state ${JSON.stringify(restored)}`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);
 await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"][role="dialog"]')`);
 await local.evaluate(`(()=>{const e=[...document.querySelector('[aria-label="星盘设置"][role="dialog"]').querySelectorAll('label')].find(x=>x.textContent.trim()==='是否显示星 / 宫 / 座 / 相释义');e.querySelector('input').click();return true})()`);
 await local.evaluate(`document.querySelector('[aria-label="星盘设置"][role="dialog"] [aria-label="关闭抽屉"]').click();true`);
 const mobile={};
 for(const width of [320,390,768]){
  await local.resize(width,844);await pause(300);
  await local.evaluate(`document.querySelector('.triplicity-system-options').scrollIntoView({block:'center'});true`);await pause(100);
  await local.screenshot(`${out}/controls-${width}.png`);
  if(width<768){
   const target=await local.evaluate(`(()=>{const e=document.querySelectorAll('.triplicity-system-options button')[1];const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[target]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await local.waitFor(`document.querySelectorAll('.triplicity-system-options button')[1].getAttribute('aria-pressed')==='true'`);
   const tipPoint=await local.evaluate(`(()=>{const e=document.querySelector('.triplicity-glyph');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[tipPoint]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
  }
  mobile[width]=await local.evaluate(`(()=>{const p=document.querySelector('.triplicity-panel'),tip=document.querySelector('.astro-meaning-tooltip')?.getBoundingClientRect();const controls=[...p.querySelectorAll('.triplicity-system-options button,.triplicity-controls select,.triplicity-controls input')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);let labelWidth=0;if(e.tagName==='SELECT'){const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;labelWidth=Math.max(...[...e.options].map(o=>ctx.measureText(o.textContent).width));}return {left:r.left,right:r.right,width:r.width,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,labelWidth}});return {width:innerWidth,height:innerHeight,pageWidth:document.documentElement.scrollWidth,cards:p.querySelectorAll('.triplicity-period').length,houses:p.querySelectorAll('.triplicity-house-significations > div').length,controls,tip:tip?{left:tip.left,right:tip.right,top:tip.top,bottom:tip.bottom}:null}})()`);
  await local.screenshot(`${out}/local-${width}.png`);
  if(width<768)await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
 }
 const report={profile:profileName,birth,combinations,fraction,stored,restored,mobile};await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 if(Object.values(mobile).some(v=>v.pageWidth>v.width+1||v.cards<1||v.houses!==12||v.controls.some(c=>c.left<0||c.right>v.width+1||c.width===0||c.scrollWidth>c.clientWidth+1||c.labelWidth>c.clientWidth-30)||(v.tip&&(v.tip.left<0||v.tip.top<0||v.tip.right>v.width+1||v.tip.bottom>v.height+1))))throw Error('Mobile layout has clipped controls or content');
 console.log(JSON.stringify({combinations:combinations.length,stored,restored,mobile},null,2));
}finally{await ref.close();await local.close()}
