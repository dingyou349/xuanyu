import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { PdColumnModal, PdExtensionModal, PdMobileFilterDrawer } from "/src/direction/components/PdModals.tsx";
import { PdColumnFilter } from "/src/direction/components/PdColumnFilter.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 300) => new Promise(resolve => setTimeout(resolve, ms));
const noop = () => {};

function Fixture() {
  const [extension, setExtension] = useState(false), [columns, setColumns] = useState(false), [mobile, setMobile] = useState(false);
  const [sigs, setSigs] = useState([]), [visible, setVisible] = useState(["orb"]);
  const [selectedFilter, setSelectedFilter] = useState([]), [selectedDate, setSelectedDate] = useState([]);
  return <div className="horosa-pd-workspace" style={{ minHeight: "100vh", padding: 24, background: "repeating-linear-gradient(130deg, #9bb3c0 0 60px, #ebe1cc 60px 120px)" }}>
    <button className="pd-extension-trigger" onClick={() => setExtension(true)}>扩展</button>
    <button className="pd-column-trigger" onClick={() => setColumns(true)}>列</button>
    <button id="mobile-trigger" className="mobile-filter-open-btn" style={{display:"inline-flex"}} onClick={() => setMobile(true)}>参数</button>
    <PdColumnFilter label="迫星" options={[{value:"Sun",label:"太阳"},{value:"Moon",label:"月亮"}]} selected={selectedFilter} onApply={setSelectedFilter} />
    <PdColumnFilter label="日期" date selected={selectedDate} onApply={setSelectedDate} />
    <output id="filter-state" data-selected={selectedFilter.join(",")} data-date={selectedDate.join(",")} />
    <PdExtensionModal isOpen={extension} onClose={() => setExtension(false)}
      pdTradConverse={true} setPdTradConverse={noop} tradConverseSupported={true}
      pdPointOptions={{pdIgnoreSigLat:false,pdIgnorePromLat:false,pdLunarParallax:false,pdTruePosition:false}}
      setPdPointOptions={noop} pointOptionsSupported={true} pdPromAspectLat={0} setPdPromAspectLat={noop} aspectLatitudeSupported={true}
      pdAspectSide="both" setPdAspectSide={noop} aspectSideSupported={true} pdSignificators={sigs} setPdSignificators={setSigs}
      pdPromissorTypes={[]} setPdPromissorTypes={noop} pdAntiscia={false} setPdAntiscia={noop} pdTerms={false} setPdTerms={noop}
      pdFramework="aspect" pdYearDays={0} setPdYearDays={noop} pdTimeKey="Ptolemy" pdProjection="ptolemy" pdGeometry="improved"
      pdSolarArcRegressive={false} setPdSolarArcRegressive={noop} termsVariant={0} setTermsVariant={noop}
      pdParallel={false} setPdParallel={noop} pdRaptParallel={false} setPdRaptParallel={noop} pdType={0} setDirty={noop} onApply={noop} />
    <PdColumnModal isOpen={columns} onClose={() => setColumns(false)} visibleCols={visible} setVisibleCols={setVisible} orbYears={2.5} setOrbYears={noop} />
    <PdMobileFilterDrawer isOpen={mobile} onClose={() => setMobile(false)} pdPreset="default" handlePresetChange={noop}
      pdProjection="ptolemy" setPdProjection={noop} pdGeometry="improved" setPdGeometry={noop} pdParallel={false}
      pdFrame="alcabitius" setPdFrame={noop} pdFramework="aspect" setPdFramework={noop} pdTimeKey="Ptolemy" setPdTimeKey={noop}
      pdTimeKeyCustom={null} setPdTimeKeyCustom={noop} pdType={0} setPdType={noop} pdDirect={true} setPdDirect={noop}
      pdConverse={true} setPdConverse={noop} pdYears={100} setPdYears={noop} checkPresetSync={noop} setDirty={noop}
      loading={false} onOpenExtension={() => {setMobile(false); setExtension(true);}}
      onOpenColumns={() => {setMobile(false); setColumns(true);}} onApply={noop} />
  </div>;
}

async function open(selector, target) {
  const trigger = doc.querySelector(selector); trigger.focus(); trigger.click(); await pause(500);
  const panel = doc.querySelector(target);
  if (!panel) throw new Error("Missing panel: " + target);
  return panel;
}
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
function measure(panel) {
  const style = getComputedStyle(panel), before = getComputedStyle(panel, "::before"), after = getComputedStyle(panel, "::after"), rect = panel.getBoundingClientRect();
  colorSample.clearRect(0,0,1,1);colorSample.fillStyle=style.backgroundColor;colorSample.fillRect(0,0,1,1);
  return { engine: panel.dataset.glassyEngine || null, host: style.backgroundColor, opaque:colorSample.getImageData(0,0,1,1).data[3]===255,
    ownBackdrop: style.backdropFilter, beforeWidth: before.width, beforeTransform: before.transform, beforeBackdrop: before.backdropFilter, afterBackdrop: after.backdropFilter,
    left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
}
async function escape() { doc.activeElement?.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause(); }
async function run(theme) {
  flushSync(() => root.render(<Fixture key={theme}/>)); applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan"); await pause(400);
  let panel = await open(".pd-extension-trigger", "#pd-extension-menu"), extension = measure(panel);
  const actionColors = element => { const style = getComputedStyle(element); return { color:style.color, background:style.backgroundColor, image:style.backgroundImage }; };
  extension.action = actionColors(panel.querySelector(".pd-calc-btn"));
  let check = panel.querySelector('input[type="checkbox"]'); check.click(); extension.checked = check.checked;
  await escape(); extension.closed = !doc.querySelector("#pd-extension-menu"); extension.focus = doc.activeElement?.classList.contains(innerWidth < 768 ? "mobile-filter-open-btn" : "pd-extension-trigger");
  panel = await open(".pd-column-trigger", "#pd-column-menu"); let column = measure(panel);
  check = panel.querySelector('input[type="checkbox"]'); const before = check.checked; check.click(); column.toggled = check.checked !== before;
  await escape(); column.closed = !doc.querySelector("#pd-column-menu"); column.focus = doc.activeElement?.classList.contains(innerWidth < 768 ? "mobile-filter-open-btn" : "pd-column-trigger");
  panel = await open("#mobile-trigger", ".mobile-drawer-sheet"); let drawer = measure(panel);
  drawer.action = actionColors(panel.querySelector(".drawer-submit-btn"));
  drawer.scroll = getComputedStyle(panel.querySelector(".drawer-body")).overflowY;
  drawer.focusInside = panel.contains(doc.activeElement); drawer.locked = doc.body.style.overflow === "hidden";
  drawer.namedControls = ["手机主限流派预设", "手机主限弧算法", "手机主限盘面宫制"]
    .every(name => !!panel.querySelector(`[role="combobox"][aria-label="${name}"]`));
  await escape(); drawer.closed = !doc.querySelector('.mobile-drawer-sheet:not([data-closed])');
  drawer.focusRestored = doc.activeElement?.id === "mobile-trigger"; drawer.unlocked = doc.body.style.overflow !== "hidden";
  await open("#mobile-trigger", ".mobile-drawer-sheet");
  doc.querySelector(".mobile-pd-dialog-overlay").click(); await pause();
  drawer.backdropClosed = !doc.querySelector('.mobile-drawer-sheet:not([data-closed])');
  if (innerWidth < 768) {
    await open("#mobile-trigger", ".mobile-drawer-sheet");
    [...doc.querySelectorAll('.mobile-drawer-sheet button')].find(button => button.textContent === "扩展设置").click(); await pause(500);
    let next = doc.querySelector("#pd-extension-menu"); drawer.extensionFocus = !!next?.contains(doc.activeElement);
    await escape(); drawer.extensionClosed = !doc.querySelector("#pd-extension-menu"); drawer.extensionReturn = doc.activeElement?.id === "mobile-trigger";
    await open("#mobile-trigger", ".mobile-drawer-sheet");
    [...doc.querySelectorAll('.mobile-drawer-sheet button')].find(button => button.textContent === "显示列设置").click(); await pause(500);
    next = doc.querySelector("#pd-column-menu"); drawer.columnFocus = !!next?.contains(doc.activeElement);
    await escape(); drawer.columnClosed = !doc.querySelector("#pd-column-menu"); drawer.columnReturn = doc.activeElement?.id === "mobile-trigger";
  }
  panel = await open('button[aria-label="迫星筛选"]', '.pd-column-filter-popup'); let filter = measure(panel);
  panel.querySelector('input[type="checkbox"]').click(); await escape();
  filter.closed = !doc.querySelector(".pd-column-filter-popup");
  filter.focus = doc.activeElement?.getAttribute("aria-label") === "迫星筛选";
  filter.committed = doc.getElementById("filter-state").dataset.selected;
  panel = await open('button[aria-label="日期筛选"]', '.pd-column-filter-popup'); let date = measure(panel);
  const input = panel.querySelector('input'); date.focus = doc.activeElement === input;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(input, "2035"); input.dispatchEvent(new Event("input", {bubbles:true})); await pause(100);
  input.dispatchEvent(new KeyboardEvent("keydown", {key:"Enter", bubbles:true})); await pause();
  date.closed = !doc.querySelector(".pd-column-filter-popup"); date.committed = doc.getElementById("filter-state").dataset.date;
  return {extension, column, drawer, filter, date};
}
const params = new URL(location.href).searchParams, preview = params.get("visual");
if (preview) {
  const theme = params.get("theme") === "ink" ? "ink" : "paper";
  flushSync(() => root.render(<Fixture/>)); applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan");
  await pause(400); await open("#mobile-trigger", ".mobile-drawer-sheet");
  if (preview === "extension") {
    [...doc.querySelectorAll('.mobile-drawer-sheet button')].find(button => button.textContent === "扩展设置").click();
    await pause(900);
  }
  doc.getElementById("result").textContent = JSON.stringify({ready:true});
} else {
  const ink = await run("ink"), paper = await run("paper"); flushSync(() => root.unmount()); await pause(250);
  doc.getElementById("result").textContent = JSON.stringify({ink, paper, width:innerWidth, height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches, remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
}
