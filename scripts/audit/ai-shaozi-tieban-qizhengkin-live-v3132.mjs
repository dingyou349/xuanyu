// Real reference-service snapshots versus the browser's default automatic mount.
// All birth data are synthetic. No account, chart archive, or AI is used.
import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import { BrowserSession } from './lib/browser-session.mjs';

const original=resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const frameworkSource=await readFile(resolve(original,'astrostudyui/src/utils/tiebanFrameworkLocal.js'),'utf8');
const framework=await import(`data:text/javascript;base64,${Buffer.from(frameworkSource).toString('base64')}`);
const base={date:'1988-05-20',time:'23:30:00',zone:'+08:00',latitude:31.2,longitude:121.5,hsys:0,zodiacal:0};
const cases=[];
for(const gender of ['female','male']) for(const after23NewDay of [0,1]) for(const lateZiHourUseNextDay of [0,1]) {
  const params={...base,gender}, boundary={after23NewDay,lateZiHourUseNextDay};
  cases.push({kind:'shaozi',params,options:boundary});
  cases.push({kind:'tieban',params,options:{...boundary,method:'kunji'}});
  cases.push({kind:'qizhengkin',params,options:{...boundary,qizhengKinCurrentYear:2026,qizhengKinTransitMode:'none',
    qizhengKinElectionalStartDate:'1988-05-20',qizhengKinElectionalCriteria:'general',qizhengKinElectionalDays:30}});
}
cases.push({kind:'shaozi',params:{...base,gender:'female'},options:{after23NewDay:0,lateZiHourUseNextDay:1,ke:'五刻',useKey:false}});
cases.push({kind:'shaozi',params:{...base,gender:'male'},options:{after23NewDay:1,lateZiHourUseNextDay:0,ke:'八刻',useKey:true}});
for(const gender of ['female','male']) cases.push({kind:'tieban',params:{...base,gender},
  options:{after23NewDay:1,lateZiHourUseNextDay:0,method:'suanpan',startAge:9,dayunSteps:3,
    tiebanSchool:'north',tiebanKeSystem:'dou12',tiebanKe:9}});
cases.push({kind:'qizhengkin',params:{...base,gender:'female'},options:{after23NewDay:0,lateZiHourUseNextDay:1,
  qizhengKinCurrentYear:2004,qizhengKinTransitMode:'same',qizhengKinElectionalStartDate:'2021-01-01',
  qizhengKinElectionalCriteria:'marriage',qizhengKinElectionalDays:7}});
cases.push({kind:'qizhengkin',params:{...base,gender:'male'},options:{after23NewDay:1,lateZiHourUseNextDay:0,
  qizhengKinCurrentYear:2026,qizhengKinTransitMode:'custom',qizhengKinTransitDate:'2005-12-11',
  qizhengKinTransitTime:'07:45:00',qizhengKinElectionalStartDate:'1988-05-20',
  qizhengKinElectionalCriteria:'general',qizhengKinElectionalDays:30}});
const sha=s=>createHash('sha256').update(s).digest('hex');
for(const item of cases){
  const [year,month,day]=item.params.date.split('-').map(Number),[hour,minute,second]=item.params.time.split(':').map(Number);
  const coord=(v,positive,negative)=>`${Math.floor(Math.abs(v))}${v<0?negative:positive}${String(Math.round((Math.abs(v)%1)*60)).padStart(2,'0')}`;
  const payload={...item.params,...item.options,year,month,day,hour,minute,second,
    lat:item.kind==='qizhengkin'?coord(item.params.latitude,'n','s'):item.params.latitude,
    lon:item.kind==='qizhengkin'?coord(item.params.longitude,'e','w'):item.params.longitude,
    gender:item.params.gender==='female'?'0':'1',pos:''};
  const response=await fetch(`http://127.0.0.1:8899/${item.kind}/pan`,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)});
  const envelope=await response.json(),pan=envelope.Result;
  if(!response.ok||envelope.ResultCode!==0||!pan?.snapshot?.trim()||pan.gender!==(item.params.gender==='female'?'女':'男')
    ||Number(pan.dayBoundary?.after23NewDay)!==item.options.after23NewDay
    ||Number(pan.dayBoundary?.lateZiHourUseNextDay)!==item.options.lateZiHourUseNextDay)
    throw Error(`Reference failed identity/settings: ${item.kind} ${JSON.stringify(item.params)} ${JSON.stringify(item.options)}`);
  if(pan.snapshot!==pan.snapshot.trim())throw Error(`Reference ${item.kind} snapshot has outer whitespace`);
  if(item.kind==='shaozi' && ((item.options.ke!=null && pan.ke!==item.options.ke)
    ||(item.options.useKey!=null && pan.useKey!==item.options.useKey)))throw Error('Reference shaozi options not applied');
  if(item.kind==='tieban' && pan.tieban?.method!==item.options.method)throw Error('Reference tieban method not applied');
  if(item.kind==='qizhengkin'){
    const q=pan.qizheng,opts=item.options;
    if(Number(q?.dasha?.currentAge)!==opts.qizhengKinCurrentYear-year
      ||(opts.qizhengKinTransitMode==='none')!==(q?.transit==null)
      ||q?.electional?.startDate!==opts.qizhengKinElectionalStartDate
      ||q?.electional?.criteria!==opts.qizhengKinElectionalCriteria
      ||q?.electional?.ratedDates?.length!==Math.min(opts.qizhengKinElectionalDays,30))
      throw Error('Reference qizhengkin options not applied');
    if(opts.qizhengKinTransitMode==='same'||opts.qizhengKinTransitMode==='custom'){
      const date=opts.qizhengKinTransitMode==='same'?item.params.date:opts.qizhengKinTransitDate;
      const time=opts.qizhengKinTransitMode==='same'?item.params.time:opts.qizhengKinTransitTime;
      const wanted=[...date.split('-'),...time.split(':').slice(0,2)].map(Number);
      const t=q.transit,actual=[t.year,t.month,t.day,t.hour,t.minute].map(Number);
      if(JSON.stringify(wanted)!==JSON.stringify(actual))throw Error('Reference transit time not applied');
    }
  }
  let expected=pan.snapshot;
  if(item.kind==='tieban'){
    const pillars=Object.fromEntries((pan.pillars||[]).map(p=>[p.key,p.ganzhi]));
    const f=framework.buildTiebanFramework(pillars,{school:item.options.tiebanSchool||'south',keSystem:item.options.tiebanKeSystem||'qing8',
      ke:item.options.tiebanKe??1,gender:item.params.gender==='female'?'0':'1',birthYear:year});
    const suffix=framework.buildTiebanFrameworkSnapshot(f);
    if(!suffix?.trim()||suffix!==suffix.trim())throw Error('Reference tieban framework missing or padded');
    expected+=`\n\n${suffix}`;
  }
  item.reference={payload,expected,panGender:pan.gender,dayBoundary:pan.dayBoundary};
}
const frozenNow='2026-11-10T04:30:00.000Z';
const browser=await new BrowserSession().open();
const browserPid=browser.process.pid;
const browserDebugPort=Number((await readFile(resolve(browser.profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
const browserExited=new Promise(resolve=>browser.process.once('exit',(code,signal)=>resolve({code,signal})));
let browserCleanup;
const report=[];
try{
  await browser.send('Emulation.setTimezoneOverride',{timezoneId:'Asia/Shanghai'});
  await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const D=Date,t=D.parse(${JSON.stringify(frozenNow)});window.Date=class extends D{constructor(...a){super(...(a.length?a:[t]))}static now(){return t}}})()`});
  await browser.navigate('http://127.0.0.1:5173/','document.body');
  for(const [index,item] of cases.entries()){
    const firstEvent=browser.events.length;
    const source={id:`synthetic-${index}`,kind:item.kind,params:item.params,settings:{[item.kind]:item.options}};
    const expression=`(async()=>{const {prepareSingleTechniqueResults}=await import('/src/ai/pairComputation.ts');return await prepareSingleTechniqueResults(${JSON.stringify(source)},[${JSON.stringify(item.kind)}])})()`;
    const evaluation=await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},180000);
    if(evaluation.exceptionDetails)throw Error(evaluation.exceptionDetails.exception?.description||evaluation.exceptionDetails.text);
    const events=browser.events.slice(firstEvent);
    const calls=events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.method==='POST'&&/\/api\/v1\/charts\/calculate$/.test(e.params.request.url)).map(e=>({
      body:JSON.parse(e.params.request.postData||'{}'),status:events.find(r=>r.method==='Network.responseReceived'&&r.params.requestId===e.params.requestId)?.params.response.status}));
    if(calls.length!==1||calls[0].status!==200||calls[0].body.kind!==item.kind||calls[0].body.params.gender!==item.params.gender
      ||calls[0].body.params.options?.[`${item.kind}Sex`]!==item.params.gender
      ||Number(calls[0].body.params.options?.after23NewDay)!==item.options.after23NewDay
      ||Number(calls[0].body.params.options?.lateZiHourUseNextDay)!==item.options.lateZiHourUseNextDay)
      throw Error(`Unexpected local request: ${index} ${item.kind} ${JSON.stringify(calls)}`);
    for(const [key,value] of Object.entries(item.options)){
      // Framework-only options are consumed after the server response.
      if(item.kind==='tieban' && ['tiebanSchool','tiebanKeSystem','tiebanKe'].includes(key))continue;
      const actual=calls[0].body.params.options?.[key];
      const equal=['after23NewDay','lateZiHourUseNextDay'].includes(key)?Number(actual)===value:actual===value;
      if(!equal)throw Error(`Local option not forwarded: ${item.kind} ${key} ${JSON.stringify({value,actual})}`);
    }
    const mounted=evaluation.result.value?.self?.[item.kind],actual=mounted?.content||'';
    const expectedLines=item.reference.expected.split('\n'),actualLines=actual.split('\n'),differences=[];
    for(let i=0;i<Math.max(expectedLines.length,actualLines.length);i++)if(expectedLines[i]!==actualLines[i])
      differences.push({line:i+1,reference:expectedLines[i]??null,local:actualLines[i]??null});
    report.push({index,kind:item.kind,gender:item.params.gender,options:item.options,status:mounted?.status,
      referenceChars:item.reference.expected.length,localChars:actual.length,referenceSha256:sha(item.reference.expected),localSha256:sha(actual),
      differentLines:differences.length,examples:differences.slice(0,12),localCall:calls[0]});
    item.local={status:mounted?.status,actual};
    console.log(`${index+1}/${cases.length} ${item.kind} ${item.params.gender} ${JSON.stringify(item.options)} ${mounted?.status} ${differences.length?'DIFF '+differences.length:'MATCH'}`);
  }
}finally{
  await browser.close();let timer;
  const exit=await Promise.race([browserExited,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Owned browser did not exit')),10000)})]);
  clearTimeout(timer);
  const listening=await new Promise(resolve=>{const s=connect(browserDebugPort,'127.0.0.1');s.once('connect',()=>{s.destroy();resolve(true)});s.once('error',()=>resolve(false));s.setTimeout(2000,()=>{s.destroy();resolve(false)})});
  if(listening)throw Error('Owned browser debug port still listening');
  browserCleanup={pid:browserPid,debugPort:browserDebugPort,exit,portListening:listening};
}
const output='.artifacts/ai-shaozi-tieban-qizhengkin-live-v3132';await mkdir(output,{recursive:true});
const sourceHashes={framework:sha(frameworkSource)};
for(const kind of ['shaozi','tieban','qizhengkin'])sourceHashes[kind]=sha(await readFile(resolve(original,`astropy/websrv/web${kind}srv.py`)));
await writeFile(`${output}/report.json`,JSON.stringify({frozenNow,browserCleanup,sourceHashes,report},null,2));
await writeFile(`${output}/complete.json`,JSON.stringify({frozenNow,cases},null,2));
if(report.some(x=>x.status!=='ready'||x.differentLines))process.exitCode=1;
