import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import "/src/planetarium/planetarium.css";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {PlanetariumTimeControl} from "/src/planetarium/timeControl.tsx";
import {DateTime} from "/src/planetarium/dateTime.ts";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
function Fixture({fullscreenTest=false}){
  const [time,setTime]=useState(()=>new DateTime({year:1999,month:12,date:31,hour:23,minute:59,second:59,zone:"+05:30"}));
  return <div className="horosa-planetarium-page" style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg,#345068 0 60px,#7792a0 60px 120px)"}}>
    {fullscreenTest&&<button id="fullscreen-entry" onClick={()=>doc.querySelector(".horosa-planetarium-page").requestFullscreen()}>进入全屏</button>}
    <aside className="planetarium-side"><div className="planetarium-time"><PlanetariumTimeControl time={time} onChange={setTime}/></div></aside>
    <output id="time">{time.format("YYYY-MM-DD HH:mm:ss")} {time.zone}</output>
  </div>;
}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
const click=async el=>{if(!el)throw Error("Missing control");el.click();await pause(400);};
async function open(){const trigger=doc.querySelector(".planetarium-time-display");trigger.focus();await click(trigger);
  const popup=doc.querySelector(".planetarium-time-dialog:not([data-closed])");if(!popup)throw Error("时间窗口未打开");return popup;}
function setValue(el,value){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,value);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));}
async function run(theme,visual){
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause();
  const trigger=doc.querySelector(".planetarium-time-display"),popup=await open();await pause(500);
  if(visual)return {ready:true};
  const style=getComputedStyle(popup),rect=popup.getBoundingClientRect(),scroll=popup.querySelector(".technique-glass-dialog-scroll");
  const panel={pane:popup.matches(".technique-glass-dialog"),role:popup.getAttribute("role"),
    host:style.backgroundColor,backdrop:style.backdropFilter,
    text:style.color,textToken:token("--xy-text"),focus:popup.contains(doc.activeElement),locked:doc.body.style.overflow==="hidden",
    labels:[...popup.querySelectorAll('[role="combobox"], input:not([type="hidden"], [aria-hidden="true"])')].every(el=>!!el.getAttribute("aria-label")),scroll:getComputedStyle(scroll).overflowY,
    left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom, horizontalOverflow:scroll.scrollWidth>scroll.clientWidth+1,
    initialZone:popup.querySelector('[aria-label="时区"]').getAttribute("data-value"),stepHeight:popup.querySelector(".civil-time-shift").getBoundingClientRect().height,
    closeBg:getComputedStyle(popup.querySelector(".civil-time-apply")).backgroundColor,closeText:getComputedStyle(popup.querySelector(".civil-time-apply")).color,
    accentFill:token("--xy-accent-fill"),accentText:token("--xy-accent-contrast")};
  const byLabel=name=>popup.querySelector('[aria-label="'+name+'"]');
  const choose=async(name,value)=>{
    const select=byLabel(name);
    await click(select);
    const list=doc.getElementById(select.getAttribute("aria-controls"));
    const option=[...list?.querySelectorAll('[role="option"]')??[]].find(el=>el.getAttribute("data-value")===value);
    if(!option)throw Error("Missing option "+name+" "+value);
    option.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerType:"mouse"}));
    await click(option);
  };
  await click(byLabel("观测时间向后"));panel.forward=doc.getElementById("time").textContent;
  await click(byLabel("观测时间向前"));panel.reverse=doc.getElementById("time").textContent;
  await choose("观测时间步长","1mo");await click(byLabel("观测时间向后"));panel.month=doc.getElementById("time").textContent;
  const year=byLabel("年份");year.focus();setValue(year,"2001");year.blur();await pause(100);
  await choose("月份","3");await choose("日期","5");panel.editDate=doc.getElementById("time").textContent;
  await click(popup.querySelector(".civil-time-apply"));panel.completed=!doc.querySelector(".planetarium-time-dialog:not([data-closed])");
  panel.completedFocus=doc.activeElement===trigger;panel.unlocked=doc.body.style.overflow!=="hidden";
  const again=await open();doc.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause(500);
  panel.escaped=!doc.querySelector(".planetarium-time-dialog:not([data-closed])");panel.focusRestored=doc.activeElement===trigger;
  return panel;
}
const params=new URL(location.href).searchParams,visual=params.get("visual");
if(params.has("fullscreen")){applyThemeCssVariables("paper");flushSync(()=>root.render(<Fixture fullscreenTest/>));await pause();doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else if(visual){await run(visual,true);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else{const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(100);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches});}
