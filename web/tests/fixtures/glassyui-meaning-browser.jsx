import React, {useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import "/src/styles/entry.ts";
import {applyThemeCssVariables} from "/src/theme/themeConfig.ts";
import {applyPaperTone} from "/src/shell/appearance.ts";
import {useAstroMeaningTooltip} from "/src/renderers/astro/AstroMeaningTooltip.tsx";
import {writeAstroMeaning} from "/src/renderers/astroSettings/astroMeaningStore.ts";
import {ZiWeiStarPopover} from "/src/renderers/ziwei/ZiWeiStarPopover.tsx";
import {ZiWeiGridMatrix} from "/src/renderers/ziwei/ZiWeiGridMatrix.tsx";
import {DI_ZI, getPalaceCenterPct} from "/src/renderers/ziwei/ziweiConstants.ts";
import {AstroWheelPopover} from "/src/renderers/astro/AstroWheelPopover.tsx";
import {PdLensPopover} from "/src/direction/components/PdModals.tsx";

const doc=globalThis.document, root=createRoot(doc.getElementById("fixture"));
const pause=(ms=400)=>new Promise(resolve=>setTimeout(resolve,ms));
const tip={title:"太阳释义",tips:Array.from({length:35},(_,i)=>`第 ${i+1} 段释义：这是用于检查长内容滚动的示例。`)};
function Fixture() {
  const meaning=useAstroMeaningTooltip(), [ziwei,setZiwei]=useState(false), [point,setPoint]=useState({x:innerWidth-30,y:innerHeight-30});
  const [readout,setReadout]=useState(false), wheel=useRef(null);
  const trigger=meaning.trigger(tip,"太阳");
  return <div style={{minHeight:"100vh",background:"repeating-linear-gradient(130deg,#9bb3c0 0 60px,#ebe1cc 60px 120px)"}}>
    <button id="astro-trigger" {...trigger} style={{...trigger.style,position:"fixed",left:20,bottom:16}}>太阳</button>
    <button id="ziwei-trigger" onClick={()=>setZiwei(v=>!v)}>紫微释义</button>
    <button id="move-star" onClick={()=>setPoint({x:10,y:10})}>移动星曜</button>
    <button id="readout-trigger" onClick={()=>setReadout(v=>!v)}>星体坐标</button>
    <div ref={wheel} style={{position:"relative",width:270,height:230}}>
      {readout&&<AstroWheelPopover activeHover="Sun" hoverPos={{x:5,y:20}} containerRef={wheel}
        sortedPlanets={[{id:"Sun",zh:"太阳",sign:"Aries",signZh:"白羊",signColor:"#b14834",deg:12,min:30,lon:12.5,house:1,motionState:"direct"}]} aspectsList={[]}/>}
    </div>
    {readout&&<PdLensPopover activeLens={{x:innerWidth-8,y:innerHeight-8,row:{promittorId:"Sun",significatorId:"Moon"}}}
      result={{points:{Sun:{lon:12,lat:1,ra:10,decl:5},Moon:{lon:32,lat:2,ra:30,decl:8}}}}/>}
    {meaning.tooltip}
    {ziwei&&<ZiWeiStarPopover starName="太阳" starlight="庙" houseName="官禄宫" houseGanzi="丙午" houseBranch="午"
      sihuaBadges={[{type:"禄"},{type:"权"},{type:"科"},{type:"忌",isSelf:true}]}
      pos={point}/>}
  </div>;
}
function token(name){const el=doc.createElement("span");el.style.color=`var(${name})`;doc.body.append(el);const c=getComputedStyle(el).color;el.remove();return c;}
const colorSample=doc.createElement("canvas").getContext("2d",{willReadFrequently:true});
function sampleColor(layers) {
  colorSample.clearRect(0, 0, 1, 1);
  for (const [color, opacity = 1] of layers) {
    colorSample.globalAlpha = opacity;
    colorSample.fillStyle = color;
    colorSample.fillRect(0, 0, 1, 1);
  }
  colorSample.globalAlpha = 1;
  const [red, green, blue, alpha] = colorSample.getImageData(0, 0, 1, 1).data;
  return { rgb: `rgb(${red}, ${green}, ${blue})`, alpha: alpha / 255 };
}
function state(el){const s=getComputedStyle(el),p=getComputedStyle(el,"::before"),r=el.getBoundingClientRect();
  return {engine:el.dataset.glassyEngine||null,host:s.backgroundColor,opaque:sampleColor([[s.backgroundColor]]).alpha===1,ownBackdrop:s.backdropFilter,
    lens:p.backdropFilter,material:p.backgroundColor,text:s.color,textToken:token("--xy-text"),
    left:r.left,right:r.right,top:r.top,bottom:r.bottom};}
function ratio(fore,back) {
  const get=s=>{const v=s.match(/[\d.]+/g).slice(0,3).map(Number).map(c=>{if(!s.startsWith("color("))c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
  const a=get(fore),b=get(back);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

function ziweiPresentation(theme, tone) {
  applyThemeCssVariables(theme);
  if (theme === "paper") applyPaperTone(theme, tone);
  const main = {"紫微":"科", "天相":"忌", "廉贞":"禄", "破军":"权"};
  const houses = DI_ZI.map((branch, index) => ({
    name: index === 0 ? "命宫" : "交友宫",
    ganzi: `${index === 0 ? "甲" : "乙"}${branch}`,
    isLife: index === 0,
    direction: [5, 14],
    smallDirection: [3, 15, 27],
    starsMain: (index === 6 ? ["廉贞", "破军"] : ["紫微", "天相"]).map(name => ({ name, starlight: "旺" })),
    starsAssist: [{ name: "文昌" }],
    starsEvil: [{ name: "天刑" }],
    starsSmall: [{ name: "小耗" }],
  }));
  const positions = { dui: 6, san1: 4, san2: 8 };
  flushSync(() => root.render(<ZiWeiGridMatrix chartData={{houses}}
    houseByZi={new Map(houses.map((house, index) => [index, house]))} selectedZi={0} onSelectZi={() => {}}
    selectedLimitIdx={null} sangheDuiGong={positions} centerPos={getPalaceCenterPct(0)} duiPos={getPalaceCenterPct(6)}
    san1Pos={getPalaceCenterPct(4)} san2Pos={getPalaceCenterPct(8)} birthYearGan="甲"
    getStarHuaBadges={name => main[name] ? [{type:main[name]}] : []} />));
  const selected = doc.querySelector(".ziwei-house-cell.selected-palace");
  const plain = doc.querySelector(".ziwei-house-cell:not(.selected-palace,.duigong-palace,.sanhe-palace)");
  const line = doc.querySelector('[data-ziwei-opposite-hua][data-hua="禄"]');
  const badge = [...doc.querySelectorAll(".sihua-badge")].find(node=>node.textContent==="禄");
  const stars = [selected, plain].flatMap(palace => [...palace.querySelectorAll(".star-name")].map(node =>
    ratio(getComputedStyle(node).color, getComputedStyle(palace).backgroundColor)));
  const four = [...new Map([...doc.querySelectorAll(".sihua-badge")].map(node => [node.textContent, node])).values()].map(node => {
    const color = getComputedStyle(node);
    return ratio(color.color, color.backgroundColor);
  });
  const starArea = selected.querySelector(".cell-stars-area");
  const footer = selected.querySelector(".cell-bottom-bar");
  const markers = selected.querySelector(".cell-top-badges");
  const panel = doc.querySelector(".center-card-content");
  const panelStyle = getComputedStyle(panel);
  const surface = getComputedStyle(panel.parentElement).backgroundColor;
  const fills = [[surface], [panelStyle.backgroundColor]];
  const panelColor = sampleColor(fills).rgb;
  const flights = [...line.ownerSVGElement.querySelectorAll("[data-ziwei-opposite-hua]")];
  const lineOpacity = Number(getComputedStyle(line.ownerSVGElement).opacity);
  const minFlightContrast = Math.min(...flights.map(flight => ratio(panelColor, sampleColor([
    fills[0], [getComputedStyle(flight).stroke, lineOpacity], fills[1],
  ]).rgb)));
  return { minStarContrast: Math.min(...stars), badgeContrasts: four,
    lineMatchesBadge: getComputedStyle(line).stroke === getComputedStyle(badge).backgroundColor,
    layout: {
      chartHeight: doc.querySelector(".ziwei-square-matrix").offsetHeight,
      footerDisplay: getComputedStyle(footer).display,
      footerHeight: footer.offsetHeight,
      starAreaHeight: starArea.offsetHeight,
      starSize: getComputedStyle(starArea.querySelector(".main-star .star-name")).fontSize,
      foilOpacity: getComputedStyle(selected.querySelector(".xy-holographic-foil")).opacity,
      foilVisibility: getComputedStyle(selected.querySelector(".xy-holographic-foil")).visibility,
      markersAboveStars: markers.getBoundingClientRect().bottom <= starArea.getBoundingClientRect().top,
    },
    center: {
      alpha: sampleColor([fills[1]]).alpha,
      backdrop: panelStyle.backdropFilter,
      raised: Number(panelStyle.zIndex) > Number(getComputedStyle(line.ownerSVGElement.parentElement).zIndex),
      innerFill: sampleColor([[getComputedStyle(panel.querySelector(".center-bazi-capsule")).backgroundColor]]).alpha,
      minFlightContrast,
      textContrast: ratio(getComputedStyle(panel.querySelector(".bazi-cell strong")).color, panelColor),
    },
  };
}
async function run(theme,visual) {
  applyThemeCssVariables(theme);if(theme==="paper")applyPaperTone("paper","xuan");writeAstroMeaning(true);
  flushSync(()=>root.render(<Fixture key={theme}/>));await pause(350);
  const trigger=doc.getElementById("astro-trigger");
  if(visual!=="ziwei"){
    trigger.focus();trigger.click();await pause(900);
    const popup=doc.querySelector(".astro-meaning-tooltip");if(!popup)throw Error("Astro tooltip did not open");
    if(visual==="astro")return {ready:true};
    const body=popup.querySelector(".astro-meaning-tooltip-scroll");
    const astro={...state(popup),scroll:body?getComputedStyle(body).overflowY:null,scrollable:!!body&&body.scrollHeight>body.clientHeight,
      content:popup.textContent.includes("第 35 段释义"),closeSize:popup.querySelector(".astro-meaning-tooltip-close").getBoundingClientRect().height,
      closeShadow:getComputedStyle(popup.querySelector(".astro-meaning-tooltip-close")).boxShadow};
    if(body){body.scrollTop=body.scrollHeight;astro.scrollMoved=body.scrollTop>0;}
    trigger.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));await pause();
    astro.closed=!doc.querySelector(".astro-meaning-tooltip");
    doc.getElementById("ziwei-trigger").click();await pause(900);
    const star=doc.querySelector(".ziwei-star-hover-popover");if(!star)throw Error("Ziwei tooltip did not open");
    const bg=token("--xy-surface-raised");
    const ziwei={...state(star),category:getComputedStyle(star.querySelector(".star-cat-pill")).color,
      categoryContrast:ratio(getComputedStyle(star.querySelector(".star-cat-pill")).color,bg),
      badgeContrasts:[...star.querySelectorAll(".sihua-pill-chip")].map(el=>ratio(getComputedStyle(el).color,bg)),
      desc:getComputedStyle(star.querySelector(".section-content")).color,secondaryToken:token("--xy-text-secondary"),
      content:star.textContent.includes("星曜本性")&&star.textContent.includes("生年化禄")};
    const starScroll=star.querySelector(".ziwei-star-popover-scroll");
    ziwei.scroll=starScroll?getComputedStyle(starScroll).overflowY:null;
    ziwei.scrollable=!!starScroll&&starScroll.scrollHeight>starScroll.clientHeight;
    if(starScroll){starScroll.scrollTop=starScroll.scrollHeight;ziwei.scrollMoved=starScroll.scrollTop>0;}
    doc.getElementById("move-star").click();await pause();
    const moved=star.getBoundingClientRect();ziwei.movedLeft=moved.left;ziwei.movedTop=moved.top;
    doc.getElementById("ziwei-trigger").click();await pause();ziwei.closed=!doc.querySelector(".ziwei-star-hover-popover");
    doc.getElementById("readout-trigger").click();await pause(900);
    const planet=doc.querySelector(".wheel-planet-popover"), lens=doc.querySelector(".pd-lens-popover");
    if(!planet||!lens)throw Error("Chart readouts did not open");
    const readouts={planet:{...state(planet),content:planet.textContent.includes("太阳")&&planet.textContent.includes("白羊")},
      lens:{...state(lens),content:lens.textContent.includes("迫星")&&lens.textContent.includes("应星")}};
    doc.getElementById("readout-trigger").click();await pause();readouts.closed=!doc.querySelector(".wheel-planet-popover, .pd-lens-popover");
    return {astro,ziwei,readouts};
  }
  doc.getElementById("ziwei-trigger").click();await pause(900);return {ready:true};
}
const visual=new URL(location.href).searchParams.get("visual");
if(visual){await run(visual==="astro"?"paper":"ink",visual);doc.getElementById("result").textContent=JSON.stringify({ready:true});}
else {const ink=await run("ink"),paper=await run("paper");
  const ziweiPalettes=[ziweiPresentation("ink"), ...["xuan","snow"].map(tone => ziweiPresentation("paper", tone))];
  flushSync(()=>root.unmount());await pause(200);
  doc.getElementById("result").textContent=JSON.stringify({ink,paper,ziweiPalettes,width:innerWidth,height:innerHeight,
    forced:matchMedia("(forced-colors: active)").matches,remaining:doc.querySelectorAll("svg.lg-refraction-filter").length});}
