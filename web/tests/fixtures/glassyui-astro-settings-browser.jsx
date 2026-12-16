import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { SlideDrawer } from "/src/components/ui/adaptive-dialog.tsx";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS } from "/src/renderers/astro/AstroSettingsSidebar.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 300) => new Promise(resolve => setTimeout(resolve, ms));
const chart = { params: { date:"1990-01-01", time:"12:00:00", cityName:"测试城市", latitude:30, longitude:120, zone:"+08:00" } };
function Fixture() {
  const [open, setOpen] = useState(false), [settings, setSettings] = useState(DEFAULT_ASTRO_SETTINGS);
  return <div style={{minHeight:"100vh", background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <button id="open-settings" onClick={() => setOpen(true)}>命盘设置</button>
    <SlideDrawer open={open} onClose={() => setOpen(false)} title="命盘参数设置" aria-label="命盘参数设置抽屉">
      <AstroSettingsSidebar chartData={chart} settings={settings} onUpdateSettings={setSettings} isDrawerMode onCloseDrawer={() => setOpen(false)} />
    </SlideDrawer>
  </div>;
}
const rect = element => {
  const r = element.getBoundingClientRect();
  return {width:r.width, height:r.height, left:r.left, right:r.right, top:r.top, bottom:r.bottom};
};
function visibleBackground(element) {
  for (let node = element; node; node = node.parentElement) {
    const background = getComputedStyle(node).backgroundColor;
    if (background !== "rgba(0, 0, 0, 0)") return background;
  }
  return "rgba(0, 0, 0, 0)";
}
const esc = async () => { doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape",bubbles:true})); await pause(500); };
async function openDrawer() {
  const trigger = doc.getElementById("open-settings"); trigger.focus(); trigger.click(); await pause(650);
  const panel = doc.querySelector('[role="dialog"]:not([data-closed])');
  if (!panel) throw new Error("Missing settings drawer");
  return panel;
}
async function run(theme) {
  flushSync(() => root.render(<Fixture key={theme}/>)); applyThemeCssVariables(theme);
  if (theme === "paper") applyPaperTone("paper", "xuan"); await pause(300);
  const panel = await openDrawer();
  panel.querySelectorAll('.accordion-summary[aria-expanded="false"]').forEach(button=>button.click());
  await pause(250);
  const date = panel.querySelector('.civil-time-trigger'), row = panel.querySelector('.civil-time-stepper');
  const steps = [...row.querySelectorAll('.civil-time-shift')], select = row.querySelector('[data-slot="select-trigger"]');
  const now = row.querySelector('.civil-time-step-actions > button'), confirm = row.querySelector('.civil-time-apply');
  const edit = panel.querySelector('.civil-place-trigger');
  const [apply, done] = panel.querySelectorAll(".sidebar-bottom-actions button");
  const houseLabel = [...panel.querySelectorAll("label")].find(label => label.textContent.trim() === "分宫制 (House System)");
  const color = element => ({color:getComputedStyle(element).color, background:getComputedStyle(element).backgroundColor});
  const summary = { date:rect(date), dateName:date.getAttribute("aria-label"),
    row:rect(row), stepBack:rect(steps[0]), stepForward:rect(steps[1]), select:rect(select), now:rect(now), confirm:rect(confirm), edit:rect(edit),
    stepNames:steps.map(button => button.getAttribute("aria-label")), selectName:select.getAttribute("aria-label"),
    editName:edit.getAttribute("aria-label"),
    house:rect(houseLabel.control), toggle:rect(panel.querySelector(".astro-settings-toggle[aria-pressed]")),
    filter:rect(panel.querySelector(".astro-settings-toggle[role=checkbox]")),
    accordion:rect(panel.querySelector(".accordion-summary")),
    timePlaceBackground:visibleBackground(panel.querySelector(".civil-time-place")),
    accordionBackgrounds:[...panel.querySelectorAll(".accordion-summary, .accordion-content")].map(visibleBackground),
    star:rect(panel.querySelector(".star-choice-item")), preset:rect(panel.querySelector(".star-presets-bar button")),
    starOverflow:[...panel.querySelectorAll(".stars-checkbox-grid")].map(grid => getComputedStyle(grid).overflowY),
    apply:rect(apply), done:rect(done),
    confirmColor:color(confirm), applyColor:color(apply),
    panel:rect(panel), focusInside:panel.contains(doc.activeElement),
    pane:panel.matches('[data-solid-glass="pane"], [data-slot="drawer-popup"]'), material:getComputedStyle(panel).backgroundColor,
    backdrop:getComputedStyle(panel).backdropFilter,
    scroll:panel.querySelector('.overflow-y-auto') ? getComputedStyle(panel.querySelector('.overflow-y-auto')).overflowY : null };
  select.scrollIntoView({block:"center"}); select.focus(); select.click(); await pause(650);
  const popup = doc.querySelector('[data-slot="select-content"]:not([data-closed])');
  summary.popup = popup ? rect(popup) : null;
  summary.popupAccessible = !!popup && !popup.closest('[inert], [aria-hidden="true"]');
  if (popup) {
    const option = [...popup.querySelectorAll('[role="option"]')].find(node => node.textContent.trim() === "一小时");
    if (!option) throw new Error("Missing time-step option");
    option.click(); await pause(400);
    summary.selected = select.textContent.trim(); summary.drawerAfterSelect = !!doc.querySelector('[role="dialog"]:not([data-closed])');
    select.focus(); select.click(); await pause(500); await esc();
    summary.popupClosed = !doc.querySelector('[data-slot="select-content"]:not([data-closed])');
    summary.drawerAfterEscape = !!doc.querySelector('[role="dialog"]:not([data-closed])');
    summary.selectFocus = doc.activeElement === select;
  }
  date.scrollIntoView({block:"center"}); date.click(); await pause(300);
  const editor = doc.querySelector('.divination-time-popover[data-open]');
  const year = editor.querySelector('[aria-label="年份"]');
  summary.dateEditor = { bounds:rect(editor), year:rect(year), yearFont:getComputedStyle(year).fontSize };
  await esc(); summary.timeEditorClosed = !doc.querySelector('.divination-time-popover[data-open]');
  edit.scrollIntoView({block:"center"}); edit.click(); await pause(300);
  const location = doc.querySelector('.return-location-dialog[data-open]');
  const inputs = [...location.querySelectorAll('.return-location-manual input')];
  summary.location = {labels:inputs.map(input=>input.getAttribute('aria-label')),
    zoneName:location.querySelector('[aria-label="地点时区"]').getAttribute('aria-label'),
    inputs:inputs.map(rect), fontSizes:inputs.map(input=>getComputedStyle(input).fontSize),
    save:rect(location.querySelector('.return-location-footer button:last-child')) };
  location.querySelector('.return-location-footer button').click(); await pause(350);
  summary.locationClosed = !doc.querySelector('.return-location-dialog[data-open]');
  await esc(); summary.closed = !doc.querySelector('[role="dialog"]:not([data-closed])');
  summary.focusRestored = doc.activeElement?.id === "open-settings";
  return summary;
}
const query = new URL(location.href).searchParams;
if (query.has("visual")) {
  const theme = query.get("theme") === "ink" ? "ink" : "paper";
  flushSync(() => root.render(<Fixture/>)); applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan");
  await pause(300); await openDrawer(); await pause(700);
  doc.getElementById("result").textContent = JSON.stringify({ready:true});
} else {
  const ink = await run("ink"), paper = await run("paper"); flushSync(() => root.unmount()); await pause(200);
  doc.getElementById("result").textContent = JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches});
}
