import { ZodiacGlyph } from "./ZodiacGlyph";
import { ZODIAC_SIGNS } from "./astroConstants";
import { TechniqueSkeleton } from "../../components/workbench/TechniqueSkeleton";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React,{useEffect,useState,useMemo,useRef} from "react";
import type {Chart} from "../../types";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
import {registerAiSnapshot} from "../../ai/snapshotRegistry";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {sourceSignature} from "../../ai/sourceIdentity";
import {AstroYearSystem129OriginalPanel} from "../../direction/AstroYearSystem129OriginalPanel";
import {buildFirdariaSnapshotText} from "../../ai/original/predictive/firdariaSnapshot";
import {natalChatObjFrom} from "../../ai/original/predictive/panelAdapters";
import {ResultShell} from "../result-shell/ResultShell";
import {notFetched} from "../degradeCopy";
import {FirdariaHeader} from './FirdariaPeriods';
import {FirdariaMobileWorkbench, boundedCurrentPeriod} from './FirdariaMobileWorkbench';
import {DirectionTelemetryStrip} from '../../direction/components/DirectionTelemetryStrip';
import {chartZoneCurrentCivil} from './astroOriginalRadixParams';
import {meaningLabel} from './AstroMeaningTooltip';
import { asArray, asRecord } from './astroTypes';

type Technique="firdaria"|"year129"|"zr-level";
type SubPeriod={subDirect:string;date:string};
type Period={mainDirect:string;subDirect:SubPeriod[]};
type Release={sign:string;date:string;level:number;days:number;truncated?:boolean;
  isLB?:boolean;sublevel?:Release[]};
type Envelope={ResultCode:number;Result:Period[]|Release;
  completeWesternTimingAvailable:boolean};

const SIGNS = ZODIAC_SIGNS.map(sign => sign.id);
const SIGNS_MAP = Object.fromEntries(ZODIAC_SIGNS.map(sign => [sign.id, sign]));

const labels:Record<Technique,string>={
  firdaria:"Firdaria 法达星限",year129:"七曜 129 年体系", "zr-level":"Zodiacal Releasing 黄道释放"
};

const ZR_LOT_OPTIONS = [
  { key: "pars_fortuna", label: "福点 (Pars Fortuna)" },
  { key: "pars_spirit", label: "精神点 (Spirit)" },
  { key: "pars_eros", label: "爱意点 (Eros)" },
  { key: "pars_necessity", label: "必然点 (Necessity)" },
  { key: "asc", label: "上升点 (ASC)" },
  { key: "mc", label: "中天 (MC)" },
  { key: "custom", label: "自定义星座" },
];

function findPointSign(chart: Chart, pointKey: string): string | null {
  const payload = asRecord(chart.result);
  const r = Object.keys(asRecord(payload.result)).length ? asRecord(payload.result) : payload;
  const c = asRecord(r.chart);
  const list = [
    ...asArray(c.objects),
    ...asArray(c.angles),
    ...asArray(r.lots),
    ...asArray(c.lots),
  ].map(asRecord);
  const cleanKey = pointKey.toLowerCase().replace(/[^a-z]/g, '');
  const target = list.find((o) => {
    const id = String(o.id || '').toLowerCase().replace(/[^a-z]/g, '');
    return id === cleanKey || id === `pars${cleanKey}` || id.endsWith(cleanKey);
  });
  if (typeof target?.sign === 'string' && SIGNS.includes(target.sign)) return target.sign;
  if (typeof target?.lon === 'number') {
    const idx = Math.floor((((target.lon % 360) + 360) % 360) / 30);
    return SIGNS[idx] || null;
  }
  return null;
}

/**
 * 依 Windows v3.16.0 zodiacalReleasingLb 标注 Loosing of the Bond (LB)
 * （同级第 13 段 idx===12 且落起始座对座为每级唯一解结点）
 */
function markZRSpecialFlags(list: Release[], parentSignIdx: number): Release[] {
  if (!Array.isArray(list) || list.length === 0) return [];
  const startIdx = SIGNS.indexOf(list[0]?.sign);
  return list.map((item, idx) => {
    const sign = item?.sign;
    const level = item?.level ? Number(item.level) : 0;
    const sigIdx = SIGNS.indexOf(sign);

    const isLB = level > 1 && parentSignIdx >= 0 && idx === 12 && startIdx >= 0 && sigIdx >= 0 && ((startIdx + 6) % 12) === sigIdx;

    const sublevel = item && Array.isArray(item.sublevel)
      ? markZRSpecialFlags(item.sublevel, sigIdx)
      : [];

    return {
      ...item,
      isLB,
      sublevel,
    };
  });
}

export function WesternTimeLordsPanel({chart,initialMethod="firdaria",autoCalculate=false}:{chart:Chart;initialMethod?:Technique;autoCalculate?:boolean}){
  const [method,setMethod]=useState<Technique>(initialMethod);
  const [zrLot, setZrLot] = useState<string>("custom");
  const [sign,setSign]=useState("Aries");
  // 释放层级：L1–L4（Rust level() 支持 stopLevelIdx 0..3）
  // 默认 L1–L4 = 参考端 `AstroZR.js:361/442` 的 `stopLevelIdx: 3`（参考端先请求 L1 秒出、
  // 页面 idle 后补全 L2–L4；本端单次请求，故直接取终态 3）。
  const [stopLevel,setStopLevel]=useState<number>(3);
  const [savedResult,setSavedResult]=useState<{key:string;value:Period[]|Release}|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const requestSeq = useRef(0);
  const payload = asRecord(chart.result);
  const r = Object.keys(asRecord(payload.result)).length ? asRecord(payload.result) : payload;
  const c = asRecord(r.chart);
  const cDate = asRecord(c.date);
  const rDate = asRecord(r.date);
  const jd = [cDate.jd, rDate.jd, r.jd]
    .find((v): v is number => typeof v === "number" && Number.isFinite(v));
  const zone = [cDate.utcoffset, r.zone, chart.params?.zone]
    .find((v): v is string => typeof v === "string" && /^[+-]\d{2}:\d{2}$/.test(v));
  const diurnal = [c.isDiurnal, r.isDiurnal]
    .find((v): v is boolean => typeof v === "boolean");
  const ready=typeof jd==="number"&&!!zone&&
    (method==="zr-level"||typeof diurnal==="boolean");
  const sourceKey=sourceSignature(chart);
  const requestKey=JSON.stringify([sourceKey,method,jd,zone,diurnal,sign,stopLevel]);
  const result=savedResult?.key===requestKey?savedResult.value:null;
  const setResult=(value:Period[]|Release|null)=>setSavedResult(value?{key:requestKey,value}:null);
  // A late manual request is also invalidated when the source chart changes.
  useEffect(()=>()=>{requestSeq.current++;},[requestKey]);

  // 当选择特定希腊点时，自动从盘面解析起始星座
  const handleLotChange = (newLot: string) => {
    setZrLot(newLot);
    setResult(null);
    if (newLot !== "custom") {
      const found = findPointSign(chart, newLot);
      if (found) {
        setSign(found);
      }
    }
  };

  async function calculate(){
    if(method==='year129')return;
    const seq = ++requestSeq.current;
    setResult(null);setError("");
    if(!ready){setError("缺少真实本命盘的儒略日、时区或昼夜属性，不能合成时限表。");return;}
    setLoading(true);
    try{
      const args:Record<string,unknown>={method,jd,zone,
        ...(method==="zr-level"?
          {sign,levelIdx:0,stopLevelIdx:stopLevel}:{diurnal})};
      const response=await invokeUniversalBackendRpc<Envelope>("western/timing/compute",args);
      if (seq !== requestSeq.current) return;
      const value=response?.Result;
      const ok=response?.ResultCode===0&&
        response.completeWesternTimingAvailable===false&&(
          method==="zr-level"?
            !!value&&!Array.isArray(value)&&typeof value==="object"&&
            value.sign===sign&&
            typeof value.days==="number"&&
            (stopLevel===0||Array.isArray(value.sublevel)):
            Array.isArray(value)&&value.length===(method==="firdaria"?9:7)&&
            value.every(v=>typeof v.mainDirect==="string"&&
              Array.isArray(v.subDirect)&&v.subDirect.length>=1)
        );
      if(!ok){throw new Error("传统时限结果暂未完整生成，请稍后重试。");}
      if (method === "zr-level" && value && !Array.isArray(value)) {
        const rootSignIdx = SIGNS.indexOf(value.sign);
        const annotatedSublevel = markZRSpecialFlags(value.sublevel || [], rootSignIdx);
        setResult({ ...value, sublevel: annotatedSublevel });
      } else {
        setResult(value);
      }
    }catch(e){
      // 网页端与桌面端同源：western/timing/compute 已登记在 platform/tauriBridge.ts 的
      // WEB_PREDICTIVE_ENDPOINTS（浏览器走 POST /api/v1/predict/native 代理），
      // 失败只可能是真实网络/后端错误；直接展示服务原文，不再伪造代理未放行的降级文案。
      if (seq === requestSeq.current) setError(e instanceof Error?e.message:String(e));
    }
    finally{if (seq === requestSeq.current) setLoading(false);}
  }
  // 星运原版打开法达或129年体系时直接取当前本命盘的周期表。
  useEffect(() => {
    if (!autoCalculate || method !== "firdaria") return;
    if (ready) void calculate();
    else { setResult(null); setLoading(false); setError(""); }
    return () => { requestSeq.current++; };
  }, [autoCalculate, method, requestKey, ready]);
  // AI 快照：仅在取得真实原 native 时限结果时注册
  useEffect(()=>{
    if(!result) return;
    const rows=Array.isArray(result)
      ? (result as Period[]).map(r=>`${r.mainDirect}：${r.subDirect.map(s=>`${s.subDirect} ${s.date}`).join(" · ")}`)
      : [`释放主座 ${(result as Release).sign}，起始 ${(result as Release).date}，共 ${(result as Release).days} 天，第二层 ${(result as Release).sublevel?.length??0} 段`];
    return registerAiSnapshot("western.timelords",()=>({
      id:"western.timelords",
      title:`西占传统时限（${labels[method]}）`,
      sourceSignature:sourceKey,
      text:rows.join(String.fromCharCode(10)),
    }));
  },[result,method,sourceKey]);

  // 法达星限：取得真实原生 9 行周期表后落库（AstroDirectMain.js:443-491 buildFirdariaSnapshotText 本地实现）。
  useEffect(()=>{
    if(method!=="firdaria") return;
    if(!Array.isArray(result)||result.length<1){invalidateTechniqueSnapshot("firdaria",sourceKey);return;}
    const chartObj={...natalChatObjFrom(chart),predictives:{firdaria:result}};
    saveTechniqueSnapshot("firdaria",buildFirdariaSnapshotText(chartObj),{tab:"firdaria",sourceSignature:sourceKey});
  },[result,method,chart,sourceKey]);

  if (autoCalculate && method === "firdaria" && ready && !result && !error) return <TechniqueSkeleton layout="table" scope="stage" label="法达星限" action="计算" />;

  if(method==='year129')return <section aria-label="西占传统时限">
    {!autoCalculate&&<label className="pd-tool-group">时限技法<ShadcnNativeSelect unstyled aria-label="传统时限技法" className="pd-select" value={method}
      onChange={e=>{setMethod(e.target.value as Technique);setResult(null);setError("");}}>
      {(Object.keys(labels) as Technique[]).map(key=><option key={key} value={key}>{labels[key]}</option>)}
    </ShadcnNativeSelect></label>}
    <AstroYearSystem129OriginalPanel chart={chart}/>
  </section>;

  return <ResultShell
    kind="zodiacalrelease"
    as="section"
    rootClassName={`technique-sub-panel${method==='firdaria'?' firdaria-panel':''}${method==='firdaria'&&Array.isArray(result)?' firdaria-adaptive':''}`}
    ariaLabel="西占传统时限"
    description={autoCalculate?undefined:"使用本命盘真实儒略日、时区及昼夜属性。法达星限（达法人星限）、129 年体系与 Zodiacal Releasing（默认 L1–L4）均按星限顺序计算。"}
    toolbar={method==='firdaria'?<FirdariaHeader count={Array.isArray(result)?result.length:0}/>:undefined}
    tools={autoCalculate?false:{ kind: "zodiacalrelease", chart, onRecalculate: () => { void calculate(); } }}
    state={{ loading, error: error || null, empty: !result && !loading && !error, emptyText: autoCalculate?(ready?"正在准备周期表。":"本命盘缺少儒略日、时区或昼夜属性，请重新排盘。"):notFetched("点击「计算传统时限」生成结果") }}
  >
    {!autoCalculate&&<>
    <div className="xuanyu-pd-toolbar" style={{ marginBottom: 12 }}>
      <div className="pd-tool-group">
        <span className="pd-label">时限技法</span>
        <ShadcnNativeSelect unstyled aria-label="传统时限技法" className="pd-select" value={method}
          onChange={e=>{setMethod(e.target.value as Technique);setResult(null);setError("");}}>
          {(Object.keys(labels) as Technique[]).map(key=><option key={key} value={key}>{labels[key]}</option>)}
        </ShadcnNativeSelect>
      </div>
      {method==="zr-level"&&<div className="pd-tool-group">
        <span className="pd-label">释放层级</span>
        <ShadcnNativeSelect unstyled aria-label="黄道释放层级" className="pd-select" value={stopLevel}
          onChange={e=>{setStopLevel(Number(e.target.value));setResult(null);}}>
          <option value={0}>L1（仅释放主座）</option>
          <option value={1}>L1–L2</option>
          <option value={2}>L1–L3</option>
          <option value={3}>L1–L4</option>
        </ShadcnNativeSelect>
      </div>}
      {method==="zr-level"&&<div className="pd-tool-group">
        <span className="pd-label">释放起点</span>
        <ShadcnNativeSelect unstyled aria-label="黄道释放基点" className="pd-select" value={zrLot}
          onChange={e=>handleLotChange(e.target.value)}>
          {ZR_LOT_OPTIONS.map(opt=><option key={opt.key} value={opt.key}>{opt.label}</option>)}
        </ShadcnNativeSelect>
      </div>}
      {method==="zr-level"&&<div className="pd-tool-group">
        <span className="pd-label">起始星座</span>
        <ShadcnNativeSelect unstyled aria-label="黄道释放起始星座" className="pd-select" value={sign}
          onChange={e=>{setSign(e.target.value);setResult(null);setZrLot("custom");}}>
          {SIGNS.map(s=><option key={s} value={s}>{SIGNS_MAP[s]?.sym} {SIGNS_MAP[s]?.zh}座 ({s})</option>)}
        </ShadcnNativeSelect>
      </div>}
      <div className="pd-tool-group" style={{marginLeft:'auto'}}>
        <ShadcnButton unstyled type="button" className="action-pill-btn highlight" disabled={!ready||loading} onClick={()=>{void calculate();}}>
          {loading?"计算中…":"计算传统时限"}
        </ShadcnButton>
      </div>
    </div>
    <div className="direction-timelord-meta">
      <div className="direction-timelord-meta-chip">
        本命 JD：<strong className="xy-telemetry-num">{typeof jd==="number"?jd:"缺失"}</strong>
      </div>
      <div className="direction-timelord-meta-chip">
        时区：<strong className="xy-telemetry-num">{zone??"缺失"}</strong>
      </div>
      <div className="direction-timelord-meta-chip">
        昼夜：<strong>{typeof diurnal==="boolean"?(diurnal?"昼盘":"夜盘"):"缺失"}</strong>
      </div>
    </div>
    </>}
    {autoCalculate&&error&&ready&&!loading&&<ShadcnButton unstyled type="button" className="action-pill-btn" onClick={()=>{void calculate();}}>重试计算</ShadcnButton>}
    {result&&<article aria-label="西占传统时限真实结果" style={{fontSize:12}}>
      {Array.isArray(result)?(()=>{
        let today:string|null=null;
        try{if(zone)today=chartZoneCurrentCivil(new Date(),zone).date;}catch{/* Do not substitute browser timezone */}
        const currentIdx=boundedCurrentPeriod(result,today);
        const currentP=currentIdx>=0?result[currentIdx]:null;
        return <>
          <DirectionTelemetryStrip ariaLabel="法达星限关键参数" items={[
            {label:'昼夜',value:typeof diurnal==="boolean"?(diurnal?"昼生":"夜生"):""},
            {label:'主限段数',value:`${result.length} 段`},
            {label:'当前主限',value:currentP?`${meaningLabel(currentP.mainDirect)}（${currentP.subDirect[0]?.date} 起）`:"",emphasis:Boolean(currentP)},
          ]}/>
          <FirdariaMobileWorkbench periods={result} chart={r} zone={zone}/>
        </>;
      })():<div className="direction-zr-card">
        <p className="direction-zr-title xy-telemetry-num">
          释放主座：<ZodiacGlyph sign={result.sign} /> {SIGNS_MAP[result.sign]?.zh}座；起始：{result.date}；{result.days} 天，第二层 {result.sublevel?.length??0} 段
        </p>
        <div className="direction-zr-scroll">
          <ol className="direction-zr-list">
            {(result.sublevel??[]).map((r,i)=><li key={i} className="direction-zr-item">
              <span style={{fontWeight:600,color:'var(--xy-text)'}}>
                <ZodiacGlyph sign={r.sign} /> {SIGNS_MAP[r.sign]?.zh}座 ({r.sign})
              </span>
              <span style={{margin:'0 8px',opacity:0.75}}>·</span>
              <span className="xy-telemetry-num">{r.date}</span>
              <span style={{margin:'0 8px',opacity:0.75}}>·</span>
              <span className="xy-telemetry-num">{r.days} 天</span>
              {r.isLB && (
                <span className="direction-zr-lb-badge"
                  title="Loosing of the Bond 厄洛斯跃迁（子期第二次进入父期对宫）">
                  LB
                </span>
              )}
              {r.truncated && (
                <span className="direction-zr-truncated-badge"
                  title="该子期超出所属父期，已按父期剩余天数截断">
                  （父期末段截断）
                </span>
              )}

              {/* L3 级展示 */}
              {r.sublevel && r.sublevel.length > 0 && (
                <ul className="direction-zr-sublist">
                  {r.sublevel.map((s, si) => (
                    <li key={si}>
                      <span><ZodiacGlyph sign={s.sign} /> {SIGNS_MAP[s.sign]?.zh}座</span>
                      <span style={{margin:'0 6px'}}>·</span>
                      <span className="xy-telemetry-num">{s.date}</span>
                      <span style={{margin:'0 6px'}}>·</span>
                      <span className="xy-telemetry-num">{s.days} 天</span>
                      {s.isLB && <span className="direction-zr-lb-badge">LB</span>}
                      {s.truncated && <span className="direction-zr-truncated-badge">（截）</span>}

                      {/* L4 级展示 */}
                      {s.sublevel && s.sublevel.length > 0 && (
                        <div className="direction-zr-l4 xy-telemetry-num">
                          {s.sublevel.map((d, di) => (
                            <span key={di} style={{marginRight:8}}>
                              L4 {SIGNS_MAP[d.sign]?.zh||d.sign} {d.date}{d.isLB?"(LB)":""}{d.truncated?"(截)":""}
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>)}
          </ol>
        </div>
      </div>}
    </article>}
  </ResultShell>;
}
