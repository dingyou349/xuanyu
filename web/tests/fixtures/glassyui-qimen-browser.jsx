import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
// The production settings sidebar imports this technique stylesheet.
import "/src/renderers/qimen/qimen-reference.css";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { QiMenCustomSettingsModal } from "/src/renderers/qimen/QiMenCustomSettingsModal.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const colorSample = doc.createElement("canvas").getContext("2d", {willReadFrequently:true});
const pause = (ms = 350) => new Promise(resolve => setTimeout(resolve, ms));
let confirmed = 0;
function Fixture() {
  const [open, setOpen] = useState(false), [leap, setLeap] = useState(9);
  const [gods, setGods] = useState("baihu_xuanwu"), [jigong, setJigong] = useState("kun"), [angan, setAngan] = useState("off");
  const [anzhi, setAnzhi] = useState(0), [fullName, setFullName] = useState(0);
  return <div style={{minHeight:"100vh", padding:24, background:"repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)"}}>
    <button id="qimen-trigger" onClick={() => setOpen(true)}>打开传本设置</button>
    <output id="qimen-state" data-anzhi={anzhi} data-confirmed={confirmed} />
    <QiMenCustomSettingsModal isOpen={open} onClose={() => setOpen(false)} onConfirm={() => {confirmed++;}}
      zhirunLeapDays={leap} setZhirunLeapDays={setLeap} godsPreset={gods} setGodsPreset={setGods}
      jiGongMode={jigong} setJiGongMode={setJigong} anGanMode={angan} setAnGanMode={setAngan}
      showAnZhi={anzhi} setShowAnZhi={setAnzhi} fullNameTips={fullName} setFullNameTips={setFullName} />
  </div>;
}
function tokenColor(name) { const el = doc.createElement("span"); el.style.color = `var(${name})`; doc.body.append(el); const color = getComputedStyle(el).color; el.remove(); return color; }
async function open() { const trigger = doc.getElementById("qimen-trigger"); trigger.focus(); trigger.click(); await pause(850); const popup = doc.querySelector(".qimen-settings-modal"); if (!popup) throw new Error("Missing Qi Men settings"); return popup; }
async function esc() { doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause(); }
async function run(theme) {
  confirmed = 0; flushSync(() => root.render(<Fixture key={theme} />)); applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan"); await pause();
  let popup = await open(); const style = getComputedStyle(popup), pseudo = getComputedStyle(popup,"::before"), rect = popup.getBoundingClientRect();
  const scroll = popup.querySelector(".glass-form-scroll"), title = popup.querySelector(".qimen-settings-title"), confirm = popup.querySelector(".qimen-settings-confirm");
  colorSample.clearRect(0,0,1,1); colorSample.fillStyle=style.backgroundColor; colorSample.fillRect(0,0,1,1);
  const data = {role:popup.getAttribute("role"), name:doc.getElementById(popup.getAttribute("aria-labelledby"))?.textContent,
    engine:popup.dataset.glassyEngine || null, host:style.backgroundColor, opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    backdrop:style.backdropFilter, pseudoBackdrop:pseudo.backdropFilter, text:style.color, textToken:tokenColor("--xy-text"), title:getComputedStyle(title).color,
    confirmText:getComputedStyle(confirm).color, confirmToken:tokenColor("--xy-accent-contrast"),
    focus:popup.contains(doc.activeElement), bodyLocked:doc.body.style.overflow === "hidden", scroll:getComputedStyle(scroll).overflowY,
    horizontalOverflow:scroll.scrollWidth > scroll.clientWidth+1, left:rect.left, right:rect.right, top:rect.top, bottom:rect.bottom};
  const label = [...popup.querySelectorAll("label")].find(e => e.textContent.includes("暗支 (随暗干)"));
  const select = doc.getElementById(label.htmlFor); select.focus(); select.click(); await pause(800);
  const options = doc.querySelector('[data-slot="select-content"]');
  if (!options) throw new Error("Missing nested Qi Men select popup");
  const r = options.getBoundingClientRect(), hit = doc.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
  data.optionVisible = options.contains(hit); data.optionAccessible = !options.closest('[aria-hidden="true"], [inert]');
  const one = [...options.querySelectorAll('[role="option"]')].find(e => e.textContent.trim() === "显示");
  if (!one) throw new Error("Missing select option"); one.click(); await pause();
  data.selected = doc.getElementById("qimen-state").dataset.anzhi; data.stillOpen = !!doc.querySelector('.qimen-settings-modal:not([data-closed])');
  await esc(); data.closed = !doc.querySelector('.qimen-settings-modal:not([data-closed])');
  data.focusRestored = doc.activeElement?.id === "qimen-trigger"; data.bodyUnlocked = doc.body.style.overflow !== "hidden";
  popup = await open(); doc.querySelector('[data-testid="qimen-settings-backdrop"]').click(); await pause();
  data.backdropClosed = !doc.querySelector('.qimen-settings-modal:not([data-closed])');
  popup = await open(); [...popup.querySelectorAll("button")].find(e => e.textContent === "完成").click(); await pause();
  data.confirmed = confirmed; data.confirmClosed = !doc.querySelector('.qimen-settings-modal:not([data-closed])');
  return data;
}
const ink = await run("ink"), paper = await run("paper"); flushSync(() => root.unmount()); await pause(150);
doc.getElementById("result").textContent = JSON.stringify({ink, paper, width:innerWidth, height:innerHeight,
  forced:matchMedia("(forced-colors: active)").matches, remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
