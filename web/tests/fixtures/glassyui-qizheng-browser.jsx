import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { QiZhengStudio } from "/src/renderers/qizheng/QiZhengStudio.tsx";

const doc = globalThis.document;
const stage = (value) => { doc.documentElement.dataset.fixtureStage = value; };
const root = createRoot(doc.getElementById("fixture"));
const colorSample = doc.createElement("canvas").getContext("2d", {willReadFrequently:true});
const pause = (ms = 350) => new Promise(resolve => setTimeout(resolve, ms));
const chart = {kind:"qizhengkin", params:{}};
function Fixture() {
  const [drawer, setDrawer] = useState(false);
  return <div style={{minHeight:"100vh", background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    <button id="open-qizheng-drawer" onClick={() => setDrawer(true)}>打开七政设置</button>
    <QiZhengStudio chart={chart} result={{}} showMobileDrawer={drawer} setShowMobileDrawer={setDrawer} />
  </div>;
}
function token(name) { const el=doc.createElement("span"); el.style.color=`var(${name})`; doc.body.append(el); const value=getComputedStyle(el).color; el.remove(); return value; }
function measure(popup) {
  const style=getComputedStyle(popup), pseudo=getComputedStyle(popup,"::before"), rect=popup.getBoundingClientRect(), scroll=popup.querySelector(".technique-glass-dialog-scroll, .xy-overlay-body");
  colorSample.clearRect(0,0,1,1); colorSample.fillStyle=style.backgroundColor; colorSample.fillRect(0,0,1,1);
  return {role:popup.getAttribute("role"), name:popup.getAttribute("aria-label") || doc.getElementById(popup.getAttribute("aria-labelledby"))?.textContent,
    engine:popup.dataset.glassyEngine || null, host:style.backgroundColor, opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    ownBackdrop:style.backdropFilter, pseudoBackdrop:pseudo.backdropFilter, text:style.color, textToken:token("--xy-text"),
    focus:popup.contains(doc.activeElement), locked:doc.body.style.overflow === "hidden", scroll:getComputedStyle(scroll).overflowY,
    horizontalOverflow:scroll.scrollWidth > scroll.clientWidth+1, scrollWidth:scroll.scrollWidth, clientWidth:scroll.clientWidth, left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};
}
async function open(trigger, selector) {
  if (!trigger) throw new Error("Missing trigger for dialog " + selector);
  trigger.scrollIntoView({block:"center",inline:"center"}); trigger.focus(); trigger.click(); await pause(800);
  const popup=doc.querySelector(`${selector}:not([data-closed])`); if (!popup) throw new Error("Missing dialog " + selector); return popup;
}
async function esc() {doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await pause();}
async function run(theme) {
  stage(`${theme}: render`); flushSync(() => root.render(<Fixture key={theme}/>)); applyThemeCssVariables(theme); if (theme==="paper") applyPaperTone("paper","xuan"); await pause(500);
  const phone=innerWidth<=767;
  let detailsTrigger;
  if (phone) {
    detailsTrigger=doc.querySelector('[aria-label="七政判读"]');
    await open(detailsTrigger, ".xy-mobile-workbench-overlay:not(.xy-workbench-settings-overlay) .xy-dialog");
  } else if (innerWidth<=1023) {
    const deckTab=[...doc.querySelectorAll('[role="tab"]')].find(tab=>tab.textContent.trim()==="研学甲板");
    if (!deckTab) throw new Error("Missing Qi Zheng study tab");
    deckTab.click(); await pause();
  }
  const quickTrigger=[...doc.querySelectorAll(".qizheng-study-actions button")].find(b=>b.textContent.trim()==="化曜");
  stage(`${theme}: open quick reference`); let popup=await open(quickTrigger, ".horosa-guolao-quick-modal-card"), quick=measure(popup);
  quick.title=getComputedStyle(popup.querySelector(".horosa-guolao-modal-title")).color;
  quick.body=popup.textContent.includes("十干生年化曜") && popup.querySelectorAll(".horosa-guolao-quick-table-row").length > 1;
  quick.cardText=getComputedStyle(popup.querySelector(".horosa-guolao-quick-card-text")).color; quick.secondaryToken=token("--xy-text-secondary");
  await esc(); quick.closed=!doc.querySelector('.horosa-guolao-quick-modal-card:not([data-closed])'); quick.focusRestored=doc.activeElement===quickTrigger;
  if (phone) {
    quick.detailsOpen=!!doc.querySelector('.xy-mobile-workbench-overlay:not(.xy-workbench-settings-overlay) .xy-dialog:not([data-closed])');
    await esc();
    quick.detailsClosed=!doc.querySelector('.xy-mobile-workbench-overlay:not(.xy-workbench-settings-overlay) .xy-dialog:not([data-closed])');
    quick.detailsFocusRestored=doc.activeElement===detailsTrigger;
  }
  const drawerTrigger=doc.querySelector(phone ? '[aria-label="七政参数"]' : "#open-qizheng-drawer");
  const drawerSelector=phone ? ".xy-mobile-workbench-overlay.xy-workbench-settings-overlay .xy-dialog" : ".qizheng-drawer-content";
  stage(`${theme}: open settings`); popup=await open(drawerTrigger, drawerSelector); let drawer=measure(popup);
  const filterTrigger=[...popup.querySelectorAll("button")].find(b=>b.textContent.includes("神煞与容许度筛选"));
  stage(`${theme}: open nested filter`); const filterPopup=await open(filterTrigger, ".qizheng-modal-content"), filter=measure(filterPopup);
  const birthGroup=filterPopup.querySelector('[role="group"][aria-label="本命神煞"]');
  const accessibleName=element=>element.getAttribute("aria-label") || element.getAttribute("aria-labelledby")?.split(/\s+/).map(id=>doc.getElementById(id)?.textContent.trim()).join(" ");
  const checkbox=[...birthGroup.querySelectorAll('[role="checkbox"]')].find(element=>accessibleName(element)==="劫杀");
  if (!checkbox) throw new Error("Missing accessible birth-god checkbox 劫杀");
  filter.groups=[...filterPopup.querySelectorAll('[role="group"]')].map(group=>group.getAttribute("aria-label")); filter.checkboxName=accessibleName(checkbox);
  filter.before=checkbox.getAttribute("aria-checked"); checkbox.click(); await pause(); filter.after=checkbox.getAttribute("aria-checked");
  [...filterPopup.querySelectorAll("button")].find(b=>b.textContent === "恢复全选").click(); await pause(); filter.restored=checkbox.getAttribute("aria-checked");
  stage(`${theme}: close nested filter`); await esc(); filter.closed=!doc.querySelector('.qizheng-modal-content:not([data-closed])'); filter.focusRestored=doc.activeElement===filterTrigger;
  filter.parentLocked=doc.body.style.overflow === "hidden"; filter.parentOpen=!!doc.querySelector(`${drawerSelector}:not([data-closed])`);
  stage(`${theme}: close settings`); await esc(); drawer.closed=!doc.querySelector(`${drawerSelector}:not([data-closed])`); drawer.focusRestored=doc.activeElement===drawerTrigger;
  drawer.unlocked=doc.body.style.overflow !== "hidden"; return {quick,drawer,filter};
}
const ink=await run("ink"), paper=await run("paper"); flushSync(() => root.unmount()); await pause(150);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
  forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
