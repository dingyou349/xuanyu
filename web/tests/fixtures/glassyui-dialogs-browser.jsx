import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import "/src/ai/ai-chat-layout.css";
import "/src/ai/aiResponsive.css";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { HelpSheet } from "/src/renderers/help/HelpSheet.tsx";
import { AiTechniqueSheetModal } from "/src/ai/AiTechniqueSheetModal.tsx";
import { AiCustomConfigModal } from "/src/ai/AiCustomConfigModal.tsx";
import { AiPosterModal } from "/src/ai/AiPosterModal.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById('fixture'));
const pause = (ms=350) => new Promise(resolve => setTimeout(resolve, ms));
const colorSample = doc.createElement('canvas').getContext('2d', { willReadFrequently: true });

function Fixture() {
  const [help,setHelp] = useState(false), [sheet,setSheet] = useState(false), [config,setConfig] = useState(false), [poster,setPoster] = useState(false);
  const [values,setValues] = useState({providerPreset:'custom',endpoint:'',apiKey:'',model:'',temperature:.7,maxTokens:4096});
  return <>
    <aside id="obstruction" style={{position:'fixed',inset:'0 auto 0 0',width:180,zIndex:'var(--xy-z-navigation)'}}>侧栏</aside>
    <main style={{marginLeft:180}}><button id="help-trigger" onClick={()=>setHelp(true)}>手册</button><button id="sheet-trigger" onClick={()=>setSheet(true)}>技法</button><button id="poster-trigger" onClick={()=>setPoster(true)}>海报</button></main>
    <HelpSheet open={help} kind="bazi" onClose={()=>setHelp(false)} />
    <AiTechniqueSheetModal isOpen={sheet} onClose={()=>setSheet(false)}><button id="config-trigger" onClick={()=>setConfig(true)}>配置</button><div style={{height:1000}}>滚动内容</div></AiTechniqueSheetModal>
    {config && <AiCustomConfigModal customConfig={values} setCustomConfig={setValues} onClose={()=>setConfig(false)} onSave={()=>{}} />}
    <AiPosterModal isOpen={poster} onClose={()=>setPoster(false)} messageContent="这是一段用于展示的测试文字" />
  </>;
}

function state(element, contentSurface = element) {
  const css = getComputedStyle(contentSurface);
  const { left, right, top, bottom } = element.getBoundingClientRect();
  colorSample.clearRect(0, 0, 1, 1);
  colorSample.fillStyle = css.backgroundColor;
  colorSample.fillRect(0, 0, 1, 1);

  return {
    role: element.getAttribute('role'),
    name: element.getAttribute('aria-label') || doc.getElementById(element.getAttribute('aria-labelledby'))?.textContent,
    background: css.backgroundColor,
    opaque: colorSample.getImageData(0, 0, 1, 1).data[3] === 255,
    textColor: css.color,
    shadow: css.boxShadow,
    backdrop: getComputedStyle(element).backdropFilter,
    pseudoBackdrop: getComputedStyle(element, '::before').backdropFilter,
    engine: element.getAttribute('data-glassy-engine'),
    focus: element.contains(doc.activeElement),
    left, right, top, bottom,
    locked: doc.body.style.overflow === 'hidden',
    sideCovered: !doc.getElementById('obstruction').contains(doc.elementFromPoint(10, 10)),
  };
}
async function click(id) { const el=doc.getElementById(id); el.focus(); el.click(); await pause(700); }
async function esc() { doc.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); await pause(400); }
async function run(theme) {
  flushSync(()=>root.render(<Fixture key={theme}/>));
  applyThemeCssVariables(theme); if(theme==='paper') applyPaperTone('paper','xuan'); await pause(400);
  const sideVisible = doc.elementFromPoint(10, 10)?.id === 'obstruction';
  await click('help-trigger'); const help=state(doc.querySelector('.help-sheet')); await esc();
  help.closed=!doc.querySelector('.help-sheet:not([data-closed])'); help.returnFocus=doc.activeElement?.id==='help-trigger';
  await click('sheet-trigger'); const sheet=state(doc.querySelector('.ai-mobile-sheet-card'));
  sheet.scroll=getComputedStyle(doc.querySelector('.ai-sheet-scroll-body')).overflowY;
  await click('config-trigger'); const config=state(doc.querySelector('.ai-config-modal'));
  config.scroll=getComputedStyle(doc.querySelector('.ai-config-modal .glass-form-scroll')).overflowY;
  const endpoint=doc.querySelector('.ai-config-modal input[type=url]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(endpoint,'https://example.invalid/v1');
  endpoint.dispatchEvent(new Event('input',{bubbles:true})); await pause(); await esc();
  config.closed=!doc.querySelector('.ai-config-modal:not([data-closed])');
  config.returnFocus=doc.activeElement?.id==='config-trigger'; config.outerLocked=doc.body.style.overflow==='hidden';
  await click('config-trigger'); config.draft=doc.querySelector('.ai-config-modal input[type=url]')?.value==='https://example.invalid/v1';
  await esc(); await esc(); sheet.closed=!doc.querySelector('.ai-mobile-sheet-card:not([data-closed])');
  sheet.returnFocus=doc.activeElement?.id==='sheet-trigger'; sheet.unlocked=doc.body.style.overflow!=='hidden';
  await click('poster-trigger');
  const posterPopup = doc.querySelector('.ai-poster-container');
  const posterArt = doc.getElementById('horosa-ai-poster-card');
  const poster = state(posterPopup, posterArt);
  poster.art = posterPopup.contains(posterArt);
  poster.scroll = getComputedStyle(posterPopup).overflowY;
  await esc(); poster.closed=!doc.querySelector('.ai-poster-container:not([data-closed])'); poster.returnFocus=doc.activeElement?.id==='poster-trigger';
  return {help,sheet,config,poster,sideVisible};
}
const ink=await run('ink'), paper=await run('paper');
flushSync(()=>root.unmount()); await pause(100);
doc.getElementById('result').textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia('(forced-colors: active)').matches,remaining:doc.querySelectorAll('svg.lg-refraction-filter').length});
