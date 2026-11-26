import React from "react";
import { createRoot } from "react-dom/client";
import App from "../../src/App";
import "../../src/styles/entry";
import { saveWorkbenchView } from "../../src/routes/workbenchSession";

const chart = {
  kind: "guazhan", name: "合成测试盘", coreVersion: "client-interactive-1.0",
  calculatedAt: "2026-11-06T00:00:00Z",
  params: { date: "2026-11-06", time: "22:59:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male",
    options: { castMode: "coins", coinFaces: "000,100,110,100,100,111" } }, result: {},
};
saveWorkbenchView("liuyao-layout-test", { chart, provenance: { origin: "anonymous" } });
history.replaceState({ horosa: { page: "chart", step: "result", viewId: "liuyao-layout-test", menu: "cnyibu", subtab: "guazhan" } }, "", "/#chart/result/cnyibu/guazhan");
createRoot(document.getElementById("root")!).render(<App />);

const output = document.getElementById("result")!;
const waitFor = async (predicate: () => boolean) => {
  for (let i = 0; i < 400; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error("六爻工作台未加载完成");
};
const rect = (element: Element) => {
  const { top, right, bottom, left, width, height } = element.getBoundingClientRect();
  return { top, right, bottom, left, width, height };
};
const atCenter = (element: Element) => {
  const r = element.getBoundingClientRect();
  const target = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return target === element || (!!target && element.contains(target));
};

(async () => {
  await waitFor(() => !!document.querySelector('[data-testid="liuyao-panel-overview"]'));
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const main = document.querySelector(".xy-main")!;
  const workspace = document.querySelector('[data-testid="liuyao-workspace"]')!;
  const rail = document.querySelector('[data-testid="liuyao-rail"]')!;
  const timeStep = rail.querySelector('[aria-label="六爻时间步长"]')!;
  if (innerWidth >= 1024) {
    const coinSection = rail.querySelector(".xy-liuyao-coin-pad")?.closest("details");
    if (coinSection && !coinSection.open) coinSection.querySelector("summary")?.click();
  }
  const coinButtons = [...rail.querySelectorAll(".xy-liuyao-coin-row:first-child .xy-liuyao-coin-button")];
  const deck = document.querySelector('[data-testid="liuyao-deck"]')!;
  const detailsButton = document.querySelector('[aria-label="六爻判读"]') as HTMLButtonElement | null;
  const phone = innerWidth < 768;
  const stage = document.querySelector('[data-testid="liuyao-stage"]')!;
  const board = stage.querySelector('[data-testid="liuyao-hexagram-board"]')!;
  const dock = phone ? detailsButton?.closest(".xy-mobile-workbench-dock") : null;
  const boardBottom = rect(board).bottom;
  const chartViewportBottom = dock ? rect(dock).top : rect(stage).bottom;
  const stageVerticalOverflow = stage.scrollHeight - stage.clientHeight;
  const yaoFontSize = parseFloat(getComputedStyle(board.querySelector(".xy-ly-ganzhi")!).fontSize);
  const hexagrams = ["ben", "bian", "fu", "hu"].map(side => {
    const element = stage.querySelector(`[data-testid="liuyao-hex-${side}"]`);
    if (!element) throw new Error(`六爻主盘缺少 ${side}`);
    const rows = [...element.querySelectorAll(".xy-ly-line")];
    const bars = rows.map(row => rect(row.querySelector(".xy-ly-bar")!));
    const badges = [...element.querySelectorAll(".xy-ly-shiying")].map(badge => ({
      ...rect(badge), label: badge.textContent,
    }));
    const textOverflow = rows.map(row => {
      const bounds = rect(row);
      const fields = row.querySelectorAll(".xy-ly-line-info > *, .xy-ly-shiying");
      return Math.max(0, ...[...fields].map(field => {
        const { left, right, top, bottom } = rect(field);
        return Math.max(bounds.left - left, right - bounds.right, bounds.top - top, bottom - bounds.bottom);
      }));
    });
    return { ...rect(element), rows: rows.length, lastRowBottom: rect(rows[rows.length - 1]).bottom, bars, badges, textOverflow };
  });
  if (phone) {
    if (!detailsButton) throw new Error("手机判读入口不存在");
    detailsButton.focus();
    detailsButton.click();
    await waitFor(() => detailsButton.getAttribute("aria-expanded") === "true" && deck.getBoundingClientRect().height > 0);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  const tabs = deck.querySelector('[role="tablist"]')!;
  const first = tabs.querySelector('[role="tab"]') as HTMLButtonElement;
  const second = tabs.querySelectorAll('[role="tab"]')[1] as HTMLButtonElement;
  const last = tabs.querySelectorAll('[role="tab"]')[5] as HTMLButtonElement;
  const panel = document.querySelector('[data-testid="liuyao-panel-overview"]')!;
  const scroller = phone ? panel.closest(".xy-overlay-body")! : panel.parentElement!;
  const card = workspace.closest(".card.result")!;
  const frame = workspace.closest(".xy-panel-frame")!;
  const toolbar = rail.querySelector('[aria-label="六爻快捷起卦"]')!;
  const castLabelOverflow = [...toolbar.querySelectorAll(".xy-liuyao-cast-grid button")].map(button => button.scrollWidth - button.clientWidth);
  const mobile = innerWidth < 1024;
  if (mobile) tabs.scrollIntoView();
  const initial = {
    headerPresent: !!document.querySelector(".xy-liuyao-head"),
    main: rect(main), workspace: rect(workspace), deck: rect(deck), tabs: rect(tabs), panel: rect(panel),
    mainPadding: { left: parseFloat(getComputedStyle(main).paddingLeft), right: parseFloat(getComputedStyle(main).paddingRight) },
    firstTab: rect(first), firstHit: atCenter(first), lastHit: atCenter(last),
    tabsOverflow: tabs.scrollWidth - tabs.clientWidth, pageWidth: document.documentElement.scrollWidth,
    railOverflow: rail.scrollWidth - rail.clientWidth, timeStep: rect(timeStep),
    coinButtons: coinButtons.map(rect), castLabelOverflow, hexagrams, stageOverflow: stage.scrollWidth - stage.clientWidth,
    boardBottom, chartViewportBottom, stageVerticalOverflow, yaoFontSize,
    viewportWidth: innerWidth, viewportHeight: innerHeight,
    documentHeight: document.documentElement.scrollHeight,
    phoneDialogOpen: phone ? detailsButton?.getAttribute("aria-expanded") === "true" : null,
    cardBackdrop: getComputedStyle(card).backdropFilter,
    frameBackground: getComputedStyle(frame).backgroundImage,
    toolbarBackdrop: getComputedStyle(toolbar).backdropFilter,
    filterSvgs: [...document.querySelectorAll("svg.lg-refraction-filter")].map(rect),
  };
  let railDelta = 0, deckAfterRail = 0, railAfterDeck = 0, globalScroll = 0;
  let stageBefore = rect(stage), stageAfter = rect(stage);
  let scrollDelta = 0;
  if (!mobile) {
    window.scrollTo(0, 200);
    globalScroll = window.scrollY;
    window.scrollTo(0, 0);
    const deckBefore = scroller.scrollTop;
    const railBefore = rail.scrollTop;
    rail.scrollTop = 250;
    railDelta = rail.scrollTop - railBefore;
    deckAfterRail = scroller.scrollTop - deckBefore;
    const railPosition = rail.scrollTop;
    scroller.scrollTop = 250;
    scrollDelta = scroller.scrollTop - deckBefore;
    railAfterDeck = rail.scrollTop - railPosition;
    stageAfter = rect(stage);
  } else if (phone) {
    scroller.scrollTop = 250;
    scrollDelta = scroller.scrollTop;
  }
  const tabsAfterDetailsScroll = rect(tabs);
  const tabAfterScroll = rect(first);
  const hitAfterScroll = atCenter(first);
  const settings = rail.querySelector('[data-testid="liuyao-settings-fold"]')!;
  const settingsHeight = rect(settings).height;
  const settingControl = rail.querySelector('[aria-label="六爻显示六神"]')!;
  if (!mobile) settingControl.scrollIntoView({ block: "center", inline: "nearest" });
  const settingsControlHit = !mobile && atCenter(settingControl);
  last.click();
  const scrollOnTabChange = scroller.scrollTop;
  const scriptureTabs = () => deck.querySelector('[aria-label="卦辞 本互之"]');
  await waitFor(() => !!scriptureTabs());
  const scriptureHeader = scriptureTabs()!;
  const scriptureNote = scriptureHeader.parentElement!.querySelector(":scope > p")!;
  const scriptureTabsStacked = rect(scriptureHeader).bottom <= rect(scriptureNote).top + 1;
  second.click();
  await waitFor(() => second.getAttribute("aria-selected") === "true");
  const selected = second.getAttribute("aria-selected"), selectedPanel = !!document.querySelector('[data-testid="liuyao-panel-zhuang"]');
  let phoneDialogClosed = null, phoneFocusRestored = null;
  if (phone) {
    second.focus({ preventScroll: true });
    second.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await waitFor(() => detailsButton?.getAttribute("aria-expanded") === "false");
    await waitFor(() => document.activeElement === detailsButton);
    phoneDialogClosed = detailsButton?.getAttribute("aria-expanded") === "false";
    phoneFocusRestored = document.activeElement === detailsButton;
  }
  output.textContent = JSON.stringify({ ...initial, scrollDelta, railDelta, deckAfterRail, railAfterDeck, globalScroll,
    stageBefore, stageAfter, tabAfterScroll, tabsAfterDetailsScroll, scrollOnTabChange,
    hitAfterScroll, settingsHeight, settingsControlHit, scriptureTabsStacked,
    selected, selectedPanel, phoneDialogClosed, phoneFocusRestored });
})().catch(error => { output.textContent = JSON.stringify({ error: String(error) }); });
