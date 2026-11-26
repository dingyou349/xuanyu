import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refUrl=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const refApi=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const localUrl=process.env.HOROSA_YEAR_WEB||'http://127.0.0.1:59678';
const out=process.env.HOROSA_YEAR_OUT||'G:/CodexTemp/horosa-primary-independent-verify/keyboard-parity';
const profile={id:'year-keyboard-audit',name:'主限年数键盘对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const reference=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.getSelectedPdYears)return f.stateNode;return null})()`;
const localValue=sel=>`(()=>{const e=document.querySelector(${JSON.stringify(sel)}),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));let root=e?.[k];while(root?.return)root=root.return;const stack=[root?.stateNode?.current];while(stack.length){const f=stack.pop();if(!f)continue;if(f.stateNode===e){for(let p=f;p;p=p.return){const x=p.memoizedProps;if(typeof x?.value==='number'&&typeof x?.onDirty==='function')return x.value}}if(f.child)stack.push(f.child);if(f.sibling)stack.push(f.sibling)}return null})()`;
const rsel='.horosa-primary-direction-toolbar .ant-input-number-input',lsel='.horosa-pd-toolbar .pd-number-input';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],arrows:[],checks:[],failures:[]};
async function key(page,k,modifiers=0){
 const specials={'.':['Period',190],'-':['Minus',189],Backspace:['Backspace',8],ArrowUp:['ArrowUp',38],ArrowDown:['ArrowDown',40],Enter:['Enter',13]};
 const [code,n]=specials[k]||['Digit'+k,k.charCodeAt(0)],data={key:k,code,windowsVirtualKeyCode:n,modifiers};
 if(k.length===1){data.text=k;data.unmodifiedText=k}
 await page.send('Input.dispatchKeyEvent',{type:'keyDown',...data});
 await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:n,modifiers});
 await pause(120);
}
async function select(page,sel){
 await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw Error('year input missing');e.focus();e.select();return true})()`);
}
async function read(page,sel,isRef){
 return page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return {value:e.value,badInput:e.validity.badInput,selected:${isRef?`(${reference})?.getSelectedPdYears()`:localValue(sel)}}})()`);
}
async function set100(page,sel,isRef){
 await select(page,sel);await page.send('Input.insertText',{text:'100'});await pause(100);
 await page.evaluate(`document.querySelector(${JSON.stringify(sel)}).blur();true`);await pause(150);
 const state=await read(page,sel,isRef);if(state.value!=='100'||state.selected!==100)throw Error('could not reset year input '+JSON.stringify(state));
}
async function snapshot(page,sel,name){
 const clip=await page.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:3}})()`);
 const result=await page.send('Page.captureScreenshot',{format:'png',clip});
 await writeFile(`${out}/${name}.png`,Buffer.from(result.data,'base64'));
}
async function typeSequence(page,sel,isRef,text){
 await set100(page,sel,isRef);await select(page,sel);const steps=[];
 for(const k of text){
  await key(page,k);steps.push({key:k,...await read(page,sel,isRef)});
  if(text==='12.4'&&k==='.')await snapshot(page,sel,isRef?'reference-dot':'candidate-dot');
  if(text==='-1.4'&&k==='-')await snapshot(page,sel,isRef?'reference-minus':'candidate-minus');
 }
 await page.evaluate(`document.querySelector(${JSON.stringify(sel)}).blur();true`);await pause(150);
 return {steps,blur:await read(page,sel,isRef)};
}
async function arrowSequence(page,sel,isRef,text,arrow){
 await set100(page,sel,isRef);await select(page,sel);
 for(const k of text)await key(page,k);
 const before=await read(page,sel,isRef);await key(page,arrow);const after=await read(page,sel,isRef);
 await page.evaluate(`document.querySelector(${JSON.stringify(sel)}).blur();true`);await pause(150);
 return {before,after,blur:await read(page,sel,isRef)};
}
async function mouseSequence(page,sel,isRef,text,up){
 await set100(page,sel,isRef);await select(page,sel);
 for(const k of text)await key(page,k);
 const before=await read(page,sel,isRef);
 const query=isRef?"document.querySelector('.ant-input-number-handler-"+(up?'up':'down')+"')":
  "document.querySelector('[aria-label="+JSON.stringify((up?'增加':'减少')+'主限年数')+"]')";
 const point=await page.evaluate("(()=>{const e="+query+";if(!e)throw Error('stepper missing');const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await pause(80);
 await page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...point});
 await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...point});await pause(120);
 const after=await read(page,sel,isRef);
 await page.evaluate("document.querySelector("+JSON.stringify(sel)+").blur();true");await pause(100);
 return {before,after,blur:await read(page,sel,isRef)};
}
async function hold(page,sel,isRef,holdMilliseconds){
 await set100(page,sel,isRef);
 const query=isRef?"document.querySelector('.ant-input-number-handler-up')":"document.querySelector('[aria-label=\"增加主限年数\"]')";
 const point=await page.evaluate("(()=>{const r=("+query+").getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()");
 await page.evaluate(`(()=>{const el=${query};window.__holdEvents=[];for(const type of ['pointerdown','pointerup'])el.addEventListener(type,()=>{window.__holdEvents||=[];window.__holdEvents.push({type,at:performance.now()});},{once:true});return true})()`);
 await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await pause(80);
 // Start the hold clock when the CDP press is sent; waiting for the press response
 // would also count variable page processing time and compare different durations.
 const press=page.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...point});
 await pause(holdMilliseconds);
 await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...point});await press;
 const released=await read(page,sel,isRef);await pause(350);
 return {released,afterWait:await read(page,sel,isRef),events:await page.evaluate('window.__holdEvents')};
}
async function deletion(page,sel,isRef){
 await set100(page,sel,isRef);await select(page,sel);
 for(const k of '12.4')await key(page,k);
 const steps=[await read(page,sel,isRef)];
 for(const k of ['Backspace','Backspace','Backspace','Backspace','3']){await key(page,k);steps.push(await read(page,sel,isRef));}
 await page.evaluate("document.querySelector("+JSON.stringify(sel)+").blur();true");await pause(100);
 return {steps,blur:await read(page,sel,isRef)};
}
async function enter(page,sel,isRef){
 await set100(page,sel,isRef);await select(page,sel);for(const k of '12.4')await key(page,k);
 await key(page,'Enter');return read(page,sel,isRef);
}
async function shiftSequence(page,sel,isRef){
 await set100(page,sel,isRef);await page.evaluate("document.querySelector("+JSON.stringify(sel)+").focus();true");
 const steps=[];for(const k of ['ArrowUp','ArrowDown']){await key(page,k,8);steps.push(await read(page,sel,isRef));}
 return steps;
}
async function touch(page,expression){
 const point=await page.evaluate("(()=>{const e="+expression+";if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!(hit===e||e.contains(hit)))throw Error('touch target obscured');return{x,y,width:r.width,height:r.height}})()");
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
 await pause(80);await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(150);
 return point;
}
try{
 await mkdir(out,{recursive:true});
 const build=await(await fetch(refUrl+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
 report.referenceBuild=build.commit;
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localUrl)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__yearCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{}const e=b?.method==='primary_direction'?{params:b.params,done:false}:null;if(e)window.__yearCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}} `});
 await ref.navigate(`${refUrl}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${reference})`,{timeout:120000});
 await local.navigate(localUrl+'/#chart/direction');
 await local.waitFor(`!!document.querySelector(${JSON.stringify(lsel)})&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const text of ['12.4','12.5','0.5','-','-1.4','.','.5','0012','3001','3000.4','3.14']){
  const original=await typeSequence(ref,rsel,true,text),candidate=await typeSequence(local,lsel,false,text);
  const differences=[];
  for(let i=0;i<original.steps.length;i++){
   const a=original.steps[i],b=candidate.steps[i];
   const nativeIncomplete=(a.value==='-'||a.value==='.'||a.value==='-.')&&b.value===''&&b.badInput;
   const nativeTrailingDot=a.value.endsWith('.')&&a.value.slice(0,-1)===b.value;
   if(a.selected!==b.selected||(!(nativeIncomplete||nativeTrailingDot)&&a.value!==b.value))differences.push({i,reference:a,local:b});
  }
  if(original.blur.value!==candidate.blur.value||original.blur.selected!==candidate.blur.selected)differences.push({blur:{reference:original.blur,local:candidate.blur}});
  report.cases.push({text,original,candidate,differences});
  if(differences.length)report.failures.push({type:'typing',text,differences});
 }
 for(const [text,arrow] of [['12.4','ArrowUp'],['0','ArrowUp'],['3001','ArrowDown'],['-','ArrowUp'],['1','ArrowDown'],['3000','ArrowUp'],['3001','ArrowUp'],['0','ArrowDown']]){
  const original=await arrowSequence(ref,rsel,true,text,arrow),candidate=await arrowSequence(local,lsel,false,text,arrow);
  report.arrows.push({text,arrow,original,candidate});
  if(original.after.value!==candidate.after.value||original.after.selected!==candidate.after.selected||original.blur.value!==candidate.blur.value||original.blur.selected!==candidate.blur.selected)
   report.failures.push({type:'arrow',text,arrow,original,candidate});
 }
 for(const [text,up] of [['0',true],['0',false],['3001',true],['3001',false],['-',true],['-',false],['12.4',false]]){
  const original=await mouseSequence(ref,rsel,true,text,up),candidate=await mouseSequence(local,lsel,false,text,up);
  report.checks.push({type:'mouse',text,up,original,candidate});
  if(original.after.value!==candidate.after.value||original.after.selected!==candidate.after.selected||original.blur.value!==candidate.blur.value||original.blur.selected!==candidate.blur.selected)
   report.failures.push({type:'mouse',text,up,original,candidate});
 }
 for(const [holdMilliseconds,expected] of [[400,101],[900,103]]){
  const original=await hold(ref,rsel,true,holdMilliseconds),candidate=await hold(local,lsel,false,holdMilliseconds);
  report.checks.push({type:'hold',holdMilliseconds,original,candidate});
  for(const [side,result] of [['reference',original],['local',candidate]]){
   const down=result.events.find(e=>e.type==='pointerdown'),up=result.events.find(e=>e.type==='pointerup');
   const actualDuration=down&&up?up.at-down.at:null;
   if(actualDuration===null||Math.abs(actualDuration-holdMilliseconds)>150||Number(result.afterWait.value)!==expected||result.afterWait.selected!==expected||result.afterWait.value!==result.released.value)
    report.failures.push({type:'hold',holdMilliseconds,expected,side,actualDuration,result});
  }
 }
 const originalDelete=await deletion(ref,rsel,true),candidateDelete=await deletion(local,lsel,false);
 report.checks.push({type:'deletion',original:originalDelete,candidate:candidateDelete});
 for(let i=0;i<originalDelete.steps.length;i++){
  const a=originalDelete.steps[i],b=candidateDelete.steps[i];
  const nativeTrailingDot=a.value.endsWith('.')&&a.value.slice(0,-1)===b.value;
  if(a.selected!==b.selected||(!nativeTrailingDot&&a.value!==b.value))report.failures.push({type:'deletion',i,original:a,candidate:b});
 }
 if(originalDelete.blur.value!==candidateDelete.blur.value||originalDelete.blur.selected!==candidateDelete.blur.selected)report.failures.push({type:'deletionBlur',original:originalDelete.blur,candidate:candidateDelete.blur});
 const originalEnter=await enter(ref,rsel,true),candidateEnter=await enter(local,lsel,false);
 report.checks.push({type:'enter',original:originalEnter,candidate:candidateEnter});
 if(originalEnter.value!==candidateEnter.value||originalEnter.selected!==candidateEnter.selected)report.failures.push({type:'enter',original:originalEnter,candidate:candidateEnter});
 const originalShift=await shiftSequence(ref,rsel,true),candidateShift=await shiftSequence(local,lsel,false);
 report.checks.push({type:'shift',original:originalShift,candidate:candidateShift});
 if(originalShift.some((a,i)=>a.value!==candidateShift[i].value||a.selected!==candidateShift[i].selected))report.failures.push({type:'shift',original:originalShift,candidate:candidateShift});
 for(const [width,text,expected] of [[320,'-1.4',1],[390,'12.4',12]]){
  await local.resize(width,900);
  await touch(local,"[...document.querySelectorAll('.mobile-pd-compact-ribbon button')].find(e=>e.innerText.includes('参数'))");
  await local.waitFor("!!document.querySelector('[role=dialog][aria-label=\"主限法运算参数配置\"]')");
  const mobile='[aria-label="手机主限年数"]';
  await set100(local,mobile,false);await select(local,mobile);await key(local,'0');
  const button=await touch(local,"document.querySelector('[aria-label=\"增加手机主限年数\"]')");
  const stepped=await read(local,mobile,false);
  if(stepped.value!=='101'||stepped.selected!==101||button.width<44||button.height<44)throw Error('mobile stepper mismatch '+JSON.stringify({width,button,stepped}));
  await set100(local,mobile,false);await select(local,mobile);for(const k of text)await key(local,k);
  const typed=await read(local,mobile,false);
  const metrics=await local.evaluate("(()=>{const e=document.querySelector('[aria-label=\"手机主限年数\"]'),r=e.getBoundingClientRect();return{inputWidth:r.width,inputHeight:r.height,documentWidth:document.documentElement.scrollWidth,viewport:innerWidth}})()");
  await local.screenshot(out+'/mobile-'+width+'.png');
  const before=await local.evaluate('window.__yearCalls.length');
  const submit=await touch(local,"[...document.querySelectorAll('[role=dialog][aria-label=\"主限法运算参数配置\"] button')].find(e=>e.innerText.includes('确定并计算'))");
  await local.waitFor("window.__yearCalls.slice("+before+").some(e=>e.done&&e.params.pdYears==="+expected+")&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')",{timeout:120000});
  const call=await local.evaluate("window.__yearCalls.slice("+before+").findLast(e=>e.done&&e.params.pdYears==="+expected+")");
  const response=await fetch(refApi+'/predict/pd',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
  const refResult=await response.json(),a=refResult.pd,b=call.response?.Result?.pd||call.response?.Result?.pdlist;
  const rowsEqual=response.ok&&call.status===200&&call.response?.ResultCode===0&&Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((row,i)=>row.length===b[i].length&&Math.abs(Number(row[0])-Number(b[i][0]))<1e-7&&row.slice(1).every((v,j)=>v===b[i][j+1]));
  report.checks.push({type:'mobile',width,text,typed,stepped,button,metrics,submit,request:call.params.pdYears,rows:Array.isArray(b)?b.length:null,rowsEqual});
  if(!rowsEqual||metrics.documentWidth>metrics.viewport+1||metrics.inputHeight<44||submit.height<44)throw Error('mobile request or layout mismatch '+width);
 }
 console.log(JSON.stringify({cases:report.cases.length,arrows:report.arrows.length,checks:report.checks.length,failures:report.failures}));
}catch(error){report.failures.push({type:'exception',error:String(error)});console.error(error);}
finally{
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
 await Promise.all([ref.close(),local.close()]);
}
if(report.failures.length)process.exitCode=1;
