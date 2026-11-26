import React, { useState } from "react";
import { ResponsiveDialog } from "/src/components/ui/responsive-dialog.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger } from "/src/components/ui/select.tsx";
import { AppShell } from "/src/shell/AppShell.tsx";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { MobileTechniquesPage } from "/src/MobileTechniquesPage.tsx";
import { HomePage } from "/src/pages/home/HomePage.tsx";
import { DEFAULT_PROFILES } from "/src/profile/profileManager.ts";
import { TechniquePicker } from "/src/pages/technique/TechniquePicker.tsx";
import { WanxiangPage } from "/src/pages/technique/WanxiangPage.tsx";
import { LidianRootShell } from "/src/pages/lidian/LidianRootShell.tsx";
import { ProfilePage } from "/src/pages/profile/ProfilePage.tsx";
import { enableFixtureHover, withFixtureHover } from "./glass-hover-test-helper.js";

const doc = globalThis["document"];
const touchViewport = matchMedia("(max-width: 767px)").matches;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
const modules = [
  { kind:"astrology", label:"占星星盘", description:"西方本命", group:"命", optionFields:[] },
  { kind:"bazi", label:"四柱八字", description:"子平盲派", group:"命", optionFields:[] },
  { kind:"ziwei", label:"紫微斗数", description:"十二宫神", group:"命", optionFields:[] },
  { kind:"germany", label:"辅盘", description:"分盘", group:"命", optionFields:[] },
  { kind:"qimen", label:"奇门遁甲", description:"九宫格局", group:"卜", optionFields:[] },
  { kind:"tarot", label:"神秘学塔罗", description:"三牌时流", group:"卜", optionFields:[] },
  { kind:"planetarium", label:"3D真实天文馆与长名称测试", description:"数字天球", group:"象", optionFields:[] },
];
let saved = [];
let selected = [];
const targets = [];
const navigated = [];
const noop = () => {};
function Library({ theme }) {
  return <MobileTechniquesPage modules={modules} kind="astrology" theme={theme}
    onSelectTechnique={kind => selected.push(kind)}
    onSelectTarget={(menu, subtab) => targets.push([menu, subtab])} />;
}
function HomeHarness({ theme }) {
  const [shortcuts, setShortcuts] = useState(["astrology", "bazi"]);
  return <HomePage activeProfile={DEFAULT_PROFILES[0]}
    modules={modules} theme={theme} customShortcuts={shortcuts}
    recent={{ name:"研习命盘", label:"占星", date:"2026-11-18" }}
    onSelectTechnique={kind => selected.push(kind)} onNavigatePage={page => navigated.push(page)}
    onOpenProfile={noop}
    onSaveCustomShortcuts={next => { saved.push(next); setShortcuts(next); }} />;
}
function PickerHarness() {
  const [open, setOpen] = useState(false);
  return <><button id="picker-trigger" onClick={() => setOpen(true)}>切换技法</button>
    <TechniquePicker open={open} currentMenuId="astrochart" onClose={() => setOpen(false)}
      onSelect={kind => selected.push(kind)} onOpenTarget={() => {}} /></>;
}
const rect = node => {
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height };
};
const info = node => {
  if (!node) return null;
  const s = getComputedStyle(node);
  return { rect:rect(node), bg:s.backgroundColor, image:s.backgroundImage, blur:s.backdropFilter,
    shadow:s.boxShadow, outline:s.outlineWidth, padding:s.padding, display:s.display,
    border:s.borderTopWidth, borderColor:s.borderTopColor, transform:s.transform,
    scrollWidth:node.scrollWidth, clientWidth:node.clientWidth, color:s.color,
    selected:node.getAttribute("aria-selected"), current:node.getAttribute("aria-current") };
};
const foilInfo = card => {
  const node = card?.querySelector(".xy-holographic-foil");
  if (!node) return null;
  const s = getComputedStyle(node);
  const effect = getComputedStyle(node.parentElement);
  return {opacity:Number(s.opacity), image:s.backgroundImage, mask:s.maskImage,
    glare:getComputedStyle(card.querySelector(".xy-holographic-glare")).backgroundImage,
    transform:s.transform, pointerEvents:effect.pointerEvents, display:effect.display};
};
const textInput = (input, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", {bubbles:true}));
};
const theme = name => { applyThemeCssVariables(name); applyPaperTone(name, "xuan"); };
const cardPaint = card => {
  const paint = node => {
    const { backgroundColor, backgroundImage, boxShadow, color } = getComputedStyle(node);
    return { backgroundColor, backgroundImage, boxShadow, color };
  };
  const { transform: _sizeDependentOffset, ...foil } = foilInfo(card);
  const icon = card.querySelector(".xy-technique-card-icon");
  return { face:paint(card), icon:icon ? paint(icon) : null, foil };
};
const themedCardPaint = card => {
  const paper = cardPaint(card);
  theme("ink");
  const ink = cardPaint(card);
  theme("paper");
  return { ink, paper };
};
const drawLibrary = name => { theme(name); flushSync(() => root["render"](<Library key={name} theme={name} />)); };
const searchLibrary = () => doc.querySelector('[aria-label="搜索排盘技法"]');
const libraryCards = () => [...doc.querySelectorAll(".mobile-technique-cards-stream .mobile-technique-card")];
const cardTitles = () => libraryCards().map(card => card.querySelector(".tile-name-label").textContent.trim());
const shortcutDialog = () => doc.querySelector('.customize-shortcuts-overlay [role="dialog"]');
const shortcutOpener = () => [...doc.querySelectorAll(".xy-home-quick button")]
  .find(button => button.textContent.trim() === "编辑快捷");
const librarySnapshot = () => {
  const cards = libraryCards();
  const navigation = doc.querySelector(".mobile-realms-tab-strip");
  const categories = [...navigation.querySelectorAll("button")].map(tab => ({
    rect:rect(tab), icon:rect(tab.querySelector("svg")),
    label:rect(tab.querySelector(".realm-tab-label")), count:rect(tab.querySelector(".realm-tab-count")),
  }));
  return { search:info(searchLibrary()), searchIcon:info(doc.querySelector(".mobile-search-input-wrap .search-icon")),
    cards:cards.map(info), tiles:cards.map(card => info(card.querySelector(".mobile-vertical-technique-tile"))),
    icon:info(cards[0]?.querySelector(".xy-technique-card-icon")), material:cardPaint(cards[1]),
    subtab:info(doc.querySelector(".xy-menu-subtab")), hasShortcutEditor:!!shortcutOpener(),
    categories, orientation:navigation.dataset.orientation,
    viewport:innerWidth, documentWidth:doc.documentElement.scrollWidth };
};
const sampleCardMotion = async card => {
  const slot = card.parentElement;
  const restingSlot = rect(slot);
  const restingFoil = foilInfo(card);
  const restingCard = info(card);
  const input = { bubbles:true, pointerType:touchViewport ? "touch" : "mouse", pointerId:1, isPrimary:true };
  card.dispatchEvent(new PointerEvent(touchViewport ? "pointerdown" : "pointermove", {
    ...input,
    clientX:restingSlot.left + restingSlot.width * 0.86,
    clientY:restingSlot.top + restingSlot.height * 0.21,
  }));
  await pause(230);
  const highlight = getComputedStyle(card, "::after");
  const result = {card:info(card), cssHover:withFixtureHover(card, info), slot:rect(slot), restingSlot, restingCard, restingFoil, foil:foilInfo(card),
    highlight:{shadow:highlight.boxShadow, opacity:Number(highlight.opacity)}};
  card.dispatchEvent(new PointerEvent(touchViewport ? "pointerup" : "pointerout", input));
  return result;
};
const hoverLibraryTile = async () => {
  const tile = doc.querySelector('.mobile-vertical-technique-tile:not([aria-current="true"])');
  const card = tile.closest('.mobile-technique-card');
  return {...await sampleCardMotion(card), tile:withFixtureHover(tile, info)};
};
const ziweiChoice = dialog => [...dialog.querySelectorAll('[role="checkbox"]')]
  .find(control => doc.getElementById(control.getAttribute('aria-labelledby'))?.textContent.trim() === '紫微');
const drawHome = async (name = "paper") => {
  theme(name);
  flushSync(() => root["render"](<HomeHarness key={name} theme={name} />));
  await pause();
};

enableFixtureHover();
drawLibrary("ink"); await pause();
const libraryInk = librarySnapshot();
const libraryInkHover = await hoverLibraryTile();
drawLibrary("paper"); await pause();
const libraryPaper = librarySnapshot();
const libraryPaperHover = await hoverLibraryTile();
const navigation = doc.querySelector(".mobile-realms-tab-strip");
const navButtons = [...navigation.querySelectorAll("button")];
const currentRealm = () => navigation.querySelector('[aria-current="location"] .realm-tab-label')?.textContent;
const waitForRealm = async label => {
  const deadline = performance.now() + 2500;
  while (currentRealm() !== label && performance.now() < deadline) await pause(40);
};
const chapters = navButtons.slice(1).map(button => doc.getElementById(button.getAttribute("aria-controls")));
const vertical = libraryPaper.orientation === "vertical";
const nextRealmKey = vertical ? "ArrowDown" : "ArrowRight";
navButtons[0].focus();
navButtons[0].dispatchEvent(new KeyboardEvent("keydown", {key:nextRealmKey, bubbles:true}));
const realmKeyboard = {focused:doc.activeElement === navButtons[1], current:currentRealm()};
const readingLine = Number.parseFloat(getComputedStyle(navigation).top) + (vertical ? 0 : navigation.offsetHeight) + 8;
const catalogCards = libraryCards();
const scrollHighlight = [currentRealm()];
for (const chapter of chapters) {
  window.scrollTo({ top:scrollY + chapter.getBoundingClientRect().top - readingLine + 4, behavior:"instant" });
  await pause();
  scrollHighlight.push(currentRealm());
}
window.scrollTo({ top:scrollY + chapters[0].getBoundingClientRect().top - readingLine + 4, behavior:"instant" });
await pause();
scrollHighlight.push(currentRealm());
const beforeJump = scrollY;
navButtons[3].click();
await waitForRealm("工具工作台");
const targetHeading = chapters[2].querySelector("h3");
const cardsAfterJump = libraryCards();
const realmJump = {
  moved:scrollY > beforeJump, current:currentRealm(), focused:doc.activeElement === targetHeading,
  visible:targetHeading.getBoundingClientRect().top >= (vertical ? 0 : navigation.getBoundingClientRect().bottom)
    && targetHeading.getBoundingClientRect().bottom <= innerHeight,
  cardsRetained:catalogCards.length === cardsAfterJump.length && catalogCards.every((card, index) => card === cardsAfterJump[index]),
};
navButtons[0].click();
await waitForRealm("全部");
realmJump.overview = currentRealm();
realmJump.overviewFocused = doc.activeElement === doc.querySelector(".catalog-header h2");
const search = searchLibrary();
textInput(search, "紫微"); await pause();
const filtered = cardTitles();
textInput(search, "泛音盘"); await pause();
const libraryAlias = { cards:cardTitles(), labelled:doc.querySelector('.xy-menu-subtab').textContent.trim() };
doc.querySelector('.xy-menu-subtab').click();
libraryAlias.target = targets.pop();
doc.querySelector('[aria-label="清空搜索"]').click(); await pause();
await drawHome("ink");
const profileInkMotion = await sampleCardMotion(doc.querySelector('.xy-observation-profile'));
await drawHome();
const homeCard = doc.querySelector('.xy-home-quick');
const favorite = doc.querySelector('.xy-home-favorite');
const recentAction = doc.querySelector('.xy-home-recent-action');
const profileCard = doc.querySelector('.xy-observation-profile');
const home = { card:info(homeCard), favorite:info(favorite), favoriteHover:withFixtureHover(favorite, info),
  material:[profileCard, favorite, recentAction].map(themedCardPaint),
  favoriteMotion:await sampleCardMotion(favorite), recentMotion:await sampleCardMotion(recentAction),
  profileInkMotion, profilePaperMotion:await sampleCardMotion(profileCard),
  hasLibrarySearch:!!searchLibrary(), recent:!!doc.querySelector('.xy-home-recent'),
  profileControls:[...doc.querySelectorAll('.xy-observation-profile button')].map(info),
  duplicateNavigation:[...doc.querySelectorAll('button')].some(button => button.textContent.trim() === '打开万象') };
[...doc.querySelectorAll('button')].find(button => button.textContent.trim() === '命盘档案').click();
home.target = navigated.pop();
const trigger = shortcutOpener();
trigger.focus(); trigger.click(); await pause();
const modal = shortcutDialog();
const ziwei = ziweiChoice(modal);
const choiceTile = ziwei.closest('label');
const modalInfo = { dialog:info(modal), portaled:!!modal && !homeCard.contains(modal),
  width:innerWidth, title:modal?.textContent.includes("编辑常用技法"),
  choice:info(choiceTile), choiceHover:withFixtureHover(choiceTile, info) };
const initialChoice = ziwei.getAttribute("aria-checked");
choiceTile.click(); await pause();
const edited = ziwei.getAttribute("aria-checked");
ziwei.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause();
const modalEscape = {closed:!shortcutDialog(), focusReturned:doc.activeElement === trigger, saves:saved.length};
trigger.click(); await pause();
const reopened = ziweiChoice(shortcutDialog());
const restored = reopened.getAttribute("aria-checked");
reopened.click(); await pause();
[...shortcutDialog().querySelectorAll('button')].find(button => button.textContent.trim() === "完成保存").click(); await pause();
const modalSave = {initialChoice, edited, restored, saved:saved[0], closed:!shortcutDialog(), focusReturned:doc.activeElement === trigger,
  shortcutAdded:[...doc.querySelectorAll('.xy-home-favorite')].some(button => button.textContent.trim() === "紫微")};

const mobileWanxiang = matchMedia('(max-width: 1023px)').matches;
let quickCastCalls = 0;
flushSync(() => root.render(<WanxiangPage mobile={mobileWanxiang}
  directory={{modules,kind:"astrology",theme:"paper",onSelectTechnique:noop,onSelectTarget:(menu,subtab)=>targets.push([menu,subtab])}}
  onNavigatePage={noop} onQuickCast={() => quickCastCalls++} onOpenAi={noop} onOpenAbout={noop} onOpenLegal={noop} />));
await pause();
const featured = doc.querySelector('.xy-wanxiang-featured');
const featuredButton = featured.querySelector('button');
const wanxiang = {
  hero:info(doc.querySelector('.xy-home-hero')),
  featured:info(featuredButton),
  material:themedCardPaint(featuredButton),
  featuredHover:await sampleCardMotion(featuredButton),
  lidianFoil:foilInfo(doc.querySelector('.xy-wanxiang-entries button')),
  today:!!doc.querySelector('.xy-today'),
  lidian:!!doc.querySelector('.xy-wanxiang-entries'),
  shortcuts:!!shortcutOpener(),
  profile:!!doc.querySelector('[aria-label^="切换档案"]'),
  viewport:innerWidth,
  width:doc.documentElement.scrollWidth,
};
[...featured.querySelectorAll('button')].find(button => button.textContent.trim() === "星运").click();
wanxiang.target = targets.pop();
const heroButtons = [...doc.querySelectorAll('.xy-hero-actions > button')];
heroButtons.find(button => button.textContent.trim() === "遁甲 · 此刻起局").click();
wanxiang.quickCastCalls = quickCastCalls;
heroButtons.find(button => button.textContent.trim() === "浏览全部技法").click();
wanxiang.libraryFocused = doc.activeElement === doc.querySelector('.mobile-secondary-techniques-page .catalog-header h2');

flushSync(() => root.render(<LidianRootShell onSelectTab={noop} />)); await pause();
const lidianCards = [...doc.querySelectorAll('.xy-lidian-grid [data-slot="card"]')];
const lidianButton = lidianCards[0].querySelector('button');
const lidian = { foils:lidianCards.map(foilInfo), entryHover:await sampleCardMotion(lidianCards[0]),
  button:info(lidianButton), buttonHover:withFixtureHover(lidianButton, info) };
if (lidian.entryHover.card.transform !== "none") await pause(1100);
lidian.restored = info(lidianCards[0]).transform === lidian.entryHover.restingCard.transform;

flushSync(() => root.render(<ProfilePage session={null} generation={1} activeProfile={DEFAULT_PROFILES[0]}
  theme="paper" appVersion="test" onLogin={noop} onLogout={async () => {}} onOpen={noop} onSave={noop}
  onOpenProfileModal={noop} onThemeChange={noop} onOpenAbout={noop} onOpenLegal={noop} onOpenMore={noop} />));
await pause();
const profileTabs = [...doc.querySelectorAll('.xy-profile-tabs [role="tab"]')];
const profileTab = profileTabs[2];
const profile = {
  foils:[...profileTabs, doc.querySelector('.xy-profile-nudge'), doc.querySelector('.xy-profile-more button')].map(foilInfo),
  tabHover:await sampleCardMotion(profileTab), hoverFill:withFixtureHover(profileTab, info).bg,
  buttonHeight:profileTab.getBoundingClientRect().height,
};
if (profile.tabHover.card.transform !== "none") await pause(1100);
profile.restored = info(profileTab).transform === profile.tabHover.restingCard.transform;
doc.querySelector('.xy-profile-nudge-action').click(); await pause();
profile.sagesSelected = profileTab.getAttribute('aria-selected') === 'true'
  && !doc.getElementById(profileTab.getAttribute('aria-controls')).hidden;

flushSync(() => root["render"](<PickerHarness />)); await pause();
const pickerTrigger = doc.getElementById("picker-trigger");
pickerTrigger.focus(); pickerTrigger.click(); await pause();
const sheet = doc.querySelector('.xy-sheet[aria-label="切换技法"]');
const close = sheet?.querySelector('[aria-label="关闭"]');
const compactPicker = matchMedia('(max-width: 767px)').matches;
const toggle = sheet.querySelector('[data-picker-detail="auxchart"]');
const catalogue = sheet.querySelector('.xy-technique-picker-list');
const pickerSearch = sheet?.querySelector('.xy-menu-search input');
const pickerIcon = sheet?.querySelector('.xy-menu-search svg');
const fixed = doc.createElement("span"); fixed.style.cssText = "position:fixed;left:23px;top:17px"; fixed.textContent = "probe";
sheet?.appendChild(fixed);
const picker = { sheet:info(sheet), close:info(close), closeIcon:info(close.querySelector("svg")),
  search:info(pickerSearch), icon:info(pickerIcon), item:info(sheet.querySelector('.xy-picker-tile .xy-menu-item')),
  catalogue:info(catalogue), viewport:[innerWidth,innerHeight], categories:info(sheet.querySelector('nav')),
  fixed:rect(fixed), searchInitiallyFocused:doc.activeElement === pickerSearch,
  portaled:!!sheet && !doc.getElementById("fixture").contains(sheet) };
toggle.scrollIntoView({block:"center"});
await pause();
const pickerTile = toggle.closest(".xy-picker-tile");
picker.tileMaterial = themedCardPaint(pickerTile);
picker.tileHover = await sampleCardMotion(pickerTile);
if (picker.tileHover.card.transform !== "none") await pause(1100);
picker.tileRestored = info(pickerTile).transform === picker.tileHover.restingCard.transform;
const beforeScroll = catalogue.scrollTop;
toggle.click(); await pause();
const details = doc.getElementById(toggle.getAttribute("aria-controls"));
picker.details = { rect:rect(details), catalogue:rect(catalogue), count:details.querySelectorAll('.xy-picker-subtab').length,
  subtab:info(details.querySelector('.xy-picker-subtab')), active:doc.activeElement?.getAttribute('aria-label') };
if (compactPicker) {
  const back = details.querySelector('[aria-label="返回技法列表"]');
  back.click(); await pause();
  picker.returned = { focus:doc.activeElement === toggle, scroll:catalogue.scrollTop === beforeScroll, visibility:!catalogue.hidden };
}
const searchAfterDetail = sheet.querySelector(".xy-menu-search input");
textInput(searchAfterDetail, "泛音盘"); await pause();
const pickerResult = sheet.querySelector("[data-picker-result]");
picker.resultMaterial = themedCardPaint(pickerResult);
picker.searchHover = await sampleCardMotion(pickerResult);
searchAfterDetail.focus();
searchAfterDetail.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowDown", bubbles:true}));
picker.searchResultFocused = doc.activeElement === pickerResult;
sheet?.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause();
picker.closed = !doc.querySelector('.xy-sheet[aria-label="切换技法"]');
picker.focusReturned = doc.activeElement === pickerTrigger;

drawLibrary("paper"); await pause();
const rules = [];
for (const sheet of [...doc.styleSheets]) for (const rule of [...sheet.cssRules]) {
  if (rule instanceof CSSMediaRule && rule.conditionText.includes("prefers-reduced-transparency")) {
    rules.push([rule, rule.media.mediaText]); rule.media.mediaText = "all";
  }
}
const reduced = librarySnapshot();
reduced.foil = foilInfo(libraryCards()[0]);
await drawHome();
shortcutOpener().click(); await pause();
reduced.dialog = info(shortcutDialog());
shortcutDialog().dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await pause();
reduced.home = info(doc.querySelector('.xy-home-quick'));
for (const [rule, value] of rules) rule.media.mediaText = value;

function MotionFixture() {
  const [page, setPage] = useState("home");
  const [open, setOpen] = useState(false);
  return <AppShell page={page} onNavigate={setPage} moreOpen={false} onMore={()=>{}} onCloseMore={()=>{}} showFooter={false}>
    <button id="motion-route" onClick={()=>setPage(old=>old==="home"?"techniques":"home")}>{page}</button>
    <button id="motion-dialog" onClick={()=>setOpen(true)}>打开动效测试</button>
    <ResponsiveDialog open={open} onClose={()=>setOpen(false)} label="动效测试">
      <Select defaultValue="time">
        <SelectTrigger id="motion-select">时间粒度</SelectTrigger>
        <SelectContent><SelectItem value="time">四分钟</SelectItem></SelectContent>
      </Select>
    </ResponsiveDialog>
  </AppShell>;
}

async function runMotion() {
  doc.getElementById('disable-motion').remove();
  flushSync(()=>root.render(<MotionFixture />));
  await pause(80);
  const main=doc.querySelector('main'), route=doc.getElementById('motion-route');
  route.focus();
  const initialAnimations=main.getAnimations().length;
  flushSync(()=>route.click());
  const routeAnimation=main.getAnimations().find(animation=>!(animation instanceof CSSTransition));
  const navigation={initialAnimations, duration:routeAnimation?.effect.getTiming().duration ?? 0,
    stable:main===doc.querySelector('main') && doc.activeElement===route, changed:route.textContent==="techniques"};
  const open=doc.getElementById('motion-dialog');
  open.focus();
  flushSync(()=>open.click());
  const popup=doc.querySelector('.xy-responsive-dialog-popup');
  const presentation=popup?.dataset.presentation;
  const popupTiming=getComputedStyle(popup).transitionDuration;
  await pause(300);
  const trigger=doc.getElementById('motion-select');
  flushSync(()=>trigger.click());
  await pause(80);
  const menu=doc.querySelector('[data-slot="select-content"]');
  const menuTiming=getComputedStyle(menu).transitionDuration;
  flushSync(()=>doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  const menuEnding=menu.hasAttribute('data-ending-style');
  await pause(250);
  const menuFocus=doc.activeElement===trigger;
  flushSync(()=>doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  const dialogEnding=popup.hasAttribute('data-ending-style');
  await pause(300);
  return {navigation,presentation,popupTiming,menuTiming,menuEnding,dialogEnding,menuFocus,
    dialogClosed:!doc.querySelector('.xy-responsive-dialog-popup'), returnFocus:doc.activeElement===open,
    opacity:getComputedStyle(main).opacity, transform:getComputedStyle(main).transform};
}

function sampleTransition(node, progress = 0) {
  const animation = node?.getAnimations().find(item => !(item instanceof CSSTransition));
  if (!animation) return null;
  const duration = animation.effect.getTiming().duration;
  animation.pause();
  animation.currentTime = duration * progress;
  return { duration, at: rect(node), frames: animation.effect.getKeyframes() };
}

function titleInkWidth(node) {
  if (!node) return null;
  const range = doc.createRange();
  range.selectNodeContents(node);
  return range.getBoundingClientRect().width;
}

async function runPickerContinuity() {
  flushSync(() => root.render(<PickerHarness />));
  flushSync(() => doc.getElementById('picker-trigger').click());
  await pause(280);
  const list = doc.querySelector('.xy-technique-picker-list');
  const toggle = list.querySelector('[data-picker-detail="auxchart"]');
  toggle.scrollIntoView({block:'center'});
  const sourceTitle = toggle.closest('.xy-picker-tile').querySelector('.xy-menu-item-title');
  const source = rect(sourceTitle);
  const sourceInk = titleInkWidth(sourceTitle);
  const scroll = list.scrollTop;
  flushSync(() => toggle.dispatchEvent(new MouseEvent('click', {bubbles:true, detail:1})));
  const title = doc.querySelector('[data-picker-motion-title]');
  const start = sampleTransition(title);
  const startInk = titleInkWidth(title);
  const targetInk = titleInkWidth(doc.querySelector('section [data-picker-shared-title]'));
  sampleTransition(title, 0.9999);
  const endInk = titleInkWidth(title);
  const entered = doc.activeElement?.closest('section')?.getAttribute('aria-label');
  const midpoint = sampleTransition(title, 0.45)?.at;
  const subs = doc.querySelector('section [data-picker-motion-fade].overflow-y-auto');
  sampleTransition(subs, 0.05);
  subs.scrollTop = 64;
  const departure = { opacity:getComputedStyle(subs).opacity, scroll:subs.scrollTop };
  const close = doc.querySelector('[aria-label="返回技法列表"], [aria-label="收起子技法面板"]');
  flushSync(() => close.dispatchEvent(new MouseEvent('click', {bubbles:true, detail:1})));
  const reverse = sampleTransition(doc.querySelector('[data-picker-motion-title]'));
  const leaving = doc.querySelector('.xy-picker-motion-leaving [data-picker-motion-fade].overflow-y-auto');
  const departureCopy = leaving && { opacity:getComputedStyle(leaving).opacity, scroll:leaving.scrollTop };
  const restored = doc.activeElement === toggle && list.scrollTop === scroll;
  const fade = sampleTransition(list) ?? sampleTransition(doc.querySelector('.xy-technique-picker-overlay [data-picker-motion-fade]'));
  for (const item of doc.querySelector('.xy-technique-picker-overlay').getAnimations({subtree:true})) item.finish();
  await pause(40);
  return { source, start, entered, midpoint, reverse, restored, fade, sourceInk, startInk, targetInk, endInk, departure, departureCopy,
    clean:!doc.querySelector('[data-picker-motion-title]')};
}

async function runPickerSwipe(name) {
  theme(name);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  flushSync(() => root.render(<PickerHarness key={name} />));
  flushSync(() => doc.getElementById('picker-trigger').click());
  await pause(50);
  const list = doc.querySelector('.xy-technique-picker-list');
  const toggle = list.querySelector('[data-picker-detail="auxchart"]');
  toggle.scrollIntoView({block:'center'});
  const scroll = list.scrollTop;
  flushSync(() => toggle.dispatchEvent(new MouseEvent('click', {bubbles:true, detail:1})));
  const overlay = doc.querySelector('.xy-technique-picker-overlay');
  for (const animation of overlay.getAnimations({subtree:true})) animation.finish();
  await pause(45);
  const detail = overlay.querySelector('section[aria-label="辅盘的子技法"]');
  const back = detail.querySelector('[aria-label="返回技法列表"]');
  const scroller = detail.querySelector('.overflow-y-auto');
  const box = rect(detail);
  const x = box.left + 20;
  const y = box.top + 125;
  const frame = () => overlay.querySelector('[data-picker-motion-frame]');
  const pointer = (action, dx = 0, dy = 0, offset = 0, pointerType = 'touch') => flushSync(() => scroller.dispatchEvent(new PointerEvent(action, {
    pointerType, pointerId: 14, isPrimary:true, clientX:x+dx+offset, clientY:y+dy,
    buttons: action === 'pointerup' || action === 'pointercancel' ? 0 : 1, bubbles:true, cancelable:true,
  })));
  const passesThrough = (dx, dy, offset, pointerType) => {
    pointer('pointerdown', 0, 0, offset, pointerType);
    pointer('pointermove', dx, dy, offset, pointerType);
    const untouched = !frame();
    pointer('pointerup', dx, dy, offset, pointerType);
    return untouched && detail.isConnected;
  };
  const vertical = passesThrough(2, 85);
  const interior = passesThrough(box.width * 0.5, 0, 85);
  const mouse = passesThrough(box.width * 0.5, 0, 0, 'mouse');
  pointer('pointerdown');
  pointer('pointermove', box.width * 0.30);
  const halfway = rect(frame());
  const browseInert = list.inert;
  await pause(120);
  pointer('pointerup', box.width * 0.30);
  if (!reduced) await pause(60);
  const rebounding = rect(frame());
  if (!reduced) await pause(540);
  const cancelled = detail.isConnected && !frame() && doc.activeElement === back;
  pointer('pointerdown');
  pointer('pointermove', box.width * 0.32);
  pointer('pointercancel');
  if (!reduced) await pause(540);
  const interrupted = detail.isConnected && !frame() && doc.activeElement === back;

  pointer('pointerdown');
  pointer('pointermove', box.width * 0.63);
  const closing = rect(frame());
  pointer('pointerup', box.width * 0.63);
  if (!reduced) await pause(540);
  const returned = !detail.isConnected && !frame() && doc.activeElement === toggle && list.scrollTop === scroll;
  return { name, box, halfway, rebounding, closing, browseInert, vertical, interior, mouse, cancelled, interrupted, returned };
}

function runPrimaryNavContinuity() {
  flushSync(() => root.render(<MotionFixture key="primary-nav" />));
  const marker = doc.querySelector('[data-primary-nav-indicator]');
  const rail = marker?.parentElement;
  const getButton = name => rail.querySelector(`button[aria-label="${name}"]`);
  const advance = (button, detail) => flushSync(() => button.dispatchEvent(new MouseEvent('click', {bubbles:true, detail})));
  const before = rect(marker);
  const destination = getButton('万象');
  const beforeButton = rect(destination);
  advance(destination, 1);
  const start = sampleTransition(marker);
  const midpoint = sampleTransition(marker, 0.35)?.at;
  advance(getButton('历典'), 1);
  const retarget = sampleTransition(marker);
  for (const item of marker.getAnimations()) item.finish();
  const settled = rect(marker);
  const anchor = rect(getButton('历典').querySelector('[data-primary-nav-anchor]'));
  const selected = rail.querySelector('[aria-current="page"]')?.getAttribute('aria-label');
  advance(getButton('问策'), 0);
  const keyboard = sampleTransition(marker);
  for (const item of marker.getAnimations()) item.finish();
  return {axis:marker.dataset.primaryNavIndicator, before, start, midpoint, retarget, settled, anchor, selected,
    stationary:beforeButton.left===rect(destination).left && beforeButton.top===rect(destination).top,
    keyboard, aiOpacity:getComputedStyle(marker).opacity };
}

async function runSearchContinuity() {
  drawLibrary('paper');
  const search = searchLibrary();
  search.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
  await pause(40);
  const findAux = () => [...doc.querySelectorAll('.mobile-technique-cards-stream .catalog-tile-slot')]
    .find(card => card.querySelector('.tile-name-label')?.textContent === '辅盘');
  const aux = findAux();
  const before = rect(aux);
  const direct = doc.querySelector('.mobile-technique-cards-stream [data-catalog-entry]:not([data-catalog-family])');
  const tileLayout = card => ['.mobile-vertical-technique-tile', '.catalog-tile-chevron'].map(selector => getComputedStyle(card.querySelector(selector)).display);
  const directLayout = tileLayout(direct);
  flushSync(() => textInput(search,'德国占星'));
  const hit = findAux();
  const start = sampleTransition(hit);
  const midpoint = sampleTransition(hit,0.4)?.at;
  const hitAction = hit?.querySelector('.xy-menu-subtab')?.textContent?.trim();
  const departure = doc.querySelector('[data-catalog-search-motion] > [inert]');
  const directCopy = doc.querySelector(`[data-catalog-search-motion] > [data-catalog-entry="${direct.dataset.catalogEntry}"]`);
  const exitLayout = directCopy && tileLayout(directCopy);
  const noninteractive = !!departure && departure.getAttribute('aria-hidden')==='true' && getComputedStyle(departure).pointerEvents==='none';
  flushSync(() => textInput(search,''));
  const after = findAux();
  const retarget = sampleTransition(after);
  const fade = sampleTransition(doc.querySelector('.mobile-technique-cards-stream'));
  const entering = after.getAnimations()[0];
  entering?.play();
  const pressTarget = after.querySelector('button');
  pressTarget.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, bubbles: true }));
  const held = entering?.playState === 'paused';
  pressTarget.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, bubbles: true }));
  const released = entering?.playState === 'running';
  const report = { before, start, midpoint, retarget, fade, hitAction, noninteractive, directLayout, exitLayout, held, released,
    same:aux===hit && aux===after, focused:doc.activeElement===search };
  for (const item of doc.querySelector('.mobile-realm-panel').getAnimations({subtree:true})) item.finish();
  await pause(40);
  return {...report, clean:!doc.querySelector('[data-catalog-search-motion] > *')};
}

const forced = matchMedia("(forced-colors: active)").matches;
const motion = forced ? null : await runMotion();
const pickerContinuity = forced ? null : await runPickerContinuity();
const navContinuity = forced ? null : runPrimaryNavContinuity();
const searchContinuity = forced ? null : await runSearchContinuity();
const pickerSwipes = !forced && innerWidth < 768 ? [await runPickerSwipe('paper'), await runPickerSwipe('ink')] : null;
doc.getElementById("result").textContent = JSON.stringify({libraryInk, libraryPaper, libraryInkHover, libraryPaperHover, filtered, libraryAlias, realmKeyboard, scrollHighlight, realmJump, modalInfo, modalEscape, modalSave,
  home, wanxiang, lidian, profile, picker, reduced, forced, motion, pickerContinuity, navContinuity, searchContinuity, pickerSwipes});
