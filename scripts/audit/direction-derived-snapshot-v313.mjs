// Exercise real derived responses, persisted snapshots, request races and AI mounting.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_DERIVED_WEB||'http://127.0.0.1:5301';
const out=process.env.HOROSA_DERIVED_OUT||'.data/derived-snapshot-v313-audit';
const profile={id:'derived-snapshot-v313',name:'派生盘快照对照',gender:'male',date:'2000-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const prefix='horosa.ai.snapshot.module.v1.';
const page=await new BrowserSession().open(),report={cases:[],failures:[]};
const select=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const input=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`;
const record=key=>`JSON.parse(localStorage.getItem(${JSON.stringify(prefix+key)})||'null')`;
const sign={Aries:'牡羊',Taurus:'金牛',Gemini:'双子',Cancer:'巨蟹',Leo:'狮子',Virgo:'室女',Libra:'天秤',Scorpio:'天蝎',Sagittarius:'射手',Capricorn:'摩羯',Aquarius:'宝瓶',Pisces:'双鱼'};
const planet={Sun:'日',Moon:'月',Mercury:'水',Venus:'金',Mars:'火',Jupiter:'木',Saturn:'土',Uranus:'天',Neptune:'海',Pluto:'冥'};
function pointText(point){const deg=Math.floor(point.signlon),minute=Math.floor((point.signlon-deg)*60);return `${deg}˚${sign[point.sign]}${minute}分`;}
function checkAspectRow(section,row,phase){
 const label=planet[row.id],orb=Math.round(row.orb*1000)/1000;
 return !!label&&section.split('\n').some(line=>line.startsWith('| 日')&&
  line.includes(`| ${row.asp}˚ | ${label}`)&&(!phase||line.includes(`| ${phase} | ${orb} |`)));
}
async function current(method){
 await page.waitFor(`window.__derivedCalls?.some(c=>c.method===${JSON.stringify(method)}&&c.body?.Result?.chart?.chart?.objects?.length)&&${record(method)}&&!${record(method)}.invalidated`,{timeout:120000,label:`${method} snapshot`});
 const result=await page.evaluate(`({call:window.__derivedCalls.filter(c=>c.method===${JSON.stringify(method)}).at(-1),snapshot:${record(method)}})`);
 const objects=result.call.body.Result.chart.chart.objects;
 for(const [id,label] of [['Sun','日'],['Moon','月']]){
  const object=objects.find(o=>o.id===id),line=result.snapshot.content.split('\n').find(l=>l.startsWith(`| ${label} (`));
  if(!object||!line||!line.includes(pointText(object)))throw Error(`${method} ${id} snapshot does not match actual response`);
 }
 if(!result.snapshot.content.includes('[宫位宫头]')||!result.snapshot.content.includes('[星与虚点]'))throw Error(`${method} incomplete chart snapshot`);
 const neptune=objects.find(o=>o.id==='Neptune');
 const neptuneLine=result.snapshot.content.split('\n').find(l=>l.startsWith('| 海 ('));
 if(!neptuneLine?.includes(`${Number(neptune?.house?.replace('House',''))}th`))throw Error(`${method} Neptune house not reflected in snapshot`);
 const houseLabels=['第一宫','第二宫','第三宫','第四宫','第五宫','第六宫','第七宫','第八宫','第九宫','第十宫','第十一宫','第十二宫'];
 const houseSection=result.snapshot.content.split('[宫位宫头]')[1]?.split('[星与虚点]')[0]||'';
 const expectedFirst=houseLabels[Number(result.call.body.Result.chart.chart.houses[0].id.replace('House',''))-1];
 if(!houseSection.split('\n').find(l=>l.startsWith('| 第'))?.startsWith(`| ${expectedFirst} |`))throw Error(`${method} house order not reflected in snapshot`);
 const anti=result.call.body.Result.chart.chart.antiscias;
 if((anti?.antiscia?.length||anti?.cantiscia?.length)&&!result.snapshot.content.includes('映点/反映点'))throw Error(`${method} antiscia not reflected in snapshot`);
 const aspects=result.call.body.Result.chart.aspects;
 if(!aspects?.normalAsp?.Sun||!aspects?.immediateAsp?.Sun||!aspects?.signAsp?.Sun)throw Error(`${method} grouped aspect response missing`);
 const content=result.snapshot.content;
 const dignitySection=content.split('◆ 尊贵与主宰')[1]?.split('◆ 映点与东西')[0]||'';
 const dignityNames={ruler:'本垣',exalt:'擢升',dayTrip:'日三分',nightTrip:'夜三分',partTrip:'共管三分',term:'界',face:'十度',fall:'落',exile:'陷'};
 const hayyiz={Hayyiz:'得时得地',DemiHayyiz:'得时不得地',InWrongPos:'失时'};
 const sunPos={Cazimi:'日熔',Combust:'灼伤',Sunbeams:'日光蔽匿'};
 const moonPhases={'First Quarter':'第一象限','Second Quarter':'第二象限','Third Quarter':'第三象限','Last Quarter':'第四象限'};
 for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto']){
  const point=objects.find(o=>o.id===id);
  const line=dignitySection.split('\n').find(l=>l.startsWith(`| ${planet[id]} (`));
  const cells=line?.split('|').slice(1,-1).map(s=>s.trim());
  let dignity=point.selfDignity.length?point.selfDignity.map(d=>dignityNames[d]).join('，'):'游走';
  if(point.hayyiz&&point.hayyiz!=='None')dignity+=`，${hayyiz[point.hayyiz]}`;
  if(point.isVOC)dignity+='，空亡';
  const houses=point.ruleHouses.length?point.ruleHouses.map(h=>houseLabels[Number(h.replace('House',''))-1]).join(' , '):'—';
  let governed=sign[point.governSign];
  if(point.governPlanets.length)governed+=` , ${point.governPlanets.map(p=>planet[p]).join(' , ')}`;
  const expected=[dignity,String(point.score),houses,point.exaltHouse?houseLabels[Number(point.exaltHouse.replace('House',''))-1]:'—',governed,point.moonPhase?moonPhases[point.moonPhase]:'—',point.sunPos?sunPos[point.sunPos]:'—'];
  if(!cells||expected.some((value,i)=>cells[i+1]!==value))throw Error(`${method} ${id} dignity row mismatch: ${JSON.stringify({cells,expected})}`);
 }
 const classical=content.split('[古典]')[1]?.split('\n\n[')[0]||'';
 const quality={B:'明度',D:'暗度',E:'空度',S:'烟度'};
 const phases={cazimi:'核心',combust:'焦伤',underBeams:'日光束下',free:'自由光'};
 for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn']){
  const point=objects.find(o=>o.id===id);
  const line=classical.split('\n').find(l=>l.startsWith(`${planet[id]}：`));
  const required=[point.ofSect?'同宗':'异宗',quality[point.degreeQuality],
   point.degreeGender==='masculine'?'阳性度':'阴性度',`月站${point.mansion.cn}（${point.mansion.nature}）`,
   `单度主星${planet[point.monomoiria]}`,`九分${sign[point.ninthPart]}`,`Darijan${planet[point.darijan]}`];
  if(point.phase)required.push(phases[point.phase]);
  if(point.joy)required.push(`喜乐（${point.joyHouse}宫）`);
  if(!line||required.some(value=>!value||!line.includes(value)))throw Error(`${method} ${id} classical facts missing from snapshot: ${required.filter(value=>!value||!line?.includes(value))}`);
 }
 const asc=objects.find(o=>o.id==='Asc');
 if(!classical.includes(`上升宿：${asc.mansion.cn}（${asc.mansion.nature} · ${asc.mansion.use}）`))throw Error(`${method} Asc mansion missing from snapshot`);
 const section=(start,end)=>content.split(start)[1]?.split(end)[0]||'';
 const standard=section('◆ 标准相位','◆ 立即相位'),immediate=section('◆ 立即相位','◆ 星座相位');
 const signs=content.split('◆ 星座相位')[1]||'';
 const normal=aspects.normalAsp.Sun.Applicative[0];
 if(!normal||!checkAspectRow(standard,normal,'入相'))throw Error(`${method} standard aspect missing from snapshot`);
 if(!checkAspectRow(immediate,aspects.immediateAsp.Sun[0],'离相')||!checkAspectRow(immediate,aspects.immediateAsp.Sun[1],'入相'))throw Error(`${method} immediate aspects missing from snapshot`);
 if(!checkAspectRow(signs,aspects.signAsp.Sun[0],null))throw Error(`${method} sign aspect missing from snapshot`);
 const ephemeris=await page.evaluate(record('ephemeris'));
 if(!result.snapshot.meta?.sourceSignature||result.snapshot.meta.sourceSignature!==ephemeris?.meta?.sourceSignature)throw Error(`${method} natal source differs from ephemeris source`);
 report.cases.push({method,objects:objects.length,houseRows:result.call.body.Result.chart.chart.houses.length,sourceMatchesEphemeris:true,aspectRowsVerified:['standard','immediate','sign'],classicalBodiesVerified:7,dignityRowsVerified:10,ascMansionVerified:true,neptuneHouse:neptune.house,houseOrderAndAntisciaVerified:true,sun:pointText(objects.find(o=>o.id==='Sun')),moon:pointText(objects.find(o=>o.id==='Moon'))});
 return result;
}
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const original=window.fetch;window.__derivedCalls=[];window.__holdHarmonic=null;window.__failHarmonic=null;
  window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'null')}catch{}
   const response=await original.apply(this,arguments);
   if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method)){
    const body=await response.clone().json();window.__derivedCalls.push({method:p.method,params:p.params,body});
    if(p.method==='harmonic'&&p.params.harmonic===window.__holdHarmonic)await new Promise(resolve=>window.__releaseDerived=resolve);
    if(p.method==='harmonic'&&p.params.harmonic===window.__failHarmonic)throw Error('测试请求失败');
   }return response;
  };
 }`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
 await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 await current('harmonic');
 for(const method of ['draconic','relocation']){await page.evaluate(select('派生盘技法',method));await current(method);}
 await page.evaluate(select('派生盘技法','harmonic'));
 await page.waitFor(`window.__derivedCalls.filter(c=>c.method==='harmonic').length>=2&&!${record('harmonic')}.invalidated`,{timeout:120000});
 await page.evaluate(`window.__holdHarmonic=14;true`);await page.evaluate(input('谐波数',14));
 await page.waitFor(`typeof window.__releaseDerived==='function'`,{timeout:120000,label:'held harmonic request'});
 if(!(await page.evaluate(`${record('harmonic')}.invalidated===true`)))throw Error('old harmonic snapshot remains active during recalculation');
 await page.evaluate(`window.__holdHarmonic=null;true`);await page.evaluate(input('谐波数',15));
 await page.waitFor(`window.__derivedCalls.some(c=>c.method==='harmonic'&&c.params.harmonic===15)&&!${record('harmonic')}.invalidated`,{timeout:120000,label:'new harmonic snapshot'});
 const latest=await page.evaluate(record('harmonic'));await page.evaluate(`window.__releaseDerived();true`);await pause(500);
 const afterOld=await page.evaluate(record('harmonic'));
 if(JSON.stringify(afterOld)!==JSON.stringify(latest))throw Error('late response replaced the newer snapshot');
 report.race={pendingInvalidated:true,lateResponseIgnored:true};
 await page.evaluate(`window.__failHarmonic=16;true`);await page.evaluate(input('谐波数',16));
 await page.waitFor(`!![...document.querySelectorAll('[aria-label="派生盘和关系评分"] [role=alert]')].find(e=>e.textContent.includes('测试请求失败'))`,{timeout:120000,label:'failed request'});
 if(!(await page.evaluate(`${record('harmonic')}.invalidated===true`)))throw Error('failed calculation left stale snapshot active');
 report.failure={oldSnapshotUnavailable:true};
 await page.evaluate(`window.__failHarmonic=null;true`);await page.evaluate(input('谐波数',13));
 await page.waitFor(`window.__derivedCalls.some(c=>c.method==='harmonic'&&c.params.harmonic===13)&&!${record('harmonic')}.invalidated`,{timeout:120000});
 await current('harmonic');
 const snapshots=await page.evaluate(`({harmonic:${record('harmonic')},draconic:${record('draconic')},relocation:${record('relocation')}})`);
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='AI 解读')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 for(const [key,label] of [['harmonic','调波盘'],['draconic','龙盘'],['relocation','重置盘']]){
  const row=`[...document.querySelectorAll('[role="option"]')].find(e=>e.querySelector('.option-name')?.textContent.trim()===${JSON.stringify(label)})`;
  const status=await page.evaluate(`(${row})?.innerText`);
  if(!status?.includes('已就绪'))throw Error(`${label} not ready in AI selector`);
  if(!await page.evaluate(`(${row}).getAttribute('aria-selected')==='true'`))await page.evaluate(`(${row}).click();true`);
  await page.waitFor(`document.querySelector('pre.ai-context-preview-pre')?.textContent.includes(${JSON.stringify(snapshots[key].content)})`,{timeout:30000,label:`${label} AI context`});
 }
 report.ai={ready:3,completeSnapshotMounted:3};
}catch(error){report.failures.push(String(error));}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
