import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import "/src/planetarium/planetarium.css";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {GeoCoordModal} from "/src/planetarium/geoCoordModal.tsx";

const doc=globalThis.document,root=createRoot(doc.getElementById("fixture"));
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
function Fixture({fullscreenTest=false}){
  const [record,setRecord]=useState(null);
  return <div className="horosa-planetarium-page" style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg,#345068 0 60px,#7792a0 60px 120px)"}}>
    {fullscreenTest&&<button id="fullscreen-entry" onClick={()=>doc.querySelector(".horosa-planetarium-page").requestFullscreen()}>进入全屏</button>}
    <GeoCoordModal lat={31.2} lng={121.5} onOk={setRecord}><button id="geo-trigger">经纬度选择</button></GeoCoordModal>
    <output id="location">{record?JSON.stringify(record):""}</output>
  </div>;
}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
function opaque(color){const ctx=doc.createElement("canvas").getContext("2d");ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]===255;}
const click=async el=>{el.click();await pause(650);};
async function open(){const trigger=doc.getElementById("geo-trigger");trigger.focus();await click(trigger);
  const popup=doc.querySelector(".planetarium-modal-dialog:not([data-closed])");if(!popup)throw Error("观测地窗口未打开");return popup;}
function setValue(el,value){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,value);el.dispatchEvent(new Event("input",{bubbles:true}));}
async function run(theme,visual){
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause();
  const trigger=doc.getElementById("geo-trigger"),popup=await open();await pause(500);
  if(visual)return {ready:true};
  const style=getComputedStyle(popup),rect=popup.getBoundingClientRect(),scroll=popup.querySelector(".technique-glass-dialog-scroll"),inputs=popup.querySelectorAll(".custom-form-grid input");
  const panel={engine:popup.dataset.glassyEngine||null,role:popup.getAttribute("role"),name:popup.getAttribute("aria-label"),
    host:style.backgroundColor,opaque:opaque(style.backgroundColor),ownBackdrop:style.backdropFilter,pseudoBackdrop:getComputedStyle(popup,"::before").backdropFilter,
    text:style.color,textToken:token("--xy-text"),focus:popup.contains(doc.activeElement),locked:doc.body.style.overflow==="hidden",
    labels:[...popup.querySelectorAll(".custom-form-grid label")].every(l=>!!l.control),scroll:scroll?getComputedStyle(scroll).overflowY:null,
    left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
    horizontalOverflow:popup.scrollWidth>popup.clientWidth+1,
    hawaii:[...popup.querySelectorAll(".preset-btn")].find(el=>el.textContent.includes("夏威夷"))?.querySelector("small")?.textContent};
  setValue(inputs[0],"自测地点");setValue(inputs[1],"-12.5");setValue(inputs[2],"0");setValue(inputs[3],"+09:00");await pause(100);
  await click(popup.querySelector(".btn-confirm"));
  panel.applied=doc.getElementById("location").textContent;panel.closedAfterApply=!doc.querySelector(".planetarium-modal-dialog:not([data-closed])");
  await open();doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause(500);
  panel.escaped=!doc.querySelector(".planetarium-modal-dialog:not([data-closed])");panel.focusRestored=doc.activeElement===trigger;panel.unlocked=doc.body.style.overflow!=="hidden";
  if(!panel.escaped)doc.querySelector(".planetarium-modal-dialog .close-btn").click();await pause();
  const again=await open();await click(again.querySelector(".preset-btn"));
  panel.preset=doc.getElementById("location").textContent;panel.presetClosed=!doc.querySelector(".planetarium-modal-dialog:not([data-closed])");
  return panel;
}
const params=new URL(location.href).searchParams,visual=params.get("visual");
if(params.has("fullscreen")){applyThemeCssVariables("paper");flushSync(()=>root.render(<Fixture fullscreenTest/>));await pause();doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else if(visual){await run(visual,true);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else{const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(100);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});}
