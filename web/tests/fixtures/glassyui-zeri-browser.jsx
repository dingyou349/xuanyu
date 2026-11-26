import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {ZeriBoard} from "/src/renderers/zeri/ZeriBoard.tsx";
import {ZeriSection,ZeriSelect,ZeriButton} from "/src/renderers/zeri/zeriUi.tsx";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
function waitForElement(selector) {
  const existing = doc.querySelector(selector);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(() => {
      const element = doc.querySelector(selector);
      if (!element) return;
      clearTimeout(timeout);
      observer.disconnect();
      resolve(element);
    });
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error(`找不到择日组件 ${selector}`));
    }, 15000);
    observer.observe(doc.getElementById("fixture"), { childList: true, subtree: true });
  });
}
function Fixture(){
  const [number,setNumber]=useState(1);
  return <div id="scene" style={{minHeight:"100vh",padding:12,background:"repeating-linear-gradient(130deg,#526979 0 70px,#a5aca3 70px 140px)"}}>
    <div id="board" style={{height:550}}><ZeriBoard/></div>
    <div id="control-check"><ZeriSection title="控件验证"><ZeriSelect value={number} onChange={setNumber} options={[{value:0,label:"零"},{value:1,label:"一"}]}/><ZeriButton text="不可操作" disabled/><output id="number">{typeof number}:{number}</output></ZeriSection></div>
  </div>;
}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
const canvas=doc.createElement("canvas").getContext("2d");
function alpha(value){canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return canvas.getImageData(0,0,1,1).data[3];}
const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};
async function run(theme,visual){
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");
  const section = await waitForElement("#board section");
  if(visual)return {ready:true};
  const board=doc.querySelector("#board > div"),tab=doc.querySelector('#board [role="tab"]'),select=doc.querySelector('#control-check [data-slot="select-trigger"]');
  if(!board||!section||!tab||!select)throw Error("缺少择日组件");
  tab.focus();await pause(500);
  const panel={boardBg:getComputedStyle(board).backgroundColor,boardText:getComputedStyle(board).color,
    bgToken:token("--xy-bg"),textToken:token("--xy-text"),
    cardMaterial:section.dataset.solidGlass||null,cardBg:getComputedStyle(section).backgroundColor,cardAlpha:alpha(getComputedStyle(section).backgroundColor),
    cardToken:token("--xy-surface-raised"),cardBackdrop:getComputedStyle(section).backdropFilter,cardShadow:getComputedStyle(section).boxShadow,
    tabSelected:tab.getAttribute("aria-selected"),tabFocus:tab.matches(":focus-visible"),tabOutline:getComputedStyle(tab).outlineWidth,
    tabRect:rect(tab),indicator:(()=>{const el=tab.parentElement.querySelector(".xy-tab-indicator:not([hidden]) .xy-tab-indicator-surface");return el?{...rect(el),alpha:alpha(getComputedStyle(el).backgroundColor)}:null;})(),
    selectBg:getComputedStyle(select).backgroundColor,selectText:getComputedStyle(select).color,
    exposesConditionJson:board.querySelector("pre")!==null,
    disabled:[...doc.querySelectorAll("#control-check button")].find(node=>node.textContent.trim()==="不可操作").disabled,
    horizontalOverflow:board.scrollWidth>board.clientWidth+1,
    tabHeight:tab.getBoundingClientRect().height};
  select.click();await pause(300);
  const zero=[...doc.querySelectorAll('[role="option"]')].find(node=>node.textContent.trim()==="零");
  if(!zero)throw Error("缺少数字选项");
  zero.click();await pause(300);panel.numeric=doc.getElementById("number").textContent;
  const params=[...doc.querySelectorAll("#board button")].find(b=>b.textContent.trim()==="参数…");
  params.click();await pause(100);
  const conditionNumber=doc.querySelector('#board input[type="number"]');
  if(!conditionNumber)throw Error("缺少条件数字输入");
  panel.conditionInput=rect(conditionNumber);panel.conditionField=rect(conditionNumber.closest('[data-solid-glass="field"]'));
  panel.conditionHeight=panel.conditionInput.height;panel.conditionFont=getComputedStyle(conditionNumber).fontSize;
  const huangli=[...doc.querySelectorAll("#board button")].find(b=>b.textContent.trim()==="黄历择日");huangli.click();await pause(700);
  panel.switchText=doc.querySelector("#board").textContent.includes("老黄历日课");panel.switchSelected=huangli.getAttribute("aria-selected");
  return panel;
}
const visual=new URL(location.href).searchParams.get("visual");
if(visual){await run(visual,true);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else{const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(150);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});}
