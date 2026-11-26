import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { AuxiliaryDerivedSidebar } from "/src/renderers/auxiliary/AuxiliaryDerivedSidebar.tsx";
import { AuxiliaryHoraryPanel } from "/src/renderers/auxiliary/AuxiliaryHoraryPanel.tsx";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=350)=>new Promise(resolve=>setTimeout(resolve,ms));
const params={date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,lat:30,lon:120,hsys:1,zodiacal:0,termsVariant:3};
const seed={kind:"astrology",params,result:{chart:{objects:[],houses:[]}},recordType:"case",settings:{schema:"divination-horary-v1",module:"horary",extra:{}}};
let applied=0;
function Fixture({mode}) {
  return <div style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    {mode==="school" ? <AuxiliaryDerivedSidebar params={params} onApply={()=>{applied++;}}/> : <AuxiliaryHoraryPanel params={params} chart={seed}/>}
  </div>;
}
async function waitFor(fn, what) {for(let i=0;i<80;i++){const value=fn();if(value)return value;await pause(100);}throw new Error("Missing " + what);}
const button=(container,text)=>[...container.querySelectorAll('button')].find(e=>e.textContent.trim()===text);
async function selectSchool(trigger) {
  trigger.scrollIntoView({block:"center"}); trigger.focus(); trigger.click();
  const option=await waitFor(()=>[...doc.querySelectorAll('[role="option"]')].find(e=>e.textContent.trim()==="Ptolemy"),"Ptolemy option");
  option.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerType:"mouse"})); option.click();
  return waitFor(()=>doc.querySelector('.xy-dialog:not([data-closed])'),"school confirmation");
}
function measure(dialog) {
  const style=getComputedStyle(dialog), rect=dialog.getBoundingClientRect(), hit=doc.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
  const ctx=doc.createElement("canvas").getContext("2d");ctx.clearRect(0,0,1,1);ctx.fillStyle=style.backgroundColor;ctx.fillRect(0,0,1,1);
  return {engine:dialog.dataset.glassyEngine||null,role:dialog.getAttribute("role"),host:style.backgroundColor,
    opaque:ctx.getImageData(0,0,1,1).data[3]===255,ownBackdrop:style.backdropFilter,pseudoBackdrop:getComputedStyle(dialog,"::before").backdropFilter,focus:dialog.contains(doc.activeElement),
    locked:doc.body.style.overflow==="hidden",onTop:dialog.contains(hit),left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};
}
async function esc() {doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause();}
async function run(theme) {
  applied=0; applyThemeCssVariables(theme); if(theme==="paper") applyPaperTone("paper","xuan");
  flushSync(()=>root.render(<Fixture key={theme+"school"} mode="school"/>)); await pause(500);
  const schoolTrigger=doc.querySelector('[aria-label="分盘流派预设"]'); let dialog=await selectSchool(schoolTrigger); await pause(800);
  const school=measure(dialog); await esc();
  school.closed=!doc.querySelector('.xy-dialog:not([data-closed])'); school.focusRestored=doc.activeElement===schoolTrigger; school.noApply=applied===0;
  dialog=await selectSchool(schoolTrigger); await pause(400); button(dialog,"继续切换").click(); await pause();
  school.applied=applied===1; school.confirmClosed=!doc.querySelector('.xy-dialog:not([data-closed])'); school.confirmFocusRestored=doc.activeElement===schoolTrigger;

  flushSync(()=>root.render(<Fixture key={theme+"horary"} mode="horary"/>)); await waitFor(()=>doc.querySelector("[data-fixture-horary]"),"judgment fixture"); await pause(500);
  const save=await waitFor(()=>{const b=button(doc,"存为事件盘");return b&&!b.disabled?b:null;},"event save button");
  save.scrollIntoView({block:"center"}); save.focus(); save.click();
  dialog=await waitFor(()=>doc.querySelector('.xy-dialog:not([data-closed])'),"event dialog"); await pause(800);
  const event=measure(dialog), field=dialog.querySelector('[aria-label="事件名称"]'); event.field=!!field;
  await esc(); event.closed=!doc.querySelector('.xy-dialog:not([data-closed])'); event.focusRestored=doc.activeElement===save; event.unlocked=doc.body.style.overflow!=="hidden";
  return {school,event};
}
const ink=await run("ink"), paper=await run("paper"); flushSync(()=>root.unmount()); await pause(150);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
  forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
