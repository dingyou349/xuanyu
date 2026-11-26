import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { QiMenNinePalaceBoard } from "/src/renderers/QiMenNinePalaceBoard.tsx";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
const pause=(ms=350)=>new Promise(resolve=>setTimeout(resolve,ms));
const chart={kind:"qimen", params:{}, result:{}};
let recalculated=0;
function Fixture() {
  const [open,setOpen]=useState(false);
  return <div style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    <button id="open-qimen-drawer" onClick={()=>setOpen(true)}>打开遁甲设置</button>
    <QiMenNinePalaceBoard chart={chart} showMobileDrawer={open} setShowMobileDrawer={setOpen} onRecalculate={()=>{recalculated++;}} />
  </div>;
}
function token(name) { const el=doc.createElement("span"); el.style.color=`var(${name})`; doc.body.append(el); const color=getComputedStyle(el).color; el.remove(); return color; }
function measure(popup, scrollSelector) {
  const style=getComputedStyle(popup), pseudo=getComputedStyle(popup,"::before"), rect=popup.getBoundingClientRect(), scroll=popup.querySelector(scrollSelector);
  colorSample.clearRect(0,0,1,1);colorSample.fillStyle=style.backgroundColor;colorSample.fillRect(0,0,1,1);
  return {role:popup.getAttribute("role"),name:popup.getAttribute("aria-label")||doc.getElementById(popup.getAttribute("aria-labelledby"))?.textContent,
    engine:popup.dataset.glassyEngine||null,host:style.backgroundColor,opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    ownBackdrop:style.backdropFilter,pseudoBackdrop:pseudo.backdropFilter,text:style.color,textToken:token("--xy-text"),
    focus:popup.contains(doc.activeElement),locked:doc.body.style.overflow==="hidden",scroll:getComputedStyle(scroll).overflowY,
    horizontalOverflow:scroll.scrollWidth>scroll.clientWidth+1,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};
}
async function open(trigger, selector) {trigger.scrollIntoView({block:"center"}); trigger.focus(); trigger.click(); await pause(800); const popup=doc.querySelector(`${selector}:not([data-closed])`); if (!popup) throw new Error("Missing "+selector); return popup;}
async function esc() {doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await pause();}
async function run(theme) {
  recalculated=0; flushSync(()=>root.render(<Fixture key={theme}/>)); applyThemeCssVariables(theme); if(theme==="paper") applyPaperTone("paper","xuan"); await pause(500);
  const phone=innerWidth<=767;
  const trigger=phone ? doc.querySelector('[aria-label="遁甲参数"]') : doc.getElementById("open-qimen-drawer");
  const drawerSelector=phone ? ".xy-mobile-workbench-overlay.xy-workbench-settings-overlay .xy-dialog" : ".qimen-drawer-panel";
  const drawerPopup=await open(trigger,drawerSelector), drawer=measure(drawerPopup,phone ? ".xy-overlay-body" : ".technique-glass-dialog-scroll");
  const dock=phone ? trigger.closest(".xy-mobile-workbench-dock") : null;
  if (dock) drawer.dockHidden=getComputedStyle(dock).visibility==="hidden";
  drawer.innerBackground=getComputedStyle(drawerPopup.querySelector(".xy-qimen-settings")).backgroundColor;
  const label=[...drawerPopup.querySelectorAll("label")].find(e=>e.textContent.trim()==="盘式");
  const select=doc.getElementById(label.htmlFor); select.scrollIntoView({block:"center"}); select.focus(); select.click(); await pause(800);
  const options=doc.querySelector('[data-slot="select-content"]'); if(!options) throw new Error("Missing drawer select");
  const o=options.getBoundingClientRect(), hit=doc.elementFromPoint(o.left+o.width/2,o.top+o.height/2);
  drawer.selectOnTop=options.contains(hit); drawer.selectAccessible=!options.closest('[aria-hidden="true"], [inert]');
  await esc(); drawer.selectClosed=!doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  const nestedTrigger=[...drawerPopup.querySelectorAll("button")].find(e=>e.textContent.trim()==="传本设置");
  const nestedPopup=await open(nestedTrigger,".qimen-settings-modal"), nested=measure(nestedPopup,".glass-form-scroll");
  const n=nestedPopup.getBoundingClientRect(), nestedHit=doc.elementFromPoint(n.left+n.width/2,n.top+n.height/2);
  nested.onTop=nestedPopup.contains(nestedHit); nested.accessible=!nestedPopup.closest('[aria-hidden="true"], [inert]');
  await esc(); nested.closed=!doc.querySelector('.qimen-settings-modal:not([data-closed])'); nested.focusRestored=doc.activeElement===nestedTrigger;
  nested.parentOpen=!!doc.querySelector(`${drawerSelector}:not([data-closed])`); nested.parentLocked=doc.body.style.overflow==="hidden";
  await esc(); drawer.closed=!doc.querySelector(`${drawerSelector}:not([data-closed])`); drawer.focusRestored=doc.activeElement===trigger;
  if (dock) drawer.dockRestored=getComputedStyle(dock).visibility==="visible";
  drawer.unlocked=doc.body.style.overflow!=="hidden"; drawer.recalculated=recalculated; return {drawer,nested};
}
const ink=await run("ink"), paper=await run("paper"); flushSync(()=>root.unmount()); await pause(150);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
  forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
