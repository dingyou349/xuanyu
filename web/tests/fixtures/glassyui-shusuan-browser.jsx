import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { ShuSuanOptionsPanel } from "/src/renderers/shusuan/ShuSuanOptionsPanel.tsx";
import { ShuSuanBottomQuickDock } from "/src/renderers/shusuan/ShuSuanBottomQuickDock.tsx";
import { TechniqueQuickFunctionsProvider } from "/src/components/workbench/TechniqueQuickFunctions.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 200) => new Promise(resolve => setTimeout(resolve, ms));
const press = (target, key) => {
  if(!target)return;
  const down=new KeyboardEvent("keydown",{key,code:key,bubbles:true,cancelable:true});
  target.dispatchEvent(down);
  // Scripted keyboard events do not run the browser's native button activation.
  if(key==="Enter"&&!down.defaultPrevented)target.click();
  target.dispatchEvent(new KeyboardEvent("keyup",{key,code:key,bubbles:true,cancelable:true}));
};

function Fixture() {
  const [date, setDate] = useState("2024-01-01");
  const [time, setTime] = useState("00:02:00");
  const [gender, setGender] = useState("male");
  const [school, setSchool] = useState("南派(岭南)");
  const [override, setOverride] = useState(true);
  const [pillars, setPillars] = useState({year:"甲子", month:"", day:"", hour:""});
  const [tab, setTab] = useState("overview");
  const [calls, setCalls] = useState(0);
  return <div className="fixture" style={{minHeight:"100vh",padding:12,background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <main style={{width:"min(100%, 270px)"}}>
      <ShuSuanOptionsPanel activeSchool="tieban" dateStr={date} setDateStr={setDate} timeStr={time} setTimeStr={setTime}
        gender={gender} setGender={setGender} pillarOverride={override} setPillarOverride={setOverride}
        tiebanSchool={school} setTiebanSchool={setSchool} overridePillars={pillars} setOverridePillars={setPillars}
        onExecute={() => setCalls(value=>value+1)} />
    </main>
    <TechniqueQuickFunctionsProvider kind="shusuan">
      <section className="shusuan-page-root">
        <ShuSuanBottomQuickDock activeSchool="tieban" activeTab={tab} setActiveTab={setTab} onExecute={() => setCalls(value=>value+1)} />
      </section>
    </TechniqueQuickFunctionsProvider>
    <output id="state" style={{display:"none"}}>{JSON.stringify({date,time,gender,school,override,pillars,tab,calls})}</output>
  </div>;
}
const rect = element => {const r=element.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
const canvas=doc.createElement("canvas").getContext("2d");
const rgba=value=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=value;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data].map(v=>v/255);};
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const value=getComputedStyle(el).color;el.remove();return value;}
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
const state=()=>JSON.parse(doc.getElementById("state").textContent);
const button=(container,text)=>[...container.querySelectorAll("button")].find(node=>node.textContent.trim()===text);
async function render(theme){
  flushSync(()=>root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);
  if(theme==="paper")applyPaperTone("paper","xuan");await pause(1000);
}
async function run(theme){
  await render(theme);
  const aside=doc.querySelector('[aria-label="数算设置"]'),dock=doc.querySelector('[aria-label="铁板神数快捷功能"]');
  if(!aside||!dock)throw new Error("Missing ShuSuan settings or quick functions");
  const timeTrigger=aside.querySelector('[aria-label="数算时间"]');
  const pillar=aside.querySelector('[aria-label="四柱覆写年柱"]'),back=aside.querySelector('[aria-label="数算时间向前"]'),forward=aside.querySelector('[aria-label="数算时间向后"]');
  const execute=button(aside,"起盘"),dockExecute=button(dock,"起盘");
  if(!timeTrigger||!pillar||!back||!forward||!execute||!dockExecute)throw new Error("Missing ShuSuan controls");
  timeTrigger.click();await pause(300);
  const editor=doc.querySelector('[aria-label="数算时间编辑器"]');
  const date=editor?.querySelector('[aria-label="年份"]'),time=editor?.querySelector('[aria-label="分钟"]');
  if(!date||!time)throw new Error("Missing civil time editor controls");
  date.focus();await pause(300);
  const shell=aside.closest(".shusuan-options-shell");
  const label=[...aside.querySelectorAll("label")].find(node=>node.textContent.trim()==="流派说明");
  const school=label?doc.getElementById(label.htmlFor):null,schoolText=school?.querySelector(".truncate");
  const before={triggerName:timeTrigger.getAttribute("aria-label"),dateName:date.getAttribute("aria-label"),timeName:time.getAttribute("aria-label"),
    genderName:(()=>{const group=aside.querySelector('[role="radiogroup"]');return group?.getAttribute("aria-label") ?? doc.getElementById(group?.getAttribute("aria-labelledby"))?.textContent ?? null;})(),
    genderControls:[...aside.querySelectorAll('[role="radio"]')].map(node=>({...rect(node),material:node.dataset.solidGlass})),
    schoolText:schoolText?{clientWidth:schoolText.clientWidth,scrollWidth:schoolText.scrollWidth}:null,
    shellBackground:getComputedStyle(shell).backgroundColor,dockBackground:getComputedStyle(dock).backgroundColor,
    shellAlpha:rgba(getComputedStyle(shell).backgroundColor)[3],dockAlpha:rgba(getComputedStyle(dock).backgroundColor)[3],
    surfaceToken:token("--xy-surface"),shellShadow:getComputedStyle(shell).boxShadow,dockBorder:getComputedStyle(dock).borderTopWidth,
    shellBackdrop:getComputedStyle(shell).backdropFilter,dockBackdrop:getComputedStyle(dock).backdropFilter,
    date:rect(date),time:rect(time),pillar:rect(pillar),back:rect(back),forward:rect(forward),execute:rect(execute),dockExecute:rect(dockExecute),
    dateFont:getComputedStyle(date).fontSize,pillarFont:getComputedStyle(pillar).fontSize,
    dateContrast:contrastFloor(date),timeContrast:contrastFloor(time),pillarContrast:contrastFloor(pillar),
    backContrast:contrastFloor(back),executeContrast:contrastFloor(execute),focus:date.matches(":focus-visible"),outline:getComputedStyle(date).outlineWidth,
    bodyWidth:doc.documentElement.scrollWidth};
  press(date,"Escape");await pause(300);before.timeEditorClosed=timeTrigger.getAttribute("aria-expanded")==="false";
  back.click();await pause();before.steppedBack=state();forward.click();await pause();before.steppedForward=state();
  const female=aside.querySelector('[role="radio"][value="female"]') || [...aside.querySelectorAll('[role="radio"]')].find(node=>node.textContent.includes("女"));
  female?.click();execute.click();await pause();before.afterExecute=state();
  if(shell){
    shell.style.height="480px";await pause();const top=shell.getBoundingClientRect().top;
    aside.scrollTop=180;await pause();before.sidebarScroll=aside.scrollTop;
    before.shellStable=Math.abs(shell.getBoundingClientRect().top-top)<1;
  }
  school?.scrollIntoView({block:"center"});await pause();school?.focus();
  press(school,"Enter");await pause(300);
  before.firstOpened=school?.getAttribute("aria-expanded")==="true" && !!doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  const option=[...doc.querySelectorAll('[role="option"]')].find(node=>node.textContent.includes("北派"));
  const popup=option?.closest('[role="listbox"]');before.popup=popup?rect(popup):null;
  option?.click();await pause(600);before.afterSchool=state();before.schoolFocus=doc.activeElement===school;
  before.closedAfterSelection=school?.getAttribute("aria-expanded")==="false";
  press(school,"Enter");await pause(300);
  const reopened=doc.querySelector('[data-slot="select-content"]');
  before.reopenState={expanded:school?.getAttribute("aria-expanded"),exists:!!reopened,closed:reopened?.hasAttribute("data-closed")};
  before.openedAgain=school?.getAttribute("aria-expanded")==="true" && !!doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  before.escapeTarget={tag:doc.activeElement?.tagName,role:doc.activeElement?.getAttribute("role")};
  press(doc.activeElement,"Escape");await pause(800);
  const remainingList=doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  before.closedByEscape=school?.getAttribute("aria-expanded")==="false" && !remainingList;before.escapeFocus=doc.activeElement===school;
  before.remainingList=remainingList?{hidden:remainingList.getAttribute("aria-hidden"),display:getComputedStyle(remainingList).display}:null;
  if(shell){
    shell.parentElement.style.width=`${Math.min(innerWidth-24,380)}px`;await pause();
    const pair=aside.querySelector(".shusuan-options-pair"),children=[...pair.children];
    const text=school?.querySelector(".truncate");
    before.resizedPair={sameRow:Math.abs(children[0].getBoundingClientRect().top-children[1].getBoundingClientRect().top)<1,
      text:text?{clientWidth:text.clientWidth,scrollWidth:text.scrollWidth}:null};
  }
  dock.scrollIntoView();await pause(300);
  const tabs=[...dock.querySelectorAll("button")].filter(node=>node!==dockExecute);
  const alternate=tabs.find(node=>node.getAttribute("aria-pressed")==="false") ?? tabs[1];
  alternate?.click();dockExecute.click();await pause(300);
  before.afterDock=state();before.alternatePressed=alternate?.getAttribute("aria-pressed")??null;
  before.activeBackground=alternate?getComputedStyle(alternate).backgroundColor:null;
  before.inactiveBackground=tabs.find(node=>node!==alternate)?getComputedStyle(tabs.find(node=>node!==alternate)).backgroundColor:null;
  before.dockControls=[dockExecute,...tabs].map(rect);
  return before;
}
const query=new URL(location.href).searchParams;
if(query.has("visual")){await render(query.get("theme")==="ink"?"ink":"paper");doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else {
  const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause();
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
}
