import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { AppModal, BottomSheet, SlideDrawer, FieldSelect, RadioSegmentedControl, TabPanelGroup } from "/src/components/shared/index.ts";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "/src/components/ui/dropdown-menu.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "/src/components/ui/popover.tsx";
import { AboutModal } from "/src/components/AboutModal.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 500) => new Promise(resolve => setTimeout(resolve, ms));
const options = [{value:0,label:"零"},{value:1,label:"一"},{value:2,label:"二"}];
function Fixture() {
  const [modal, setModal] = useState(false), [sheet, setSheet] = useState(false), [drawer, setDrawer] = useState(false), [about, setAbout] = useState(false);
  const [value, setValue] = useState(0), [search, setSearch] = useState(0), [segment, setSegment] = useState("a");
  const portal = useRef(null);
  return <>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      <button id="modal-trigger" onClick={() => setModal(true)}>打开对话框</button>
      <button id="about-trigger" onClick={() => setAbout(true)}>关于</button>
      <button id="sheet-trigger" onClick={() => setSheet(true)}>打开底部面板</button>
      <button id="drawer-trigger" onClick={() => setDrawer(true)}>打开抽屉</button>
      <DropdownMenu><DropdownMenuTrigger render={<button id="menu-trigger" />}>更多操作</DropdownMenuTrigger>
        <DropdownMenuContent><DropdownMenuItem>菜单项</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      <Popover><PopoverTrigger render={<button id="popover-trigger" />}>更多信息</PopoverTrigger>
        <PopoverContent>浮层内容</PopoverContent></Popover>
    </div>
    <div style={{width:300,marginTop:12}}>
      <RadioSegmentedControl ariaLabel="分段选择" value={segment} onChange={setSegment}
        options={[{value:"a",label:"甲"},{value:"b",label:"乙"}]} />
      <TabPanelGroup type="segmented" label="分段页签" items={[{key:"a",label:"一"},{key:"b",label:"二"}]} />
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6}}>
      {Array.from({length:12},(_,i) => <div className="xy-card" key={i}>背景卡片 {i}</div>)}
    </div>
    <AppModal open={modal} title="测试对话框" onClose={() => setModal(false)}>
      <span id="fixed-probe" style={{position:"fixed",left:23,top:17}}>固定定位</span>
      <div ref={portal} id="nested-portal" />
      <FieldSelect id="numeric-select" ariaLabel="数字选项" value={value} onChange={setValue} options={options} portalContainer={portal} />
      <FieldSelect id="search-select" ariaLabel="搜索选项" searchable value={search} onChange={setSearch} options={options} portalContainer={portal} />
      <output id="values">{value}:{search}</output>
    </AppModal>
    <AboutModal isOpen={about} onClose={() => setAbout(false)} />
    <BottomSheet open={sheet} title="测试底部面板" onClose={() => setSheet(false)}>底部内容</BottomSheet>
    <SlideDrawer open={drawer} title="测试抽屉" onClose={() => setDrawer(false)}>抽屉内容</SlideDrawer>
  </>;
}
const state = element => {
  if (!element) return null;
  const p = getComputedStyle(element, "::before"), style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const canvas = doc.createElement("canvas").getContext("2d");
  canvas.fillStyle = style.backgroundColor;
  canvas.fillRect(0, 0, 1, 1);
  return {engine:element.dataset.glassyEngine || null,
    opaque:canvas.getImageData(0, 0, 1, 1).data[3] === 255,
    backdrop:p.backdropFilter, shadow:style.boxShadow, borderWidth:style.borderTopWidth,
    background:style.backgroundColor, ownBackdrop:style.backdropFilter,
    left:rect.left, right:rect.right, top:rect.top, bottom:rect.bottom};
};
const click = async id => { doc.getElementById(id).click(); await pause(); };
const esc = async element => { element.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause(); };
const runTheme = async theme => {
  flushSync(() => root.render(<Fixture key={theme} />));
  applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan");
  await pause(1800);
  const segmented = state(doc.querySelector(".xy-segmented"));
  const tabsElement = doc.querySelector('[data-slot="tabs-list"].bg-xy-surface-sunken');
  const tabs = state(tabsElement);
  const activeTab = tabsElement?.querySelector('[role="tab"][aria-selected="true"]');
  const inactiveTab = tabsElement?.querySelector('[role="tab"][aria-selected="false"]');
  const indicator = tabsElement?.querySelector('.xy-tab-indicator:not([hidden])');
  const indicatorSurface = indicator?.querySelector('.xy-tab-indicator-surface');
  const selectedRect = activeTab?.getBoundingClientRect(), indicatorRect = indicator?.getBoundingClientRect();
  const selectedX = selectedRect && (selectedRect.left + selectedRect.right) / 2;
  const selectedY = selectedRect && (selectedRect.top + selectedRect.bottom) / 2;
  const tabSelection = {
    activeColor:activeTab && getComputedStyle(activeTab).color,
    inactiveColor:inactiveTab && getComputedStyle(inactiveTab).color,
    indicatorVisible:!!indicatorSurface && getComputedStyle(indicator).display !== 'none' && indicatorRect.width > 0 && indicatorRect.height > 0,
    indicatorUnderActive:!!indicatorRect && selectedX >= indicatorRect.left && selectedX <= indicatorRect.right && selectedY >= indicatorRect.top && selectedY <= indicatorRect.bottom,
    indicatorBackground:indicatorSurface && getComputedStyle(indicatorSurface).backgroundColor,
  };
  const segmentFirst = doc.querySelector('.xy-segmented [role="radio"]');
  segmentFirst.focus(); segmentFirst.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowRight", bubbles:true}));
  await pause(100);
  const segmentSelected = doc.querySelector('.xy-segmented [aria-checked="true"]')?.textContent;
  await click("modal-trigger"); await pause(700);
  const dialog = doc.querySelector(".xy-dialog"), modal = state(dialog);
  const probe = doc.getElementById("fixed-probe").getBoundingClientRect();
  const initial = doc.getElementById("values").textContent;
  const numeric = doc.getElementById("numeric-select"); numeric.click(); await pause(700);
  const selectPopup = doc.querySelector('[data-slot="select-content"]');
  const selectFloat = state(selectPopup);
  const nested = !!doc.getElementById("nested-portal").contains(selectPopup);
  const selectedZero = selectPopup?.querySelector('[data-selected]')?.textContent;
  const one = [...(selectPopup?.querySelectorAll('[role="option"]') || [])].find(e => e.textContent.includes("一"));
  one?.click(); await pause();
  const afterSelect = doc.getElementById("values").textContent;
  const searchable = doc.getElementById("search-select"); searchable.click(); await pause(700);
  const comboPopup = doc.querySelector('[data-slot="combobox-content"]');
  const comboFloat = state(comboPopup);
  const searchInput = comboPopup?.querySelector('input');
  if (searchInput) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(searchInput,"二");
    searchInput.dispatchEvent(new Event("input", {bubbles:true})); await pause(200);
  }
  const match = [...(comboPopup?.querySelectorAll('[role="option"]') || [])].find(e => e.textContent.includes("二"));
  match?.click(); await pause();
  const afterSearch = doc.getElementById("values").textContent;
  await esc(doc.activeElement); await pause(300);
  const closed = !doc.querySelector('.xy-dialog:not([data-closed])');
  await click("sheet-trigger"); await pause(700);
  const sheet = state(doc.querySelector(".xy-sheet")); await esc(doc.activeElement); await pause(300);
  await click("drawer-trigger"); await pause(700);
  const drawer = state(doc.querySelector('[data-slot="drawer-popup"], [data-slot="dialog-popup"].fixed'));
  await esc(doc.activeElement); await pause(300);
  await click("menu-trigger"); await pause(700);
  const menuPopup = doc.querySelector('[data-slot="dropdown-menu-content"]');
  const menu = state(menuPopup); await esc(doc.activeElement); await pause(300);
  await click("popover-trigger"); await pause(700);
  const popoverPopup = doc.querySelector('[data-slot="popover-content"]');
  const popover = state(popoverPopup); await esc(doc.activeElement); await pause(300);
  doc.getElementById("about-trigger").focus(); await click("about-trigger"); await pause(700);
  const aboutElement = doc.querySelector(".about-modal"), aboutScroll = aboutElement?.querySelector(".about-modal-scroll");
  const aboutTitle = aboutElement?.querySelector("#about-title");
  const intro = [...(aboutElement?.querySelectorAll("p") || [])].find(e => e.textContent.includes("本项目（玄语"));
  const tokenColor = name => {
    const probe = doc.createElement("span"); probe.style.color = `var(${name})`; doc.body.append(probe);
    const color = getComputedStyle(probe).color; probe.remove(); return color;
  };
  const about = {...state(aboutElement), titleColor:aboutTitle && getComputedStyle(aboutTitle).color,
    introColor:intro && getComputedStyle(intro).color,
    textToken:tokenColor("--xy-text"), secondaryToken:tokenColor("--xy-text-secondary"),
    scrollOverflow:aboutScroll && getComputedStyle(aboutScroll).overflowY,
    horizontalOverflow:!!aboutScroll && aboutScroll.scrollWidth > aboutScroll.clientWidth + 1,
    focusInside:!!aboutElement?.contains(doc.activeElement)};
  await esc(doc.activeElement); await pause(300);
  about.closed = !doc.querySelector('.about-modal:not([data-closed])');
  about.focusRestored = doc.activeElement?.id === "about-trigger";
  return {segmented,tabs,tabSelection,segmentSelected,modal,probe:{left:probe.left,top:probe.top},initial,selectFloat,nested,selectedZero,afterSelect,comboFloat,afterSearch,closed,sheet,drawer,menu,popover,about};
};
const ink = await runTheme("ink");
const paper = await runTheme("paper");
flushSync(() => root.unmount()); await pause(100);
doc.getElementById("result").textContent = JSON.stringify({ink,paper,forced:matchMedia("(forced-colors: active)").matches, width:innerWidth});
