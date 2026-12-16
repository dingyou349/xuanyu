import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { ShuSuanTechniqueRail } from "/src/renderers/shusuan/ShuSuanTechniqueRail.tsx";
import { Tabs } from "/src/components/ui/tabs.tsx";
import { useTechniqueRail } from "/src/components/workbench/TechniqueRail.tsx";
import { TabPanelGroup } from "/src/components/shared/TabPanelGroup.tsx";
import "/src/renderers/shusuan/nanji-workbench.css";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=250)=>new Promise(resolve=>setTimeout(resolve,ms));
function Fixture(){
  const [school,setSchool]=useState("shaozi"),[calls,setCalls]=useState([]);
  const layout=useTechniqueRail(9);
  const select=next=>{setSchool(next);setCalls(v=>[...v,next]);};
  const navigation=<ShuSuanTechniqueRail layout={layout} activeSchool={school} onSelectSchool={select}/>;
  return <div style={{minHeight:"100vh",padding:12,background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <Tabs unstyled orientation={layout.orientation} value={school} onValueChange={select}
      className="horosa-kinastro-grid" style={{minHeight:640}}>
      {layout.placement==="top" && navigation}
      <div style={{background:"var(--xy-surface)",padding:12}}>设置</div>
      <main className="horosa-kinastro-board" style={{padding:12,color:"var(--xy-text)"}}>数算结果阅读区</main>
      <aside style={{background:"var(--xy-surface)",padding:12}}>信息</aside>
      {layout.placement==="right" && navigation}
    </Tabs>
    <section className="nanji-inspector" style={{width:"min(100%, 280px)"}}>
      <TabPanelGroup aria-label="鬼谷信息页签" size="small"
        items={["概览", "四柱", "两头钳", "命格", "断语"].map(label=>({key:label,label}))} />
    </section>
    <output id="state" style={{display:"none"}}>{JSON.stringify({school,calls})}</output>
  </div>;
}
const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
const canvas=doc.createElement('canvas').getContext('2d');
function alpha(value){canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return canvas.getImageData(0,0,1,1).data[3];}
function token(name){const el=doc.createElement('span');el.style.color=`var(${name})`;doc.body.append(el);const value=getComputedStyle(el).color;el.remove();return value;}
const state=()=>JSON.parse(doc.getElementById("state").textContent);
const press=(element,key)=>element.dispatchEvent(new KeyboardEvent("keydown",{key,code:key,bubbles:true,cancelable:true}));
async function render(theme){flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause(1000);}
async function run(theme){
  await render(theme);
  const shell=doc.querySelector('[aria-label="数算技法导航"]'),list=shell.querySelector('[role="tablist"]'),tabs=[...list.querySelectorAll('[role="tab"]')];
  const selected=tabs[0],inactive=tabs[1];
  const reading=doc.querySelector('[role="tablist"][aria-label="鬼谷信息页签"]');
  const readingTabs=[...reading.querySelectorAll('[role="tab"]')];
  const readingWidth={
    track:rect(reading).width,
    available:reading.parentElement.clientWidth,
    trailing:rect(reading).right-rect(readingTabs.at(-1)).right,
  };
  const indicator=list.querySelector('.xy-tab-indicator:not([hidden]) .xy-tab-indicator-surface');
  const before={orientation:list.dataset.orientation,count:tabs.length,tabStops:tabs.filter(e=>e.tabIndex===0).length,
    selected:selected.getAttribute('aria-selected'),
    bg:getComputedStyle(shell).backgroundColor,bgAlpha:alpha(getComputedStyle(shell).backgroundColor),surfaceToken:token('--xy-surface'),
    shadow:getComputedStyle(shell).boxShadow,backdrop:getComputedStyle(shell).backdropFilter,
    selectedBackground:getComputedStyle(selected).backgroundColor,inactiveBackground:getComputedStyle(inactive).backgroundColor,
    selectedColor:getComputedStyle(selected).color,inactiveColor:getComputedStyle(inactive).color,
    selectedRect:rect(selected),indicator:indicator?{...rect(indicator),alpha:alpha(getComputedStyle(indicator).backgroundColor)}:null,
    buttonHeight:rect(selected).height,buttonWidth:rect(selected).width,buttonMinHeight:getComputedStyle(selected).minHeight,list:rect(list),shell:rect(shell),bodyWidth:doc.documentElement.scrollWidth,
    placement:shell.dataset.workbenchRail,stage:rect(doc.querySelector('.horosa-kinastro-board')),readingWidth};
  selected.focus();selected.click();await pause();before.reselected=state();
  press(selected,before.orientation==="horizontal"?'ArrowRight':'ArrowDown');await pause();before.next=state();before.nextFocus=doc.activeElement===inactive;
  press(inactive,'End');await pause();before.last=state();before.lastFocus=doc.activeElement===tabs[8];
  const lastRect=rect(tabs[8]),listRect=rect(list);
  before.focusedVisible=lastRect.left>=listRect.left-2&&lastRect.right<=listRect.right+2&&lastRect.top>=listRect.top-2&&lastRect.bottom<=listRect.bottom+2;
  press(tabs[8],'Home');await pause();before.home=state();before.homeFocus=doc.activeElement===selected;
  before.outline=getComputedStyle(selected).outlineWidth;
  return before;
}
const query=new URL(location.href).searchParams;
if(query.has('visual')){await render(query.get('visual')==='ink'?'ink':'paper');doc.getElementById('result').textContent=JSON.stringify({ready:true});}
else {const ink=await run('ink'),paper=await run('paper');flushSync(()=>root.unmount());await pause();doc.getElementById('result').textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia('(forced-colors: active)').matches,remaining:doc.querySelectorAll('svg.lg-refraction-filter').length});}
