import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { AuthModal } from "/src/components/AuthModal.tsx";
import { SavePanel } from "/src/archive/SavePanel.tsx";
import { ProfileModal } from "/src/profile/ProfileModal.tsx";
import { QuickProfileDrawer } from "/src/profile/QuickProfileDrawer.tsx";
import { RelativePairSelector } from "/src/renderers/relative/RelativePairSelector.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 350) => new Promise(resolve => setTimeout(resolve, ms));
let selectedProfileId = null, relativeRecalculations = 0;
function Fixture() {
  const [auth, setAuth] = useState(null), [save, setSave] = useState(false), [profile, setProfile] = useState(false), [quick, setQuick] = useState(false);
  return <>
    <button id="auth-trigger" onClick={() => setAuth("login")}>登录</button>
    <button id="save-trigger" onClick={() => setSave(true)}>保存</button>
    <button id="profile-trigger" onClick={() => setProfile(true)}>档案</button>
    <button id="quick-trigger" onClick={() => setQuick(true)}>快速切换</button>
    <AuthModal auth={auth} onClose={() => setAuth(null)} onToggleMode={setAuth} onAuthenticated={() => setAuth(null)} />
    {save && <SavePanel chart={{name:"演示",notes:"",recordType:"chart"}} generation={0} operations={[]} provenance={{origin:"anonymous"}} onLogin={() => setAuth("login")} onClose={() => setSave(false)} />}
    <ProfileModal isOpen={profile} onClose={() => setProfile(false)} />
    <QuickProfileDrawer isOpen={quick} onClose={() => setQuick(false)} onSelectProfile={p => {selectedProfileId=p.id; setQuick(false);}} onCreateNew={() => setProfile(true)} />
    <RelativePairSelector chart={{name:"甲",params:{date:"1990-01-01",time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,gender:"male",secondName:"乙",secondDate:"1992-07-01",secondTime:"12:00:00",secondZone:"+08:00",secondLatitude:31,secondLongitude:121,secondGender:"female"}}} onRecalculate={() => relativeRecalculations++} />
  </>;
}
const state = element => {
  if (!element) return null;
  const pseudo = getComputedStyle(element,"::before"), style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const scroll = element.querySelector('.glass-form-scroll');
  const canvas = doc.createElement('canvas').getContext('2d');
  canvas.fillStyle = style.backgroundColor; canvas.fillRect(0, 0, 1, 1);
  return {engine:element.dataset.glassyEngine || null,opaque:canvas.getImageData(0, 0, 1, 1).data[3] === 255,
    shadow:style.boxShadow,backdrop:pseudo.backdropFilter,ownBackdrop:style.backdropFilter,
    textColor:style.color, textToken:tokenColor('--xy-text'), hostBackground:style.backgroundColor,
    focusInside:element.contains(doc.activeElement),
    scrollOverflow:scroll && getComputedStyle(scroll).overflowY,
    horizontalOverflow:!!scroll && scroll.scrollWidth > scroll.clientWidth + 1,
    left:rect.left,right:rect.right};
};
const tokenColor = name => {const p=doc.createElement('span');p.style.color=`var(${name})`;doc.body.append(p);const c=getComputedStyle(p).color;p.remove();return c;};
const click = async id => {doc.getElementById(id).click(); await pause(800);};
const esc = async () => {doc.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await pause();};
const quickPopup = () => doc.querySelector('.xy-responsive-dialog-popup[role="dialog"][data-open]');
const relativePopup = () => [...doc.querySelectorAll('.xy-dialog:not([data-closed])')]
  .find(popup => popup.querySelector('[data-slot="dialog-title"]')?.textContent === '星盘查找');
const runTheme = async theme => {
  flushSync(() => root.render(<Fixture key={theme} />));
  applyThemeCssVariables(theme); if (theme === "paper") applyPaperTone("paper","xuan");
  await pause(500);
  doc.getElementById('auth-trigger').focus(); await click('auth-trigger');
  const authElement = doc.querySelector('.auth-modal:not(.save-modal)');
  const auth = state(authElement);
  const primary = authElement?.querySelector('button[type="submit"]');
  auth.primaryColor = primary && getComputedStyle(primary).color;
  auth.primaryBackground = primary && getComputedStyle(primary).backgroundColor;
  auth.primaryToken = tokenColor('--xy-bg');
  auth.primaryBackgroundToken = tokenColor('--xy-accent');
  [...(authElement?.querySelectorAll('button')||[])].find(e=>e.textContent.includes('立即注册'))?.click(); await pause();
  auth.register = !!authElement?.querySelector('input[name="displayName"]');
  await esc();
  auth.closed = !doc.querySelector('.auth-modal:not(.save-modal):not([data-closed])');
  auth.focusRestored = doc.activeElement?.id === 'auth-trigger';
  if (!auth.closed) {authElement?.querySelector('[aria-label="关闭登录"]')?.click(); await pause();}
  doc.getElementById('save-trigger').focus(); await click('save-trigger');
  const saveElement = doc.querySelector('.save-modal');
  const save = state(saveElement);
  save.hasControls = !!saveElement?.querySelector('input') && !!saveElement?.querySelector('textarea') && !!saveElement?.querySelector('select');
  const cloudButton = [...saveElement.querySelectorAll('button')].find(e => e.textContent === '保存到云端');
  cloudButton.focus(); cloudButton.click(); await pause(800);
  const nestedAuth = doc.querySelector('.auth-modal:not(.save-modal)');
  save.nestedOpened = !!nestedAuth && nestedAuth.contains(doc.activeElement);
  save.nestedNotice = [...doc.querySelectorAll('.xy-toast[role="status"]')].some(toast => toast.textContent.includes('登录后请再次点击保存到云端'));
  await esc();
  save.nestedClosed = !doc.querySelector('.auth-modal:not(.save-modal):not([data-closed])');
  save.remainsOpen = !!doc.querySelector('.save-modal:not([data-closed])');
  save.nestedFocusRestored = doc.activeElement === cloudButton;
  save.bodyStillLocked = doc.body.style.overflow === 'hidden';
  await esc();
  save.closed = !doc.querySelector('.save-modal:not([data-closed])');
  save.focusRestored = doc.activeElement?.id === 'save-trigger';
  if (!save.closed) {saveElement?.querySelector('[aria-label="关闭保存"]')?.click(); await pause();}

  doc.getElementById('profile-trigger').focus(); await click('profile-trigger');
  const profileElement = doc.querySelector('.profile-modal-container');
  const profile = state(profileElement);
  const create = profileElement.querySelector('.profile-create-btn');
  create.focus(); create.click(); await pause();
  const name = profileElement.querySelector('input[name="name"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(name, '测试草稿');
  name.dispatchEvent(new Event('input', {bubbles:true}));
  const dateTrigger = profileElement.querySelector('[aria-label="修改出生日期"]');
  profile.dateNative = dateTrigger.tagName === 'BUTTON' && dateTrigger.type === 'button' && dateTrigger.getAttribute('aria-haspopup') === 'dialog';
  dateTrigger.focus(); profile.dateFocusable = doc.activeElement === dateTrigger; dateTrigger.click(); await pause(800);
  profile.dateOpened = !!doc.querySelector('.wheel-picker-glass-overlay .wheel-picker-modal-sheet');
  await esc();
  profile.dateClosed = !doc.querySelector('.wheel-picker-glass-overlay .wheel-picker-modal-sheet:not([data-closed])');
  profile.stillOpen = !!doc.querySelector('.profile-modal-container');
  profile.draftPreserved = profileElement.querySelector('input[name="name"]')?.value === '测试草稿';
  profile.nestedFocusRestored = doc.activeElement === dateTrigger;
  const cityTrigger = profileElement.querySelector('[aria-label="修改出生地点"]');
  profile.cityNative = cityTrigger.tagName === 'BUTTON' && cityTrigger.type === 'button' && cityTrigger.getAttribute('aria-haspopup') === 'dialog';
  cityTrigger.focus(); profile.cityFocusable = doc.activeElement === cityTrigger; cityTrigger.click(); await pause(800);
  profile.cityOpened = !!doc.querySelector('.city-picker-sheet');
  await esc();
  profile.cityClosed = !doc.querySelector('.city-picker-sheet:not([data-closed])');
  profile.cityFocusRestored = doc.activeElement === cityTrigger;
  profile.bodyStillLocked = doc.body.style.overflow === 'hidden';
  await esc();
  profile.closed = !doc.querySelector('.profile-modal-container:not([data-closed])');
  profile.focusRestored = doc.activeElement?.id === 'profile-trigger';
  if (!profile.closed) {profileElement.querySelector('[aria-label="关闭档案管理"]')?.click(); await pause();}

  selectedProfileId = null;
  doc.getElementById('quick-trigger').focus(); await click('quick-trigger');
  const quickElement = quickPopup();
  const quick = state(quickElement);
  const overflow = () => [getComputedStyle(doc.documentElement).overflowY, getComputedStyle(doc.body).overflowY];
  quick.bodyLocked = overflow().some(value => value === 'hidden' || value === 'clip');
  quick.presentation = quickElement.dataset.presentation;
  quick.closeHeight = quickElement.querySelector('[aria-label="关闭档案选择"]').getBoundingClientRect().height;
  quick.categoryState = quickElement.querySelector('[role="radio"][aria-checked="true"]')?.textContent === '全部';
  quick.activeCategoryBackground = getComputedStyle(quickElement.querySelector('[role="radio"][aria-checked="true"]')).backgroundColor;
  quick.inactiveCategoryBackground = getComputedStyle(quickElement.querySelector('[role="radio"][aria-checked="false"]')).backgroundColor;
  const search = quickElement.querySelector('input[type="search"][aria-label="搜索档案"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, '我的命盘');
  search.dispatchEvent(new Event('input', {bubbles:true})); await pause();
  const choice = quickElement.querySelector('.quick-profile-card');
  quick.filtered = !!choice && quickElement.querySelectorAll('.quick-profile-card').length === 1;
  quick.nativeChoice = choice?.tagName === 'BUTTON' && choice.tabIndex === 0;
  choice?.focus(); choice?.click(); await pause();
  quick.selected = !!selectedProfileId;
  quick.closedAfterSelect = !quickPopup();
  quick.focusAfterSelect = doc.activeElement?.id === 'quick-trigger';
  quick.bodyUnlocked = !overflow().some(value => value === 'hidden' || value === 'clip');
  if (!quick.closedAfterSelect) {quickElement.querySelector('[aria-label="关闭档案选择"]')?.click(); await pause();}
  await click('quick-trigger');
  [...quickPopup().querySelectorAll('footer button')].find(button => button.textContent.trim() === '新建档案')?.click(); await pause(800);
  const newProfile = doc.querySelector('.profile-modal-container');
  quick.createOpened = !!newProfile && newProfile.contains(doc.activeElement);
  await esc();
  quick.createClosed = !doc.querySelector('.profile-modal-container:not([data-closed])');
  if (!quick.createClosed) {newProfile?.querySelector('[aria-label="关闭档案管理"]')?.click(); await pause();}
  doc.getElementById('quick-trigger').focus(); await click('quick-trigger'); await esc();
  quick.escapeClosed = !quickPopup();
  quick.focusRestored = doc.activeElement?.id === 'quick-trigger';
  if (!quick.escapeClosed) {doc.querySelector('[aria-label="关闭档案选择"]')?.click(); await pause();}

  relativeRecalculations = 0;
  const relativeA = doc.querySelector('[aria-label="选择星盘A"]');
  relativeA.focus(); relativeA.click(); await pause(800);
  const relativeElement = relativePopup();
  const relative = state(relativeElement);
  relative.bodyLocked = doc.body.style.overflow === 'hidden';
  const choiceRadio = relativeElement.querySelector('[role="radio"]');
  relative.radioWidth = choiceRadio?.getBoundingClientRect().width;
  relative.radioHeight = choiceRadio?.getBoundingClientRect().height;
  choiceRadio?.click(); await pause();
  relativeElement.querySelector('footer button:last-child')?.click(); await pause(800);
  relative.draftUpdated = relativeA.textContent.includes('测试案主');
  relative.noRecalculate = relativeRecalculations === 0;
  relative.focusAfterConfirm = doc.activeElement === relativeA;
  relative.bodyUnlocked = doc.body.style.overflow !== 'hidden';
  const relativeB = doc.querySelector('[aria-label="选择星盘B"]');
  relativeB.focus(); relativeB.click(); await pause(800); await esc();
  relative.escapeClosed = !relativePopup();
  relative.focusRestored = doc.activeElement === relativeB;
  if (!relative.escapeClosed) {relativePopup()?.querySelector('[aria-label="关闭"]')?.click(); await pause();}
  return {auth,save,profile,quick,relative};
};
const ink = await runTheme('ink');
const paper = await runTheme('paper');
flushSync(() => root.unmount()); await pause(100);
doc.getElementById('result').textContent = JSON.stringify({ink,paper,forced:matchMedia('(forced-colors: active)').matches,width:innerWidth});
