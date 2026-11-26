import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { XQDrawer, XQPanel, XQSegmented, XQSwitch, XQCheckItem, XQSelect, XQDatePicker } from "/src/platform/acg/xq-ui.jsx";

const doc=globalThis.document,root=createRoot(doc.getElementById("fixture"));
const pause=(ms=350)=>new Promise(resolve=>setTimeout(resolve,ms));
function Fixture() {
  const [open,setOpen]=useState(false),[mask,setMask]=useState(true),[draft,setDraft]=useState("初始草稿"),[choice,setChoice]=useState(0),[enabled,setEnabled]=useState(true);
  return <><aside id="obstruction" style={{position:"fixed",inset:"0 auto 0 0",width:180,zIndex:"var(--xy-z-navigation)"}}>侧栏</aside>
    <main style={{marginLeft:180}}><button id="open-mask" onClick={()=>{setMask(true);setOpen(true)}}>可遮罩关闭</button><button id="open-locked" onClick={()=>{setMask(false);setOpen(true)}}>不可遮罩关闭</button></main>
    <XQDrawer open={open} onClose={()=>setOpen(false)} title="地图设置" width={420} placement="right" maskClosable={mask}>
      <XQPanel><div><span>选项</span><span>说明文字</span></div><XQSegmented value={choice} options={[{value:0,label:"本体"},{value:1,label:"黄道度"}]} onChange={event=>setChoice(event.target.value)}/>
        <XQSwitch checked={enabled} onChange={setEnabled}/><XQCheckItem checked={true} onClick={()=>{}}>线条</XQCheckItem></XQPanel>
      <label>草稿<input type="text" value={draft} onChange={event=>setDraft(event.target.value)}/></label><XQSelect aria-label="线路模式" value="all" onChange={()=>{}}><XQSelect.Option value="all">全部</XQSelect.Option></XQSelect><XQDatePicker placeholder="测试日期" onChange={()=>{}}/><span id="fixed-probe" style={{position:"fixed",top:10,left:12}}>固定</span><div style={{height:1200}}>滚动内容</div>
    </XQDrawer></>;
}
function pixel(colors){const canvas=doc.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d");for(const color of colors){ctx.fillStyle=color;ctx.fillRect(0,0,1,1)}return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}
function opaque(color){const ctx=doc.createElement("canvas").getContext("2d");ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[3]===255;}
function contrast(fg,bg){const a=pixel([bg]),b=pixel([bg,fg]);const lum=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
async function pressEscape(){doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause(400)}
async function open(id){const b=doc.getElementById(id);b.focus();b.click();await pause(750);}
async function run(theme){
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause(500);
  await open("open-mask");const panel=doc.querySelector(".acg-ui-drawer"),body=panel.querySelector(".acg-ui-drawer-body"),section=panel.querySelector(".acg-ui-panel");
  const style=getComputedStyle(panel),pseudo=getComputedStyle(panel,"::before"),rect=panel.getBoundingClientRect(),probe=doc.getElementById("fixed-probe").getBoundingClientRect();
  const selected=panel.querySelector('.acg-ui-segmented button[aria-checked="true"]'),unselected=panel.querySelector('.acg-ui-segmented button[aria-checked="false"]'),sw=panel.querySelector('.acg-ui-switch'),check=panel.querySelector('.acg-ui-check');
  const a=getComputedStyle(selected),b=getComputedStyle(unselected),result={engine:panel.dataset.glassyEngine||null,
    sectionBackground:getComputedStyle(section).backgroundColor,sectionOpaque:opaque(getComputedStyle(section).backgroundColor),host:style.backgroundColor,opaque:opaque(style.backgroundColor),ownBackdrop:style.backdropFilter,backdrop:pseudo.backdropFilter,
    focused:panel.contains(doc.activeElement),locked:doc.body.style.overflow==="hidden",covered:doc.elementFromPoint(10,10)?.id!=="obstruction",
    left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,fixedLeft:probe.left,fixedTop:probe.top,
    selectedContrast:contrast(a.color,a.backgroundColor),selectedColor:a.color,selectedBackground:a.backgroundColor,unselectedBackground:b.backgroundColor,
    switchWidth:sw.getBoundingClientRect().width,switchHeight:sw.getBoundingClientRect().height,checkHeight:check.getBoundingClientRect().height,
    closeWidth:panel.querySelector("header button").getBoundingClientRect().width,closeHeight:panel.querySelector("header button").getBoundingClientRect().height,
    segmentHeight:selected.getBoundingClientRect().height,draftHeight:panel.querySelector('input[type="text"]').getBoundingClientRect().height,
    selectHeight:panel.querySelector('[aria-label="线路模式"]').getBoundingClientRect().height,dateHeight:panel.querySelector('[aria-label="测试日期"]').getBoundingClientRect().height,
    scroll:getComputedStyle(body).overflowY,overflow:body.scrollWidth>body.clientWidth+1};
  const switchBounds=()=>{const track=sw.getBoundingClientRect(),knob=sw.querySelector("span").getBoundingClientRect();return {left:knob.left-track.left,right:track.right-knob.right};};
  const switchContrast=()=>{const track=getComputedStyle(sw,matchMedia("(pointer: coarse), (max-width: 767px)").matches?"::before":null).backgroundColor,knob=getComputedStyle(sw.querySelector("span")).backgroundColor;return contrast(knob,track);};
  result.switchOnBounds=switchBounds();result.switchOnContrast=switchContrast();sw.click();await pause(250);result.switchOffBounds=switchBounds();result.switchOffContrast=switchContrast();sw.click();await pause(250);
  body.scrollTop=180;await pause(100);result.scrolled=body.scrollTop>0;
  const input=panel.querySelector('input[type="text"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,"未保存草稿");input.dispatchEvent(new Event("input",{bubbles:true}));await pause(100);
  doc.querySelector(".acg-ui-drawer-backdrop-layer").click();await pause(500);
  result.maskClosed=!doc.querySelector('.acg-ui-drawer:not([data-closed])');result.returnFocus=doc.activeElement?.id==="open-mask";result.unlocked=doc.body.style.overflow!=="hidden";
  await open("open-locked");const again=doc.querySelector(".acg-ui-drawer");result.draft=again.querySelector('input[type="text"]')?.value==="未保存草稿";
  doc.querySelector(".acg-ui-drawer-backdrop-layer").click();await pause(300);result.lockedMaskStays=!!doc.querySelector('.acg-ui-drawer:not([data-closed])');
  await pressEscape();result.escapeClosed=!doc.querySelector('.acg-ui-drawer:not([data-closed])');result.escapeFocus=doc.activeElement?.id==="open-locked";
  return result;
}
const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(250);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
