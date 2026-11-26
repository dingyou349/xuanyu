import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { DateTimePickerModal } from "/src/components/DateTimePickerModal.tsx";
import { CityPickerModal } from "/src/components/CityPickerModal.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 350) => new Promise(resolve => setTimeout(resolve, ms));
let confirmedLocation = null;
function Fixture() {
  const [dateOpen, setDateOpen] = useState(false), [cityOpen, setCityOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  return <>
    <button id="date-trigger" onClick={() => setDateOpen(true)}>出生时间</button>
    <button id="city-trigger" onClick={() => setCityOpen(true)}>出生地点</button>
    <button id="return-trigger" onClick={() => setReturnOpen(true)}>返照地点</button>
    <DateTimePickerModal isOpen={dateOpen} initialValue={{date:"2000-01-01",time:"12:34:56"}} onCancel={() => setDateOpen(false)} onConfirm={() => setDateOpen(false)} />
    <CityPickerModal isOpen={cityOpen} initialCityName="杭州" initialLongitude={0} initialLatitude={0} onCancel={() => setCityOpen(false)} onConfirm={() => setCityOpen(false)} />
    <CityPickerModal staged isOpen={returnOpen} initialCityName="杭州" initialLongitude={120} initialLatitude={30} onCancel={() => setReturnOpen(false)} onConfirm={location => {confirmedLocation=location; setReturnOpen(false);}} />
  </>;
}
const state = element => {
  if (!element) return null;
  const p = getComputedStyle(element, "::before"), style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const canvas = doc.createElement("canvas").getContext("2d");
  canvas.fillStyle = style.backgroundColor; canvas.fillRect(0, 0, 1, 1);
  return {engine:element.dataset.glassyEngine || null,opaque:canvas.getImageData(0, 0, 1, 1).data[3] === 255,
    shadow:style.boxShadow,backdrop:p.backdropFilter, ownBackdrop:style.backdropFilter, background:style.backgroundColor,
    left:rect.left, right:rect.right};
};
const tokenColor = name => {
  const probe = doc.createElement("span"); probe.style.color = `var(${name})`; doc.body.append(probe);
  const color = getComputedStyle(probe).color; probe.remove(); return color;
};
const click = async id => {doc.getElementById(id).click(); await pause(800);};
const esc = async element => {element?.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause();};
const pickerState = element => {
  const scroll = element?.querySelector('.wheel-picker-scroll');
  const selected = element?.querySelector('.xy-wheel-selected');
  return {...state(element), textColor:element && getComputedStyle(element).color,
    textToken:tokenColor("--xy-text"), selectedColor:selected && getComputedStyle(selected).color,
    scrollOverflow:scroll && getComputedStyle(scroll).overflowY,
    horizontalOverflow:!!scroll && scroll.scrollWidth > scroll.clientWidth + 1,
    focusInside:!!element?.contains(doc.activeElement)};
};
const runTheme = async theme => {
  flushSync(() => root.render(<Fixture key={theme} />));
  applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper", "xuan");
  await pause(500);
  doc.getElementById("date-trigger").focus(); await click("date-trigger");
  const dateElement = doc.querySelector('.wheel-picker-modal-sheet:not(.city-picker-sheet)');
  const date = pickerState(dateElement);
  const dateWheel = dateElement?.querySelector('[role="spinbutton"][aria-label="出生月份选择"]');
  const dateBefore = dateWheel?.getAttribute('aria-valuetext');
  dateWheel?.focus(); dateWheel?.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowUp", bubbles:true})); await pause();
  date.keyboard = !!dateBefore && dateWheel?.getAttribute('aria-valuetext') !== dateBefore;
  [...(dateElement?.querySelectorAll('button') || [])].find(e => e.textContent.trim() === '农历')?.click(); await pause();
  date.lunarVisible = !!dateElement?.querySelector('.xy-wheel-selected');
  await esc(doc.activeElement);
  date.closed = !doc.querySelector('.wheel-picker-modal-sheet:not(.city-picker-sheet):not([data-closed])');
  date.focusRestored = doc.activeElement?.id === "date-trigger";
  if (!date.closed) {dateElement?.querySelector('.picker-btn-cancel')?.click(); await pause();}

  doc.getElementById("city-trigger").focus(); await click("city-trigger");
  const cityElement = doc.querySelector('.city-picker-sheet');
  const city = {...pickerState(cityElement), defaultCity:cityElement?.textContent.includes('杭州')};
  const cityWheel = cityElement?.querySelector('[role="spinbutton"][aria-label="省份选择"]');
  const cityBefore = cityWheel?.getAttribute('aria-valuetext');
  cityWheel?.focus(); cityWheel?.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowUp", bubbles:true})); await pause();
  city.keyboard = !!cityBefore && cityWheel?.getAttribute('aria-valuetext') !== cityBefore;
  cityElement?.querySelector('.custom-address-toggle-btn')?.click(); await pause();
  cityElement?.querySelector('[data-slot="select-trigger"]')?.click(); await pause(700);
  city.nestedSelect = !!doc.querySelector('[data-slot="select-content"]');
  if (city.nestedSelect) await esc(doc.activeElement);
  city.nestedEscape = !doc.querySelector('[data-slot="select-content"]:not([data-closed])') && !!doc.querySelector('.city-picker-sheet:not([data-closed])');
  await esc(doc.activeElement);
  city.closed = !doc.querySelector('.city-picker-sheet:not([data-closed])');
  city.focusRestored = doc.activeElement?.id === "city-trigger";
  if (!city.closed) {cityElement?.querySelector('.picker-btn-cancel')?.click(); await pause();}

  confirmedLocation = null;
  doc.getElementById("return-trigger").focus(); await click("return-trigger");
  const returnElement = doc.querySelector('.return-location-sheet');
  const location = state(returnElement);
  const content = returnElement.querySelector('.return-location-content');
  location.scrollOverflow = getComputedStyle(content).overflowY;
  location.horizontalOverflow = content.scrollWidth > content.clientWidth + 1;
  location.cityRowShadow = getComputedStyle(returnElement.querySelector('.return-location-cities button')).boxShadow;
  const setInput = (label, value) => {
    const input = returnElement.querySelector(`[aria-label="${label}"]`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', {bubbles:true}));
  };
  setInput('手输经度', '-74.02'); setInput('手输纬度', '-12.34');
  [...returnElement.querySelectorAll('button')].find(e => e.textContent.trim() === '应用').click(); await pause();
  location.staged = returnElement.textContent.includes('74°1′12″W') && returnElement.textContent.includes('12°20′24″S');
  const zone = returnElement.querySelector('[aria-label="地点时区"]');
  zone.click(); await pause();
  const zoneOption = doc.querySelector('[role="option"][data-value="-05:00"]');
  zoneOption?.dispatchEvent(new PointerEvent('pointerdown', {bubbles:true, pointerType:'mouse', button:0}));
  zoneOption?.click(); await pause();
  location.zoneChoice = zone.getAttribute('data-value') === '-05:00';
  const title = returnElement.querySelector('.return-location-header .picker-title');
  const before = returnElement.getBoundingClientRect();
  title.dispatchEvent(new MouseEvent('mousedown', {bubbles:true, button:0, clientX:before.left+100, clientY:before.top+20}));
  // Real mouse events target an element and bubble to the document listeners.
  title.dispatchEvent(new MouseEvent('mousemove', {bubbles:true, clientX:before.left+140, clientY:before.top+40}));
  title.dispatchEvent(new MouseEvent('mouseup', {bubbles:true})); await pause();
  const after = returnElement.getBoundingClientRect();
  location.dragged = innerWidth > 680 ? after.left > before.left + 20 : Math.abs(after.left-before.left) < 1;
  content.scrollTop = content.scrollHeight; await pause();
  const afterScroll = returnElement.getBoundingClientRect();
  location.positionStableOnScroll = Math.abs(afterScroll.left - after.left) < 1 && Math.abs(afterScroll.top - after.top) < 1;
  location.scrollReachable = content.scrollHeight <= content.clientHeight + 1 || content.scrollTop > 0;
  [...returnElement.querySelectorAll('button')].find(e => e.textContent.trim() === '确定').click(); await pause();
  location.confirmed = confirmedLocation?.longitude === -74.02 && confirmedLocation?.latitude === -12.34;
  await click('return-trigger');
  await esc(doc.activeElement);
  location.closed = !doc.querySelector('.return-location-sheet');
  return {date,city,location};
};
const ink = await runTheme("ink");
const paper = await runTheme("paper");
flushSync(() => root.unmount()); await pause(100);
doc.getElementById("result").textContent = JSON.stringify({ink,paper,forced:matchMedia("(forced-colors: active)").matches,width:innerWidth});
