import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/entry";
import { AppShell } from "../../src/shell/AppShell";
import { TechniquePage } from "../../src/pages/technique/TechniquePage";
import { TechniqueInput } from "../../src/pages/technique/TechniqueInput";
import { applyAppTheme } from "../../src/design/theme";
import { RESPONSIVE_QUERIES } from "../../src/design/breakpoints";
import { applyPaperTone, applySurfaceMood } from "../../src/shell/appearance";
import { DEFAULT_PROFILES } from "../../src/profile/profileManager";
import type { ModuleDefinition } from "../../src/types";

const output = document.querySelector("#result")!;
const pause = (ms = 250) => new Promise<void>(resolve => setTimeout(resolve, ms));
const rect = (element: Element) => {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
};
const module: ModuleDefinition = {
  kind: "synastry", label: "比较盘", group: "合盘", description: "", coverage: "complete-core",
  optionFields: [{ key: "secondLatitude", label: "第二人纬度", type: "number", required: true, min: -90, max: 90 }],
};
const alternate: ModuleDefinition = { ...module, kind: "astrology", label: "占星星盘", group: "排盘", optionFields: [] };
let submitted: Record<string, FormDataEntryValue> | null = null;
let profiles = 0, dates = 0, cities = 0, selected = "";
function Fixture() {
  const [draft, setDraft] = useState<Record<string, string>>({});
  return <AppShell page="chart" onNavigate={() => {}} onMore={() => {}} moreOpen={false} onCloseMore={() => {}} showFooter={false} hideBottomBar header={<div style={{ height: 54 }}>测试工作台</div>}>
    <TechniquePage kind={module.kind} label={module.label} mode="natal" step="input" result={null} input={<>
      <TechniqueInput activeProfile={DEFAULT_PROFILES[0]} module={module} modules={[module, alternate]} calculating={false}
        draft={draft} onDraftChange={setDraft} onKindChange={value => { selected = value; }}
        onOpenProfile={() => { profiles++; }} onOpenDate={() => { dates++; }} onOpenCity={() => { cities++; }}
        onSubmit={event => { event.preventDefault(); submitted = Object.fromEntries(new FormData(event.currentTarget)); }} />
      <div style={{ height: 1600 }} />
    </>} />
  </AppShell>;
}
function snapshot() {
  const form = document.querySelector<HTMLFormElement>("#xy-technique-form")!;
  const css = getComputedStyle(form);
  const surfaceElement = matchMedia(RESPONSIVE_QUERIES.workbenchPhone).matches
    ? form.querySelector<HTMLElement>(".xy-input-advanced")!
    : form;
  const inputBackground = getComputedStyle(surfaceElement).backgroundColor;
  const swatch = document.createElement("span");
  swatch.hidden = true;
  swatch.style.backgroundColor = "var(--xy-surface)";
  form.append(swatch);
  const surface = getComputedStyle(swatch).backgroundColor;
  swatch.remove();
  return { form: rect(form), surface, inputBackground, filter: css.filter,
    backdropFilter: css.backdropFilter, transform: css.transform,
    canvases: form.querySelectorAll("canvas").length, viewport: innerWidth, height: innerHeight };
}
function key(element: Element, value: string) {
  element.dispatchEvent(new KeyboardEvent("keydown", { key: value, code: value, bubbles: true }));
  element.dispatchEvent(new KeyboardEvent("keyup", { key: value, code: value, bubbles: true }));
}
async function main() {
  applyAppTheme("ink");
  applySurfaceMood("studio");
  const root = createRoot(document.querySelector("#app")!);
  root.render(<Fixture />);
  await pause(700);
  if (new URLSearchParams(location.search).has("interactive")) return;
  const form = document.querySelector<HTMLFormElement>("#xy-technique-form")!;
  const trigger = form.querySelector<HTMLButtonElement>("[aria-label='排盘模块']")!;
  trigger.focus();
  const ink = snapshot();
  const focused = document.activeElement === trigger;
  key(trigger, "Enter"); await pause(350);
  const popup = document.querySelector<HTMLElement>("[role=listbox]");
  const popupState = { open: !!popup, inForm: !!popup && form.contains(popup), position: popup ? getComputedStyle(popup).position : "" };
  if (popup) key(trigger, "Escape");
  await pause(750);
  const remainingPopup = document.querySelector<HTMLElement>("[role=listbox]");
  const escapeDetails = { expanded: trigger.getAttribute("aria-expanded"), focused: document.activeElement === trigger,
    listboxes: document.querySelectorAll("[role=listbox]").length, popup: remainingPopup ? {
      opacity: getComputedStyle(remainingPopup).opacity, pointer: getComputedStyle(remainingPopup).pointerEvents,
      visibility: getComputedStyle(remainingPopup).visibility, html: remainingPopup.outerHTML.slice(0, 700),
      parent: remainingPopup.parentElement?.outerHTML.slice(0, 700) } : null };
  // Headless virtual time does not reliably deliver CSS transition-end. When
  // still mounted, the closed popup must be inert and focus must be restored.
  const escaped = escapeDetails.expanded === "false" && escapeDetails.focused &&
    (!remainingPopup || (!!remainingPopup.closest("[data-closed]") && getComputedStyle(remainingPopup).pointerEvents === "none"));
  const manual = form.querySelector<HTMLButtonElement>(".xy-input-advanced-trigger")!;
  manual.click(); await pause(150);
  const manualOpen = manual.getAttribute("aria-expanded") === "true";
  const latitude = form.querySelector<HTMLInputElement>("input[name=latitude]")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(latitude, "0"); latitude.dispatchEvent(new Event("input", { bubbles: true }));
  const second = form.querySelector<HTMLInputElement>("input[name='option.secondLatitude']")!;
  setter.call(second, "12"); second.dispatchEvent(new Event("input", { bubbles: true }));
  const buttons = [...form.querySelectorAll<HTMLButtonElement>(".xy-input-row button")];
  buttons.forEach(button => button.click());
  const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  submit.focus(); submit.click(); await pause(150);
  const action = form.querySelector<HTMLElement>(".xy-technique-actionbar")!;
  const actionBefore = { rect: rect(action), position: getComputedStyle(action).position,
    hit: document.elementFromPoint((submit.getBoundingClientRect().left + submit.getBoundingClientRect().right) / 2,
      (submit.getBoundingClientRect().top + submit.getBoundingClientRect().bottom) / 2)?.closest("button") === submit };
  // Probe the same ancestor relationship as a legacy fixed-position dialog.
  const probe = document.createElement("div");
  Object.assign(probe.style, { position: "fixed", left: "15px", top: "24px", width: "30px", height: "30px", zIndex: "100" });
  form.append(probe);
  const probeBefore = rect(probe);
  let scroller = document.scrollingElement!;
  for (let parent = form.parentElement; parent; parent = parent.parentElement) {
    if (/^(auto|scroll)$/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
      scroller = parent;
      break;
    }
  }
  scroller.scrollTop = 200;
  scroller.dispatchEvent(new Event("scroll", { bubbles: true })); await pause(400);
  const scrolled = snapshot();
  const actionAfter = { rect: rect(action), position: getComputedStyle(action).position,
    hit: document.elementFromPoint((submit.getBoundingClientRect().left + submit.getBoundingClientRect().right) / 2,
      (submit.getBoundingClientRect().top + submit.getBoundingClientRect().bottom) / 2)?.closest("button") === submit };
  const probeAfter = rect(probe);
  scroller.scrollTop = 1800;
  const offscreen = { form: rect(form), scroll: scroller.scrollTop };
  scroller.scrollTop = 0;
  scroller.dispatchEvent(new Event("scroll", { bubbles: true })); await pause(500);
  trigger.focus();
  const resumed = snapshot();
  applyAppTheme("paper"); applyPaperTone("paper", "xuan");
  const xuan = snapshot();
  applyPaperTone("paper", "snow");
  const snow = snapshot();
  root.unmount();
  output.textContent = JSON.stringify({ ink, focused, popupState, escaped, escapeDetails, submitted, profiles, dates, cities, selected,
    actionBefore, actionAfter, probeBefore, probeAfter, manualOpen, scrolled, offscreen, resumed, xuan, snow,
    highContrast: matchMedia("(forced-colors: active)").matches });
}
main().catch(error => { output.textContent = JSON.stringify({ error: String(error), stack: error?.stack }); });
