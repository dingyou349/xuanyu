import { ZodiacSvgGlyph } from '../renderers/astro/ZodiacGlyph';
import { PlanetSvgIcon } from '../components/shared/PlanetIcon';
import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
/** StarQue 3.13.2 Michon: real native result drives the wheel, tables and AI. */
import {useEffect,useMemo,useRef,useState} from 'react';
import {buildVerifiedAstroRadix} from '../renderers/astro/astroOriginalRadixParams';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {sourceSignature} from '../ai/sourceIdentity';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {buildDirectedFigureSnapshot} from '../ai/original/astro/directedFigures';
import {directedFigureSettingsFingerprint} from './directedFigureSettings';
import {readDirectionSettings,writeDirectionSettings} from './directionSettingsStore';
import {useRefreshModuleSnapshot} from './useDirectionSnapshot';
import {FieldSelect} from '../components/shared/FieldSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {asOptionalRecord,asRecord,asString,isRecord,type DirectionChartLike,type DirectionParamsLike} from './directionTypes';


type Superposition={n:number;tropicalSign:number;siderealSign:number;p1:string;p2:string;sep:number;family:string;dev:number|null;house0:number;house1:number};
type Interaction={a:number;b:number;tropical:string[];sidereal:string[];tropicalSep:number;siderealSep:number;tropicalFamily:string;siderealFamily:string};
type Result={technique:string;ayanamsa:number;orb:number;swapMercuryVenus:boolean;equalHouses:boolean;cusps:number[];
 planets:{id:string;lon:number;sidLon:number}[];superpositions:Superposition[];interactions:Interaction[]};
const signs = ZODIAC_SIGNS.map(sign => sign.zh);
const planets:Record<string,string>={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星'};
const glyphs:Record<string,string>={Sun:'☉',Moon:'☽',Mercury:'☿',Venus:'♀',Mars:'♂',Jupiter:'♃',Saturn:'♄',Uranus:'♅',Neptune:'♆',Pluto:'♇'};
const families:Record<string,string>={en:'12 谐（30° 倍数）',re:'18 谐（20° 倍数）',ta:'20 谐（18° 倍数）',mi:'14 谐（360° / 14 倍数）',bl:'24 谐奇族（15° 奇数倍）',no:'无'};
const familyShort:Record<string,string>={en:'12 谐',re:'18 谐',ta:'20 谐',mi:'14 谐',bl:'24 谐奇'};
function Family({value}:{value:string}){
 return value&&value!=='no'?<span className="michon-family" title={families[value]||value}>{familyShort[value]||families[value]||value}</span>:<span className="michon-muted">无</span>;
}
const norm=(n:number)=>((n%360)+360)%360;
const fmt=(n:number|null|undefined,d=2)=>typeof n==='number'&&Number.isFinite(n)?n.toFixed(d):'—';
const name=(id:string)=>planets[id]||id;
// The reference separates nearby glyphs around the ring while retaining the
// original longitude for each tick and dot.
function spreadPlanets(items:Result['planets'],minGap:number){
 const placed=items.map(p=>({...p,at:norm(p.lon)})).sort((a,b)=>a.at-b.at);
 for(let pass=0;pass<40&&placed.length>1;pass++){
  let moved=false;
  for(let i=0;i<placed.length;i++){
   const a=placed[i],b=placed[(i+1)%placed.length],gap=norm(b.at-a.at);
   if(gap<minGap-.01){const push=(minGap-gap)/2;a.at=norm(a.at-push);b.at=norm(b.at+push);moved=true;}
  }
  if(!moved)break;
 }
 return placed;
}
type Settings={michonOrb:number;michonSwap:boolean;michonEqual:boolean};
function loadSettings():Settings{
 const v=readDirectionSettings();
 return {michonOrb:[0.5,1,1.5,2].includes(Number(v.michonOrb))?Number(v.michonOrb):1,
  michonSwap:v.michonSwap===true||v.michonSwap===1||v.michonSwap==='1',
  michonEqual:v.michonEqual===true||v.michonEqual===1||v.michonEqual==='1'};
}
const saveSettings=(settings:Settings)=>writeDirectionSettings(settings);
function validResult(r:unknown):r is Result{
 return isRecord(r)&&r.technique==='michon'&&Number.isFinite(r.ayanamsa)&&Array.isArray(r.cusps)&&r.cusps.length===12&&
  r.cusps.every(Number.isFinite)&&Array.isArray(r.planets)&&r.planets.length===10&&
  r.planets.every((p:unknown)=>isRecord(p)&&typeof p.id==='string'&&Number.isFinite(p.lon))&&
  Array.isArray(r.superpositions)&&r.superpositions.length===12&&Array.isArray(r.interactions)&&r.interactions.length===66;
}
function textFor(chart:DirectionChartLike,r:Result){
 return buildDirectedFigureSnapshot('michon',chart,r);
}

export {loadSettings as readMichonSettings,validResult as validMichonResult,textFor as michonSnapshot};

function MichonRing({result:r}:{result:Result}){
 const asc=norm(r.cusps[0]+(r.equalHouses?15:0));
 const mc=r.equalHouses?null:r.cusps[9];
 const pt=(lon:number,rad:number)=>{const a=Math.PI+(norm(lon)-asc)*Math.PI/180;return [250+rad*Math.cos(a),250-rad*Math.sin(a)];};
 const band=(a:number,b:number,inner:number,outer:number)=>{const [x0,y0]=pt(a,outer),[x1,y1]=pt(b,outer),[x2,y2]=pt(b,inner),[x3,y3]=pt(a,inner);
  return `M${x0} ${y0} A${outer} ${outer} 0 0 0 ${x1} ${y1} L${x2} ${y2} A${inner} ${inner} 0 0 1 ${x3} ${y3} Z`;};
 const lonById=Object.fromEntries(r.planets.map(p=>[p.id,p.lon]));
 const placed=spreadPlanets(r.planets,(20*1.55)/112*180/Math.PI);
 return <svg role="img" aria-label="双黄道图" viewBox="0 0 500 500" className="michon-ring">
  <title>双黄道：外圈回归黄道，内圈恒星黄道；金色为有族叠合</title>
  <circle cx="250" cy="250" r="226" className="michon-disc"/>
  {[0,1].map(ring=>signs.map((s,i)=>{const start=30*i+(ring?r.ayanamsa:0),outer=ring?188:226,inner=ring?157:194;
   const [x,y]=pt(start+15,(inner+outer)/2);return <g key={`${ring}-${s}`}><path d={band(start,start+30,inner,outer)} className={`michon-sign michon-sign-${i%4}`}/>
    <ZodiacSvgGlyph x={x} y={y} size={20} textAnchor="middle" dominantBaseline="middle" className="michon-sign-text" sign={ZODIAC_SIGNS[i]}/></g>;}))}
  {r.superpositions.map(s=>{const a=30*s.tropicalSign,b=30*s.siderealSign+r.ayanamsa;
   const start=norm(b-a)<30?b:a,end=norm(b-a)<30?a+30:b+30;
   return <path key={s.n} d={band(start,end,188,194)} className={s.family==='no'?'michon-seam':'michon-seam michon-hit'}><title>{`${s.n} ${families[s.family]||s.family}`}</title></path>;})}
  <circle cx="250" cy="250" r="80" className="michon-inner-orbit"/>
  {r.cusps.map((c,i)=>{const [x,y]=pt(c,157),[x2,y2]=pt(c,80),next=r.cusps[(i+1)%12], [tx,ty]=pt(c+norm(next-c)/2,145);
   return <g key={i}><line x1={x} y1={y} x2={x2} y2={y2} className={`michon-house${i===0||(mc!==null&&i===9)?' michon-axis':''}`}/><text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" className="michon-house-text">{i+1}</text></g>;})}
  {r.superpositions.filter(s=>s.family!=='no').map(s=>{const [x1,y1]=pt(lonById[s.p1],75),[x2,y2]=pt(lonById[s.p2],75);
   return <line key={s.n} x1={x1} y1={y1} x2={x2} y2={y2} className="michon-chord"><title>{`${name(s.p1)}—${name(s.p2)} ${families[s.family]}`}</title></line>;})}
  {placed.map(p=>{const [tx,ty]=pt(p.lon,157),[tx2,ty2]=pt(p.lon,149),[dx,dy]=pt(p.lon,80),[x,y]=pt(p.at,112),[gx,gy]=pt(p.at,94);
   return <g key={p.id}><title>{`${name(p.id)} ${fmt(norm(p.lon)%30,1)}°`}</title>
    <line x1={tx} y1={ty} x2={tx2} y2={ty2} className="michon-planet-tick"/><circle cx={dx} cy={dy} r="2.6" className="michon-planet-dot"/>
    <PlanetSvgIcon planet={p.id} x={x} y={y} size={18} className="michon-planet" pointerEvents="none" />
    <text x={gx} y={gy} textAnchor="middle" dominantBaseline="middle" className="michon-planet-degree">{`${Math.floor(norm(p.lon)%30)}°`}</text></g>;})}
  {[[asc,'ASC'],...(mc===null?[]:[[mc,'MC']])] .map(([lon,label])=>{const [x,y]=pt(Number(lon),151);
   return <text key={String(label)} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="michon-axis-label">{label}</text>;})}
 </svg>;
}

export function AstroMichonPanel({chart,chartParams}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike}){
 const {params,hasBirth}=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),[chart,chartParams]);
 const calcId=asString(asRecord(chart).calculationId)||undefined;
 const [settings,setSettings]=useState(loadSettings),[all,setAll]=useState(false),[retry,setRetry]=useState(0);
 const lastRetry=useRef(retry);
 const settingsRef=useRef(settings);settingsRef.current=settings;
 const [state,setState]=useState<{key:string;sourceKey:string;result:Result|null;error:string}|null>(null);
 const signature=sourceSignature(chart),sourceKey=JSON.stringify([params,signature,calcId]),requestKey=JSON.stringify([params,settings,signature,calcId,retry]);
 const settingsFingerprint=directedFigureSettingsFingerprint(['michon']);
 const sequence=useRef(0),currentKey=useRef(requestKey);currentKey.current=requestKey;
 const error=state?.key===requestKey?state.error:'';
 const currentResult=state?.key===requestKey&&!error?state.result:null;
 const result=hasBirth&&state?.sourceKey===sourceKey?state.result:null;
 const updating=hasBirth&&!error&&!currentResult;
 const update=(patch:Partial<Settings>)=>{const next={...settingsRef.current,...patch};settingsRef.current=next;setSettings(next);saveSettings(next);};
 useEffect(()=>{
  const token=++sequence.current,bypass=retry!==lastRetry.current;lastRetry.current=retry;
  invalidateTechniqueSnapshot('michon',signature);
  if(!hasBirth)return;
  const args={...params,orb:settings.michonOrb,mzSwap:settings.michonSwap?1:0,mzEqual:settings.michonEqual?1:0};
  const request={method:'michon',params:args};
  loadDirectionCalculation(calcId,'predictive:michon',request,
   ()=>invokeAstroPredictiveNative<Result>('astro_predictive_native',request),
   {bypass,cacheable:validResult}).then(value=>{
   if(token!==sequence.current||currentKey.current!==requestKey)return;
   if(!validResult(value))throw Error('双黄道结果不完整');
   setState({key:requestKey,sourceKey,result:value,error:''});
   saveTechniqueSnapshot('michon',textFor(chart,value),{tab:'michon',sourceSignature:signature,settingsFingerprint});
  }).catch(error=>{if(token===sequence.current&&currentKey.current===requestKey)setState(previous=>({key:requestKey,sourceKey,
   result:previous?.sourceKey===sourceKey?previous.result:null,error:String(error instanceof Error?error.message:error)}));});
  return ()=>{sequence.current++;};
 },[requestKey,hasBirth]);
 useRefreshModuleSnapshot('michon',detail=>{
  if(currentResult&&currentKey.current===requestKey){
   const text=textFor(chart,currentResult);if(saveTechniqueSnapshot('michon',text,{tab:'michon',sourceSignature:signature,settingsFingerprint}))detail.snapshotText=text;
  }
 },[requestKey,currentResult,signature,chart]);
 useEffect(()=>{if(!error||!hasBirth)return;
  const timer=window.setTimeout(()=>setRetry(n=>n+1),15500);return()=>window.clearTimeout(timer);
 },[error,requestKey,hasBirth]);
 const interactions=result?.interactions.filter(i=>all||i.tropicalFamily!=='no'||i.siderealFamily!=='no')||[];
 const hitCount=result?.superpositions.filter(s=>s.family!=='no').length||0;
 const wheel=updating&&!result?<TechniqueSkeleton layout="wheel" scope="stage" label="双黄道" action="计算" />:<div className="michon-wheel">{result?<><MichonRing result={result}/><p>外圈：回归黄道；内圈：恒星黄道；金段与金弦表示有族叠合。岁差 {fmt(result.ayanamsa,4)}°。</p></>:<div className="michon-empty">起盘后显示双黄道图</div>}</div>;
 const heading=<header className="michon-heading"><h2>双黄道 <small>Michon · {result?`岁差 ${fmt(result.ayanamsa,4)}° · 有族叠合 ${hitCount} / 12`:'回归 / 恒星黄道叠合'}</small></h2>
   <details><summary>口径说明</summary><p className="absolute top-full right-0 z-[2] my-1 w-[min(320px,80vw)] rounded-[6px] border border-xy-border bg-xy-surface-raised p-2.5 leading-[1.5] text-xy-text shadow-[0_8px_24px_#0003] max-[767px]:static max-[767px]:box-border max-[767px]:w-auto max-[767px]:shadow-none">回归第 k 座叠恒星第 k−1 座，每个叠合取两座的现代守护星，按本命距角判定谐波族；互动分别比较两组回归守护和恒星守护。</p></details>
  </header>;
 const controls=<div data-workbench-settings="" className="michon-control-section"><h3>双黄道设置</h3><div className="michon-settings">
   <div className="michon-selection"><span>容许度</span><FieldSelect ariaLabel="双黄道容许度" selectClassName="michon-selection-trigger" value={settings.michonOrb}
    options={[0.5,1,1.5,2].map(v=>({value:v,label:`${v}°`}))} onChange={value=>update({michonOrb:value})}/></div>
   <div className="michon-selection"><span>守护</span><FieldSelect ariaLabel="双黄道守护" selectClassName="michon-selection-trigger" value={settings.michonSwap?'swap':'modern'}
    options={[{value:'modern',label:'现代守护'},{value:'swap',label:'水金互换'}]} onChange={value=>update({michonSwap:value==='swap'})}/></div>
   <div className="michon-selection"><span>宫位</span><FieldSelect ariaLabel="双黄道宫位" selectClassName="michon-selection-trigger" value={settings.michonEqual?'equal':'natal'}
    options={[{value:'natal',label:'本盘宫制'},{value:'equal',label:'等宫（上升居第一宫正中）'}]} onChange={value=>update({michonEqual:value==='equal'})}/>
    {settings.michonEqual&&<span className="michon-choice-description" aria-hidden="true">等宫（上升居第一宫正中）</span>}</div>
   <div className="michon-selection"><span>互动表</span><FieldSelect ariaLabel="双黄道互动表" selectClassName="michon-selection-trigger" value={all?'all':'hits'}
    options={[{value:'hits',label:'只看有族'},{value:'all',label:'全部 66 组'}]} onChange={value=>setAll(value==='all')}/></div>
  </div></div>;
 const status=!hasBirth?<p role="status">需要真实本命盘及完整出生时刻、时区和经纬度。</p>:
   error?<div role="alert">{error} {result&&'（显示上一次结果）'} <ShadcnButton unstyled type="button" onClick={()=>setRetry(n=>n+1)}>重试</ShadcnButton></div>:
   updating&&result?<p role="status">更新中…</p>:null;
 const tables=result&&<div className="michon-tables">
   <section className="michon-card"><h3>叠合</h3><p className="michon-note">盘面外圈回归、内圈恒星；金段和金弦表示有族叠合；宫为两座起点所在本命宫，族名可查看全称。</p>
    <SharedTable stickyHeader density="compact" containerProps={{"className":"michon-table-wrap","tabIndex":0,"role":"region","aria-label":"叠合表滚动区"}} aria-label="双黄道叠合"><thead><tr><th>序</th><th>叠合</th><th>宫</th><th>两守护星</th><th>距角</th><th>族 · 偏差</th></tr></thead><tbody>
     {result.superpositions.map(s=><tr key={s.n} className={s.family!=='no'?'michon-family-hit':undefined}><td>{s.n}</td><td>{signs[s.tropicalSign]} / {signs[s.siderealSign]}</td><td>{s.house0} / {s.house1}</td><td>{name(s.p1)} — {name(s.p2)}</td><td>{fmt(s.sep,1)}°</td><td><Family value={s.family}/>{s.dev===null?'':` ${s.dev>0?'+':''}${fmt(s.dev)}`}</td></tr>)}
    </tbody></SharedTable>
   </section>
   <section className="michon-card"><h3>互动 <small>{interactions.length} / 66 组</small></h3>
    {interactions.length?<SharedTable stickyHeader density="compact" containerProps={{"className":"michon-table-wrap","tabIndex":0,"role":"region","aria-label":"互动表滚动区"}} aria-label="双黄道互动"><thead><tr><th>叠合对</th><th>回归守护 · 族</th><th>恒星守护 · 族</th></tr></thead><tbody>
     {interactions.map(i=><tr key={`${i.a}-${i.b}`}><td>{i.a} · {i.b}</td><td><span>{i.tropical.map(name).join(' — ')} <span className="michon-muted">{fmt(i.tropicalSep,1)}°</span></span><div><Family value={i.tropicalFamily}/></div></td><td><span>{i.sidereal.map(name).join(' — ')} <span className="michon-muted">{fmt(i.siderealSep,1)}°</span></span><div><Family value={i.siderealFamily}/></div></td></tr>)}
    </tbody></SharedTable>:<p className="michon-note">没有任何一组互动落在族内</p>}
   </section>
  </div>;
 const stage=<div className="michon-stage"><div className="michon-mobile-summary"><h2>双黄道</h2>
  <span>{result?`有族叠合 ${hitCount} / 12`:'回归 / 恒星黄道叠合'}</span></div>
  {wheel}<div className="michon-mobile-status">{status}</div></div>;
 const settingsSection=<section aria-label="双黄道参数区">{heading}{controls}</section>;
 const resultsSection=<section className="michon-results" aria-label="双黄道结果区">{tables}</section>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={updating&&!result} desktopColumns="chart-side" title="双黄道" workspaceLabel="双黄道面板"
  className="technique-sub-panel michon-panel" overlayClassName="michon-mobile-overlay"
  settings={<div className="michon-side">{settingsSection}</div>}
  stage={stage} details={resultsSection}
  desktopContent={<>{wheel}<aside className="michon-side" aria-label="双黄道设置与结果">{settingsSection}{status}{resultsSection}</aside></>}
  detailsLabel="结果" showDetails={Boolean(result)}/>;
}
