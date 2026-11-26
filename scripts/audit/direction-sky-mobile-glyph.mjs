// Run against the local Vite app on :5198 and its native service.
// Fresh narrow-screen scenes check the actual glyph textures and event card.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

async function selectSkyView(browser,value){
 const trigger='[aria-label="主限三维观察视角"]';
 if(await browser.evaluate(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('data-value')`)===value)return;
 await browser.evaluate(`document.querySelector(${JSON.stringify(trigger)}).click();true`);
 const option=`[role="option"][data-value="${value}"]`;
 await browser.waitFor(`!!document.querySelector(${JSON.stringify(option)})`);
 await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(option)});e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse'}));e.click();return true})()`);
 await browser.waitFor(`document.querySelector(${JSON.stringify(trigger)})?.getAttribute('data-value')===${JSON.stringify(value)}`);
}
const out='.artifacts/direction-sky/mobile-glyph';await mkdir(out,{recursive:true});
const hook=`(()=>{const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...args){const m=this.measureText(String(text));this.canvas.__caption={text:String(text),font:this.font,left:args[0]-m.actualBoundingBoxLeft,right:args[0]+m.actualBoundingBoxRight,width:this.canvas.width};return f.call(this,text,...args)}})()`;
const reports=[];
for(const width of [320,390]){
 const b=await new BrowserSession().open({width,height:900});
 try{
  await b.send('Page.addScriptToEvaluateOnNewDocument',{source:hook});
  await b.navigate('http://127.0.0.1:5198/#chart/direction');
  await b.waitFor(`!!document.querySelector('.mobile-direction-ribbon-bar')`,{timeout:90000});
  await b.evaluate(`(()=>{const e=[...document.querySelectorAll('.ribbon-tab-chip')].find(e=>e.textContent.trim()==='主限天球');if(!e)throw Error('找不到移动端技法按钮');e.scrollIntoView({block:'nearest',inline:'center'});e.click();return true})()`);
  await b.waitFor(`document.querySelectorAll('[data-event-lane] title').length>0&&!!document.querySelector('[aria-label="主限三维球面画布"] canvas')`,{timeout:120000});
  const module=await b.evaluate(`(async()=>{const s=await (await fetch('/src/direction/AstroOriginalPrimaryEvent3DSphere.tsx')).text();const i=s.indexOf('"/node_modules/.vite/deps/three.js?'),j=s.indexOf('"',i+1);return i<0?null:s.slice(i+1,j)})()`);
  if(!module)throw Error('找不到 Three.js 模块');
  await b.evaluate(`(async()=>{const t=await import(${JSON.stringify(module)});const add=t.Scene.prototype.add;t.Scene.prototype.add=function(...o){window.__actualScene=this;return add.apply(this,o)};return true})()`);
  const target='1990-03-21 22:20:48';
  await b.evaluate(`(()=>{const t=[...document.querySelectorAll('[data-event-lane] title')].find(t=>t.textContent.includes(${JSON.stringify(target)}));if(!t)throw Error('找不到事件');t.parentElement.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`);
  await b.waitFor(`document.querySelector('[aria-label="天球所选事件"]')?.innerText.includes(${JSON.stringify(target)})`);
  await b.waitFor(`document.querySelector('[aria-label="主限弧定位百分比"]')?.innerText==='100%'`,{timeout:30000});
  await pause(300);
  const read=`(()=>{const canvas=document.querySelector('[aria-label="主限三维球面画布"]'),box=canvas.getBoundingClientRect(),d=document.querySelector('[aria-label="主限天球事件标注"]'),db=d.getBoundingClientRect(),style=getComputedStyle(d);const lines=[...d.querySelectorAll('p')].flatMap(p=>{const r=document.createRange();r.selectNodeContents(p);return [...r.getClientRects()]});let group=null;window.__actualScene.traverse(o=>{if(o.isLine&&o.material.opacity===.55&&o.geometry.attributes.position.count===2)group=o.parent});const selected=[...(group?.children||[]),...window.__actualScene.children];const glyphs=selected.filter(o=>o.isSprite&&o.visible&&o.material.color.getHexString()==='00e0e0'&&['JR','R'].includes(o.material.map.image.__caption?.text)).map(o=>({caption:o.material.map.image.__caption,scale:o.scale.y/1.1}));return {viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,stage:{width:box.width,height:box.height},fontReady:document.fonts.check('128px "ywastrochart"'),card:{visible:style.display!=='none',font:parseFloat(style.fontSize),text:d.innerText,clipped:lines.filter(x=>x.left<db.left-1||x.right>db.right+1).length},glyphs}})()`;
  const globe=await b.evaluate(read);
  await selectSkyView(b,'center');await pause(250);
  const center=await b.evaluate(read);
  await selectSkyView(b,'globe');
  await b.evaluate(`document.querySelector('[aria-label="主限三维球面画布"]').scrollIntoView({block:'center'});true`);await pause(250);
  const restored=await b.evaluate(read);
  await b.screenshot(`${out}/${width}.png`);
  reports.push({width,globe,center,restored,errors:b.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text)});
 }finally{await b.close()}
}
await writeFile(out+'/report.json',JSON.stringify(reports,null,2));console.log(JSON.stringify(reports,null,2));
const bad=reports.some(({width,globe,center,restored,errors})=>{
 const radius=Math.max(60,Math.min(globe.stage.width,globe.stage.height)/2-42);
 const expected={JR:Math.max(.06,8.5/radius),R:Math.max(.048,6.5/radius)};
 const glyph=(s,text)=>s.glyphs?.find(x=>x.caption.text===text);
 return errors.length||globe.pageWidth>width||!globe.fontReady||!globe.card.visible||globe.card.font<13||globe.card.clipped||!globe.card.text.includes('λ=')||Object.entries(expected).some(([text,size])=>{
  const a=glyph(globe,text),b=glyph(center,text),c=glyph(restored,text),cap=a?.caption;
  return !a||!b||!c||!cap.font.includes('ywastrochart')||cap.left<0||cap.right>cap.width||Math.abs(a.scale-size)>1e-5||Math.abs(b.scale-a.scale*1.35)>1e-5||Math.abs(c.scale-a.scale)>1e-5;
 });
});
if(bad)throw Error('窄屏星象字形、视角缩放或事件说明不符');
