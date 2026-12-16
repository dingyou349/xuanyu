import { Table as SharedTable } from "@/components/ui/table";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
/**
 * 原版「回归轴」：太阳/月亮返照时间轴
 * （components/astro/AstroReturnTimeline.js：年份 × 太阳返照 / 首个月亮返照 / 两上升）
 *
 * 数据源：单次聚合调用 `astro_predictive_native(method:"returns")`
 * = 参考端 `/astroextra/returns`（`astroextra.py build_return_timeline`）的同一语义：
 * 后端逐年以当年 1/1 为种子求太阳/月亮返照，回 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`。
 * 时刻取 `datetime`，上升取返照盘 Asc 的 `lon`；任何缺失都不合成数值。
 */
import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {buildReturnTimelineSnapshotText} from "../ai/original/astro/returnTimelineSnapshot";
import {natalChatObjFrom} from "../ai/original/predictive/panelAdapters";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {loadDirectionCalculation} from "./directionCalculationCache";
import {useRefreshModuleSnapshot} from "./useDirectionSnapshot";
import {registerAiSnapshot} from "../ai/snapshotRegistry";
import {chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';
import {civilInputMomentWallMs,parseCivilInputDate} from '../platform/calendar/civilCalendar';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {asOptionalRecord,asRecord,asString,type DirectionChartLike,type DirectionParamsLike,type UnknownRecord} from './directionTypes';

interface TimelineRow {
  year:number;
  solarDatetime:string;
  solarAsc:number|null;
  lunarDatetime:string;
  lunarAsc:number|null;
}
interface ReturnChartPoint {id:string;lon:number;}
interface AggregateReturnRow {
  year?:number;
  solarReturn?:{datetime?:string};
  lunarReturn?:{datetime?:string};
  solarAsc?:ReturnChartPoint|null;
  lunarAsc?:ReturnChartPoint|null;
}
/** 单次聚合回包 = 参考端 `/astroextra/returns` 的 `{rows:[...]}`（`astroextra.py:1901-1930`）。 */
interface AggregateReturns {
  rows?: AggregateReturnRow[];
}
/** 返照盘上升黄经：只认真实数值，缺失一律 null（不合成）。 */
function ascLon(point:ReturnChartPoint|null|undefined):number|null{
  return point&&Number.isFinite(point.lon)?Number(point.lon):null;
}

function fmtDegree(value:number|null):string{
  if(value===null||!Number.isFinite(value))return "—";
  const norm=((value%360)+360)%360;
  const signs=["牡羊","金牛","双子","巨蟹","狮子","室女","天秤","天蝎","射手","摩羯","宝瓶","双鱼"];
  const idx=Math.floor(norm/30);
  const within=norm-idx*30;
  return `${signs[idx]} ${within.toFixed(2)}°`;
}

function displayRows(list:AggregateReturnRow[],count:number):TimelineRow[]{
  if(list.length!==count)throw Error(`原生回归轴未返回完整的 ${count} 年（实得 ${list.length} 年）`);
  return list.map((row)=>{
    const year=Number(row?.year);
    const solarDatetime=String(row?.solarReturn?.datetime||"");
    const lunarDatetime=String(row?.lunarReturn?.datetime||"");
    if(!Number.isInteger(year)||
       !/[ T]\d{1,2}:\d{2}/.test(solarDatetime)||!Number.isFinite(civilInputMomentWallMs(solarDatetime))||
       !/[ T]\d{1,2}:\d{2}/.test(lunarDatetime)||!Number.isFinite(civilInputMomentWallMs(lunarDatetime))){
      throw Error(`第 ${year} 年返照未返回可验证的返照时刻`);
    }
    return {year,solarDatetime,lunarDatetime,solarAsc:ascLon(row?.solarAsc),lunarAsc:ascLon(row?.lunarAsc)};
  });
}

export function AstroReturnTimelineOriginalPanel({chart,chartParams,supplement}:{chart?:DirectionChartLike;chartParams?:DirectionParamsLike;supplement?:ReactNode}){
  const chartRec=asRecord(chart);
  const calcId=asString(chartRec.calculationId)||undefined;
  const params:UnknownRecord={...(asOptionalRecord(chartRec.params)??asOptionalRecord(asRecord(chartRec.result).params)??{}),...asRecord(chartParams)};
  const paramKey=JSON.stringify(params);
  let currentYear=new Date().getFullYear();
  try { currentYear=Number(chartZoneCurrentCivil(new Date(),String(params.zone)).date.slice(0,4)); } catch { /* wait for valid natal zone */ }
  // Keep the editable text separate from the request values: an empty field
  // is a draft, not year zero or a request for a fabricated interval.
  const [startYearText,setStartYearText]=useState(String(currentYear));
  const [countText,setCountText]=useState('12');
  const startYear=Number(startYearText),count=Number(countText);
  const [rows,setRows]=useState<TimelineRow[]>([]);
  const [rawRows,setRawRows]=useState<AggregateReturnRow[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const sequence=useRef(0);
  const refreshSequence=useRef(0);
  const snapshotFresh=useRef(false);
  const [resultRange,setResultRange]=useState({startYear,count});
  const [resultKey,setResultKey]=useState('');
  const [resultSource,setResultSource]=useState('');
  const birth=String(params.birth||params.date||"").trim().split(/[ T]/)[0];
  const hasBirth=parseCivilInputDate(birth)!==null;
  const validRange=/^-?\d+$/.test(startYearText)&&Number.isInteger(startYear)&&startYear!==0
    &&startYear>=-12999&&startYear<=16799&&/^\d+$/.test(countText)
    &&Number.isInteger(count)&&count>=1&&count<=40;
  const signature=sourceSignature(chart);
  const sourceKey=JSON.stringify([calcId??null,paramKey,signature]);
  const requestKey=JSON.stringify([calcId??null,paramKey,startYear,count,signature,validRange]);
  const visibleRows=validRange&&resultKey===requestKey?rows:[];
  const visibleRawRows=validRange&&resultKey===requestKey?rawRows:[];
  // 同一命盘改区间时参考页在加载遮罩下保留上次表格；换盘则立即隐藏。
  // 只有与当前请求完全相同的结果才能用于 AI 快照。
  const shownRows=resultSource===sourceKey?rows:[];
  const currentKey=useRef(requestKey);currentKey.current=requestKey;
  const currentChart=useRef(chart);currentChart.current=chart;
  const readyKey=useRef('');readyKey.current=validRange&&!busy&&snapshotFresh.current&&visibleRows.length===count&&visibleRawRows.length===count?requestKey:'';

 // AI 技法快照（components/astro/AstroReturnTimeline.js:10-17+31-44 格式段本地实现）：
 // builder 内部 request('/astroextra/returns')；本仓面板已用原生端点拿到 rows。
 useEffect(()=>{
  if(!visibleRawRows.length){invalidateTechniqueSnapshot("returntimeline",signature);return;}
  if(!snapshotFresh.current)return;
  saveTechniqueSnapshot("returntimeline",
   buildReturnTimelineSnapshotText(natalChatObjFrom(chart),resultRange,visibleRawRows),
   {tab:"returntimeline",...resultRange,sourceSignature:signature});
 },[visibleRawRows,chart,resultRange,signature]);

 useRefreshModuleSnapshot('returntimeline',detail=>{
  if(!hasBirth||!validRange||!snapshotFresh.current||readyKey.current!==requestKey)return;
  const token=++refreshSequence.current;
  snapshotFresh.current=false;invalidateTechniqueSnapshot('returntimeline',signature);
  const request={method:'returns',params:{...JSON.parse(paramKey),startYear,count}};
  void loadDirectionCalculation(calcId,'predictive:returns',request,
   ()=>invokeAstroPredictiveNative<AggregateReturns>('astro_predictive_native',request),
   {bypass:true,cacheable:value=>{try{displayRows(value?.rows||[],count);return true;}catch{return false;}}})
   .then(result=>{
    if(currentKey.current!==requestKey||refreshSequence.current!==token)return;
    const fresh=Array.isArray(result?.rows)?result.rows:[],display=displayRows(fresh,count);
    const range={startYear,count},text=buildReturnTimelineSnapshotText(natalChatObjFrom(currentChart.current),range,fresh);
    if(!text){detail.snapshotText='';return;}
    snapshotFresh.current=true;
    const saved=saveTechniqueSnapshot('returntimeline',text,{tab:'returntimeline',...range,sourceSignature:sourceSignature(currentChart.current)});
    setResultRange(range);setResultKey(requestKey);setResultSource(sourceKey);setRawRows(fresh);setRows(display);
    detail.snapshotText=saved?text:'';
   }).catch(()=>{
    if(currentKey.current===requestKey&&refreshSequence.current===token)detail.snapshotText='';
   });
 },[requestKey,sourceKey,hasBirth,validRange]);
 useEffect(()=>()=>{refreshSequence.current++;},[requestKey,sourceKey,hasBirth,validRange]);

  const calculate=useCallback(async(bypass=false)=>{
    const seq=++sequence.current;
    refreshSequence.current++;snapshotFresh.current=false;
    invalidateTechniqueSnapshot('returntimeline',signature);
    setError("");
    if(!hasBirth){setBusy(false);return;}
    if(!validRange){setBusy(false);setError("起始年须为 −12999 至 16799 的非零整数，年数需为 1–40。");return;}
    setBusy(true);
    try{
      // 单次聚合调用 = 参考端 `/astroextra/returns`（`astroextra.py build_return_timeline`）：
      // 后端逐年求根后回 `{rows:[{year,solarReturn,lunarReturn,solarAsc,lunarAsc}]}`，
      // 取代此前前端 2×count 次往返（数值同源同实现）。
      const request={method:"returns",params:{...JSON.parse(paramKey),startYear,count}};
      const res=await loadDirectionCalculation(calcId,'predictive:returns',request,
        ()=>invokeAstroPredictiveNative<AggregateReturns>("astro_predictive_native",request),
        {bypass,cacheable:value=>{try{displayRows(value?.rows||[],count);return true;}catch{return false;}}});
      if(seq!==sequence.current)return;
      const list=Array.isArray(res?.rows)?res.rows:[];
      const collected=displayRows(list,count);
      snapshotFresh.current=true;
      setResultRange({startYear,count});setResultKey(requestKey);setResultSource(sourceKey);setRawRows(list);setRows(collected);
    }catch(e){
      if(seq===sequence.current)setError(e instanceof Error?e.message:String(e));
    }finally{
      if(seq===sequence.current)setBusy(false);
    }
  },[hasBirth,validRange,startYear,count,paramKey,requestKey,sourceKey,calcId]);

  useEffect(()=>{
    void calculate();
    return ()=>{sequence.current++;};
  },[calculate]);

  // AI 快照：仅在已取得真实原生返照结果时注册
  useEffect(()=>{
    if(visibleRows.length===0||busy||!snapshotFresh.current) return;
    return registerAiSnapshot("direction.returntimeline",()=>({
      id:"direction.returntimeline",
      title:"回归轴（太阳/月亮返照年表）",
      sourceSignature:signature,
      text:!snapshotFresh.current||currentKey.current!==requestKey?"" : [
        `${resultRange.startYear} 年起 ${visibleRows.length} 年：`,
        ...visibleRows.map(r=>`${r.year} 年 太阳返照 ${r.solarDatetime||"—"}（上升 ${fmtDegree(r.solarAsc)}）；首个月亮返照 ${r.lunarDatetime||"—"}（上升 ${fmtDegree(r.lunarAsc)}）`),
      ].join(String.fromCharCode(10)),
    }));
  },[visibleRows,resultRange,busy,signature]);

  const endYear=startYear<0&&startYear+count-1>=0?startYear+count:startYear+count-1;
  const stale=shownRows.length>0&&(!validRange||busy||resultKey!==requestKey||!!error);
  const settingsPanel=<header data-workbench-settings="" className="balbillus-head return-timeline-head">
      <h3>回归轴 <small>太阳 / 月亮返照时间轴 · {validRange?`${startYear} – ${endYear} 年`:'请输入有效年份与年数'}</small></h3>
      <p>逐年列出太阳返照的时刻、该年第一次月亮返照的时刻，以及两张返照盘各自的上升。改起始年或年数即重算。</p>
      <div className="return-timeline-controls">
        <label>起始年<ShadcnInput unstyled aria-label="回归轴起始年" type="number" min={-12999} max={16799} step={1}
          value={startYearText} onChange={e=>setStartYearText(e.target.value)}/></label>
        <label>年数<ShadcnInput unstyled aria-label="回归轴年数" type="number" min={1} max={40} step={1}
          value={countText} onChange={e=>setCountText(e.target.value)}/></label>
      </div>
    </header>;
  const status=<>
    {stale&&<p className="return-timeline-status" role="status">{!validRange?'区间无效，显示上次结果':error?'更新失败，显示上次结果':'更新中，显示上次结果'}</p>}
    {hasBirth&&validRange&&!shownRows.length&&!error&&(busy||resultSource!==sourceKey)&&<TechniqueSkeleton layout="timeline" scope="stage" label="回归轴" action="计算" />}
    {!hasBirth&&<p role="status">需要真实本命出生日期，不能从固定年份表模拟返照时间轴。</p>}
    {error&&<div className="return-timeline-error"><p role="alert">{error}</p>
      {hasBirth&&validRange&&!busy&&<ShadcnButton unstyled type="button" onClick={()=>{void calculate(true);}}>重试计算</ShadcnButton>}</div>}
  </>;
  const desktopResults=<div className="direction-return-card">
    <h3>太阳/月亮返照时间轴</h3>
    {shownRows.length>0&&
      <SharedTable density="compact" containerProps={{"className":"desktop-table-container","style":{maxHeight:'min(70vh, 850px)',overflow:"auto"}}} className="xuanyu-pd-pixel-table" aria-label="太阳月亮返照时间轴">
        <thead><tr>
          <th>年份</th><th>太阳返照</th><th>首个月亮返照</th><th>太阳返照上升</th><th>月亮返照上升</th>
        </tr></thead>
        <tbody>{shownRows.map((row,i)=>{
          const isCurrentYear = row.year === currentYear;
          return (
          <tr key={row.year} className={`${i%2===1?'odd-row':''}${isCurrentYear?' is-current-year direction-current-row-anchor':''}`.trim()}>
            <th className="xy-telemetry-num">
              <span className="return-timeline-year-cell">
                <span>{row.year}</span>
                {isCurrentYear && <span className="direction-current-pill">今年</span>}
              </span>
            </th>
            <td className="xy-telemetry-num">{row.solarDatetime||'—'}</td>
            <td className="xy-telemetry-num">{row.lunarDatetime||'—'}</td>
            <td className="xy-telemetry-num">{fmtDegree(row.solarAsc)}</td>
            <td className="xy-telemetry-num">{fmtDegree(row.lunarAsc)}</td>
          </tr>);
        })}</tbody>
      </SharedTable>
    }
    </div>;
  const mobileResults=shownRows.length>0&&<section className="return-timeline-mobile-years" aria-label="逐年返照结果">
    {shownRows.map(row=>{
      const isCurrentYear = row.year === currentYear;
      return <article key={row.year} className={`return-timeline-mobile-year${isCurrentYear?' is-current-year':''}`}>
      <h4 className="return-timeline-mobile-year-head"><span>{row.year} 年</span>{isCurrentYear && <span className="direction-current-pill">今年</span>}</h4>
      <div className="return-timeline-mobile-pair">
        <div><span>太阳返照</span><strong className="xy-telemetry-num">{row.solarDatetime||'—'}</strong><small className="xy-telemetry-num">上升 {fmtDegree(row.solarAsc)}</small></div>
        <div><span>首个月亮返照</span><strong className="xy-telemetry-num">{row.lunarDatetime||'—'}</strong><small className="xy-telemetry-num">上升 {fmtDegree(row.lunarAsc)}</small></div>
      </div>
    </article>;
    })}
  </section>;
  return <section className="technique-sub-panel direction-return-timeline" aria-label="回归轴太阳月亮返照时间轴" aria-busy={busy}>
    <ResponsiveWorkbench title="回归轴" className="direction-return-timeline-workbench" overlayClassName="return-timeline-mobile-overlay"
      settings={settingsPanel} details={supplement} detailsLabel="其他返照" showDetails={!!supplement}
      stage={<><div className="return-timeline-mobile-summary"><h3>太阳 / 月亮返照</h3><p>{validRange?`${startYear} – ${endYear} 年`:'请输入有效年份与年数'}</p></div>{status}{mobileResults}</>}
      desktopContent={<>{supplement}{settingsPanel}{status}{desktopResults}</>}/>
  </section>;
}
