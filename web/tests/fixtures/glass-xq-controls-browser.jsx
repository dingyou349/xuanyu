import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { TopBarActions } from "/src/shell/TopBarActions.tsx";
import { ProfileModal } from "/src/profile/ProfileModal.tsx";
import { PdPaginationBar } from "/src/direction/components/PdPaginationBar.tsx";
import { RelativePairFields } from "/src/renderers/relative/RelativePairFields.tsx";
import { enableFixtureHover, withFixtureHover } from "./glass-hover-test-helper.js";
import { ToggleChip, FilterChip, TextInput, NumberInput, TextAreaField, FieldSelect, RadioSegmentedControl, CheckboxField, SwitchField, TabPanelGroup, SlideDrawer, AppToastProvider, useAppToast, SurfaceCard, SurfacePanel, SidebarSection } from "/src/components/shared/index.ts";
const doc = globalThis["document"];
const root = createRoot(doc.getElementById("fixture"));
const pause = () => new Promise(resolve => setTimeout(resolve, 50));
function Notice() {
  const toast = useAppToast();
  return <button id="notice-trigger" onClick={() => toast("错误通知", "danger")}>通知</button>;
}
function Controls() {
  const noop = () => {};
  return <AppToastProvider duration={60000}>
    <TopBarActions kindLabel="西洋占星" isDesktop={innerWidth > 767} isDark={false} paperTone="xuan"
      onToggleTheme={noop} onPaperToneChange={noop} onNewChart={noop} onRecalculate={noop} onSaveChart={noop}
      onOpenChartList={noop} onOpenHelp={noop} onOpenSettings={noop} onOpenMembership={noop} onOpenAbout={noop}
      onExportCopy={noop} onExportFormat={noop} canExport canSave canRecalculate shareUrl="https://horosa.local/"
      signedIn={false} onOpenProfile={noop} onSignIn={noop} onSignOut={noop} />
    <TextInput id="input" defaultValue="文本" />
    <TextInput id="invalid" aria-invalid="true" defaultValue="错误" />
    <TextInput id="aria-hidden-input" aria-hidden="true" />
    <TextInput id="hidden-input" type="hidden" />
    <TextInput id="fixed-input" prefix={<span id="fixed-probe" style={{position:"fixed", left:23, top:17}}>探针</span>} />
    <TextInput id="disabled-input" disabled defaultValue="不可编辑" />
    <NumberInput id="number" defaultValue={2} />
    <input id="range" type="range" aria-label="容许度" min="0.5" max="3" step="0.5" defaultValue="1" />
    <input id="range-class" className="xy-input" type="range" aria-label="带样式的容许度" defaultValue="50" />
    <input id="range-disabled" type="range" aria-label="禁用滑杆" disabled defaultValue="50" />
    <span id="accent-sample" style={{color:"var(--xy-accent)"}}>强调色</span>
    <span id="focus-sample" style={{color:"var(--xy-control-focus, var(--xy-focus))"}}>焦点色</span>
    <span id="danger-sample" style={{color:"var(--xy-danger)"}}>错误色</span>
    <NativeSelect id="native-select" unstyled aria-label="原生选择"><option>选项</option></NativeSelect>
    <select id="disabled-select" disabled><option>禁用</option></select>
    <select id="hidden-select" hidden><option>隐藏</option></select>
    <input id="native-check" type="checkbox" aria-label="原生复选框" defaultChecked />
    <input id="native-unchecked" type="checkbox" aria-label="未选原生复选框" />
    <input id="native-disabled" type="checkbox" aria-label="禁用原生复选框" disabled />
    <input id="native-hidden" className="star-sr-input" type="checkbox" defaultChecked />
    <input id="native-hidden-attr" type="checkbox" hidden defaultChecked />
    <span id="fill-sample" style={{backgroundColor:"var(--xy-accent-fill)",color:"var(--xy-accent-contrast)"}}>填充色</span>
    <span id="selection-sample" style={{backgroundColor:"var(--xy-accent-soft)"}}>选中色</span>
    <Button id="primary-action" type="button">确认</Button>
    <Button id="outline-action" variant="outline" type="button">取消</Button>
    <TextAreaField id="textarea" defaultValue="备注" />
    <TextAreaField id="disabled-textarea" disabled defaultValue="不可编辑" />
    <Button id="danger" variant="destructive" type="button">危险操作</Button>
    <ToggleChip id="chip">普通</ToggleChip>
    <ToggleChip id="selected-chip" active>已选</ToggleChip>
    <FilterChip className="unchecked-pill" label="未选" checked={false} onChange={() => {}} />
    <FilterChip className="checked-pill" label="已选" checked onChange={() => {}} />
    <RadioSegmentedControl ariaLabel="分段" value="a" onChange={() => {}} options={[{ value:"a", label:"甲" }, { value:"b", label:"乙", disabled:true }]} />
    <CheckboxField id="checkbox" label="未选复选框" checked={false} />
    <CheckboxField id="checked-checkbox" aria-label="已选复选框" checked />
    <CheckboxField id="disabled-checkbox" aria-label="禁用复选框" disabled />
    <SwitchField id="switch" label="未选开关" checked={false} />
    <SwitchField id="checked-switch" label="已选开关" checked />
    <SwitchField id="disabled-switch" label="禁用开关" disabled />
    <TabPanelGroup type="segmented" label="页签" items={[{key:"a",label:"甲"},{key:"b",label:"乙"}]} />
    <FieldSelect name="selection" ariaLabel="选项" options={[{ value:"a", label:"甲" }, { value:"b", label:"乙" }]} />
    <div id="narrow-select-grid" style={{width:206, display:"grid", gridTemplateColumns:"repeat(2,minmax(0,1fr))", gap:8}}>
      <div id="narrow-select-cell" style={{display:"grid", minWidth:0}}><FieldSelect id="narrow-select" ariaLabel="问题类别" options={[{value:"general",label:"综合 · 能否成事"}]} /></div>
      <div id="narrow-search-cell" style={{display:"grid", minWidth:0}}><FieldSelect id="narrow-search" ariaLabel="搜索选项" searchable options={[{value:"general",label:"综合 · 能否成事"}]} /></div>
    </div>
    <div id="pair-controls" style={{width:260}}><RelativePairFields people={[
      { name: "我的命盘", date: "1990-01-01", time: "12:00:00", cityName: "杭州", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
      { name: "星盘B", date: "1992-07-01", time: "12:00:00", cityName: "上海", zone: "+08:00", latitude: 31, longitude: 121, gender: "female" },
    ]} onChoose={noop} action={<Button type="button">排盘</Button>} /></div>
    <div style={{width:260}}><PdPaginationBar total={680} currentPage={1} totalPages={4} pageSize={200} setPage={noop} setPageSize={noop} /></div>
    <Notice />
    <SurfaceCard id="card-default">卡片</SurfaceCard>
    <section id="panel-frame" className="xy-panel-frame">工作区</section>
    <form id="input-card" className="xy-input-card">表单</form>
    <section id="hero-card" className="xy-home-hero">首页</section>
    <button id="disabled-card" className="xy-quick-card" disabled>禁用卡片</button>
    <SurfacePanel id="panel-default">默认<span id="panel-fixed" style={{position:"fixed",left:23,top:17}}>固定后代</span></SurfacePanel>
    <SurfacePanel id="panel-raised" tone="raised">抬高</SurfacePanel>
    <SurfacePanel id="panel-sunken" tone="sunken">凹入</SurfacePanel>
    <SurfacePanel id="panel-translucent" tone="translucent"><span id="translucent-fixed" style={{position:"fixed",left:23,top:17}}>固定后代</span></SurfacePanel>
    <SidebarSection id="side-section" title="设置区"><span id="side-fixed" style={{position:"fixed",left:23,top:17}}>固定后代</span>设置内容</SidebarSection>
    <table><tbody><tr><td id="cell" style={{background:"rgb(55, 66, 77)"}}>密集内容</td></tr></tbody></table>
    <svg id="svg" className="xy-chip"><path d="M0 0h5v5z" /></svg>
  </AppToastProvider>;
}
const info = (element) => {
  if (!element) return null;
  const s = getComputedStyle(element);
  return { bg:s.backgroundColor, image:s.backgroundImage, blur:s.backdropFilter, border:s.borderTopColor,
    borderLeft:s.borderLeftColor, shadow:s.boxShadow, opacity:s.opacity, display:s.display,
    color:s.color, accent:s.accentColor, padding:s.padding, appearance:s.appearance, outline:s.outlineWidth, cursor:s.cursor, rect:{left:element.getBoundingClientRect().left, right:element.getBoundingClientRect().right, top:element.getBoundingClientRect().top, bottom:element.getBoundingClientRect().bottom},
    role:element.getAttribute("role"), label:element.getAttribute("aria-label"), tag:element.tagName, html:element.outerHTML.slice(0,600),
    clip:s.clip, clipPath:s.clipPath, position:s.position, width:s.width, height:s.height, clientWidth:element.clientWidth, scrollWidth:element.scrollWidth, clientHeight:element.clientHeight, scrollHeight:element.scrollHeight, fontSize:s.fontSize, borderWidth:s.borderTopWidth, justify:s.justifyContent, dataChecked:element.hasAttribute("data-checked"),
    focused:doc.activeElement === element, focusVisible:element.matches(":focus-visible"), checked:element.getAttribute("aria-checked"), pressed:element.getAttribute("aria-pressed"), disabled:element.disabled };
};
const id = value => doc.getElementById(value);
const glowOverlay = key => withFixtureHover(id(key), element => { const style = getComputedStyle(element, "::after"); return { image:style.backgroundImage, content:style.content, pointer:style.pointerEvents, zIndex:style.zIndex }; });
const pageSizeMetrics = () => {
  const select = doc.querySelector(".page-size-select"), label = select.querySelector("span");
  return {control:info(select), bar:info(select.closest(".horosa-pd-pagination-bar")),
    label:info(label), text:label.textContent};
};
const snapshot = () => ({
  topbar:info(doc.querySelector("[data-testid=\"topbar-actions\"]")),
  input:info(id("input")), wrapper:info(id("input").parentElement), invalid:info(id("invalid")),
  invalidWrapper:info(id("invalid").parentElement), hiddenInput:info(id("hidden-input")), hiddenWrapper:info(id("hidden-input").parentElement),
  ariaHiddenInput:info(id("aria-hidden-input")), ariaHiddenWrapper:info(id("aria-hidden-input").parentElement), fixedProbe:info(id("fixed-probe")),
  disabledInput:info(id("disabled-input")), range:info(id("range")), rangeClass:info(id("range-class")), rangeDisabled:info(id("range-disabled")), accentSample:info(id("accent-sample")),
  focusSample:info(id("focus-sample")), dangerSample:info(id("danger-sample")), nativeSelect:info(id("native-select")), disabledSelect:info(id("disabled-select")), hiddenSelect:info(id("hidden-select")),
  nativeCheck:info(id("native-check")), nativeUnchecked:info(id("native-unchecked")), nativeDisabled:info(id("native-disabled")),
  nativeHidden:info(id("native-hidden")), nativeHiddenAttr:info(id("native-hidden-attr")), fillSample:info(id("fill-sample")),
  selectionSample:info(id("selection-sample")), primaryAction:info(id("primary-action")), outlineAction:info(id("outline-action")),
  nativeMark:getComputedStyle(id("native-check"), "::before").borderRightColor,
  disabledWrapper:info(id("disabled-input").parentElement), number:info(id("number")), numberWrapper:info(id("number").parentElement),
  numberUp:info(id("number").nextElementSibling.querySelectorAll("button")[0]), numberDown:info(id("number").nextElementSibling.querySelectorAll("button")[1]),
  textarea:info(id("textarea")), disabledTextarea:info(id("disabled-textarea")), danger:info(id("danger")),
  chip:info(id("chip")), selectedChip:info(id("selected-chip")), pill:info(doc.querySelector(".unchecked-pill")),
  checkedPill:info(doc.querySelector(".checked-pill")), segmented:info(doc.querySelector(".xy-segmented")),
  segmentSelected:info(doc.querySelector('.xy-segmented [aria-checked="true"]')),
  segmentDisabled:info(doc.querySelector('.xy-segmented [data-disabled]')),
  checkbox:info(doc.querySelectorAll('[data-slot="checkbox"]')[0]), checkedCheckbox:info(doc.querySelectorAll('[data-slot="checkbox"]')[1]), disabledCheckbox:info(doc.querySelectorAll('[data-slot="checkbox"]')[2]),
  switch:info(doc.querySelectorAll('[data-slot="switch"]')[0]), checkedSwitch:info(doc.querySelectorAll('[data-slot="switch"]')[1]), disabledSwitch:info(doc.querySelectorAll('[data-slot="switch"]')[2]),
  tabsList:info(doc.querySelector('[data-slot="tabs-list"]')), selectTrigger:info(doc.querySelector('[data-slot="select-trigger"]')),
  tabIndicator:info(doc.querySelector('.xy-tab-indicator-surface')),
  pairA:info(id("pair-controls").querySelector('[aria-label="选择星盘A"]')),
  pairB:info(id("pair-controls").querySelector('[aria-label="选择星盘B"]')), pagination:pageSizeMetrics(),
  narrowSelect:info(id("narrow-select")), narrowSelectCell:info(id("narrow-select-cell")),
  narrowSearch:info(id("narrow-search")), narrowSearchCell:info(id("narrow-search-cell")),
  checkboxLabel:info(doc.querySelector('[data-slot="checkbox"]').parentElement), switchLabel:info(doc.querySelector('[data-slot="switch"]').parentElement), checkboxNative:info(id("checkbox")), switchNative:info(id("switch")),
  hidden:info(doc.querySelector('input[name="selection"]')), toast:info(doc.querySelector('.xy-toast')),
  panel:info(id("panel-default")), raised:info(id("panel-raised")), sunken:info(id("panel-sunken")),
  translucent:info(id("panel-translucent")), panelFixed:info(id("panel-fixed")), translucentFixed:info(id("translucent-fixed")),
  side:info(id("side-section")), sideHeader:info(id("side-section").firstElementChild), sideFixed:info(id("side-fixed")),
  cell:info(id("cell")), svg:info(id("svg"))
});
enableFixtureHover();
applyThemeCssVariables("ink");
flushSync(() => root["render"](<Controls />));
await pause();
id("notice-trigger").click(); await pause();
const ink = snapshot();
const inkPanelGlow = ["card-default", "panel-default", "side-section", "panel-frame", "input-card", "disabled-card"].map(key => withFixtureHover(id(key), info));
const inkLensGlow = [glowOverlay("hero-card"), glowOverlay("input-card")];
id("native-select").focus(); await new Promise(resolve => setTimeout(resolve, 300)); const inkSelectFocused = snapshot(); id("native-select").blur();
id("range").focus(); const rangeFocused = info(id("range")); id("range").blur();
id("native-check").focus(); const nativeCheckFocused = info(id("native-check")); id("native-check").blur();
const checkboxControl = doc.querySelector('[data-slot="checkbox"]'); checkboxControl.focus(); const checkboxFocused = info(checkboxControl);
const switchControl = doc.querySelector('[data-slot="switch"]'); switchControl.focus(); const switchFocused = info(switchControl);
const selectTrigger = doc.querySelector('[data-slot="select-trigger"]'); selectTrigger.focus(); const selectFocused = info(selectTrigger);
id("input").focus(); const focused = snapshot();
id("input").blur();
applyThemeCssVariables("paper"); applyPaperTone("paper", "xuan");
const paper = snapshot();
const paperPanelGlow = ["card-default", "panel-default", "side-section", "panel-frame", "input-card", "disabled-card"].map(key => withFixtureHover(id(key), info));
const paperLensGlow = [glowOverlay("hero-card"), glowOverlay("input-card")];
id("native-select").focus(); await new Promise(resolve => setTimeout(resolve, 300)); const paperSelectFocused = snapshot(); id("native-select").blur();
const sideToggle = id("side-section").querySelector("button");
sideToggle.click(); await pause();
const sideCollapsed = {expanded:sideToggle.getAttribute("aria-expanded"), hidden:id("side-section").lastElementChild.getAttribute("aria-hidden"), inert:id("side-section").lastElementChild.inert};
sideToggle.click(); await pause();
const sideExpanded = {expanded:sideToggle.getAttribute("aria-expanded"), hidden:id("side-section").lastElementChild.getAttribute("aria-hidden"), inert:id("side-section").lastElementChild.inert};
id("input").focus(); const paperFocused = snapshot(); id("input").blur();
const mediaRules = [];
for (const sheet of Array.from(doc.styleSheets)) for (const rule of Array.from(sheet.cssRules)) {
  if (rule instanceof CSSMediaRule && rule.conditionText.includes("prefers-reduced-transparency")) {
    mediaRules.push([rule, rule.media.mediaText]); rule.media.mediaText = "all";
  }
}
const reduced = snapshot();
for (const [rule, text] of mediaRules) rule.media.mediaText = text;
const topbar = doc.querySelector('[data-testid="topbar-actions"]');
const compact = !!doc.querySelector('.xy-mobile-topbar');
const trigger = doc.querySelector(compact ? '[aria-label="页面操作"]' : '[aria-label="新命盘更多操作"]');
if (!trigger) throw new Error(`Missing ${compact ? "mobile actions" : "desktop menu"} trigger`);
trigger.focus();
if (compact) trigger.click();
else trigger.dispatchEvent(new KeyboardEvent("keydown", { key:"ArrowDown", bubbles:true }));
await pause(); await pause();
const popupMenu = doc.querySelector(compact ? '.xy-mobile-actions-popup' : '[role="menu"]');
const menu = { trigger:info(trigger), popup:info(popupMenu), portaled:!!popupMenu && !topbar.contains(popupMenu) };
if (compact) doc.querySelector('[aria-label="关闭页面操作"]').click();
else trigger.click();
await pause(); await pause();
menu.closed = trigger.getAttribute("aria-expanded") === "false";
let qrButton;
if (compact) {
  trigger.click(); await pause(); await pause();
  qrButton = [...doc.querySelectorAll('.xy-mobile-actions-popup button')].find(button => button.textContent.trim() === '页面二维码');
} else qrButton = doc.querySelector('[aria-label="品牌二维码"]');
if (!qrButton) throw new Error("Missing page QR action");
qrButton.click(); await pause(); await pause();
const qrPopup = [...doc.querySelectorAll('[role="dialog"]')].find(dialog => dialog.textContent.includes('扫码在手机上打开'));
const qr = { popup:info(qrPopup), portaled:!!qrPopup && !topbar.contains(qrPopup) };
qrPopup.querySelector('[aria-label="关闭"]').click();
for (let i = 0; i < 40 && doc.querySelector('[role="dialog"]:not([data-closed])'); i++) await pause();
// Base UI may retain the closed popup while its exit transition completes.
const closingQr = doc.querySelector('[role="dialog"]');
qr.closed = !closingQr || closingQr.hasAttribute("data-closed");
flushSync(() => root["render"](<SlideDrawer open title="命盘设置" aria-label="命盘设置抽屉" onClose={() => {}}><p>内容</p><span id="drawer-fixed" style={{position:"fixed",left:23,top:17}}>固定后代</span></SlideDrawer>));
await pause(); await pause();
const popup = doc.querySelector('[data-slot="dialog-popup"], [data-slot="drawer-popup"]');
const drawer = info(popup);
const drawerFixed = info(id("drawer-fixed"));
// Exercise the actual profile form, without saving or changing any profile.
flushSync(() => root["render"](<ProfileModal isOpen onClose={() => {}} />));
await pause();
doc.querySelector(".profile-create-btn").click(); await pause();
const canvas = doc.createElement("canvas"), context = canvas.getContext("2d");
const colorPixels = color => {
  context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1);
  return Array.from(context.getImageData(0, 0, 1, 1).data, n => n / 255);
};
const effectiveBackground = element => {
  let rgb = [0, 0, 0], alpha = 0;
  for (let current = element; current && alpha < .999; current = current.parentElement) {
    const [r, g, b, a] = colorPixels(getComputedStyle(current).backgroundColor);
    const next = alpha + a * (1 - alpha);
    if (next) rgb = rgb.map((v, i) => (v * alpha + [r, g, b][i] * a * (1 - alpha)) / next);
    alpha = next;
  }
  return rgb;
};
const ratio = element => {
  const fg = colorPixels(getComputedStyle(element).color).slice(0, 3);
  const bg = effectiveBackground(element);
  const luminance = rgb => rgb.map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((v, c, i) => v + c * [.2126, .7152, .0722][i], 0);
  const [lo, hi] = [luminance(fg), luminance(bg)].sort((a, b) => a - b);
  return (hi + .05) / (lo + .05);
};
const profileSnapshot = () => {
  const form = doc.querySelector(".profile-roller-form-body");
  const name = form.querySelector('[name="name"]'), notes = form.querySelector('[name="notes"]');
  const gender = form.querySelector(".gender-radio-item.active"), category = form.querySelector(".cat-pill.active");
  const date = form.querySelector(".row-display-value:not(.city-val)"), city = form.querySelector(".city-val");
  const search = form.querySelector(".pc-search-input"), wheel = form.querySelector(".pc-wheel-call-btn");
  return {name:info(name), notes:info(notes), gender:info(gender), category:info(category), date:info(date), city:info(city),
    search:info(search), wheel:info(wheel), ratios:{name:ratio(name), notes:ratio(notes), gender:ratio(gender),
      category:ratio(category), date:ratio(date), city:ratio(city), search:ratio(search), wheel:ratio(wheel)}};
};
applyThemeCssVariables("ink"); applyPaperTone("ink", "xuan"); const profileInk = profileSnapshot();
applyThemeCssVariables("paper"); applyPaperTone("paper", "xuan"); const profilePaper = profileSnapshot();
const profileRowGlow = withFixtureHover(doc.querySelector(".profile-roller-form-body .roller-form-row.clickable-row"), info);
const profileName = doc.querySelector('.profile-roller-form-body [name="name"]');
profileName.focus(); const profileFocused = profileSnapshot();
const genderControl = doc.querySelector('.gender-radio-item[role="radio"][aria-checked="true"]');
if (!genderControl) throw new Error('Missing selected profile gender radio');
genderControl.focus();
const profileGenderFocus = {control:info(genderControl), focused:doc.activeElement === genderControl};
const force = matchMedia("(forced-colors: active)").matches;
const result = { ink, paper, inkPanelGlow, paperPanelGlow, inkLensGlow, paperLensGlow, inkSelectFocused, paperSelectFocused, focused, paperFocused, rangeFocused, nativeCheckFocused, checkboxFocused, switchFocused, selectFocused, reduced, drawer, drawerFixed, force, sideCollapsed, sideExpanded, menu, qr, profileInk, profilePaper, profileRowGlow, profileFocused, profileGenderFocus };
// Measurements are complete; remove the large mounted app and Vite-injected CSS
// before Chromium serializes the DOM, retaining only the result payload.
flushSync(() => root.unmount());
for (const style of doc.querySelectorAll('style, link[rel="stylesheet"]')) style.remove();
doc.getElementById("result").textContent = JSON.stringify(result);
