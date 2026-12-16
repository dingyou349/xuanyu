import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { VedicStudio } from "/src/renderers/vedic/VedicStudio.tsx";
import { VedicSettingsSidebar } from "/src/renderers/vedic/VedicSettingsSidebar.tsx";
import { TechniqueQuickFunctionsProvider } from "/src/components/workbench/TechniqueQuickFunctions.tsx";
import { writeIndiaChartStyle } from "/src/renderers/vedic/vedicChartStyleStore.ts";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 350) => new Promise(resolve => setTimeout(resolve, ms));
let saved = null;
const chart = {kind:"india", params:{date:"2003-11-28", time:"16:30:25", indiaChartStyle:"south"}};
function Fixture() {
  return <div style={{minHeight:"100vh", background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    <TechniqueQuickFunctionsProvider kind="india" onOpenAi={()=>{}}><VedicStudio chart={chart} result={{}} /></TechniqueQuickFunctionsProvider>
    <section id="standalone"><VedicSettingsSidebar fields={{date:"2003-11-28",time:"16:30:25",zone:"+08:00",cityName:"测试城",longitude:120,latitude:30}} onFieldsChange={patch => {saved=patch;}} /></section>
  </div>;
}
function token(name) { const el=doc.createElement("span"); el.style.color=`var(${name})`; doc.body.append(el); const value=getComputedStyle(el).color; el.remove(); return value; }
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
function measure(surface, popup, scroll, title) {
  const style=getComputedStyle(surface), pseudo=getComputedStyle(surface,"::before"), rect=surface.getBoundingClientRect();
  colorSample.clearRect(0,0,1,1);colorSample.fillStyle=style.backgroundColor;colorSample.fillRect(0,0,1,1);
  return {engine:surface.dataset.glassyEngine || null, host:style.backgroundColor, opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    ownBackdrop:style.backdropFilter, lens:pseudo.backdropFilter, text:style.color, textToken:token("--xy-text"),
    title:getComputedStyle(title).color, focus:popup.contains(doc.activeElement), locked:doc.body.style.overflow === "hidden",
    scroll:getComputedStyle(scroll).overflowY, horizontalOverflow:scroll.scrollWidth > scroll.clientWidth+1,
    left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};
}
async function esc() {doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true})); await pause();}
function setInput(input, value) {Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,value); input.dispatchEvent(new Event("input",{bubbles:true}));}
const button=(scope,text)=>[...scope.querySelectorAll("button")].find(b=>b.textContent.trim()===text);
async function run(theme) {
  saved=null;writeIndiaChartStyle("south");flushSync(() => root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");await pause(500);
  const quickBarHidden=!doc.querySelector('[aria-label="印度占星快捷功能"]')&&!button(doc,"AI助手");
  const phone=matchMedia("(max-width: 767px)").matches,trigger=phone&&doc.querySelector('[aria-label="印占参数"]');let settings=null;
  if(phone){
    if(!trigger)throw new Error("Missing Vedic settings trigger");trigger.focus();trigger.click();await pause(700);
    const popup=doc.querySelector('.xy-workbench-settings-overlay .xy-dialog:not([data-closed])');
    if(!popup)throw new Error("Missing Vedic settings dialog");
    settings=measure(popup,popup,popup.querySelector('.xy-overlay-body'),popup.querySelector('h2'));
  }
  const scope=phone?doc.querySelector('.xy-workbench-settings-overlay .xy-dialog:not([data-closed])'):doc.querySelector('.vedic-column-left');
  const north=[...scope.querySelectorAll('[role="radio"]')].find(node=>node.textContent.trim()==="北印");
  if(!north)throw new Error("Missing Vedic north-chart option");north.click();await pause();
  let switched=north.getAttribute("aria-checked")==="true";
  if(phone){
    await esc();settings.closed=!doc.querySelector('.xy-workbench-settings-overlay .xy-dialog:not([data-closed])');settings.focusRestored=doc.activeElement===trigger;
    trigger.click();await pause(500);const current=doc.querySelector('.xy-workbench-settings-overlay .xy-dialog:not([data-closed])');
    switched=switched&&[...current.querySelectorAll('[role="radio"]')].some(node=>node.textContent.trim()==="北印"&&node.getAttribute("aria-checked")==="true");
    await esc();
  }
  const geoTrigger=doc.querySelector('#standalone [aria-label="修改地理位置"]');if(!geoTrigger)throw new Error("Missing Vedic location trigger");geoTrigger.focus();geoTrigger.click();await pause(800);
  const geoPopup=doc.querySelector('.return-location-dialog:not([data-closed])');if(!geoPopup)throw new Error("Missing Vedic location dialog");
  const sheet=geoPopup.querySelector('.return-location-sheet'),scroll=geoPopup.querySelector('.return-location-content');let geo=measure(sheet,geoPopup,scroll,geoPopup.querySelector('.picker-title'));
  const inputs=['搜索城市地区','手输经度','手输纬度'].map(label=>geoPopup.querySelector(`input[aria-label="${label}"]`));geo.labelCount=inputs.filter(Boolean).length;
  setInput(inputs[1],"112.5");setInput(inputs[2],"22.5");button(geoPopup,"应用").click();await pause();
  geo.manualApplied=geoPopup.querySelector('.return-location-summary').textContent.includes('112°30′0″E')&&geoPopup.querySelector('.return-location-summary').textContent.includes('22°30′0″N');
  const city=[...geoPopup.querySelectorAll('[role="option"]')].find(option=>option.textContent.includes("北京"));if(!city)throw new Error("Missing Beijing city option");city.click();await pause();geo.staged=saved===null;
  button(geoPopup,"确定").click();await pause();geo.saved=saved;geo.closed=!doc.querySelector('.return-location-dialog:not([data-closed])');geo.focusRestored=doc.activeElement===geoTrigger;
  geo.unlocked=doc.body.style.overflow !== "hidden";return {settings,switched,quickBarHidden,geo};
}
const ink=await run("ink"),paper=await run("paper");flushSync(() => root.unmount());await pause(150);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
  forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
