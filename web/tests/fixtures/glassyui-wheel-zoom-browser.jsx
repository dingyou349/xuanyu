import React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {AstroReturnComparisonWheel} from "/src/direction/AstroReturnComparisonWheel.tsx";

const doc=globalThis.document,root=createRoot(doc.getElementById("fixture"));
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const objects=[{id:"Sun",lon:10},{id:"Moon",lon:130},{id:"Mercury",lon:35},{id:"Venus",lon:72},{id:"Mars",lon:181}];
const chart={result:{chart:{objects,houses},aspects:{normalAsp:{Sun:{Exact:[{id:"Moon",asp:120}]}}}}};
function Fixture(){return <div style={{minHeight:"100vh",padding:12,background:"repeating-linear-gradient(130deg,#526979 0 70px,#a5aca3 70px 140px)"}}>
  <div style={{width:400,height:400,maxWidth:"100%"}}><AstroReturnComparisonWheel natal={chart} returned={chart} title="日月返照盘" referenceLayout showPointDegrees showNatalAspects/></div>
</div>}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
function opaque(color){colorSample.clearRect(0,0,1,1);colorSample.fillStyle=color;colorSample.fillRect(0,0,1,1);return colorSample.getImageData(0,0,1,1).data[3]===255;}
async function mount(theme){flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause();}
async function open(){const trigger=doc.querySelector(".astro-wheel-zoom-trigger");trigger.focus();const triggerFocusVisible=trigger.matches(":focus-visible"),triggerOutline=getComputedStyle(trigger).outlineWidth;trigger.click();await pause(1000);const dialog=doc.querySelector(".astro-wheel-zoom-dialog");if(!dialog)throw Error("放大窗口未打开");return {trigger,dialog,triggerFocusVisible,triggerOutline};}
async function run(theme,visual){await mount(theme);const {trigger,dialog,triggerFocusVisible,triggerOutline}=await open();if(visual)return {ready:true};
  const style=getComputedStyle(dialog),rect=dialog.getBoundingClientRect(),scroll=dialog.querySelector(".astro-wheel-zoom-scroll"),
    controls=dialog.querySelector(".astro-wheel-zoom-controls"),zoom=dialog.querySelector('[aria-label="放大"]'),close=[...controls.querySelectorAll("button")].find(b=>b.textContent.trim()==="关闭");
  const panel={engine:dialog.dataset.glassyEngine||null,open:dialog.open,modal:dialog.matches(":modal"),
    bg:style.backgroundColor,opaque:opaque(style.backgroundColor),ownBackdrop:style.backdropFilter,lens:getComputedStyle(dialog,"::before").backdropFilter,text:style.color,textToken:token("--xy-text"),
    focused:dialog.contains(doc.activeElement),width:rect.width,height:rect.height,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
    headerEngine:dialog.querySelector("header").dataset.glassyEngine||null,
    headerLens:getComputedStyle(dialog.querySelector("header"),"::before").backdropFilter,triggerHeight:trigger.getBoundingClientRect().height,
    scrollBg:getComputedStyle(scroll).backgroundColor,scrollToken:token("--xy-surface-raised"),scrollOverflow:getComputedStyle(scroll).overflow,
    controlHeight:zoom.getBoundingClientRect().height,triggerFocusVisible,triggerOutline,
    initialLabel:controls.querySelector("span").textContent,initialWidth:dialog.querySelector("svg").getBoundingClientRect().width,
    wheelBodies:dialog.querySelectorAll("svg [data-body]").length,wheelRim:getComputedStyle(dialog.querySelector("svg circle")).stroke};
  zoom.click();await pause(150);panel.zoomedLabel=controls.querySelector("span").textContent;panel.zoomedWidth=dialog.querySelector("svg").getBoundingClientRect().width;
  close.click();await pause(500);panel.closed=!doc.querySelector(".astro-wheel-zoom-dialog");panel.restored=doc.activeElement===trigger;
  return panel;
}
const params=new URL(location.href).searchParams,visual=params.get("visual");
if(params.has("external")){await mount("paper");doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else if(visual){await run(visual,true);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else{const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(150);doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});}
