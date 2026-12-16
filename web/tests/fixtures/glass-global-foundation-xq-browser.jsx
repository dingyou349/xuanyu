import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { Button } from "/src/components/ui/button.tsx";
import { Card } from "/src/components/ui/card.tsx";
import { Table } from "/src/components/ui/table.tsx";
import { KeyValueRow } from "/src/components/shared/KeyValueRow.tsx";
import { SectionHeader } from "/src/components/shared/SectionHeader.tsx";
import { NativeSelect, NativeSelectOption } from "/src/components/ui/native-select.tsx";
import { ResponsiveWorkbench } from "/src/components/workbench/ResponsiveWorkbench.tsx";
import { InspectorTabStrip } from "/src/components/workbench/InspectorTabStrip.tsx";
import { AstroChartSettings } from "/src/renderers/astroSettings/AstroChartSettings.tsx";
import { ToggleChip, FilterChip, TextInput, NumberInput, TextAreaField, FieldSelect,
  RadioSegmentedControl, SlideDrawer, SidebarSection, AppToastProvider, useAppToast } from "/src/components/shared/index.ts";
const doc = globalThis["document"];
const root = createRoot(doc.getElementById("fixture"));
const pause = () => new Promise(resolve => setTimeout(resolve, 50));
function Notice() {
  const toast = useAppToast();
  return <button id="notice-trigger" onClick={() => toast("错误通知", "danger")}>通知</button>;
}
const readingItems = [
  { value: "overview", label: "起盘与流年" },
  { value: "positions", label: "星曜位置表" },
  { value: "election", label: "择日判据" },
];
function NarrowReadingTabs() {
  const [value, setValue] = React.useState("overview");
  return <div id="reading-tabs" className="qizheng-tab-header w-40">
    <InspectorTabStrip aria-label="资料分类" items={readingItems} value={value} onValueChange={setValue} />
  </div>;
}
function Controls() {
  const [settingsMode, setSettingsMode] = React.useState(null);
  return <AppToastProvider duration={60000}>
    <TextInput id="input" defaultValue="文本" />
    <TextInput id="invalid" aria-invalid="true" defaultValue="错误" />
    <TextInput id="disabled-input" disabled defaultValue="不可编辑" />
    <NumberInput id="number" defaultValue={2} />
    <TextAreaField id="textarea" defaultValue="备注" />
    <TextAreaField id="disabled-textarea" disabled defaultValue="不可编辑" />
    <Button id="outline-button" variant="outline">查看</Button>
    <Button id="secondary-button" variant="secondary">选项</Button>
    <Button id="surface-button" variant="solid-glass">更多</Button>
    <Button id="pressed-button" variant="outline" size="field" aria-pressed="true">已选</Button>
    <Button id="ghost-button" variant="ghost">关闭</Button>
    <Button id="danger" variant="destructive">危险操作</Button>
    <ToggleChip id="chip">普通</ToggleChip>
    <ToggleChip id="selected-chip" active>已选</ToggleChip>
    <FilterChip className="unchecked-pill" label="未选" checked={false} onChange={() => {}} />
    <FilterChip className="checked-pill" label="已选" checked onChange={() => {}} />
    <RadioSegmentedControl ariaLabel="分段" value="a" onChange={() => {}} options={[{ value:"a", label:"甲" }, { value:"b", label:"乙", disabled:true }]} />
    <FieldSelect name="selection" ariaLabel="选项" options={[{ value:"a", label:"甲" }, { value:"b", label:"乙" }]} />
    <NativeSelect id="native-select" aria-label="原生选项"><NativeSelectOption value="a">甲</NativeSelectOption></NativeSelect>
    <Notice />
    <table><tbody><tr><td id="cell" style={{background:"rgb(55, 66, 77)"}}>密集内容</td></tr></tbody></table>
    <svg id="svg" className="xy-chip"><path d="M0 0h5v5z" /></svg>
    <div id="panel-tone" className="bg-xy-surface" aria-hidden="true" />
    <div id="chart-tone" className="bg-xy-surface-raised" aria-hidden="true" />
    <span id="warning-tone" className="text-xy-warning" aria-hidden="true" />
    <NarrowReadingTabs />
    <ResponsiveWorkbench title="命盘测试" className="pc-astro-workspace-grid" desktopColumns="standard"
      settings={<aside className="pc-astro-settings-stage"><div id="settings-pane" className="pc-astro-settings-sidebar">
        <SidebarSection title="起盘口径" className="vedic-settings-section">参数</SidebarSection>
      </div></aside>}
      stage={<main id="chart-stage" className="pc-astro-wheel-stage bg-xy-surface-raised">盘面</main>}
      details={<aside className="pc-astro-info-stage"><div id="details-pane" className="pc-astro-info-deck" data-workbench-inspector="pane">
        <SidebarSection title="相位资料" collapsible={false}>判读</SidebarSection>
        <Card as="section" size="sm" id="shared-result">
          <SectionHeader titleAs="h3" title="资料简览" />
          <div><KeyValueRow label="起数" value={108} /><KeyValueRow label="止数" value={279} /></div>
          <Table density="compact" aria-label="结果明细"><thead><tr><th>象</th><th>度数</th></tr></thead>
            <tbody><tr><td>井</td><td>31.69°</td></tr></tbody></Table>
        </Card>
        <section className="horosa-guolao-moira-section" id="legacy-result">
          <h3 className="horosa-guolao-moira-section-title">起盘与流年</h3>
          <div className="horosa-guolao-moira-kv-grid">
            <div className="horosa-guolao-moira-kv"><span>本命时间</span><strong>1990-05-18 10:00</strong></div>
            <div className="horosa-guolao-moira-kv"><span>计算法</span><strong>地心计算法</strong></div>
          </div>
        </section>
        <p data-inspector-status="warning" id="inspector-warning">已回退</p>
      </div></aside>}
    />
    <Button id="open-chart-settings" onClick={() => setSettingsMode("chart")}>打开星盘设置</Button>
    <Button id="open-aspects-settings" onClick={() => setSettingsMode("aspects")}>打开相位设置</Button>
    <AstroChartSettings mode={settingsMode} onClose={() => setSettingsMode(null)} />
  </AppToastProvider>;
}
const info = (element) => {
  if (!element) return null;
  const s = getComputedStyle(element);
  return { bg:s.backgroundColor, image:s.backgroundImage, blur:s.backdropFilter, border:s.borderTopColor, borderWidth:s.borderTopWidth,
    borderLeft:s.borderLeftColor, shadow:s.boxShadow, opacity:s.opacity, display:s.display,
    color:s.color, outline:s.outlineWidth, clipPath:s.clipPath, rect:{left:element.getBoundingClientRect().left, right:element.getBoundingClientRect().right},
    role:element.getAttribute("role"), label:element.getAttribute("aria-label"), ariaHidden:element.getAttribute("aria-hidden"), tabIndex:element.tabIndex,
    checked:element.getAttribute("aria-checked"), pressed:element.getAttribute("aria-pressed"), disabled:element.disabled };
};
const id = value => doc.getElementById(value);
const visibleBackground = (element) => {
  for (let current = element; current; current = current.parentElement) {
    const { bg, image } = info(current);
    if (bg !== "rgba(0, 0, 0, 0)" || image !== "none") return { bg, image };
  }
  return null;
};
const sectionSurface = (pane) => {
  const group = pane.querySelector(".xy-side-section");
  return [group, group.querySelector(".xy-side-section-header"), group.querySelector(".xy-side-section-body")].map(visibleBackground);
};
function inspectorSurfaces() {
  const shared = id("shared-result");
  const legacy = id("legacy-result");
  const measured = element => ({
    card: info(element).bg, shadow: info(element).shadow,
    heading: info(element.firstElementChild).bg,
  });
  return {
    shared: measured(shared), legacy: measured(legacy),
    headerCell: info(shared.querySelector("th")).bg,
    formatted: getComputedStyle(shared.querySelector("td")).fontVariantNumeric,
    rule: getComputedStyle(shared.querySelector(".xy-key-value-row + .xy-key-value-row")).borderBlockStartWidth,
    warning: info(id("inspector-warning")).color,
    warningProbe: info(id("warning-tone")).color,
  };
}
async function overflowNavigation() {
  const header = id("reading-tabs");
  const opener = header.querySelector('button[aria-label="资料分类 · 更多页签"]');
  opener?.click();
  await pause();
  const menu = doc.querySelector('[role="menu"][aria-label="更多页签"]');
  Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []).find(item => item.textContent === "择日判据")?.click();
  await pause();
  const list = header.querySelector('[role="tablist"]');
  const selected = list.querySelector('[aria-selected="true"]');
  return {
    opened: Boolean(menu),
    selected: selected?.textContent,
    scrolledIntoView: Boolean(selected && selected.getBoundingClientRect().right <= list.getBoundingClientRect().right + 1),
  };
}
async function workbenchSurfaces() {
  const panel = info(id("panel-tone")).bg;
  const chart = info(id("chart-tone")).bg;
  const stage = info(id("chart-stage")).bg;
  if (!doc.querySelector(".xy-mobile-workbench")) {
    return { panel, chart, stage,
      settings:{ ...info(id("settings-pane")), groups:sectionSurface(id("settings-pane")) },
      details:{ ...info(id("details-pane")), groups:sectionSurface(id("details-pane")) },
      inspector:inspectorSurfaces() };
  }
  const readSheet = async (label, paneId) => {
    const button = doc.querySelector(`button[aria-label="${label}"]`);
    button.click();
    await pause();
    const popup = id(button.getAttribute("aria-controls"));
    const sheet = { ...info(popup), content:info(id(paneId)), groups:sectionSurface(id(paneId)),
      ...(paneId === "details-pane" ? { inspector:inspectorSurfaces() } : {}) };
    popup.querySelector('button[aria-label="关闭"]').click();
    await pause();
    return sheet;
  };
  const settings = await readSheet("命盘测试参数", "settings-pane");
  const details = await readSheet("命盘测试判读", "details-pane");
  return { panel, chart, stage, settings, details, inspector:details.inspector };
}
async function astroDrawerSurfaces() {
  const surfaces = {};
  for (const [mode, selector] of [
    ["chart", ".astro-chart-settings-content .astro-chart-display-fields"],
    ["aspects", ".astro-aspect-display-switch"],
  ]) {
    id(`open-${mode}-settings`).click();
    await pause();
    const fieldGroup = doc.querySelector(selector);
    const drawer = fieldGroup.closest('[role="dialog"]');
    surfaces[mode] = { ...info(drawer), group:visibleBackground(fieldGroup) };
    drawer.querySelector('button[aria-label="关闭抽屉"]').click();
    await pause();
  }
  return surfaces;
}
const snapshot = () => ({
  input:info(id("input")), wrapper:info(id("input").parentElement), invalid:info(id("invalid")),
  invalidWrapper:info(id("invalid").parentElement), disabledInput:info(id("disabled-input")),
  disabledWrapper:info(id("disabled-input").parentElement), number:info(id("number")), numberWrapper:info(id("number").parentElement),
  textarea:info(id("textarea")), disabledTextarea:info(id("disabled-textarea")), danger:info(id("danger")),
  outlineButton:info(id("outline-button")), secondaryButton:info(id("secondary-button")), surfaceButton:info(id("surface-button")),
  pressedButton:info(id("pressed-button")), ghostButton:info(id("ghost-button")),
  select:info(doc.querySelector('[data-slot="select-trigger"]')), nativeSelect:info(id("native-select")),
  chip:info(id("chip")), selectedChip:info(id("selected-chip")), pill:info(doc.querySelector(".unchecked-pill")),
  checkedPill:info(doc.querySelector(".checked-pill")), segmented:info(doc.querySelector(".xy-segmented")),
  segmentSelected:info(doc.querySelector('.xy-segmented [aria-checked="true"]')),
  segmentDisabled:info(doc.querySelector('.xy-segmented [data-disabled]')),
  hidden:info(doc.querySelector('input[name="selection"]')), toast:info(doc.querySelector('.xy-toast')),
  cell:info(id("cell")), svg:info(id("svg"))
});
applyThemeCssVariables("ink");
flushSync(() => root["render"](<Controls />));
await pause();
id("notice-trigger").click(); await pause();
const ink = snapshot();
id("input").focus(); const focused = snapshot();
id("input").blur();
const inkSurfaces = await workbenchSurfaces();
const overflowTabs = await overflowNavigation();
const inkAstroDrawers = await astroDrawerSurfaces();
applyThemeCssVariables("paper"); applyPaperTone("paper", "xuan");
const paper = snapshot();
id("input").focus(); const paperFocused = snapshot(); id("input").blur();
const paperSurfaces = await workbenchSurfaces();
const paperAstroDrawers = await astroDrawerSurfaces();
applyPaperTone("paper", "snow");
const snowSurfaces = await workbenchSurfaces();
applyPaperTone("paper", "xuan");
const mediaRules = [];
for (const sheet of Array.from(doc.styleSheets)) for (const rule of Array.from(sheet.cssRules)) {
  if (rule instanceof CSSMediaRule && rule.conditionText.includes("prefers-reduced-transparency")) {
    mediaRules.push([rule, rule.media.mediaText]); rule.media.mediaText = "all";
  }
}
const reduced = snapshot();
for (const [rule, text] of mediaRules) rule.media.mediaText = text;
flushSync(() => root["render"](<SlideDrawer open title="命盘设置" aria-label="命盘设置抽屉" onClose={() => {}}><p>内容</p></SlideDrawer>));
await pause(); await pause();
const popup = doc.querySelector('[data-slot="dialog-popup"], [data-slot="drawer-popup"]');
const drawer = info(popup);
const force = matchMedia("(forced-colors: active)").matches;
doc.getElementById("result").textContent = JSON.stringify({ ink, paper, focused, paperFocused, reduced, drawer, inkSurfaces, paperSurfaces, snowSurfaces, overflowTabs, inkAstroDrawers, paperAstroDrawers, force });
