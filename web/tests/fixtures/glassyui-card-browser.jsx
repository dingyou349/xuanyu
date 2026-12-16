import { Button } from "@/components/ui/button";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { SurfaceCard } from "/src/components/ui/card.tsx";

import { DivinationTimeField } from "/src/renderers/horary/DivinationTimeField.tsx";

const doc = globalThis["document"];
const root = createRoot(doc.getElementById("fixture"));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const cardState = id => {
  const element = doc.getElementById(id);
  const style = element && getComputedStyle(element);
  const pseudo = element && getComputedStyle(element, "::before");
  const canvas = doc.createElement("canvas").getContext("2d");
  canvas.fillStyle = style.backgroundColor; canvas.fillRect(0, 0, 1, 1);
  return { engine:element?.dataset.glassyEngine || null,
    opaque:canvas.getImageData(0, 0, 1, 1).data[3] === 255,
    backdrop:style.backdropFilter, pseudoBackdrop:pseudo.backdropFilter,
    background:style.backgroundColor, shadow:style.boxShadow,
    position:style.position, border:style.borderColor, opacity:style.opacity,
    disabled:element.disabled, focused:doc.activeElement === element, outline:style.outlineWidth,
    fixedLeft:doc.getElementById("fixed")?.getBoundingClientRect().left,
    fixedTop:doc.getElementById("fixed")?.getBoundingClientRect().top };
};

applyThemeCssVariables("ink");
flushSync(() => root.render(<>
  <style>{`.fixture-sticky-card { position: sticky; top: 2px; }`}</style>
  <SurfaceCard id="first" title="命盘"><span id="fixed" style={{position:"fixed",left:23,top:17}}>固定内容</span>首张卡片</SurfaceCard>
  <div className="xy-card fixture-sticky-card" id="sticky">固定栏</div>
  <div className="xy-card" id="dynamic">动态面板</div>
  <div className="mobile-realm-tiles-grid">
    <article className="mobile-technique-card xy-technique-card xy-holographic-card" data-solid-glass="card" id="technique-card"><button className="mobile-vertical-technique-tile" id="technique">技法</button></article>
    <article className="mobile-technique-card xy-technique-card xy-holographic-card" data-solid-glass="card" data-active id="selected-technique-card"><button className="mobile-vertical-technique-tile selected" aria-current="true" id="selected-technique">已选技法</button></article>
  </div>
  <div style={{display:"flex",flexWrap:"wrap",gap:4}}>{Array.from({length:12}, (_, i) =>
    <Button key={i} id={`button-${i}`} onClick={() => { doc.body.dataset.clicked = String(i); }} variant="outline" type="button">操作{i}</Button>)}</div>
  <DivinationTimeField label="卜卦" value={{date:"2026-11-05",time:"08:00:00",zone:"+08:00"}} onCommit={() => {}} />
  <div style={{height:1800}} />
  <article className="mobile-technique-card xy-technique-card xy-holographic-card" data-solid-glass="card" id="second">实际技法卡片</article>
</>));
await pause(1800);
const ink = cardState("first");
const sticky = cardState("sticky");
const inkTiles = [cardState("technique"), cardState("selected-technique")];
const inkTileCards = [cardState("technique-card"), cardState("selected-technique-card")];
applyThemeCssVariables("paper"); applyPaperTone("paper", "xuan");
await pause(500);
const paper = cardState("first");
const paperTiles = [cardState("technique"), cardState("selected-technique")];
const paperTileCards = [cardState("technique-card"), cardState("selected-technique-card")];
doc.getElementById("button-11").focus();
await pause(600);
doc.getElementById("button-11").click();
const focusedButton = { ...cardState("button-11"), clicked:doc.body.dataset.clicked };
const dynamic = doc.getElementById("dynamic");
dynamic.classList.add("fixture-sticky-card");
await pause(150);
const dynamicSticky = cardState("dynamic");
dynamic.classList.add("xy-tone-accent");
await pause(150);
const dynamicExcluded = cardState("dynamic");
dynamic.classList.remove("xy-tone-accent");
await pause(150);
const dynamicRestored = cardState("dynamic");
const toggleButton = doc.getElementById("button-0");
toggleButton.disabled = true;
await pause(150);
const buttonDisabled = cardState("button-0");
toggleButton.disabled = false;
await pause(150);
const buttonRestored = cardState("button-0");
doc.querySelector('[aria-label="卜卦时间"]').click();
await pause(1000);
const editor = doc.querySelector('.divination-time-popover');
editor.id = "time-editor";
const timeEditor = cardState("time-editor");
editor.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape",bubbles:true}));
await pause(100);
const timeEditorClosed = !doc.querySelector('.divination-time-popover');
doc.getElementById("second").scrollIntoView();
await pause(1200);
const scrolled = { first:cardState("first"), second:cardState("second") };
flushSync(() => root.unmount());
await pause(100);
doc.getElementById("result").textContent = JSON.stringify({ink, paper, sticky, inkTiles, paperTiles, inkTileCards, paperTileCards, focusedButton,
  dynamicSticky, dynamicExcluded, dynamicRestored, buttonDisabled, buttonRestored, timeEditor, timeEditorClosed, scrolled,
  forced:matchMedia("(forced-colors: active)").matches});
