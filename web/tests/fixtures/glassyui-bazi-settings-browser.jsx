import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { SlideDrawer } from "/src/components/ui/adaptive-dialog.tsx";
import { NativeSelect } from "/src/components/ui/native-select.tsx";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "/src/renderers/bazi/BaZiSettingsSidebar.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 300) => new Promise(resolve => setTimeout(resolve, ms));
const chart = { params: { date:"1990-01-01", time:"12:00:00", cityName:"测试城市", latitude:30, longitude:120, zone:"+08:00" } };
function Fixture() {
  const [open, setOpen] = useState(false), [settings, setSettings] = useState(DEFAULT_BAZI_OPT);
  return <div style={{minHeight:"100vh", background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <button id="open-settings" onClick={() => setOpen(true)}>八字设置</button>
    <NativeSelect unstyled id="native-branch" aria-label="地支" defaultValue="zi">
      <option value="zi">子</option><option value="chou">丑</option>
    </NativeSelect>
    <SlideDrawer open={open} onClose={() => setOpen(false)} title="八字参数设置" aria-label="八字参数设置抽屉">
      <BaZiSettingsSidebar chartData={chart} baziOpt={settings} onUpdateBaziOpt={setSettings} onRecalculate={() => {}} isDrawerMode />
    </SlideDrawer>
  </div>;
}
const rect = element => {
  const r = element.getBoundingClientRect();
  return {width:r.width, height:r.height, left:r.left, right:r.right, top:r.top, bottom:r.bottom};
};
const color = element => ({color:getComputedStyle(element).color, background:getComputedStyle(element).backgroundColor});
const context=doc.createElement("canvas").getContext("2d");
const rgba=value=>{
  context.clearRect(0,0,1,1);context.fillStyle=value;context.fillRect(0,0,1,1);
  return [...context.getImageData(0,0,1,1).data].map(value=>value/255);
};
function contrastFloor(element){
  const style=getComputedStyle(element),front=rgba(style.color),background=rgba(style.backgroundColor);
  const lum=rgb=>rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  return Math.min(...[0,1].map(under=>{
    const back=background.slice(0,3).map(v=>v*background[3]+under*(1-background[3]));
    const text=front.slice(0,3).map((v,i)=>v*front[3]+back[i]*(1-front[3]));
    const [a,b]=[lum(text),lum(back)].sort((x,y)=>x-y);return (b+.05)/(a+.05);
  }));
}
const esc = async () => {doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause(500);};
async function openDrawer() {
  const trigger=doc.getElementById("open-settings");trigger.focus();trigger.click();await pause(650);
  const panel=doc.querySelector('[role="dialog"]:not([data-closed])');if(!panel)throw new Error("Missing BaZi drawer");
  return panel;
}
async function run(theme) {
  flushSync(() => root.render(<Fixture key={theme}/>));applyThemeCssVariables(theme);
  if(theme==="paper")applyPaperTone("paper","xuan");await pause(300);
  doc.body.dataset.fixtureStage=theme+" drawer";
  const panel=await openDrawer(), date=panel.querySelector('.civil-time-trigger'), row=panel.querySelector('.civil-time-stepper');
  const steps=[...row.querySelectorAll('.civil-time-shift')], select=row.querySelector('[data-slot="select-trigger"]');
  const now=row.querySelector('.civil-time-step-actions > button'), confirm=row.querySelector('.civil-time-apply');
  const edit=panel.querySelector('.civil-place-trigger'), fieldLabels=[...panel.querySelectorAll('label')];
  const gender=fieldLabels.find(label=>label.textContent.trim()==="性别").control;
  const choiceDimensions = name => {
    const node=fieldLabels.find(label=>label.textContent.trim()===name)?.control?.querySelector(".truncate");
    return node ? {text:node.textContent,clientWidth:node.clientWidth,scrollWidth:node.scrollWidth} : null;
  };
  const showGroup=async name=>{
    [...panel.querySelectorAll('[aria-label="八字参数分类"] [role="tab"]')]
      .find(tab=>tab.textContent===name).click();
    await pause(150);
  };
  const summary={date:rect(date),dateName:date.getAttribute("aria-label"),dateColor:color(date),
    stepBack:rect(steps[0]),stepForward:rect(steps[1]),select:rect(select),now:rect(now),confirm:rect(confirm),edit:rect(edit),
    stepNames:steps.map(button=>button.getAttribute("aria-label")),selectName:select.getAttribute("aria-label"),editName:edit.getAttribute("aria-label"),
    gender:rect(gender),
    section:rect(panel.querySelector(".horosa-section-header-btn")),
    longChoices:[choiceDimensions("晚子时")],
    pane:panel.matches('[data-solid-glass="pane"], [data-slot="drawer-popup"]'),material:getComputedStyle(panel).backgroundColor,
    backdrop:getComputedStyle(panel).backdropFilter,
    focusInside:panel.contains(doc.activeElement),closeControls:panel.querySelectorAll('button[aria-label="关闭抽屉"], button[aria-label="关闭侧栏"]').length,placeColor:color(edit),confirmColor:color(confirm),
    dateContrast:contrastFloor(date),placeContrast:contrastFloor(edit),confirmContrast:contrastFloor(confirm)};
  await showGroup("口径");
  summary.god=rect(fieldLabels.find(label=>label.textContent.trim()==="神煞查法").control);
  summary.longChoices.push(choiceDimensions("长生"));
  await showGroup("显示");
  summary.pill=rect(panel.querySelector(".ios26-filter-pill"));
  summary.switch=rect(panel.querySelector(".ios26-switch-control"));
  doc.body.dataset.fixtureStage=theme+" switch";
  const switcher=panel.querySelector(".ios26-switch-control");
  const beforeSwitch=switcher.getAttribute("aria-checked");switcher.click();await pause(100);
  summary.switchToggled=switcher.getAttribute("aria-checked")!==beforeSwitch;summary.knob=rect(switcher.querySelector('[data-slot="switch-thumb"]'));
  await showGroup("起盘");
  doc.body.dataset.fixtureStage=theme+" step";
  const closedFill = color(select).background;
  const native = doc.getElementById("native-branch"), nativeStyle = getComputedStyle(native);
  const supportsPicker = CSS.supports("appearance", "base-select") && CSS.supports("selector(::picker(select))");
  summary.nativeSelect = {
    supportsPicker, appearance: nativeStyle.appearance, fill: nativeStyle.backgroundColor, radius: nativeStyle.borderRadius,
    height: rect(native).height, value: native.value, pickerFill: supportsPicker ? getComputedStyle(native, "::picker(select)").backgroundColor : null,
  };
  summary.selectRadius = getComputedStyle(select).borderRadius;
  select.scrollIntoView({block:"center"});select.focus();select.click();await pause(650);
  const popup=doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  summary.popup=popup?rect(popup):null;summary.popupAccessible=!!popup&&!popup.closest('[inert], [aria-hidden="true"]');
  if(popup){
    const option=[...popup.querySelectorAll('[role="option"]')].find(node=>node.textContent.trim()==="一小时");
    const current = popup.querySelector('[role="option"][aria-selected="true"]');
    summary.selectMaterial = {
      closedFill, openFill: color(select).background, popupFill: color(popup).background,
      gutter: parseFloat(getComputedStyle(popup).paddingInlineStart),
      selectedFill: color(current).background, selectedContrast: contrastFloor(current),
      selectedOutline: getComputedStyle(current).outlineStyle, rowHeight: rect(current).height,
    };
    if(!option)throw new Error("Missing BaZi time-step option");option.click();await pause(400);
    summary.selected=select.textContent.trim();summary.drawerAfterSelect=!!doc.querySelector('[role="dialog"]:not([data-closed])');
    select.focus();select.click();await pause(500);await esc();summary.popupClosed=!doc.querySelector('[data-slot="select-content"]:not([data-closed])');
    summary.drawerAfterEscape=!!doc.querySelector('[role="dialog"]:not([data-closed])');summary.selectFocus=doc.activeElement===select;
  }
  doc.body.dataset.fixtureStage=theme+" date";
  date.scrollIntoView({block:"center"}); date.click(); await pause(300);
  const editor = doc.querySelector('.divination-time-popover[data-open]');
  const year = editor.querySelector('[aria-label="年份"]');
  summary.dateEditor = { bounds:rect(editor), year:rect(year), yearFont:getComputedStyle(year).fontSize };
  await esc(); summary.timeEditorClosed = !doc.querySelector('.divination-time-popover[data-open]');
  doc.body.dataset.fixtureStage=theme+" place";
  edit.scrollIntoView({block:"center"}); edit.click(); await pause(300);
  const location = doc.querySelector('.return-location-dialog[data-open]');
  const inputs = [...location.querySelectorAll('.return-location-manual input')];
  summary.location = {labels:inputs.map(input=>input.getAttribute('aria-label')),
    zoneName:location.querySelector('[aria-label="地点时区"]').getAttribute('aria-label'),
    inputs:inputs.map(rect), fontSizes:inputs.map(input=>getComputedStyle(input).fontSize),
    save:rect(location.querySelector('.return-location-footer button:last-child')), inputContrast:contrastFloor(inputs[0]) };
  location.querySelector('.return-location-footer button').click(); await pause(350);
  summary.locationClosed = !doc.querySelector('.return-location-dialog[data-open]');
  await esc();summary.closed=!doc.querySelector('[role="dialog"]:not([data-closed])');summary.focusRestored=doc.activeElement?.id==="open-settings";
  doc.body.dataset.fixtureStage=theme+" reopen";
  const reopened=await openDrawer();reopened.querySelector('button[aria-label="关闭抽屉"]').click();await pause(500);
  summary.closedByButton=!doc.querySelector('[role="dialog"]:not([data-closed])');summary.buttonFocusRestored=doc.activeElement?.id==="open-settings";
  return summary;
}
const query=new URL(location.href).searchParams;
if(query.has("visual")){
  const theme=query.get("theme")==="ink"?"ink":"paper";flushSync(()=>root.render(<Fixture/>));applyThemeCssVariables(theme);
  if(theme==="paper")applyPaperTone("paper","xuan");await pause(300);await openDrawer();await pause(700);
  doc.getElementById("result").textContent=JSON.stringify({ready:true});
}else{
  const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(200);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches});
}
