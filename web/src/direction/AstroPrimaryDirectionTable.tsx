import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import {sourceSignature} from '../ai/sourceIdentity';
import React, { useState, useMemo, useEffect, useRef, useContext } from 'react';
import {createPortal} from 'react-dom';
import {XQModal} from '../components/xq-ui';
import {Icon} from '../design/icons';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import {TechniqueVisibility} from '../pages/technique/TechniqueVisibility';
import '../components/workbench/responsive-workbench.css';
import { primaryVisibleRows } from './primaryDirectionVisibility';
import {loadDirectionCalculation} from './directionCalculationCache';
import {buildVerifiedAstroRadix} from '../renderers/astroOriginalRadixParams';
import {readOriginalPdSettings} from './pdOriginalSettings';
import {writePdSession} from './pdSettingsSession';
import {effectivePdAspectSide,supportsPdAspectSide,type PdAspectSide} from './pdAspectSide';
import {pdPointOptionParams,supportsPdPointOptions} from './pdPointOptions';
import {effectivePdTradConverse,supportsPdTradConverse} from './pdTradConverse';
import {effectivePdAspectLatitude,supportsPdAspectLatitude,normalizePdAspectLatitude} from './pdAspectLatitude';
import {hasMundaneGeometryChoice} from './pdProjectionChoices';
import {parsePdCustomTerms,readSavedPdCustomTerms,savePdCustomTerms} from './pdOriginalCustomTerms';
import {
  PD_SCHOOL_PRESETS,
  PD_OPTIONAL_COLUMNS,
  pdPresetOf,
} from './directionConstants';
import {
  type PdEventRow,
  type PdQueryParams,
  fetchPrimaryDirections,
  formatPdOrbRange,
} from './primaryDirectionEngine';
import { PdToolbar } from './components/PdToolbar';
import { PdFilterStrip } from './components/PdFilterStrip';
import { PdTableView } from './components/PdTableView';
import { PdCardsView } from './components/PdCardsView';
// [AI 挂载 task-19] 主限法 'primarydirect' 模块快照（AstroDirectMain.js:1287 buildPrimaryDirectSnapshotText
// → saveModuleAISnapshot('primarydirect')）。正文由本地实现的 builder 产出，落本仓快照仓库。
import { savePrimaryDirectSnapshotFor } from '../ai/original/astro/primaryDirectPersist';
import { invalidateTechniqueSnapshot } from '../ai/techniqueSnapshots';
import { PdPaginationBar } from './components/PdPaginationBar';
import {AstroPrimaryDirectedEventPanel} from './AstroPrimaryDirectedEventPanel';
import {AstroPrimaryEventTimeline} from './AstroPrimaryEventTimeline';
import {originalPrimaryAxisYears,readOriginalPrimaryAxisOverride} from './astroPrimaryTimelineLayout';
import {primaryNatalKey,primaryEventPdOptions,writePrimaryEvent,clearPrimaryEvent} from './primaryEventSelection';
import {primaryColumnMatch} from './pdOriginalTable';
import {originalPrimaryPickRow,originalPrimarySourceIdOfBody} from
 './astroPrimaryOriginalPicking';
import {usePdTableLens} from './usePdTableLens';
import {usePdTablePoles} from './usePdTablePoles';
import {
  PdLensPopover,
  PdExtensionModal,
  PdColumnModal,
  PdMobileFilterDrawer,
} from './components/PdModals';

interface Props {
  chartParams?: any;
  chart?: any;
}

const PD_COLUMNS_KEY='horosa.pd.columns.v1';
const PD_ORB_KEY='horosa.pd.orb.v1';
const PD_PAGE_SIZE_KEY='horosa.pd.pageSize';
const PD_PAGE_SIZES=[20,50,100,200];
function readVisibleColumns():string[]{
  try{
    const raw=localStorage.getItem(PD_COLUMNS_KEY);
    if(raw){
      const value=JSON.parse(raw);
      if(Array.isArray(value)){
        const allowed=PD_OPTIONAL_COLUMNS.map(c=>c.key);
        return value.filter((key):key is string=>typeof key==='string'&&allowed.includes(key));
      }
    }
  }catch{}
  return PD_OPTIONAL_COLUMNS.filter(c=>c.core).map(c=>c.key);
}
function readOrbYears():number{
  try{
    const value=Number(localStorage.getItem(PD_ORB_KEY));
    if(Number.isFinite(value)&&value>0&&value<=10)return value;
  }catch{}
  return 0.25;
}
function readPageSize():number{
  try{
    const value=parseInt(localStorage.getItem(PD_PAGE_SIZE_KEY)||'',10);
    if(PD_PAGE_SIZES.includes(value))return value;
  }catch{}
  return 50;
}
function saveDisplaySetting(key:string,value:string){
  try{localStorage.setItem(key,value);}catch{}
}

// Preserve pending user edits within one natal chart, but restore the next
// chart's source PD parameters atomically on chart switch. Changing the key
// remounts all settings before the auto-request effect runs, never mixing the
// previous chart's projection or terms table with the new chart's birth data.
export function AstroPrimaryDirectionTable(props:Props){
  const source=props.chart?.params||props.chart?.result?.params||props.chartParams;
  const settings=readOriginalPdSettings(props.chart,props.chartParams);
  const key=JSON.stringify([primaryNatalKey(source),settings,props.chart?.id??null]);
  return <AstroPrimaryDirectionBody key={key} {...props}/>;
}
function AstroPrimaryDirectionBody({ chartParams,chart }: Props) {
  const phone=useCompactViewport('(max-width: 767px)');
  const visible=useContext(TechniqueVisibility);
  const [mobilePanel,setMobilePanel]=useState<'timeline'|'event'|null>(null);
  const timelineButton=useRef<HTMLButtonElement>(null);
  const eventButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(!phone||!visible)setMobilePanel(null);},[phone,visible]);
  // ── 随盘主限参数：新本命挂载时优先恢复记录，不再强制写入 UI 默认。 ──
  const [saved] = useState(() => readOriginalPdSettings(chart,chartParams));
  const [pdPreset, setPdPreset] = useState<string>(saved.pdPreset);
  const [pdProjection, setPdProjection] = useState<string>(saved.pdProjection);
  const [pdGeometry,setPdGeometry]=useState<'improved'|'classic'>(saved.pdGeometry);
  const [pdFrame, setPdFrame] = useState<string>(saved.pdFrame);
  const [pdFramework,setPdFramework]=useState<string>(saved.pdFramework);
  const [pdTimeKey, setPdTimeKey] = useState<string>(saved.pdTimeKey);
  const [pdTimeKeyCustom,setPdTimeKeyCustom]=useState<number|null>(saved.pdTimeKeyCustom);
  const [pdType, setPdType] = useState<number>(saved.pdtype);
  const [pdDirect, setPdDirect] = useState<boolean>(saved.pdDirect);
  const [pdConverse, setPdConverse] = useState<boolean>(saved.pdConverse);
  const [pdAspectSide,setPdAspectSide]=useState<PdAspectSide>(saved.pdAspectSide);
  const [pdPointOptions,setPdPointOptions]=useState(saved.pdPointOptions);
  const [pdPromAspectLat,setPdPromAspectLat]=useState(saved.pdPromAspectLat);
  const [pdTradConverse,setPdTradConverse]=useState(saved.pdTradConverse);
  const pointOptionsSupported=supportsPdPointOptions(pdType,pdFramework,pdProjection,pdFrame);
  const tradConverseSupported=supportsPdTradConverse(pdType,pdFramework,pdProjection,pdFrame);
  const aspectSideSupported=supportsPdAspectSide(pdType,pdFramework,pdProjection,pdFrame);
  const aspectLatitudeSupported=supportsPdAspectLatitude(pdType,pdFramework,pdProjection);
  const activeAspectSide=effectivePdAspectSide(pdAspectSide,pdType,pdFramework,pdProjection,pdFrame);
  const [pdYears, setPdYears] = useState<number>(saved.pdYears);
  const [pdYearDays,setPdYearDays]=useState<0|1>(saved.pdYearDays);
  const [pdSolarArcRegressive,setPdSolarArcRegressive]=useState(saved.pdSolarArcRegressive);
  // The sphere timeline may request a different range from the event table.
  const [axisYearsOverride,setAxisYearsOverride]=useState<number|null>(
    readOriginalPrimaryAxisOverride);


  // 扩展选项
  const [pdSignificators, setPdSignificators] = useState<string[]>(saved.pdSignificators);
  const [pdPromissorTypes, setPdPromissorTypes] = useState<string[]>(saved.pdPromissorTypes);
  const [pdAntiscia, setPdAntiscia] = useState<boolean>(saved.pdAntiscia);
  const [pdTerms, setPdTerms] = useState<boolean>(saved.pdTerms);
  const [pdParallel, setPdParallel] = useState<boolean>(saved.pdParallel);
  const [pdRaptParallel, setPdRaptParallel] = useState<boolean>(saved.pdRaptParallel);
  const activeRaptParallel=pdType===1&&pdRaptParallel;
  useEffect(()=>{
    if(pdGeometry==='classic'&&!hasMundaneGeometryChoice(pdProjection,{pdtype:pdType,pdFrame,pdParallel})){
      setPdGeometry('improved');
    }
  },[pdGeometry,pdProjection,pdType,pdFrame,pdParallel]);
  const [termsVariant, setTermsVariant] = useState<number>(saved.termsVariant);
  const [customTermsDraft,setCustomTermsDraft]=useState(()=>readSavedPdCustomTerms(chart,chartParams));

  // 列配置
  const [visibleCols, setVisibleColsState] = useState<string[]>(readVisibleColumns);
  const [orbYears, setOrbYearsState] = useState<number>(readOrbYears);
  const setVisibleCols=(value:string[])=>{
    setVisibleColsState(value);saveDisplaySetting(PD_COLUMNS_KEY,JSON.stringify(value));
  };
  const setOrbYears=(value:number)=>{
    setOrbYearsState(value);saveDisplaySetting(PD_ORB_KEY,String(value));
  };

  // 弹窗状态
  const [extModalOpen, setExtModalOpen] = useState<boolean>(false);
  const [colModalOpen, setColModalOpen] = useState<boolean>(false);

  // 移动端专用视图
  const [mobileViewMode, setMobileViewMode] = useState<'cards' | 'table'>('cards');
  const showCards = phone && mobileViewMode === 'cards';
  const [mobileFilterOpen, setMobileFilterOpen] = useState<boolean>(false);

  // 数据集状态
  const [loading, setLoading] = useState<boolean>(false);
  const requestSeqRef=useRef(0);
  useEffect(()=>()=>{requestSeqRef.current++;},[]);
  const [rows, setRows] = useState<PdEventRow[]>([]);
  const [appliedQuery,setAppliedQuery]=useState<PdQueryParams|null>(null);
  // The controls are a draft. Compare against the actual applied settings,
  // rather than keeping a sticky flag after a user restores the old values.
  const [appliedSignature,setAppliedSignature]=useState<string|null>(null);
  const draftSignature=JSON.stringify({
    pdProjection,pdGeometry,pdFrame,pdFramework,pdTimeKey,pdTimeKeyCustom,pdType,
    pdDirect,pdConverse,pdAspectSide,pdPointOptions,pdPromAspectLat,pdTradConverse,pdYears,pdYearDays,pdSolarArcRegressive,pdSignificators,pdPromissorTypes,
    pdAntiscia,pdTerms,pdParallel,pdRaptParallel:activeRaptParallel,termsVariant,
    customTerms:termsVariant===4&&(pdTerms||pdFramework==='bounds'||pdType===2||pdType===3)
      ?customTermsDraft:null,
  });
  const dirty=appliedSignature===null||draftSignature!==appliedSignature;
  const lens=usePdTableLens(appliedQuery);
  const poles=usePdTablePoles(appliedQuery,visibleCols.includes('pole'));
  const [appliedNatalKey,setAppliedNatalKey]=useState<string|null>(null);
  const [selectedRow,setSelectedRow]=useState<PdEventRow|null>(null);
  useEffect(()=>{if(!selectedRow&&mobilePanel==='event')setMobilePanel(null);},[selectedRow,mobilePanel]);
  const [autoPlayToken,setAutoPlayToken]=useState(0);
  const [, setIsOfflineEngine] = useState<boolean>(false);
  const [calcError, setCalcError] = useState<string | null>(null);

  // An edit supersedes an in-flight calculation, even when the prior applied
  // table remains visible. A late response must not mark a new draft synced.
  const setDirty=(next:boolean)=>{
    if(next){
      requestSeqRef.current++;
      setLoading(false);
      if(selectedRow)invalidateTechniqueSnapshot('primarydirchart',sourceSignature(chart));
      setSelectedRow(null);
      clearPrimaryEvent();
    }
  };

  // 筛选与分页
  const [aspectFilter, setAspectFilter] = useState<string>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [promFilters,setPromFilters]=useState<string[]>([]);
  const [sigFilters,setSigFilters]=useState<string[]>([]);
  const [dateFilter,setDateFilter]=useState('');
  const clearColumnFilters=()=>{setPromFilters([]);setSigFilters([]);setDateFilter('');};
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<number>(readPageSize);
  const setPageSize=(value:number)=>{
    setPageSizeState(value);saveDisplaySetting(PD_PAGE_SIZE_KEY,String(value));
  };

  // 流派预设切换联动
  const handlePresetChange = (presetKey: string) => {
    setPdPreset(presetKey);
    const p = PD_SCHOOL_PRESETS[presetKey];
    if (p) {
      setPdProjection(p.pdProjection);
      setPdFrame(p.pdFrame);
      setPdFramework(p.pdFramework);
      setPdType(p.pdtype);
      setPdDirect(p.pdDirect === 1);
      setPdConverse(p.pdConverse === 1);
      setPdTimeKey(p.pdTimeKey);
      setPdParallel(p.pdParallel === 1);
      setPdPromAspectLat(normalizePdAspectLatitude(p.pdPromAspectLat));
      setDirty(true);
    }
  };

  // 单独修改维度时自动反查预设
  const checkPresetSync = (overrides: any = {}) => {
    const current = {
      pdProjection,
      pdFrame,
      pdtype: pdType,
      pdFramework,
      pdDirect: pdDirect ? 1 : 0,
      pdConverse: pdConverse ? 1 : 0,
      pdTimeKey,
      pdParallel: pdParallel ? 1 : 0,
      pdPromAspectLat,
      ...overrides,
    };
    const hit = pdPresetOf(current);
    setPdPreset(hit);
    setDirty(true);
  };

  // 执行计算
  const loadPdData = async (bypass = false) => {
    const requestSeq=++requestSeqRef.current;
    const requestSignature=draftSignature;
    setLoading(true);
    setCalcError(null);
    if(selectedRow)invalidateTechniqueSnapshot('primarydirchart',sourceSignature(chart));
    setSelectedRow(null);
    clearPrimaryEvent();
    try {
      // Source-of-truth for PD must be the already calculated natal chart,
      // including geographic DMS, zodiac, house and original advanced options.
      if(!chart?.result?.chart&&!chart?.chart){
        throw Error('当前没有真实出生星盘；请先用本命资料完成占星排盘。');
      }
      const verified=buildVerifiedAstroRadix(chart,chartParams);
      if(!verified.hasBirth){
        const hasRealCoordinate=(x:unknown)=>x!==undefined&&x!==null&&
          String(x).trim()!=="";
        if(!hasRealCoordinate(verified.params.lat)||!hasRealCoordinate(verified.params.lon)){
          throw Error('主限计算缺少真实经纬度，不能使用默认地理坐标。');
        }
        throw Error(verified.reason||'出生星盘尚未经过原生计算；主限年表禁止默认占位数据。');
      }
      const qry: PdQueryParams = {
        ...verified.params,
        date:verified.params.date,time:verified.params.time,
        zone:verified.params.zone,lat:verified.params.lat,lon:verified.params.lon,
        pdMethod:saved.pdMethod,
        pdProjection,
        pdGeometry,
        pdAspectSide:activeAspectSide,
        pdPromAspectLat:effectivePdAspectLatitude(pdPromAspectLat,pdType,pdFramework,pdProjection),
        pdTradConverse:effectivePdTradConverse(pdTradConverse,pdType,pdFramework,pdProjection,pdFrame),
        ...pdPointOptionParams(pdPointOptions,pointOptionsSupported),
        pdFrame,
        pdTimeKey,
        pdFramework,
        pdYearDays,
        pdSolarArcRegressive:pdSolarArcRegressive?1:0,
        pdTimeKeyCustom: pdTimeKey==='User'&&pdTimeKeyCustom!=null?pdTimeKeyCustom:undefined,
        pdYears,
        pdtype: pdType,
        pdDirect: pdDirect ? 1 : 0,
        pdConverse: pdConverse ? 1 : 0,
        pdAntiscia: pdAntiscia ? 1 : 0,
        pdTerms: pdTerms ? 1 : 0,
        pdParallel: pdParallel ? 1 : 0,
        pdRaptParallel: activeRaptParallel ? 1 : 0,
        pdSignificators,
        pdPromissorTypes,
        termsVariant,
      };
      if((pdTerms||pdFramework==='bounds'||pdType===2||pdType===3)&&termsVariant===4){
        const custom=parsePdCustomTerms(customTermsDraft);
        qry.customTermsDay=custom.day;
        if(custom.night)qry.customTermsNight=custom.night;
        else qry.customTermsNight=null;
        // Shared original WP-7 storage for subsequent charts, after validation.
        savePdCustomTerms(custom);
      }
      if(!qry.date || !qry.time || !qry.zone ||
        qry.lat===undefined || qry.lon===undefined){
        throw Error('主限计算需要真实本命时间、时区及经纬度。');
      }
      const res = await loadDirectionCalculation(chart?.calculationId,'predictive:primary_direction',qry,
        ()=>fetchPrimaryDirections(qry),{bypass,cacheable:value=>!value.error&&Array.isArray(value.rows)});
      if(requestSeq!==requestSeqRef.current)return;
      if(!res.error)writePdSession(verified.params,{...qry,pdAspectSide,pdTradConverse,pdPromAspectLat,...pdPointOptions},res.rows.length);
      setRows(primaryVisibleRows(res.rows, qry));
      setAppliedQuery(qry);
      setAppliedNatalKey(primaryNatalKey(verified.params));
      setSelectedRow(null);
      clearPrimaryEvent();
      setIsOfflineEngine(res.isOffline);
      if (res.error) {
        setAppliedSignature(null);
        setCalcError(res.error);
      } else {
        setCalcError(null);
        setAppliedSignature(requestSignature);
        clearColumnFilters();
      }
      setPage(1);
    } catch (err: any) {
      if(requestSeq!==requestSeqRef.current)return;
      setAppliedSignature(null);
      setCalcError(err?.message || '主限推运计算请求失败，服务暂不可用');
      setRows([]);
      setAppliedQuery(null);
      setAppliedNatalKey(null);
      setSelectedRow(null);
      clearPrimaryEvent();
    } finally {
      if(requestSeq===requestSeqRef.current)setLoading(false);
    }
  };

  // A saved sphere range belongs to the timeline only. Keep the table's
  // request, applied settings and AI snapshot tied to the toolbar year count.
  // Only issue a second native request when the timeline needs a different range.
  const timelineYears=originalPrimaryAxisYears(axisYearsOverride,appliedQuery?.pdYears??pdYears);
  const timelineQuery=useMemo(()=>appliedQuery?{...appliedQuery,pdYears:timelineYears}:null,
    [appliedQuery,timelineYears]);
  const timelineKey=timelineQuery?JSON.stringify(timelineQuery):null;
  const separateTimeline=!!timelineQuery&&timelineYears!==appliedQuery?.pdYears;
  const [timelineResult,setTimelineResult]=useState<{
    key:string;rows:PdEventRow[];error?:string
  }|null>(null);
  const [timelineRevision,setTimelineRevision]=useState(0);
  useEffect(()=>{
    if(!timelineQuery||!timelineKey||!separateTimeline||dirty||loading||calcError){
      setTimelineResult(null);
      return;
    }
    setTimelineResult(null);
    let current=true;
    void loadDirectionCalculation(chart?.calculationId,'predictive:primary_direction_timeline',timelineQuery,
      ()=>fetchPrimaryDirections(timelineQuery),{cacheable:value=>!value.error}).then(result=>{
      if(current)setTimelineResult({key:timelineKey,
        rows:result.error?[]:primaryVisibleRows(result.rows,timelineQuery),error:result.error});
    });
    return()=>{current=false;};
  },[chart?.calculationId,timelineKey,separateTimeline,dirty,loading,calcError,timelineRevision]);
  const timelinePending=separateTimeline&&timelineResult?.key!==timelineKey;
  const timelineError=separateTimeline&&timelineResult?.key===timelineKey?timelineResult.error:null;
  const timelineRows=dirty||loading||calcError?[]:separateTimeline
    ?timelineResult?.key===timelineKey&&!timelineError?timelineResult.rows:[]
    :rows;

  // [AI 挂载 task-19] 拿到真实原生主限行后「出表即存」'primarydirect' 快照。
  // 只在真实查询完成且与当前设置一致时写，保留但不使用旧记录。
  useEffect(() => {
    if (dirty || loading || calcError || !rows.length || !appliedQuery) {
      invalidateTechniqueSnapshot('primarydirect',sourceSignature(chart));
      return;
    }
    savePrimaryDirectSnapshotFor({
      rows,
      chart,
      params: appliedQuery as any,
      birthParams: { ...(chartParams || {}) },
    });
  }, [dirty, loading, calcError, rows, appliedQuery, chart, chartParams]);

  // PD arcs depend on place, zone, zodiac and original house/ayanamsa,
  // not merely the natal date/time. Do not show stale results after the
  // baseline is edited without changing the birthday.
  useEffect(() => {
    loadPdData();
  }, [chart?.calculationId, chart?.params, chartParams?.date, chartParams?.time,
    chartParams?.zone, chartParams?.lat, chartParams?.latitude,
    chartParams?.lon, chartParams?.longitude, chartParams?.hsys,
    chartParams?.zodiacal,chartParams?.siderealAyanamsa,chartParams?.ad]);

  // Row numbers belong to each response; compare the actual event when
  // connecting a table row to a separately calculated timeline row.
  const sameEvent=(a:PdEventRow,b:PdEventRow)=>a.degree===b.degree&&
    a.date===b.date&&a.promittorId===b.promittorId&&
    a.significatorId===b.significatorId&&a.category===b.category;
  const selectedTableSeq=selectedRow?rows.find(row=>sameEvent(row,selectedRow))?.seq:undefined;
  const selectedTimelineSeq=selectedRow?timelineRows.find(row=>sameEvent(row,selectedRow))?.seq:undefined;

  const chooseEvent=(row:PdEventRow,autoPlay=false)=>{
    if(!appliedQuery||!appliedNatalKey||loading||dirty||!Number.isFinite(row.degree)||!row.date)return false;
    writePrimaryEvent({
      degree:row.degree,date:row.date,
      promittorId:row.promittorId,significatorId:row.significatorId,
      natalKey:appliedNatalKey,
      frame:appliedQuery.pdFrame||"alcabitius",
      projection:appliedQuery.pdProjection||"ptolemy",
      timeKey:appliedQuery.pdTimeKey||"Ptolemy",
      category:row.category,
      pdOptions:primaryEventPdOptions(appliedQuery),
    });
    setSelectedRow(row);
    setAutoPlayToken(autoPlay?t=>t+1:0);
    return true;
  };
  const openEventFromList=(row:PdEventRow)=>{
    if(chooseEvent(row)&&phone)setMobilePanel("event");
  };

  const sourcePointIds=useMemo(()=>{
   // Only native natal bodies plus original event IDs from this exact
   // computed table. Never derive unrequested aspects or fake positions.
   const chartBodies=chart?.result?.chart?.objects||chart?.chart?.objects||[];
   const ids=new Set<string>();
   for(const point of chartBodies){
    if(typeof point?.id==="string"&&typeof point?.lon==="number"&&
       Number.isFinite(point.lon))ids.add(originalPrimarySourceIdOfBody(point.id));
   }
   for(const row of [...rows,...timelineRows])for(const id of
     [row.promittorId,row.significatorId]){
    if(typeof id==="string"&&!/^(?:MP|RP)_/.test(id))ids.add(id);
   }
   return [...ids].filter(Boolean);
  },[rows,timelineRows,chart]);
  const pickRealPrimaryPoint=(id:string):boolean=>{
   if(dirty||loading||!!calcError)return false;
   const row=originalPrimaryPickRow(timelineRows,id,selectedRow?.ageNum)||
     originalPrimaryPickRow(rows,id,selectedRow?.ageNum);
   if(!row)return false;
   chooseEvent(row,true);
   let index=filteredRows.findIndex(r=>sameEvent(r,row));
   if(index<0){
    index=rows.findIndex(r=>sameEvent(r,row));
    if(index>=0){setAspectFilter("all");setSearchKeyword("");clearColumnFilters();}
   }
   if(index>=0)setPage(Math.floor(index/pageSize)+1);
   return true;
  };

  // 影响期属于展示选项；变更只重算显示区间，不发起 Rust 星历请求。
  const displayRows = useMemo(() => (loading||calcError ? [] : rows).map((row) => ({
    ...row,
    orbRange: formatPdOrbRange(row.date, orbYears),
    pole: (()=>{const body=row.significatorId.split('_')[1],value=poles?.[body];
      return typeof value==='number'&&Number.isFinite(value)?`${value.toFixed(2)}°`:'—';})(),
  })), [rows, orbYears,poles,loading,calcError]);

  // 筛选后的数据集
  const filteredRows = useMemo(() => {
    return displayRows.filter((r) => {
      // 相位筛选
      if (aspectFilter !== 'all') {
        if (aspectFilter === '0' && r.aspectGlyph !== '☌') return false;
        if (aspectFilter === '60' && r.aspectGlyph !== '✶') return false;
        if (aspectFilter === '90' && r.aspectGlyph !== '□') return false;
        if (aspectFilter === '120' && r.aspectGlyph !== '△') return false;
        if (aspectFilter === '180' && r.aspectGlyph !== '☍') return false;
        if (aspectFilter === 'dexter' && r.aspectHand !== 'dexter') return false;
        if (aspectFilter === 'sinister' && r.aspectHand !== 'sinister') return false;
        if (aspectFilter === 'antiscia' && r.aspectGlyph !== '映' && r.aspectGlyph !== '反') return false;
      }
      if(promFilters.length&&!promFilters.some(value=>primaryColumnMatch(value,r.promittorId)))return false;
      if(sigFilters.length&&!sigFilters.some(value=>primaryColumnMatch(value,r.significatorId)))return false;
      if(dateFilter&&!r.date.toLowerCase().includes(dateFilter.toLowerCase()))return false;
      // 关键字搜索
      if (searchKeyword.trim()) {
        const kw = searchKeyword.trim().toLowerCase();
        const text = `${r.promittorText} ${r.significatorText} ${r.date} ${r.age}`.toLowerCase();
        if (!text.includes(kw)) return false;
      }
      return true;
    });
  }, [displayRows, aspectFilter, promFilters, sigFilters, dateFilter, searchKeyword]);

  // 当前页数据
  const total = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  // 年龄快捷跳跃
  const handleJumpAge = (targetAge: number) => {
    const targetIdx = filteredRows.findIndex((r) => r.ageNum >= targetAge);
    if (targetIdx >= 0) {
      const targetPage = Math.floor(targetIdx / pageSize) + 1;
      setPage(targetPage);
    }
  };

  const extCount =
    pdSignificators.length +
    pdPromissorTypes.length +
    (pdAntiscia ? 1 : 0) +
    (pdTerms ? 1 : 0) +
    (pdParallel ? 1 : 0) +
    (activeRaptParallel ? 1 : 0) +
    (pdAspectSide!==0 ? 1 : 0) +
    (pdPromAspectLat!==0 ? 1 : 0) +
    (!pdTradConverse ? 1 : 0) +
    Object.values(pdPointOptions).filter(Boolean).length +
    (pdYearDays!==0 ? 1 : 0) +
    (pdSolarArcRegressive ? 1 : 0);

  const eventPanel=selectedRow&&!dirty&&!loading&&!calcError&&<AstroPrimaryDirectedEventPanel chart={chart} chartParams={chartParams} showEventSky autoPlayToken={autoPlayToken}
    sourcePointIds={sourcePointIds} onPickSource={pickRealPrimaryPoint}/>;
  const timelinePanel=<><AstroPrimaryEventTimeline
        rows={timelineRows} selectedSeq={selectedTimelineSeq}
        params={timelineQuery} axisYears={timelineYears}
        baseYears={pdYears} axisYearsOverride={axisYearsOverride}
        onAxisYearsChange={next=>{
         if(next===axisYearsOverride)return;
         setAxisYearsOverride(next);
         try{
          if(next===null)localStorage.removeItem("horosa.pdsphere.axisYears");
          else localStorage.setItem("horosa.pdsphere.axisYears",String(next));
         }catch{}
         if(selectedRow)invalidateTechniqueSnapshot('primarydirchart',sourceSignature(chart));
         setSelectedRow(null);setAutoPlayToken(0);clearPrimaryEvent();
        }}
        disabled={dirty||loading||!appliedQuery||!!calcError||timelinePending||!!timelineError}
        onSelect={(row,autoPlay)=>{
         if(chooseEvent(row,Boolean(autoPlay))&&phone&&autoPlay)setMobilePanel("event");
         let index=filteredRows.findIndex(r=>sameEvent(r,row));
         if(index<0){
          index=rows.findIndex(r=>sameEvent(r,row));
          if(index>=0){setAspectFilter("all");setSearchKeyword("");clearColumnFilters();}
         }
         if(index>=0)setPage(Math.floor(index/pageSize)+1);
        }}/>
       {timelineError&&<p role="alert">时间轴计算失败：{timelineError}
        <ShadcnButton unstyled type="button" onClick={()=>{
          setTimelineResult(null);setTimelineRevision(value=>value+1);
        }}>重试时间轴</ShadcnButton></p>}</>;

  return (
    <div className="horosa-pd-workspace">
     <div className="horosa-pd-result-frame">
      <PdToolbar
        pdFramework={pdFramework}
        setPdFramework={setPdFramework}
        pdPreset={pdPreset}
        handlePresetChange={handlePresetChange}
        pdProjection={pdProjection}
        setPdProjection={setPdProjection}
        pdGeometry={pdGeometry}
        setPdGeometry={setPdGeometry}
        pdParallel={pdParallel}
        pdFrame={pdFrame}
        setPdFrame={setPdFrame}
        pdTimeKey={pdTimeKey}
        setPdTimeKey={setPdTimeKey}
        pdTimeKeyCustom={pdTimeKeyCustom}
        setPdTimeKeyCustom={setPdTimeKeyCustom}
        pdType={pdType}
        setPdType={setPdType}
        pdDirect={pdDirect}
        setPdDirect={setPdDirect}
        pdConverse={pdConverse}
        setPdConverse={setPdConverse}
        pdYears={pdYears}
        setPdYears={setPdYears}
        checkPresetSync={checkPresetSync}
        setDirty={setDirty}
        extCount={extCount}
        extModalOpen={extModalOpen}
        setExtModalOpen={setExtModalOpen}
        colModalOpen={colModalOpen}
        setColModalOpen={setColModalOpen}
        dirty={dirty}
        loading={loading}
        loadPdData={()=>void loadPdData(true)}
        mobileViewMode={mobileViewMode}
        setMobileViewMode={setMobileViewMode}
        setMobileFilterOpen={setMobileFilterOpen}
      />
      {pdFramework==='aspect'&&(pdType===2||pdType===3)&&<p role="note" style={{padding:'5px 12px'}}>
        界限向运（{pdType===2?'顺时针':'逆时针'}）：12个本命对象及轴点 × 相位、60界分界线和映点／反映点，
        按上升时值表求弧；与普通相位主限、独立界行框架不同。在「扩展」中可选择界表版本。
      </p>}
      {(pdTerms||pdFramework==='bounds'||pdType===2||pdType===3)&&termsVariant===4&&<div style={{padding:'8px 12px'}}>
        <label htmlFor="pd-custom-terms-json">自定义界表 JSON（12星座 × 每座5界；night 可省略则昼夜同表）</label>
        <ShadcnTextarea unstyled id="pd-custom-terms-json" aria-label="主限自定义界表JSON"
          rows={5} style={{display:'block',width:'100%',fontFamily:'monospace'}}
          value={customTermsDraft} placeholder='{"day":[[ ["jupiter",6], ["venus",6], ... ], ...],"night":null}'
          onChange={e=>{setCustomTermsDraft(e.target.value);setDirty(true);}}/>
        <small>接受自定义界表档案 JSON；数据不齐或总宽度非30度时明确报错，不回落埃及界。</small>
      </div>}

      {!loading&&!calcError&&appliedQuery?.pdFramework==='bounds'&&<p role="note" aria-label="主限框架说明" className="pd-framework-note">
        界行·分配星框架：应星＝上升 ASC，迫星＝界分界线（斜升差＝上升时间同源口径）。
      </p>}
      {!loading&&!calcError&&appliedQuery?.pdFramework==='release'&&<p role="note" aria-label="主限框架说明" className="pd-framework-note">
        释放框架：应星＝hyleg（五释放位置×昼夜自动选定），迫星＝anareta。释放框架（hyleg-anareta）为古典寿限技术的还原：仅展示定向弧与对应年龄。寿命计算是历史技术，各家规则分歧极大，不应据以预测真实寿命。
      </p>}

      <PdFilterStrip
        aspectFilter={aspectFilter}
        setAspectFilter={setAspectFilter}
        setPage={setPage}
        handleJumpAge={handleJumpAge}
        searchKeyword={searchKeyword}
        setSearchKeyword={setSearchKeyword}
      />

      {/* ── 错误与状态警示条 ── */}
      {calcError && (
        <div
          className="pd-calc-error-banner"
          role="alert"
          style={{
            margin: '12px 0 16px',
            padding: '12px 16px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '8px',
            color: '#fca5a5',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>主限推运计算未连接或服务异常</span>
          </div>
          <div style={{ fontSize: '12.5px', lineHeight: 1.5, opacity: 0.9 }}>{calcError}</div>
          <div style={{ marginTop: '4px' }}>
            <ShadcnButton unstyled
              type="button"
              className="btn btn-sm btn-primary"
              onClick={()=>void loadPdData(true)}
              disabled={loading}
              style={{ fontSize: '12px', padding: '4px 12px' }}
            >
              {loading ? '正在重新连接…' : ' 重试主限计算'}
            </ShadcnButton>
          </div>
        </div>
      )}

       {/* ── 主数据内容区 ── */}
      <div className="horosa-pd-content-body">
        {loading&&!appliedQuery&&!calcError&&<TechniqueSkeleton layout="table" scope="stage" label="主限法" action="计算" />}
        {!showCards && <PdTableView
          mobileViewMode={mobileViewMode}
          visibleCols={visibleCols}
          pagedRows={pagedRows}
          loading={loading}
          orbYears={orbYears}
          allRows={displayRows}
          promFilters={promFilters}
          sigFilters={sigFilters}
          dateFilter={dateFilter}
          onColumnFilter={(column,values)=>{
            if(column==='prom')setPromFilters(values);
            else if(column==='sig')setSigFilters(values);
            else setDateFilter(values[0]||'');
            setPage(1);
          }}
          setActiveLens={lens.setLens}
          onSelect={openEventFromList}
          eventSelectionDisabled={dirty||loading||!appliedQuery||!!calcError}
          selectedSeq={selectedTableSeq}
          legacyDisplay={appliedQuery?.pdProjection==='horosa_legacy'||appliedQuery?.pdMethod==='horosa_legacy'}
        />}

        {showCards && <PdCardsView
          mobileViewMode={mobileViewMode}
          pagedRows={pagedRows}
          loading={loading}
          onSelect={openEventFromList}
          eventSelectionDisabled={dirty||loading||!appliedQuery||!!calcError}
          selectedSeq={selectedTableSeq}
          legacyDisplay={appliedQuery?.pdProjection==='horosa_legacy'||appliedQuery?.pdMethod==='horosa_legacy'}
        />}
      </div>

      <PdPaginationBar
        total={total}
        currentPage={currentPage}
        totalPages={totalPages}
        setPage={setPage}
        pageSize={pageSize}
        setPageSize={setPageSize}
      />
     </div>

     {!phone&&eventPanel}
     {!phone&&timelinePanel}
     {phone&&visible&&createPortal(<div className="xy-mobile-workbench-dock" role="group" aria-label="主限法操作">
       <ShadcnButton unstyled ref={timelineButton} type="button" aria-label="主限法时间轴" aria-haspopup="dialog"
        aria-expanded={mobilePanel==='timeline'} onClick={()=>setMobilePanel('timeline')}><Icon name="list" size={18}/><span>时间轴</span></ShadcnButton>
       {eventPanel&&<ShadcnButton unstyled ref={eventButton} type="button" aria-label="主限法事件盘" aria-haspopup="dialog"
        aria-expanded={mobilePanel==='event'} onClick={()=>setMobilePanel('event')}><Icon name="list" size={18}/><span>事件盘</span></ShadcnButton>}
      </div>,document.body)}
     {phone&&<>
      <XQModal keepMounted title="主限法时间轴" className="xy-mobile-workbench-overlay primary-mobile-overlay"
       open={visible&&mobilePanel==='timeline'} finalFocus={()=>visible?timelineButton.current:null}
       onClose={()=>setMobilePanel(null)}>{timelinePanel}</XQModal>
      <XQModal keepMounted title="主限法事件盘" className="xy-mobile-workbench-overlay primary-mobile-overlay"
       open={visible&&mobilePanel==='event'&&Boolean(eventPanel)} finalFocus={()=>visible?eventButton.current:null}
       onClose={()=>setMobilePanel(null)}>{eventPanel}</XQModal>
     </>}

      <PdLensPopover activeLens={lens.active} result={lens.result} />

      <PdExtensionModal
        pdTradConverse={pdTradConverse}
        setPdTradConverse={setPdTradConverse}
        tradConverseSupported={tradConverseSupported}
        pdPointOptions={pdPointOptions}
        setPdPointOptions={setPdPointOptions}
        pointOptionsSupported={pointOptionsSupported}
        pdPromAspectLat={pdPromAspectLat}
        setPdPromAspectLat={value=>{setPdPromAspectLat(value);checkPresetSync({pdPromAspectLat:value});}}
        aspectLatitudeSupported={aspectLatitudeSupported}
        pdAspectSide={pdAspectSide}
        setPdAspectSide={setPdAspectSide}
        aspectSideSupported={aspectSideSupported}
        pdFramework={pdFramework}
        pdYearDays={pdYearDays}
        setPdYearDays={setPdYearDays}
        pdTimeKey={pdTimeKey}
        pdProjection={pdProjection}
        pdGeometry={pdGeometry}
        pdSolarArcRegressive={pdSolarArcRegressive}
        setPdSolarArcRegressive={setPdSolarArcRegressive}
        isOpen={extModalOpen}
        onClose={() => setExtModalOpen(false)}
        pdSignificators={pdSignificators}
        setPdSignificators={setPdSignificators}
        pdPromissorTypes={pdPromissorTypes}
        setPdPromissorTypes={setPdPromissorTypes}
        pdAntiscia={pdAntiscia}
        setPdAntiscia={setPdAntiscia}
        pdTerms={pdTerms}
        setPdTerms={setPdTerms}
        termsVariant={termsVariant}
        setTermsVariant={setTermsVariant}
        pdParallel={pdParallel}
        setPdParallel={setPdParallel}
        pdRaptParallel={pdRaptParallel}
        setPdRaptParallel={setPdRaptParallel}
        pdType={pdType}
        setDirty={setDirty}
        onApply={()=>void loadPdData(true)}
      />

      <PdColumnModal
        isOpen={colModalOpen}
        onClose={() => setColModalOpen(false)}
        visibleCols={visibleCols}
        setVisibleCols={setVisibleCols}
        orbYears={orbYears}
        setOrbYears={setOrbYears}
      />

      <PdMobileFilterDrawer
        isOpen={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        pdPreset={pdPreset}
        handlePresetChange={handlePresetChange}
        pdProjection={pdProjection}
        setPdProjection={setPdProjection}
        pdGeometry={pdGeometry}
        setPdGeometry={setPdGeometry}
        pdParallel={pdParallel}
        pdFrame={pdFrame}
        setPdFrame={setPdFrame}
        pdFramework={pdFramework}
        setPdFramework={setPdFramework}
        pdTimeKey={pdTimeKey}
        setPdTimeKey={setPdTimeKey}
        pdTimeKeyCustom={pdTimeKeyCustom}
        setPdTimeKeyCustom={setPdTimeKeyCustom}
        pdType={pdType}
        setPdType={setPdType}
        pdDirect={pdDirect}
        setPdDirect={setPdDirect}
        pdConverse={pdConverse}
        setPdConverse={setPdConverse}
        pdYears={pdYears}
        setPdYears={setPdYears}
        checkPresetSync={checkPresetSync}
        setDirty={setDirty}
        loading={loading}
        onOpenExtension={()=>{setMobileFilterOpen(false);setExtModalOpen(true);}}
        onOpenColumns={()=>{setMobileFilterOpen(false);setColModalOpen(true);}}
        onApply={()=>void loadPdData(true)}
      />
    </div>
  );
}

