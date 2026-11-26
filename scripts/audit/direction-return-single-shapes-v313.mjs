// Compare visible strokes on predictive single wheels against the installed 3.13 UI.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { chooseXQSelect } from './lib/xq-select.mjs';
import { exactDifferences } from './lib/reference-client.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const web = process.env.HOROSA_RETURN_WEB || 'http://127.0.0.1:5368';
const out = process.env.HOROSA_RETURN_SHAPES_OUT || 'C:/Users/mi/AppData/Local/Temp/horosa-return-single-shapes-v313';
const width = Number(process.env.HOROSA_RETURN_WIDTH || 1440);
const hsys = Number(process.env.HOROSA_RETURN_HSYS ?? 1);
const selected = process.env.HOROSA_RETURN_TECHNIQUE;
const techniques = [
  { key: 'solarreturn', name: '太阳返照', views: ['返照盘', '原命盘'] },
  { key: 'lunarreturn', name: '月亮返照', views: ['返照盘', '原命盘', '第二返照盘'] },
  { key: 'givenyear', name: '流年法', views: ['天象盘', '原命盘'] },
].filter(tech => !selected || selected === tech.key);
if (!techniques.length || !Number.isFinite(width) || !Number.isInteger(hsys) || hsys < 0 || hsys > 24) throw Error('Invalid technique, width, or house system');
const profile = { id: 'return-single-shapes-v313', name: '返照单盘线条对照', gender: 'male', date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, createdAt: 1, updatedAt: 1 };
const props = `(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const base = [1, 2, 16, 32, 128, 8192, 256];
const states = [
  ['default', base], ['no-planets', base.filter(x => x !== 1)],
  ['no-angles', base.filter(x => x !== 128)], ['no-aspects', base.filter(x => x !== 2)],
  ['bounds', [...base, 1024]], ['ticks', [...base, 2048, 4096]], ['su27', [...base, 4]],
  ['no-cusp',base.filter(x=>x!==32)], ['no-degrees',base.filter(x=>x!==8192)],
  ['glyph-only',[...base,33554432]], ['radial-text',base.filter(x=>x!==256)], ['planet-colors',base.filter(x=>x!==16)],
  ['su28',[...base,32768]], ['angular-triad',[...base,4194304]], ['center-hours',[...base,8388608]], ['center-ramc',[...base,16777216]],
].filter(([name]) => !process.env.HOROSA_RETURN_STATE || name === process.env.HOROSA_RETURN_STATE);
const capture = root => `(()=>{
 const root=${root};const svg=[...root.querySelectorAll('svg')].filter(e=>e.getBoundingClientRect().width>200).sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];
 if(!svg)throw Error('Missing visible wheel');const rect=svg.getBoundingClientRect();
 const circle=[...svg.querySelectorAll('circle')].find(e=>!e.closest('defs')&&getComputedStyle(e).stroke!=='none');
 if(!circle)throw Error('Missing wheel center');const center=new DOMPoint(Number(circle.getAttribute('cx')||0),Number(circle.getAttribute('cy')||0)).matrixTransform(circle.getScreenCTM());
 const origin={x:center.x,y:center.y},rootRect=root.getBoundingClientRect();
 const ancestors=[];for(let e=svg;e&&ancestors.length<7;e=e.parentElement){const r=e.getBoundingClientRect(),s=getComputedStyle(e);ancestors.push({tag:e.tagName,className:String(e.className?.baseVal??e.className??''),rect:{x:r.x,y:r.y,width:r.width,height:r.height},backgroundColor:s.backgroundColor,backgroundImage:s.backgroundImage,borderColor:s.borderTopColor,borderWidth:s.borderTopWidth,borderRadius:s.borderRadius,filter:s.filter});}
 const shapes=[...svg.querySelectorAll('line,circle,path,rect,ellipse,polyline,polygon')].filter(e=>!e.closest('defs')).map(e=>{
  const s=getComputedStyle(e),m=e.getScreenCTM();if(!m||s.display==='none'||s.visibility==='hidden'||s.stroke==='none'||s.strokeOpacity==='0')return null;
  let opacity=1;for(let p=e;p&&p!==svg.parentElement;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
  const len=e.getTotalLength();if(!Number.isFinite(len)||len<=0||opacity===0)return null;
  const points=Array.from({length:73},(_,i)=>{const q=e.getPointAtLength(len*i/72).matrixTransform(m);return [q.x-origin.x,q.y-origin.y]});
  return {tag:e.tagName,points,stroke:s.stroke,strokeWidth:parseFloat(s.strokeWidth)*Math.hypot(m.a,m.b),strokeOpacity:Number(s.strokeOpacity),opacity,fill:s.fill,fillOpacity:Number(s.fillOpacity),html:e.outerHTML.slice(0,500)};
 }).filter(Boolean);const texts=[...svg.querySelectorAll('text')].filter(e=>!e.closest('defs')&&e.textContent.trim()).map(e=>{const s=getComputedStyle(e),m=e.getScreenCTM(),p=new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(m);return{text:e.textContent.trim(),x:p.x-origin.x,y:p.y-origin.y,size:parseFloat(s.fontSize)*Math.hypot(m.a,m.b),weight:s.fontWeight,angle:Math.atan2(m.b,m.a)*180/Math.PI,fill:s.fill,stroke:s.stroke,html:e.outerHTML.slice(0,500)}});
 const visible=selector=>[...root.querySelectorAll(selector)].filter(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0}).length;
 return {width:rect.width,height:rect.height,center:{x:center.x-rootRect.x,y:center.y-rootRect.y},root:{x:rootRect.x,y:rootRect.y,width:rootRect.width,height:rootRect.height},ancestors,toolbar:visible('.wheel-toolbar'),legend:visible('.wheel-aspect-legend'),shapes,texts};
})()`;
const bounds = shape => {
  const x = shape.points.map(p => p[0]), y = shape.points.map(p => p[1]);
  return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
};
const distance = (a, b) => {
  const segment = (p, a, b) => { const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy); };
  const one = (x, y) => Math.max(...x.map(p => Math.min(...y.slice(1).map((q, i) => segment(p, y[i], q)))));
  return Math.max(one(a.points, b.points), one(b.points, a.points));
};
const brief = shape => { if (!shape) return null; const { points, ...rest } = shape; return { ...rest, bounds: bounds(shape) }; };
const compare = (reference, local) => {
  const remaining=[...local.shapes],missing=[],different=[];let matched=0,maxDistance=0;
  for(const item of reference.shapes){
    const box=bounds(item),candidates=remaining.map((v,i)=>({v,i,b:bounds(v)})).filter(c=>c.b.every((x,i)=>Math.abs(x-box[i])<4)).map(c=>({...c,d:distance(item,c.v)})).sort((a,b)=>a.d-b.d),match=candidates[0];
    if(!match||match.d>2){missing.push({reference:brief(item),nearest:match?{local:brief(match.v),distance:match.d}:null});continue;}
    remaining.splice(match.i,1);matched++;maxDistance=Math.max(maxDistance,match.d);const other=match.v;
    const emptyFill=f=>f==='none'||f==='rgba(0, 0, 0, 0)';
    const areaFill=item.tag==='line'||other.tag==='line'||(emptyFill(item.fill)&&emptyFill(other.fill))||(item.fill===other.fill&&Math.abs(item.fillOpacity*item.opacity-other.fillOpacity*other.opacity)<=0.05);
    if(item.stroke!==other.stroke||Math.abs(item.strokeWidth-other.strokeWidth)>0.15||Math.abs(item.strokeOpacity*item.opacity-other.strokeOpacity*other.opacity)>0.05||!areaFill)different.push({reference:brief(item),local:brief(other),distance:match.d});
  }
  return {reference:{width:reference.width,height:reference.height,center:reference.center,root:reference.root,ancestors:reference.ancestors,count:reference.shapes.length},local:{width:local.width,height:local.height,center:local.center,root:local.root,ancestors:local.ancestors,count:local.shapes.length},matched,maxDistance,missingCount:missing.length,differentCount:different.length,extraCount:remaining.length,missing:missing.slice(0,12),different:different.slice(0,12),extra:remaining.slice(0,12).map(brief)};
};
const surfaceErrors=(reference,local)=>{
 const errors=[],source=reference.ancestors.find(x=>x.className.includes('ant-tabs-content-holder')),target=local.ancestors.find(x=>x.className.includes('pc-astro-wheel-container'));
 if(!source||!target)return ['Missing surface'];
 for(const key of ['backgroundColor','borderColor','borderWidth','borderRadius'])if(source[key]!==target[key])errors.push(`${key}: ${source[key]} / ${target[key]}`);
 const gradient=s=>s.replace(/, none$/,'');
 const expected=`${gradient(reference.ancestors[0].backgroundImage)}, ${gradient(source.backgroundImage)}`;
 if(gradient(target.backgroundImage)!==expected)errors.push(`backgroundImage: ${expected} / ${target.backgroundImage}`);
 if(local.ancestors[0].backgroundImage!=='none'||local.ancestors[0].filter!=='none')errors.push('SVG background or shadow obscures the theme surface');
 if(local.toolbar!==1||local.legend)errors.push(`missing desktop toolbar or extra legend: toolbar=${local.toolbar}, legend=${local.legend}`);
 return errors;
};
const compareText=(reference,local)=>{
 const remaining=[...local.texts],missing=[],different=[];
 for(const item of reference.texts){const match=remaining.map((v,i)=>({v,i,d:Math.hypot(v.x-item.x,v.y-item.y)})).filter(x=>x.v.text===item.text).sort((a,b)=>a.d-b.d)[0];if(!match){missing.push(item);continue}remaining.splice(match.i,1);const other=match.v,angle=Math.abs(((item.angle-other.angle+540)%360)-180);if(match.d>2||Math.abs(item.size-other.size)>1||angle>1||item.fill!==other.fill||item.stroke!==other.stroke||item.weight!==other.weight)different.push({reference:item,local:other,distance:match.d,angle});}
 return {reference:reference.texts.length,local:local.texts.length,missingCount:missing.length,differentCount:different.length,extraCount:remaining.length,missing:missing.slice(0,12),different:different.slice(0,12),extra:remaining.slice(0,12)};
};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={houseSystem:hsys,responses:{},states:{},failures:[]};
await mkdir(out,{recursive:true});
try{
  const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
  await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});window.__singleNatal=[];window.__singlePredictive=[];const original=window.fetch.bind(window);window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'null')}catch{}const entry=['solar_lunar_return','transits'].includes(body?.method)?{method:body.method,done:false}:null;if(entry)window.__singlePredictive.push(entry);const response=await original(...args);if(body?.operation==='astro.chart')window.__singleNatal.push({params:body.params,body:await response.clone().json()});if(entry){entry.status=response.status;entry.body=await response.clone().json();entry.done=true}return response}}`});
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);
  await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:${hsys},zodiacal:0}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'&&Number((${props}).astro.chartObj.params.hsys)===${hsys}`,{timeout:120000});
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
  await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  if(hsys!==1){
    await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
    await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
    await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
    await local.waitFor(`!!document.querySelector('.pd-modal-dialog.small')`);
    await chooseXQSelect(local,'星运分宫制',String(hsys));
    await local.evaluate(`document.querySelector('.pd-modal-dialog.small .modal-footer button').click();true`);
    await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')&&window.__singleNatal.some(x=>Number(x.params?.hsys)===${hsys}&&x.body?.response?.Result?.chart?.objects?.length)`,{timeout:120000,label:'natal house system rebuilt'});
  }
  await local.waitFor(`window.__singleNatal.some(x=>Number(x.params?.hsys??x.body?.response?.Result?.params?.hsys??1)===${hsys}&&x.body?.response?.Result?.chart?.objects?.length)`,{timeout:120000,label:'natal chart ready'});
  const natalSummary=`value=>{const result=value?.result||value;const chart=result?.chart||result;const asc=chart?.objects?.find(x=>x.id==='Asc');const first=chart?.houses?.find(x=>x.id==='House1')||chart?.houses?.[0];return {asc:asc?.lon,cusp:first?.lon}}`;
  const [referenceNatal,localNatal]=await Promise.all([
    ref.evaluate(`(${natalSummary})((${props})?.astro?.chartObj)`),
    local.evaluate(`(${natalSummary})(window.__singleNatal.filter(x=>Number(x.params?.hsys??x.body?.response?.Result?.params?.hsys??1)===${hsys}).at(-1)?.body?.response?.Result)`),
  ]);
  report.natal={reference:referenceNatal,local:localNatal};
  for(const side of [referenceNatal,localNatal])if(!Number.isFinite(side?.asc)||!Number.isFinite(side?.cusp))throw Error('Missing natal Asc or first cusp for house-system comparison');
  for(const key of ['asc','cusp'])if(Math.abs(referenceNatal[key]-localNatal[key])>1e-7)throw Error(`Different natal ${key}: ${referenceNatal[key]} / ${localNatal[key]}`);
  for(const tech of techniques){
    const rp=`document.querySelector('[id$="-panel-${tech.key}"]')`,lp=`document.querySelector('.direction-return-wheel')`;
    const instance=`(()=>{const e=${rp}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
    await ref.evaluate(`document.querySelector('[data-node-key="${tech.key}"] [role="tab"]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
    await Promise.all([ref.waitFor(`!!${instance}&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('svg')`,{timeout:120000})]);
    await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
    if(tech.key==='lunarreturn'){
      await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='1月').querySelector('.ant-select-selector')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
      await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')`);
      await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')).click();true`);
      await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
      await Promise.all([ref.waitFor(`!!${instance}?.state?.dirChart?.secLuneReturn&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!![...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()==='第二返照盘')`,{timeout:120000})]);
      await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
    }
    for(const view of tech.views.filter(view=>!process.env.HOROSA_RETURN_VIEW||view===process.env.HOROSA_RETURN_VIEW)){
      await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
      await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(400);
      if(tech.key==='givenyear'&&!report.responses[tech.key]){
        const actual=await local.evaluate(`document.querySelector('.givenyear-moment')?.textContent?.match(/天象时间：(.+?)（UTC/)?.[1]||''`);
        if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(actual))throw Error(`Cannot read local target: ${actual}`);
        await ref.evaluate(`(async()=>{const p=${instance};await p.requestDirection({...p.state.params,datetime:${JSON.stringify(actual)}});return true})()`);await ref.waitFor(`${instance}?.state?.dirChart?.date===${JSON.stringify(actual)}`,{timeout:120000});await pause(400);
      }
      if(!report.responses[tech.key]){
        const method=tech.key==='givenyear'?'transits':'solar_lunar_return';
        await local.waitFor(`window.__singlePredictive.filter(x=>x.method===${JSON.stringify(method)}).at(-1)?.done`,{timeout:120000,label:'predictive response ready'});
        const [a,b]=await Promise.all([ref.evaluate(`${instance}.state.dirChart`),local.evaluate(`window.__singlePredictive.filter(x=>x.method===${JSON.stringify(method)}).at(-1)?.body?.Result`)]);
        if(!a?.dirChart?.chart?.objects?.length||!b?.dirChart?.chart?.objects?.length)throw Error(`${tech.key}: missing complete predictive response`);
        for(const result of [a,b])for(const part of [result,result?.secLuneReturn]){
          if(part?.dirChart){delete part.dirChart.houseMap;delete part.dirChart.objectMap;}
          for(const chart of [part?.chart,part?.dirChart?.chart])for(const p of chart?.objects||[])delete p.poslon;
          if(part?.dirParams?.zodiacal===0)part.dirParams.zodiacal='Tropical';if(part?.dirParams?.zodiacal===1)part.dirParams.zodiacal='Sidereal';
        }
        const difference=exactDifferences(a,b,20);report.responses[tech.key]={date:a.date,difference};
        if(difference.count)report.failures.push({key:`${tech.key}-response`,difference});
      }
      for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
        for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(300);}
        if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
        await pause(700);
        for(const [name,flags] of states){
          await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
          await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(500);
          const [a,b]=await Promise.all([ref.evaluate(capture(rp)),local.evaluate(capture(lp))]);const result=compare(a,b),key=`${tech.key}-${view}-${theme}-${name}`;result.surfaceErrors=width>=1024?surfaceErrors(a,b):[];result.text=compareText(a,b);report.states[key]=result;
          if(result.missingCount||result.differentCount||result.extraCount||result.surfaceErrors.length||result.text.missingCount||result.text.differentCount||result.text.extraCount)report.failures.push({key,missing:result.missingCount,different:result.differentCount,extra:result.extraCount,surfaceErrors:result.surfaceErrors,text:{missing:result.text.missingCount,different:result.text.differentCount,extra:result.text.extraCount}});
          if(name==='default')await Promise.all([ref.screenshot(`${out}/${tech.key}-${view}-${theme}-reference.png`),local.screenshot(`${out}/${tech.key}-${view}-${theme}-local.png`)]);
          console.log(JSON.stringify({key,...report.failures.at(-1)?.key===key?report.failures.at(-1):{reference:a.shapes.length,local:b.shapes.length,matched:result.matched,maxDistance:result.maxDistance}}));
        }
      }
    }
  }
}catch(error){report.failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
if(report.failures.length)process.exitCode=1;
