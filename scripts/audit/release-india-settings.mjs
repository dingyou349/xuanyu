#!/usr/bin/env node
import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {BrowserSession, pause} from './lib/browser-session.mjs';
import {captureReleaseSnapshot, assessReleaseSnapshot} from './lib/release-snapshot.mjs';

const base=process.argv[2] || 'http://127.0.0.1:5174';
const out=path.resolve(process.argv[3] || '.artifacts/v312-india-settings');
const browser=new BrowserSession();
const report={generatedAt:new Date().toISOString(),base,steps:[]};
await mkdir(out,{recursive:true});
const click = async (text, selector='button') => browser.evaluate(`(() => {
 const target=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.getClientRects().length&&e.textContent.trim()===${JSON.stringify(text)});
 if(!target)throw Error('Visible control missing: '+${JSON.stringify(text)});target.scrollIntoView({block:'center'});target.click();return true;
})()`);
async function select(label, value) {
  const optionText=await browser.evaluate(`(() => {
    const label=[...document.querySelectorAll('label')].find(e=>e.textContent.trim()===${JSON.stringify(label)});
    const input=label&&document.getElementById(label.htmlFor);
    if(!input)throw Error('Select missing: '+${JSON.stringify(label)});
    const option=[...input.options].find(e=>e.value===${JSON.stringify(value)});
    if(!option)throw Error('Option missing: '+${JSON.stringify(value)});
    const button=input.parentElement.querySelector('button');button.scrollIntoView({block:'center'});button.click();return option.text;
  })()`);
  await browser.waitFor(`!!document.querySelector('[role="listbox"]')`,{label:`${label} options`});
  const bounds=await browser.evaluate(`(() => {const b=document.querySelector('[role="listbox"]').getBoundingClientRect();return {left:b.left,right:b.right,viewport:document.documentElement.clientWidth};})()`);
  if(bounds.left<0||bounds.right>bounds.viewport+1)throw Error(`Dropdown leaves viewport: ${label}`);
  await browser.evaluate(`(() => {const e=[...document.querySelectorAll('[role="listbox"] [role="option"]')].find(e=>e.textContent.trim()===${JSON.stringify(optionText)});if(!e)throw Error('Visible option missing');e.click();return true;})()`);
  return bounds;
}
async function responseAfter(start, accepts) {
  const deadline=Date.now()+60000;
  while(Date.now()<deadline) {
    const requests=browser.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&/\/api\/v1\/charts\/calculate$/.test(e.params.request.url));
    for(const event of requests.reverse()) {
      const request=JSON.parse(event.params.request.postData||'{}');
      if(!accepts(request))continue;
      const finished=browser.events.find(e=>e.method==='Network.loadingFinished'&&e.params.requestId===event.params.requestId);
      if(!finished)continue;
      const raw=await browser.send('Network.getResponseBody',{requestId:event.params.requestId});
      const body=JSON.parse(raw.base64Encoded?Buffer.from(raw.body,'base64').toString():raw.body);
      if(!body.result?.jyotish)throw Error(`India calculation failed: ${JSON.stringify(body).slice(0,300)}`);
      return {request,result:body.result};
    }
    await pause(150);
  }
  throw Error('No successful matching India response');
}
try {
  await browser.open();
  await browser.navigate(base,`!!document.querySelector('.xy-main')`);
  await browser.evaluate(`localStorage.setItem('horosa-theme','ink');localStorage.setItem('horosa.user_profiles',JSON.stringify([{id:'v312-settings',name:'设置对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,cityName:'杭州',createdAt:1700000000000,updatedAt:1700000000000}]));localStorage.setItem('horosa.active_profile_id','v312-settings');true`);
  await browser.navigate(`${base}/#chart/input/indiachart`,`!!document.querySelector('button')&&document.querySelector('.xy-main')?.innerText.includes('开始排盘')`);
  let start=browser.events.length;
  await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&e.textContent.includes('开始排盘'));b.click();return true;})()`);
  await responseAfter(start,r=>r.kind==='india');
  await browser.waitFor(`!!document.querySelector('[data-technique-kind="india"] .vedic-workbench-layout')`,{label:'India studio'});
  start=browser.events.length;
  const desktopDropdown=await select('默认分盘','D9');
  let result=await responseAfter(start,r=>r.params?.options?.chartnum===9);
  if(result.result.params.chartnum!==9)throw Error('D9 selection did not change the actual chart');
  report.steps.push({name:'desktop D9 real calculation',status:'pass',request:result.request,chartnum:result.result.params.chartnum,dropdown:desktopDropdown});
  start=browser.events.length;
  await select('大运体系','yogini');
  result=await responseAfter(start,r=>r.params?.options?.dashaSystem==='yogini');
  if(!result.result.jyotish.dasha.yogini.mahadashas.some(row=>Array.isArray(row.antardashas)))throw Error('Selected Yogini did not receive its computed subperiods');
  report.steps.push({name:'Yogini real subperiod tree',status:'pass',request:result.request});
  await browser.resize(390,844);
  await click('印占设置');
  start=browser.events.length;
  const mobileDropdown=await select('岁差制','krishnamurti');
  result=await responseAfter(start,r=>r.params?.options?.indiaAyanamsa==='krishnamurti');
  report.steps.push({name:'phone ayanamsa real recalculation',status:'pass',request:result.request,dropdown:mobileDropdown});
  for(const width of [1440,360,390,430]) {
    await browser.resize(width,width<768?844:1000);
    if(width<768)await click('大运/分析');
    await pause(200);
    const snapshot=await browser.evaluate(`(${captureReleaseSnapshot.toString()})()`);
    const assessment=assessReleaseSnapshot(snapshot,{resultRequired:true,mobile:width<768});
    report.steps.push({name:`settings-result-${width}`,assessment,snapshot});
    await browser.screenshot(path.join(out,`india-settings-${width}.png`));
    if(assessment.status!=='pass')throw Error(`Settings result ${width}: ${assessment.failures}`);
  }
  for(const width of [1440,390]) {
    await browser.resize(width,width<768?844:1000);
    if(width<768)await click('大运/分析');
    const tabs=await browser.evaluate(`[...document.querySelectorAll('.horosa-india-tabs > button')].map(e=>e.textContent.trim())`);
    for(const label of tabs) {
      await click(label,'.horosa-india-tabs > button');
      await browser.settleNetwork(10000);
      const panel=await browser.evaluate(`(() => {const p=document.querySelector('.horosa-india-info-panel .horosa-deck-content-scroll');return {text:p?.innerText.trim()||'',alerts:[...(p?.querySelectorAll('[role="alert"]')||[])].filter(e=>e.getClientRects().length).map(e=>e.innerText)}})()`);
      const snapshot=await browser.evaluate(`(${captureReleaseSnapshot.toString()})()`);
      const assessment=assessReleaseSnapshot(snapshot,{resultRequired:true,mobile:width<768});
      if(panel.text.length<15)assessment.failures.push('empty-analysis-pane');
      if(panel.alerts.length)assessment.failures.push('analysis-error');
      assessment.status=assessment.failures.length?'fail':'pass';
      report.steps.push({name:`analysis-${width}-${label}`,assessment,panel,snapshot});
      await browser.screenshot(path.join(out,`analysis-${width}-${tabs.indexOf(label)}.png`));
    }
  }
  if(report.steps.some(step=>step.assessment?.status==='fail'))process.exitCode=1;
} catch(error) {report.error=error.stack;process.exitCode=1;console.error(error.message);}
finally {await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');await browser.close();}
console.log(`Report: ${out}`);
