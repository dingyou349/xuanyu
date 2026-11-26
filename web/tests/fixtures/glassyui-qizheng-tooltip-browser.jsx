import React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {QiZhengClassicWheel} from "/src/renderers/qizheng/QiZhengClassicWheel.tsx";
const doc=globalThis.document,root=createRoot(doc.getElementById("fixture"));
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
const objects=Array.from({length:18},(_,i)=>({id:`Star${i}`,name:`示例星曜长名称${i}`,su28:"角"}));
function Fixture(){return <div style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg,#526979 0 70px,#a5aca3 70px 140px)"}}>
  <div style={{width:800,maxWidth:"100%"}}><QiZhengClassicWheel rootValue={{chart:{objects}}}/></div>
</div>}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
async function run(theme,visual){flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause();
  const target=doc.querySelector(".classic-su28-grid > g");if(!target)throw Error("缺少宿位");
  target.dispatchEvent(new MouseEvent("mouseover",{bubbles:true,clientX:innerWidth-5,clientY:innerHeight-5}));await pause(800);
  const tip=doc.querySelector(".horosa-guolao-moira-tooltip");if(!tip)throw Error("释义没有显示");if(visual)return {ready:true};
  const style=getComputedStyle(tip),r=tip.getBoundingClientRect();
  colorSample.clearRect(0,0,1,1);colorSample.fillStyle=style.backgroundColor;colorSample.fillRect(0,0,1,1);
  const panel={role:tip.getAttribute("role"),engine:tip.dataset.glassyEngine||null,opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    bg:style.backgroundColor,text:style.color,textToken:token("--xy-text"),pseudoBackdrop:getComputedStyle(tip,"::before").backdropFilter,ownBackdrop:style.backdropFilter,shadow:style.boxShadow,
    left:r.left,right:r.right,top:r.top,bottom:r.bottom,innerWidth:innerWidth,innerHeight:innerHeight,pointer:style.pointerEvents,
    content:tip.textContent.includes("角宿")&&tip.textContent.includes("示例星曜长名称17"),wordWrap:style.overflowWrap};
  target.dispatchEvent(new MouseEvent("mouseout",{bubbles:true,relatedTarget:doc.body}));await pause(300);panel.closed=!doc.querySelector(".horosa-guolao-moira-tooltip");return panel;
}
const visual=new URL(location.href).searchParams.get("visual");
if(visual){await run(visual,true);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else{const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(150);doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});}
