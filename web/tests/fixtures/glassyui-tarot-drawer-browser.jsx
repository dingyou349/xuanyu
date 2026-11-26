import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { TarotCardDetailDrawer } from "/src/renderers/tarot/TarotCardDetailDrawer.tsx";
import { sourceDeck } from "/src/renderers/tarot/starqueNativeContract.ts";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=350)=>new Promise(resolve=>setTimeout(resolve,ms));
const cards=[
  {id:68,sid:"p06",name_cn:"钱币六",name_en:"Six of Pentacles",arcana:"minor",suit:"pentacles",number:6,element:"earth",symbol:"●",astro:"taurus",path:26,sephira:6,decanTitle:"Success",decanPlanet:"moon",decanSign:"taurus",meaningsManual:{up:"公平分享",rev:"不公"}},
  {id:1,sid:"the_magician",name_cn:"魔术师",name_en:"The Magician",arcana:"major",number:1,element:"air",symbol:"Ⅰ",hebrew:"Beth",astro:"Mercury",meaningsManual:{up:"创造力",rev:"欺瞒"}},
];
const draws=[{position:{label:"过去"}},{position:{label:"现在"}}];
function Fixture() {
  const [open,setOpen]=useState(false), [idx,setIdx]=useState(0);
  return <div style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    <button id="open-tarot" onClick={()=>setOpen(true)}>打开单卡详情</button>
    <TarotCardDetailDrawer card={cards[idx]} deck={sourceDeck("rws")} visible={open} onClose={()=>setOpen(false)} draws={draws} selectedIdx={idx} onSelectDraw={setIdx}/>
  </div>;
}
function token(name) {const el=doc.createElement("span"); el.style.color=`var(${name})`; doc.body.append(el); const color=getComputedStyle(el).color; el.remove(); return color;}
const canvas=doc.createElement("canvas").getContext("2d");
function alpha(value){canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return canvas.getImageData(0,0,1,1).data[3];}
async function open(trigger) {trigger.focus(); trigger.click(); await pause(800); const popup=doc.querySelector('.tarot-card-detail-drawer:not([data-closed])'); if (!popup) throw new Error("Missing tarot drawer"); return popup;}
async function run(theme,visual=false) {
  flushSync(()=>root.render(<Fixture key={theme}/>)); applyThemeCssVariables(theme); if(theme==="paper") applyPaperTone("paper","xuan"); await pause(400);
  const trigger=doc.getElementById("open-tarot"), popup=await open(trigger);
  if (visual) return {ready:true};
  const style=getComputedStyle(popup), rect=popup.getBoundingClientRect(), body=popup.querySelector(".tarot-card-detail-body"), bodyStyle=getComputedStyle(body);
  const title=popup.querySelector("#tarot-sec-corr > div"), textarea=popup.querySelector(".tarot-personal-textarea");
  const panel={material:popup.dataset.solidGlass||null,host:style.backgroundColor,hostAlpha:alpha(style.backgroundColor),surfaceToken:token("--xy-surface-raised"),
    ownBackdrop:style.backdropFilter,shadow:style.boxShadow,text:style.color,textToken:token("--xy-text"),
    title:getComputedStyle(title).color,titleToken:token("--xy-text-secondary"),inputText:getComputedStyle(textarea).color,
    focus:popup.contains(doc.activeElement),locked:doc.body.style.overflow==="hidden",scroll:bodyStyle.overflowY,
    scrollable:body.scrollHeight>body.clientHeight,horizontalOverflow:body.scrollWidth>body.clientWidth+1,
    left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
    closeSize:popup.querySelector('.tarot-card-detail-close-btn').getBoundingClientRect().height};
  const next=[...popup.querySelectorAll('button')].find(el=>el.textContent.trim()==='下一牌位 ›'); next.click(); await pause();
  panel.navigated=popup.textContent.includes("第 2/2 牌 · 现在") && popup.textContent.includes("The Magician");
  doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await pause();
  panel.closed=!doc.querySelector('.tarot-card-detail-drawer:not([data-closed])'); panel.focusRestored=doc.activeElement===trigger; panel.unlocked=doc.body.style.overflow!=="hidden";
  await open(trigger); doc.querySelector('[data-testid="technique-glass-backdrop"]').click(); await pause();
  panel.backdropClosed=!doc.querySelector('.tarot-card-detail-drawer:not([data-closed])');
  return panel;
}
const visual=new URL(location.href).searchParams.get('visual');
if (visual) { await run(visual,true); doc.getElementById('result').textContent=JSON.stringify({ready:true}); }
else {
  const ink=await run("ink"), paper=await run("paper"); flushSync(()=>root.unmount()); await pause(150);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
}
