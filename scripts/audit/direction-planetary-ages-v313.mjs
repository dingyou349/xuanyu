import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_AGES_OUT||'.artifacts/direction-planetary-ages-v313';
const web=process.env.HOROSA_AGES_WEB||'http://127.0.0.1:5223';
const theme=process.env.HOROSA_AGES_THEME||'dark';
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refTable=`[...document.querySelectorAll('table')].find(t=>t.innerText.includes('极大年'))`;
const localTable=`document.querySelector('.planetary-year-table table')`;
const read=(side)=>`(()=>{const table=${side==='ref'?refTable:localTable};const bands=[...document.querySelectorAll('${side==='ref'?'.horosa-age-band':'.planetary-ages-bands li'}')];return {bands:bands.map(e=>e.innerText.trim()),rows:[...table.querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.innerText.trim())),current:[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/^当前年龄：约/.test(e.innerText||'')).map(e=>e.innerText),selected:${side==='ref'?`document.querySelector('input[value="least"]')?.closest('.ant-radio-group')?.querySelector('input:checked')?.value`:`document.querySelector('.planetary-year-options button[aria-pressed="true"]')?.textContent`},width:innerWidth,pageWidth:document.documentElement.scrollWidth,hasChart:!!document.querySelector('${side==='ref'?'svg':'.planetary-ages-chart svg'}')}})()`;
const clickLocalTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const localOpen=async()=>{
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);
 await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"][role="dialog"]')`);
};
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'planetary-ages-v313-audit',name:'行星年龄对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss')==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryages"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="planetaryages"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-age-band').length===7&&(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{showAstroMeaning:0}});true`);
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(clickLocalTab('行星年龄'));
 await local.waitFor(`!!document.querySelector('.planetary-ages-chart svg')`,{timeout:90000});await pause(300);
 const original=await ref.evaluate(read('ref')),actual=await local.evaluate(read('local'));
 const referenceObjects=await ref.evaluate(`(${props}).astro.chartObj.chart.objects`);
 const selected=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','North Node','South Node','Pars Fortuna','Asc','MC'];
 const names={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星','North Node':'北交点','South Node':'南交点','Pars Fortuna':'福点',Asc:'上升',MC:'天顶'};
 const signs=['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];
 const expectedPositions=referenceObjects.filter(p=>selected.includes(p.id)&&Number.isFinite(p.lon)).sort((a,b)=>a.lon-b.lon).map(p=>{
  const lon=((p.lon%360)+360)%360,value=Number.isFinite(p.signlon)?p.signlon:lon%30,seconds=Math.round(Math.abs(value)*3600);
  const motion=p.stationState==='S'?'留驻':p.stationState==='D'?'顺行留后':p.movedir==='Retrograde'||(Number.isFinite(p.lonspeed)&&p.lonspeed<0)?'逆行':'';
  return [names[p.id],`${signs[Math.floor(lon/30)]} ${Math.floor(seconds/3600)}º ${Math.floor(seconds%3600/60)}′${motion?' '+motion:''}`];
 });
 await ref.screenshot(out+'/reference-1440.png');await local.screenshot(out+'/local-1440.png');
 const settings=[];
 await ref.evaluate(`document.querySelector('input[value="mean"]').click();true`);
 for(const [value,label] of [['least','小年'],['mean','中年'],['greater','大年'],['greatest','极大']]){
  await ref.evaluate(`document.querySelector('input[value="${value}"]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.planetary-year-options button')].find(e=>e.textContent==='${label}')).click();true`);
  const r=await ref.evaluate(`(()=>({setting:JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values.yearBand,active:[...${refTable}.querySelectorAll('tbody tr')].map(row=>[...row.querySelectorAll('td')].slice(1).map((cell,i)=>getComputedStyle(cell.firstElementChild||cell).fontWeight>=700?i:-1).filter(i=>i>=0))}))()`);
  const l=await local.evaluate(`(()=>({setting:JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values.yearBand,active:[...${localTable}.querySelectorAll('tbody tr')].map(row=>[...row.querySelectorAll('td')].map((cell,i)=>cell.dataset.active==='true'?i:-1).filter(i=>i>=0))}))()`);
  const refresh=`(()=>{const detail={module:'planetaryages'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
  const [referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate(refresh),local.evaluate(refresh)]);
  if(!referenceSnapshot||referenceSnapshot!==localSnapshot)throw Error(`Snapshot mismatch for ${value}: ${JSON.stringify({referenceSnapshot,localSnapshot})}`);
  settings.push({value,reference:r,local:l,snapshot:referenceSnapshot});
 }
 await local.evaluate(clickLocalTab('129年系统'));await local.evaluate(clickLocalTab('行星年龄'));
 await local.waitFor(`!!document.querySelector('.planetary-ages-chart svg')`);
 const reopen=await local.evaluate(`document.querySelector('.planetary-year-options button[aria-pressed="true"]').textContent`);

 await ref.evaluate(`([...document.querySelectorAll('button')].find(e=>e.innerText.trim()==='设置')).click();true`);
 await ref.waitFor(`!!document.querySelector('[data-menu-id$="selectchartdisplay"]')`);
 await ref.evaluate(`document.querySelector('[data-menu-id$="selectchartdisplay"]').click();true`);
 await ref.waitFor(`!!document.querySelector('.horosa-selector-label')`);
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-selector-label')].find(x=>x.textContent.replace(/※/g,'').trim()==='是否显示星 / 宫 / 座 / 相释义');e.closest('button').click();return true})()`);
 await ref.waitFor(`(${props}).app.showAstroMeaning===1`);
 await ref.evaluate(`document.querySelector('.ant-drawer-close')?.click();true`);await pause(200);
 const rp=await ref.evaluate(`(()=>{const e=document.querySelectorAll('.horosa-age-glyph')[3].querySelector('[style*="cursor"]')||document.querySelectorAll('.horosa-age-glyph')[3];e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await ref.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:rp.x,y:rp.y});await ref.waitFor(`!!document.querySelector('.ant-popover-inner-content')`,{timeout:12000});
 const refTip=await ref.evaluate(`document.querySelector('.ant-popover-inner-content').innerText`);

 await localOpen();await local.evaluate(`(()=>{const e=[...document.querySelector('[aria-label="星盘设置"][role="dialog"]').querySelectorAll('label')].find(x=>x.textContent.trim()==='是否显示星 / 宫 / 座 / 相释义');e.querySelector('input').click();return true})()`);
 await local.evaluate(`document.querySelector('[aria-label="星盘设置"][role="dialog"] [aria-label="关闭抽屉"]').click();true`);
 const lp=await local.evaluate(`(()=>{const e=document.querySelector('[data-age-planet="Sun"] .planetary-age-glyph');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:lp.x,y:lp.y});await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
 const localTip=await local.evaluate(`document.querySelector('.astro-meaning-tooltip').innerText.replace(/^×\\n/,'')`);
 await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
 if(theme==='light'){
  await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);
  await local.waitFor(`document.documentElement.getAttribute('data-theme')==='paper'`);
 }
 const mobile={};
 for(const width of [320,390,768]){
  await local.resize(width,844);await pause(300);
  const touches=[];
  for(const [value,label,index] of [['least','小年',0],['mean','中年',1],['greater','大年',2],['greatest','极大',3]]){
   const point=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.planetary-year-options button')].find(e=>e.textContent==='${label}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const state=await local.evaluate(`(()=>({selected:document.querySelector('.planetary-year-options button[aria-pressed="true"]')?.textContent,stored:JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values.yearBand,active:[...document.querySelectorAll('.planetary-year-table tbody tr')].map(r=>[...r.querySelectorAll('td')].findIndex(c=>c.dataset.active==='true'))}))()`);
   touches.push({value,label,index,point,state});
  }
  if(width<768){
   const target=await local.evaluate(`(()=>{const e=document.querySelector('[data-age-planet="Sun"] .planetary-age-glyph');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[target]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
  }
  mobile[width]=await local.evaluate(`(()=>{const r=${read('local')},tip=document.querySelector('.astro-meaning-tooltip')?.getBoundingClientRect(),table=${localTable}.getBoundingClientRect(),wrap=document.querySelector('.planetary-year-table'),svg=document.querySelector('.planetary-ages-chart svg'),wheel=svg.getBoundingClientRect(),overflowingCells=[...${localTable}.querySelectorAll('th,td')].filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.textContent.trim());return {...r,theme:document.documentElement.getAttribute('data-theme'),tip:tip?{left:tip.left,right:tip.right,top:tip.top,bottom:tip.bottom}:null,table:{left:table.left,right:table.right,clientWidth:wrap.clientWidth,scrollWidth:wrap.scrollWidth,overflowingCells},wheel:{left:wheel.left,right:wheel.right,stroke:getComputedStyle(svg.querySelector('circle')).stroke,background:getComputedStyle(svg).backgroundColor,filter:getComputedStyle(svg).filter},height:innerHeight,positionControl:!!document.querySelector('.return-mobile-positions')}})()`);
  mobile[width].touches=touches;
  await local.screenshot(`${out}/local-${width}.png`);
  if(width<768)await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
  if(width<768){
   const point=await local.evaluate(`(()=>{const e=document.querySelector('.return-mobile-positions summary');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,height:r.height}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   mobile[width].positions=await local.evaluate(`(()=>{const e=document.querySelector('.return-mobile-positions');return {open:e.open,heading:e.querySelector('h4')?.innerText,rows:[...e.querySelectorAll('li')].map(x=>[...x.querySelectorAll('span')].map(s=>s.innerText.trim()))}})()`);
   mobile[width].positions.point=point;
   await local.screenshot(`${out}/local-positions-${width}.png`);
   if(width===320){
    const readPositions=`(()=>{const e=document.querySelector('.return-mobile-positions');return {message:e.innerText,rows:[...e.querySelectorAll('li')].map(x=>[...x.querySelectorAll('span')].map(s=>s.innerText.trim()))}})()`;
    const setDisplay=flags=>`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`;
    const flags=[1,2,16,32,128,8192,256];
    await local.evaluate(setDisplay(flags.filter(x=>x!==8192)));await pause(100);
    const noDegrees=await local.evaluate(readPositions);
    await local.evaluate(setDisplay(flags.filter(x=>x!==1)));await pause(100);
    const noPlanets=await local.evaluate(readPositions);
    await local.evaluate(setDisplay(flags));
    await local.evaluate(`localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun','Moon']));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));true`);await pause(100);
    const selectedOnly=await local.evaluate(readPositions);
    await local.evaluate(`localStorage.removeItem('horosa.astro.visibleStars');window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));true`);
    mobile[width].positions.options={noDegrees,noPlanets,selectedOnly};
   }
   await local.evaluate(`document.querySelector('.return-mobile-positions').open=false;true`);
  }
  await local.evaluate(`document.querySelector('.planetary-ages-chart').scrollIntoView({block:'center'});true`);await pause(100);
  await local.screenshot(`${out}/local-wheel-${width}.png`);
  await local.evaluate(`document.querySelector('.planetary-year-table').scrollIntoView({block:'center'});true`);await pause(100);
  await local.screenshot(`${out}/local-table-${width}.png`);
 }
 const report={original,actual,settings,reopen,refTip,localTip,referenceObjects,expectedPositions,mobile};await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({bandsEqual:JSON.stringify(original.bands)===JSON.stringify(actual.bands),rowsEqual:JSON.stringify(original.rows)===JSON.stringify(actual.rows),originalCurrent:original.current,localCurrent:actual.current,settings,reopen,tipEqual:refTip===localTip,refTip,localTip,mobile},null,2));
 if(JSON.stringify(original.bands)!==JSON.stringify(actual.bands)||JSON.stringify(original.rows)!==JSON.stringify(actual.rows)||JSON.stringify(original.current)!==JSON.stringify(actual.current)||refTip!==localTip||reopen!=='极大'||settings.some(({value,reference,local},index)=>reference.setting!==value||local.setting!==value||reference.active.some(a=>JSON.stringify(a)!==JSON.stringify([index]))||local.active.some(a=>JSON.stringify(a)!==JSON.stringify([index]))))throw Error('Reference comparison failed');
 if(Object.values(mobile).some(v=>v.pageWidth>v.width+1||v.table.left<0||v.table.right>v.width+1||v.table.overflowingCells.length||!v.hasChart||!v.positionControl||(v.tip&&(v.tip.left<0||v.tip.top<0||v.tip.right>v.width+1||v.tip.bottom>v.height+1))))throw Error('Mobile layout failed');
 if(Object.values(mobile).some(v=>v.touches.some(t=>t.point.height<44||t.state.selected!==t.label||t.state.stored!==t.value||t.state.active.some(i=>i!==t.index))))throw Error('Mobile year band touch failed');
 if(Object.values(mobile).some(v=>v.theme!==(theme==='light'?'paper':'ink')||v.wheel.left<0||v.wheel.right>v.width+1||v.wheel.stroke!==(theme==='light'?'rgb(59, 59, 59)':'rgb(168, 136, 85)')||v.wheel.background!=='rgba(0, 0, 0, 0)'||v.wheel.filter!=='none'))throw Error('Mobile wheel theme failed');
 if([mobile[320],mobile[390]].some(v=>v.positions.point.height<44||!v.positions.open||v.positions.heading!=='原命盘'||JSON.stringify(v.positions.rows)!==JSON.stringify(expectedPositions)))throw Error('Mobile positions failed');
 const positionOptions=mobile[320].positions.options;
 const withoutDegrees=expectedPositions.map(([name,value])=>[name,value.endsWith('逆行')?'逆行':value.endsWith('留驻')?'留驻':value.endsWith('顺行留后')?'顺行留后':'']);
 if(JSON.stringify(positionOptions.noDegrees.rows)!==JSON.stringify(withoutDegrees)||positionOptions.noPlanets.rows.length||!positionOptions.noPlanets.message.includes('当前没有显示的星体')||JSON.stringify(positionOptions.selectedOnly.rows)!==JSON.stringify(expectedPositions.filter(([name])=>['太阳','月亮'].includes(name))))throw Error('Mobile position display options failed');
}finally{await ref.close();await local.close()}
