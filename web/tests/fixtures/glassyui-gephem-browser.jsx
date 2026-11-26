import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { UranianGraphicEphemeris } from "/src/renderers/germany/UranianGraphicEphemeris.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 300) => new Promise(resolve => setTimeout(resolve, ms));
const chart = { chart: { objects: [{id:"Sun",lon:42}, {id:"Moon",lon:156}, {id:"Mars",lon:212}], angles: [{id:"Asc",lon:15}] } };
const params = {date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120};
function Fixture() {
  return <div style={{minHeight:"100vh",padding:12,background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <div style={{padding:12,background:"var(--xy-surface)"}}><UranianGraphicEphemeris chart={chart} hostParams={params}/></div>
  </div>;
}
const rect = element => {const r=element.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right};};
const canvas=doc.createElement("canvas").getContext("2d");
const rgba=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data].map(v=>v/255);};
function contrastFloor(element) {
  const style=getComputedStyle(element),pseudo=getComputedStyle(element,"::before");
  const fill=style.backgroundColor==="rgba(0, 0, 0, 0)" && pseudo.content!=="none" ? pseudo.backgroundColor : style.backgroundColor;
  const front=rgba(style.color),background=rgba(fill);
  const luminance=rgb=>rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  return Math.min(...[0,1].map(under=>{
    const back=background.slice(0,3).map(v=>v*background[3]+under*(1-background[3]));
    const text=front.slice(0,3).map((v,i)=>v*front[3]+back[i]*(1-front[3]));
    const [a,b]=[luminance(text),luminance(back)].sort((x,y)=>x-y);return (b+.05)/(a+.05);
  }));
}
const buttonByText = text => [...doc.querySelectorAll("button")].find(button=>button.textContent.trim()===text);
async function render(theme) {
  localStorage.clear();globalThis.__gephemRequests=0;
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);
  if(theme==="paper")applyPaperTone("paper","xuan");await pause(1200);
}
async function run(theme) {
  await render(theme);
  const phone=matchMedia("(max-width: 767px)").matches;
  const active=buttonByText("行运星历"),inactive=buttonByText("太阳弧生命图");
  const svg=doc.querySelector(".horosa-uranian-gephem svg");
  if(!active||!inactive||!svg)throw new Error(`Missing graphic ephemeris stage: ${JSON.stringify({active:!!active,inactive:!!inactive,svg:!!svg,phone})}`);
  active.focus();await pause(300);
  const stageFocus=active.matches(":focus-visible"),stageOutline=getComputedStyle(active).outlineWidth;
  const settingsTrigger=phone&&doc.querySelector('[aria-label="图形星历参数"]');
  async function openSettings(){if(phone){if(!settingsTrigger)throw new Error("Missing graphic ephemeris settings trigger");settingsTrigger.click();await pause(400);}}
  async function closeSettings(){if(phone){doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause(400);}}
  await openSettings();
  const base=buttonByText("45° (H8)"),date=doc.querySelector('[aria-label="起始日期"]');
  if(!base||!date)throw new Error(`Missing graphic ephemeris settings: ${JSON.stringify({base:!!base,date:!!date,phone})}`);
  const host=svg.parentElement,path=doc.querySelector('[data-gephem-planet="Sun"] .horosa-gephem-line-vis');
  if(!path?.getAttribute("d"))throw new Error("Synthetic ephemeris line missing");
  const initialPath=path.getAttribute("d"),requests=globalThis.__gephemRequests;
  const result={active:rect(active),inactive:rect(inactive),date:rect(date),dateFont:getComputedStyle(date).fontSize,
    activeContrast:contrastFloor(active),inactiveContrast:contrastFloor(inactive),dateContrast:contrastFloor(date),
    activeBackground:getComputedStyle(active).backgroundColor,inactiveBackground:getComputedStyle(inactive).backgroundColor,
    engine:active.dataset.glassyEngine??null,
    focusVisible:stageFocus,outline:stageOutline,
    svgWidth:rect(svg).width,hostWidth:host.clientWidth,scrollWidth:host.scrollWidth,scrollStyle:getComputedStyle(host).overflowX,
    hostTabIndex:host.tabIndex,hostRole:host.getAttribute("role"),bodyWidth:doc.documentElement.scrollWidth,
    controlStyles:[active,inactive,date].map(node=>{const s=getComputedStyle(node);return {height:s.height,minHeight:s.minHeight,maxHeight:s.maxHeight,fontSize:s.fontSize,boxSizing:s.boxSizing};})};
  date.focus();await pause(150);result.dateFocusContrast=contrastFloor(date);
  base.click();await pause(300);result.basePressed=base.getAttribute("aria-pressed");
  result.pathChanged=doc.querySelector('[data-gephem-planet="Sun"] .horosa-gephem-line-vis')?.getAttribute("d")!==initialPath;
  result.baseRequests=globalThis.__gephemRequests-requests;
  await closeSettings();
  if(host.scrollWidth>host.clientWidth){
    host.scrollLeft=100;const box=host.getBoundingClientRect();
    const hit=doc.querySelector('[data-gephem-planet="Sun"] .horosa-gephem-line-hit');
    hit.dispatchEvent(new MouseEvent("mousemove",{bubbles:true,clientX:box.left+80,clientY:box.top+80}));await pause(150);
    const tip=doc.querySelector(".uranian-gephem-tooltip");
    result.tipDelta=tip?tip.getBoundingClientRect().left-box.left-80:null;
    hit.dispatchEvent(new MouseEvent("mouseout",{bubbles:true}));host.scrollLeft=0;await pause(100);
  }
  inactive.click();await pause(300);const life=doc.querySelector('[data-gephem-life-planet="Sun"] .horosa-gephem-line-vis');
  result.life=!!life?.getAttribute("d");result.lifeRequests=globalThis.__gephemRequests-requests;
  await openSettings();
  const rate=buttonByText("1°/年");rate?.click();await pause(250);result.ratePressed=rate?.getAttribute("aria-pressed");
  await closeSettings();
  return result;
}
const query=new URL(location.href).searchParams;
if(query.has("visual")){await render(query.get("theme")==="ink"?"ink":"paper");doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else {
  const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(200);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
}
