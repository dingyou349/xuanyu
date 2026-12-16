import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "/src/styles/entry.ts";
import "/src/ai/aiWorkspace.css";
import "/src/ai/ai-chat-layout.css";
import "/src/ai/aiSeasonal.css";
import "/src/ai/aiResponsive.css";
import { applyThemeCssVariables } from "/src/theme/themeConfig.ts";
import { applyPaperTone } from "/src/shell/appearance.ts";
import { AiSendContextPreview } from "/src/ai/AiSendContextPreview.tsx";
import { AiCustomConfigModal } from "/src/ai/AiCustomConfigModal.tsx";

const doc = globalThis.document;
const root = createRoot(doc.getElementById("fixture"));
const pause = (ms = 500) => new Promise(resolve => setTimeout(resolve, ms));
const context = {material:{disabledBySetting:false,injectedCount:0,enabledCount:0,injectedChars:0,budgetChars:2000,truncated:false,rawChars:0,skippedByLimit:0,emptyCount:0,items:[]},template:null,history:{count:0,chars:0,limit:8},techniqueChars:20,systemChars:60,totalChars:80,systemPrompt:"synthetic prompt"};
function Fixture({showConfig = false}) {
  const [values,setValues]=useState({providerPreset:"custom",endpoint:"https://provider.invalid/v1",apiKey:"",model:"fixture-model",temperature:.7,maxTokens:4096});
  return <><main id="scene" style={{background:"var(--xy-bg)",padding:16}}><AiSendContextPreview context={context} error={null}/></main>
    {showConfig && <AiCustomConfigModal customConfig={values} setCustomConfig={setValues} onClose={()=>{}} onSave={()=>{}}/>}</>;
}
function composite(colors) {
  const canvas=doc.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d");
  for (const color of colors) {ctx.fillStyle=color;ctx.fillRect(0,0,1,1);}
  return [...ctx.getImageData(0,0,1,1).data].slice(0,3);
}
function contrast(text,backgrounds) {
  const bg=composite(backgrounds),fg=composite([...backgrounds,text]);
  const luminance=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const a=luminance(bg),b=luminance(fg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
function checkCompactPreview() {
  flushSync(() => root.render(
    <main className="xy-main">
      <section className="xy-ai-page" style={{ height: "100dvh" }}>
        <div className="xy-ai-layout">
          <section className="xy-ai-stage">
            <div className="ai-chat-stream-container" />
            <div className="xy-ai-composer">
              <AiSendContextPreview compact context={context} error={null} />
            </div>
          </section>
        </div>
      </section>
    </main>,
  ));
  flushSync(() => doc.querySelector(".ai-send-context-toggle").click());
  const details = doc.querySelector(".ai-send-context-detail");
  const summary = details.querySelector("summary");
  const summaryRect = summary.getBoundingClientRect();
  const hit = doc.elementFromPoint(summaryRect.x + summaryRect.width / 2, summaryRect.y + summaryRect.height / 2);
  const { top, right, bottom, left } = details.getBoundingClientRect();
  return { top, right, bottom, left, summaryReachable: summary.contains(hit) };
}
async function run(theme) {
  flushSync(()=>root.render(<Fixture/>));applyThemeCssVariables(theme);if(theme==="paper") applyPaperTone("paper","xuan");await pause(750);
  const scene=doc.getElementById("scene"),panel=doc.querySelector(".ai-send-context-preview"),summary=doc.querySelector(".ai-send-context-summary"),badge=doc.querySelector(".ai-workspace-badge.local"),toggle=doc.querySelector(".ai-send-context-toggle");
  const style=getComputedStyle(panel),sample=doc.createElement("canvas").getContext("2d");
  sample.clearRect(0,0,1,1);sample.fillStyle=style.backgroundColor;sample.fillRect(0,0,1,1);
  const bg=[getComputedStyle(scene).backgroundColor,getComputedStyle(panel).backgroundColor,getComputedStyle(panel,"::before").backgroundColor];
  const rect=panel.getBoundingClientRect(),before={engine:panel.dataset.glassyEngine||null,host:style.backgroundColor,
    opaque:sample.getImageData(0,0,1,1).data[3]===255,backdrop:style.backdropFilter,pseudoBackdrop:getComputedStyle(panel,"::before").backdropFilter,
    shadow:style.boxShadow,summaryContrast:contrast(getComputedStyle(summary).color,bg),badgeContrast:contrast(getComputedStyle(badge).color,[...bg,getComputedStyle(badge).backgroundColor]),width:rect.width,right:rect.right};
  toggle.click();await pause(100);before.expanded=toggle.getAttribute("aria-expanded")==="true"&&!!doc.querySelector(".ai-send-context-detail");toggle.click();await pause(100);before.collapsed=toggle.getAttribute("aria-expanded")==="false"&&!doc.querySelector(".ai-send-context-detail");
  before.status=[];
  flushSync(()=>root.render(<Fixture showConfig/>));
  await pause(400);
  const modal = doc.querySelector('.ai-config-modal');
  const modelSection = modal.querySelector('[aria-label="上游模型"]');
  const probe = Array.from(modelSection.querySelectorAll('button')).find(button => button.textContent === '测试流式');
  const statusContrast = () => {
    const notice = modelSection.querySelector('[role="status"]');
    return contrast(getComputedStyle(notice).color, [getComputedStyle(scene).backgroundColor,
      getComputedStyle(modal).backgroundColor, getComputedStyle(modal,'::before').backgroundColor,
      getComputedStyle(modelSection).backgroundColor, getComputedStyle(notice).backgroundColor]);
  };
  const originalFetch = globalThis.fetch;
  try {
    let respond;
    globalThis.fetch = () => new Promise(resolve => { respond = resolve; });
    flushSync(() => probe.click());
    before.status.push(statusContrast());
    respond(new Response('data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }));
    await pause(100);
    before.status.push(statusContrast());
    globalThis.fetch = async () => new Response(null, {status: 401});
    probe.click();
    await pause(100);
    before.status.push(statusContrast());
  } finally { globalThis.fetch = originalFetch; }
  before.compact = checkCompactPreview();
  return before;
}
const ink=await run("ink"),paper=await run("paper");flushSync(()=>root.unmount());await pause(150);
doc.getElementById("result").textContent=JSON.stringify({ink,paper,width:innerWidth,height:innerHeight,forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});
