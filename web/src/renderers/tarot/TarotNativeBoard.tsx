import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { buildTarotSnapshotText } from "../../ai/tarotSnapshot";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import type { Chart } from "../../types";
import { TarotSidebarSettings } from "./TarotSidebarSettings";
import { TarotCardsStage } from "./TarotCardsStage";
import { TarotLensStage } from "./TarotLensStage";
import { TarotBottomDock } from "./TarotBottomDock";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { STARQUE_SPREADS, sourceDeck, originalDefaults, readNativeStarque,
  sourceTabsFor, sourceSpreadCount,
  type NativeStarqueRequest, type NativeStarqueResult, type StarqueSettings,
  type NativeStarqueTab, nativeEndpoint } from "./starqueNativeContract";
import { sourceDeckHasRealArt } from "./starqueCardArt";
import { DEFAULT_TAROT_SEED_MODE, loadStarqueUiPrefs, persistStarqueUiPrefs } from "./starqueUiPrefs";
import { newEntropySeed, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";
import { saveNativeTarotArchive, loadNativeTarotArchive,
  compareNativeTarotArchive, parseNativeTarotArchive,
  type NativeTarotArchive, type NativeTarotContext } from "./starqueNativeArchive";
import { TarotCardDetailDrawer } from "./TarotCardDetailDrawer";
import { correspondenceView } from "./engine/cardSchema.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveTechniqueSnapshot, invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { liuyaoCoordinate } from "../../platform/coordinateDegrees";
import { CityPickerModal } from "../../components/CityPickerModal";
import type { DivinationMoment } from "../horary/DivinationTimeField";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchLayout } from "../../components/workbench/WorkbenchLayout";
import { XQToastNotice } from "../../components/xq-ui";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import "./tarot-parity.css";

function timeStamp(date:Date) {
  const pad=(n:number)=>String(n).padStart(2,"0");
  return date.getFullYear()+"-"+pad(date.getMonth()+1)+"-"+pad(date.getDate())+" "+
    pad(date.getHours())+":"+pad(date.getMinutes())+":"+pad(date.getSeconds());
}
function sourceCoordinate(value:string, axis:"latitude"|"longitude"):string {
  if (!value.trim()) return "";
  const coordinate=liuyaoCoordinate(value,axis);
  if (coordinate === undefined) return "";
  // Reference geoPatchFromRec uses splitDegree: seconds round first, then
  // the displayed degree/minute and direction form the birth seed.
  const seconds=Math.round(Math.abs(coordinate)*3600);
  const degrees=Math.floor(seconds/3600), minutes=Math.floor((seconds%3600)/60);
  const direction=axis==="latitude"?(coordinate<0?"s":"n"):(coordinate<0?"w":"e");
  return `${degrees}${direction}${String(minutes).padStart(2,"0")}`;
}
function sourceSeed(time:string, chart?:Chart, geo?:{lat:string;lon:string}):string {
  // Original TarotMain.seedFromFields order: name|date|time|lat|lon.
  const [date,clock]=time.split(" ");
  const parts=[chart?.name || "",date || "",clock || "",
    sourceCoordinate(geo?.lat || "","latitude"),sourceCoordinate(geo?.lon || "","longitude")].filter(Boolean);
  return parts.length?parts.join("|"):"horosa-tarot-default";
}
function coordinateText(value:unknown, axis:"latitude"|"longitude"):string {
  const number=liuyaoCoordinate(value,axis);
  return number === undefined ? "" : String(number);
}
function initialTime(chart?:Chart, previous?:Record<string,any>):string {
  if (typeof previous?.castTime === "string" && previous.castTime) return previous.castTime;
  if (chart?.params?.date && chart?.params?.time) {
    const clock=String(chart.params.time);
    return `${chart.params.date} ${/^\d{2}:\d{2}$/.test(clock) ? `${clock}:00` : clock}`;
  }
  try { const now=chartZoneCurrentCivil(new Date(),String(chart?.params?.zone || "")); return `${now.date} ${now.time}`; }
  catch { return timeStamp(new Date()); }
}
function validateContext(context:NativeTarotContext):NativeTarotContext {
  const match=/^(-?\d{4,6}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(context.castTime.trim());
  if(!match) throw new Error("时间格式须为 YYYY-MM-DD HH:mm:ss，无法确认当前时地");
  shiftAstroCivilTime(match[1],match[2],"1m",1); // Validate the civil date and time.
  if(context.lat.trim() && liuyaoCoordinate(context.lat,"latitude")===undefined) throw new Error("请输入有效纬度");
  if(context.lon.trim() && liuyaoCoordinate(context.lon,"longitude")===undefined) throw new Error("请输入有效经度");
  if(context.zone.trim()) chartZoneCurrentCivil(new Date(),context.zone);
  return {...context,castTime:context.castTime.trim(),lat:context.lat.trim(),lon:context.lon.trim(),zone:context.zone.trim()};
}
function nextRandomSeed():string {
  return newEntropySeed(TAROT_ENTROPY_BYTES);
}

function archiveFromChart(raw:any):NativeTarotArchive|null {
  if(raw == null)return null;
  if(!raw.request || !raw.result || raw.version!==1) throw new Error("图表中的塔罗档案格式无效");
  const req=raw.request as NativeStarqueRequest;
  const endpoint=nativeEndpoint(req.deckId);
  const legacyEtteilla=endpoint==="tarot/etteilla-full-report" && !raw.result.endpoint;
  const archive=parseNativeTarotArchive({
    version:1,savedAt:raw.savedAt,request:req,...(raw.formatRevision !== undefined ? {formatRevision:raw.formatRevision} : {}),
    ...(raw.context !== undefined ? {context:raw.context} : {}),
    cardStyle:raw.cardStyle,
    result:legacyEtteilla?{
      endpoint,
      reading:raw.result.reading,
      reportPreview:raw.result.reportPreview,
      reportLevel:"complete-native-report",
    }:raw.result,
  });
  if(archive.context) validateContext(archive.context);
  return archive;
}
export function TarotNativeBoard(props:{chart?:Chart;onUpdate?:(updated:Record<string,unknown>|null)=>void;onSaveCase?:()=>void}) {
  // Input identity excludes result updates, but includes the name used by the seed.
  // A different person must not inherit an in-flight reading or local drafts.
  return <TarotNativeBoardInner key={`${sourceSignature(props.chart)}|${props.chart?.name || ""}`} {...props} />;
}
function TarotNativeBoardInner({chart,onUpdate,onSaveCase}:{
  chart?:Chart;
  onUpdate?:(updated:Record<string,unknown>|null)=>void;
  onSaveCase?:()=>void;
}) {
  const previousChart=(chart?.result as Record<string,any>|undefined)?.tarot;
  const [prefs]=useState(()=>loadStarqueUiPrefs());
  const [archiveState]=useState(()=>{
    try { return {archive:archiveFromChart(previousChart?.nativeSnapshot),error:""}; }
    catch(e) { return {archive:null,error:e instanceof Error?e.message:String(e)}; }
  });
  const chartArchive=archiveState.archive;
  const initialArchiveFault=useRef(archiveState.error);
  const initialDeck=(()=>{
    const candidate=chartArchive?.request.deckId ?? prefs?.deckId ?? (previousChart?.school === "Etteilla" ? "etteilla" :
      previousChart?.school === "Marseille" ? "tdm" :
      previousChart?.school === "Thoth" ? "thoth" :
      previousChart?.school || "rws");
    try {return sourceDeck(candidate).id;} catch {return "rws";}
  })();
  const [deckId,setDeckId]=useState(initialDeck);
  const [spreadId,setSpreadId]=useState(chartArchive?.request.spreadType ||
    (prefs?.deckId===initialDeck ? prefs.spreadId : "three"));
  const [settings,setSettings]=useState<StarqueSettings>(()=>chartArchive?.request.settings || ({
    ...originalDefaults(sourceDeck(initialDeck)),
    ...(prefs?.deckId===initialDeck?prefs.savedSettings:{}),
  }));
  const [questionDraft,setQuestionDraft]=useState(settings.question);
  const [initialPlace]=useState<NativeTarotContext>(()=>chartArchive?.context || ({
    castTime:initialTime(chart,previousChart),
    lat:coordinateText(chart?.params?.latitude,"latitude"),
    lon:coordinateText(chart?.params?.longitude,"longitude"),
    zone:String(chart?.params?.zone || ""),
    cityName:String(previousChart?.coords || chart?.params?.place || chart?.params?.cityName || ""),
    seedMode:chartArchive?"manual":(prefs?.seedMode ?? DEFAULT_TAROT_SEED_MODE),
  }));
  // Only the applied context can seed a reading or describe its saved result.
  const [castTime,setCastTime]=useState(initialPlace.castTime);
  const [geo,setGeo]=useState({lat:initialPlace.lat,lon:initialPlace.lon});
  const [zone,setZone]=useState(initialPlace.zone);
  const [coords,setCoords]=useState(initialPlace.cityName);
  const [appliedPlace,setAppliedPlace]=useState(initialPlace);
  // An old archive without context may be recomputed, but its missing time and
  // place cannot be inferred from the current form until the user confirms it.
  const [contextKnown,setContextKnown]=useState(!chartArchive || Boolean(chartArchive.context));
  const legacyContext=useRef<NativeTarotContext|undefined>(undefined);
  const [pickerOpen,setPickerOpen]=useState(false);
  const [stepSize,setStepSize]=useState<AstroCivilStep>("4m");
  const [cardStyle,setCardStyle]=useState<"symbol"|"real">(()=>{
    const archivedStyle=chartArchive?.cardStyle ?? previousChart?.cardStyle;
    return archivedStyle==="symbol" || archivedStyle==="real" ? archivedStyle
      : prefs?.artStyle==="symbol" ? "symbol" : "real";
  });
  const latestCardStyle=useRef(cardStyle);
  const [seedMode,setSeedMode]=useState<"birth"|"manual"|"random">(initialPlace.seedMode);
  const persistedSeedMode=useRef<"birth"|"random">(prefs?.seedMode ?? DEFAULT_TAROT_SEED_MODE);
  const [manualSeed,setManualSeed]=useState(chartArchive?.request.seed || "0");
  const [completed,setCompleted]=useState<{result:NativeStarqueResult;request:NativeStarqueRequest;
    context?:NativeTarotContext;appliedKey:string}|null>(null);
  const lastVisibleReading=useRef<typeof completed>(null);
  useLayoutEffect(()=>{
    if(completed) lastVisibleReading.current=completed;
  },[completed]);
  const [selectedIdx,setSelectedIdx]=useState(0);
  const [detailCard,setDetailCard]=useState<any>(null);
  const detailOpener = useRef<HTMLElement | null>(null);
  const [activeTab,setActiveTab]=useState<NativeStarqueTab>("overview");
  const [mobilePane,setMobilePane]=useState<"all"|"cards"|"lens"|"settings">("all");
  const phone=useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const compactTarot=useMediaQuery(RESPONSIVE_QUERIES.tarotCompact,false,{widthFallback:true});
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [clarifier,setClarifier]=useState(chartArchive?.request.reportOptions.clarifier || false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(archiveState.error);
  const [notice,setNotice]=useState("");
  const currentRequest=useRef<NativeStarqueRequest|null>(null);
  const initialArchive=useRef(chartArchive);
  const epoch=useRef(0);
  const pendingContext=useRef<{serial:number;context?:NativeTarotContext;key:string}|null>(null);
  const skipDependencyChange=useRef(false);
  const latestUpdate=useRef(onUpdate);
  latestUpdate.current=onUpdate;
  const deck=sourceDeck(deckId);
  const sourceSpread=deck.caps.spreads.includes(spreadId)?spreadId:deck.caps.spreads[0];
  const spread=STARQUE_SPREADS[sourceSpread];
  const appliedKey=canonicalSourceValue(appliedPlace);
  const current=completed && completed.appliedKey===appliedKey &&
    completed.request.deckId===deckId && completed.request.spreadType===sourceSpread &&
    canonicalSourceValue(completed.request.settings)===canonicalSourceValue(settings) &&
    completed.request.reportOptions.clarifier===clarifier ? completed : null;
  const result=current?.result || null;
  const lastRequest=current?.request || null;
  const previous=lastVisibleReading.current;
  const displayed=current || (previous?.request.deckId===deckId &&
    previous.request.spreadType===sourceSpread ? previous : null);
  // Card art is gated per deck: decks without public-domain artwork always use symbols.
  const effectiveCardStyle: "symbol"|"real" =
    sourceDeckHasRealArt(deckId) ? cardStyle : "symbol";

  const publish=(request:NativeStarqueRequest,output:NativeStarqueResult,context?:NativeTarotContext)=>{
    const cardStyle=latestCardStyle.current;
    latestUpdate.current?.({
      school:request.deckId,spreadMode:request.spreadType,
      ...(context ? {castTime:context.castTime,coords:context.cityName} : {}),
      cardStyle,allowReversed:request.settings.reversals,
      nativeSnapshot:{version:1,formatRevision:2,savedAt:new Date().toISOString(),request,result:output,cardStyle,...(context?{context}:{})},
    });
  };
  const run=useCallback(async(request:NativeStarqueRequest,context:NativeTarotContext|undefined,contextKey:string)=>{
    const serial=++epoch.current;
    pendingContext.current={serial,context,key:contextKey};
    setCompleted(null);
    setDetailCard(null);
    invalidateTechniqueSnapshot("tarot");
    latestUpdate.current?.(null);
    setBusy(true);setError("");setNotice("");
    try {
      const output=await readNativeStarque(request);
      if(serial!==epoch.current)return;
      const latest=pendingContext.current?.serial===serial ? pendingContext.current : {context,key:contextKey};
      const previous=currentRequest.current;
      currentRequest.current=request;
      setCompleted({request,result:output,context:latest.context,appliedKey:latest.key});
      if(previous?.deckId!==request.deckId || previous?.spreadType!==request.spreadType || previous?.seed!==request.seed) {
        setSelectedIdx(0);
      } else {
        setSelectedIdx(idx=>Math.min(idx,Math.max(0,output.reading.draws.length-1)));
      }
      publish(request,output,latest.context);
    }catch(e) {
      if(serial===epoch.current) setError(e instanceof Error?e.message:String(e));
    }finally {
      if(serial===epoch.current){pendingContext.current=null;setBusy(false);}
    }
  },[]);
  // The auto-draw effect below must not list `run`/`chart` as dependencies:
  // `onUpdate` writes the chart result back to the parent, which produces a new
  // `chart` object and would otherwise re-create `run` and re-fire the draw
  // forever. Refs keep the effect keyed to real user-visible inputs.
  const runRef=useRef(run);
  runRef.current=run;
  const chartRef=useRef(chart);
  chartRef.current=chart;

  // On first opening, automatically produce an actual Rust reading, just as
  // 星阙 TarotMain.componentDidMount does. Desktop uses the in-process command;
  // web uses the local Rust service. Never use a browser fake reading.
  useEffect(()=>{
    if (!spread || initialArchiveFault.current) return;
    if(skipDependencyChange.current) {
      skipDependencyChange.current=false;
      return;
    }
    const archived=initialArchive.current;
    if(archived) {
      initialArchive.current=null;
      const serial=++epoch.current;
      pendingContext.current={serial,context:archived.context,key:appliedKey};
      setCompleted(null); invalidateTechniqueSnapshot("tarot");
      latestUpdate.current?.(null);
      setBusy(true); setError("");
      void readNativeStarque(archived.request).then(output=>{
        if(serial!==epoch.current)return;
        compareNativeTarotArchive(archived,output);
        currentRequest.current=archived.request;
        // Legacy chart archives recorded time, but not place or time zone.
        let context=archived.context;
        if(!context && previousChart?.castTime) {
          try { context=validateContext({castTime:String(previousChart.castTime),lat:"",lon:"",zone:"",cityName:"",seedMode:"manual"}); }
          catch { /* The old chart did not preserve a valid time. */ }
        }
        const latest=pendingContext.current?.serial===serial ? pendingContext.current : null;
        if(latest?.context) context=latest.context;
        legacyContext.current=archived.context ? undefined : context;
        setCompleted({request:archived.request,result:output,context,appliedKey:latest?.key || appliedKey});
        publish(archived.request,output,context);
        setNotice("已由 Rust 重新验算并恢复图表档案");
      }).catch(e=>{
        if(serial===epoch.current)setError(e instanceof Error?e.message:String(e));
      }).finally(()=>{if(serial===epoch.current){pendingContext.current=null;setBusy(false);}});
      return;
    }
    const previous=currentRequest.current;
    if(previous && seedMode!=="birth" && previous.deckId===deckId &&
      previous.spreadType===sourceSpread && previous.settings===settings &&
      previous.reportOptions.clarifier===clarifier && current) return;
    try {
      const context=contextKnown ? validateContext(appliedPlace) : legacyContext.current;
      // Changing settings recomputes the same recorded draw.
      const seed=previous?.seed ?? (appliedPlace.seedMode==="random" ? nextRandomSeed()
        : appliedPlace.seedMode==="manual" ? (manualSeed.trim()?manualSeed:"0")
        : sourceSeed(appliedPlace.castTime,chartRef.current,appliedPlace));
      void runRef.current({deckId,spreadType:sourceSpread,seed,settings,reportOptions:{clarifier}},context,appliedKey);
    } catch(e) {
      ++epoch.current;
      setCompleted(null); invalidateTechniqueSnapshot("tarot"); latestUpdate.current?.(null);
      setBusy(false); setError(e instanceof Error?e.message:String(e));
    }
  },[deckId,sourceSpread,settings,clarifier,appliedPlace,spread,contextKnown]);

  useEffect(()=>()=>{
    epoch.current+=1;
  },[]);

  useEffect(()=>{
    try {persistStarqueUiPrefs({
      deckId,spreadId:sourceSpread,settings,
      seedMode:persistedSeedMode.current,
      artStyle:cardStyle==="real"?"image":"symbol",geometry:false,
    });}catch{/* Preferences are optional */}
  },[deckId,sourceSpread,settings,seedMode,cardStyle]);

  // Never leave a dead/active tab that the current deck or spread does not render.
  useEffect(()=>{
    const currentReading=result?.reading?.deckId===deckId ? result.reading : null;
    const tabs=sourceTabsFor(deck,currentReading,sourceSpread);
    if(!tabs.some(tab=>tab.key===activeTab)) setActiveTab("overview");
  },[deck,deckId,result,sourceSpread,activeTab]);

  const changeDeck=(id:string)=>{
    const next=sourceDeck(id);
    const defaults=originalDefaults(next);
    setDeckId(id);
    setSpreadId(current=>next.caps.spreads.includes(current)?current:next.caps.spreads[0]);
    setSettings(current=>({
      ...current,question:questionDraft,reversals:defaults.reversals,dignities:defaults.dignities,
      variant:defaults.variant,showCorrespondences:defaults.showCorrespondences,
      meaningSystem:defaults.meaningSystem,
    }));
  };
  const changeSetting=<K extends keyof StarqueSettings>(key:K,value:StarqueSettings[K])=>{
    setSettings(prev=>prev.question===questionDraft && Object.is(prev[key],value)
      ? prev : {...prev,question:questionDraft,[key]:value});
  };
  const changeCardStyle=(style:"symbol"|"real")=>{
    latestCardStyle.current=style;
    setCardStyle(style);
    if(current) publish(current.request,current.result,current.context);
  };
  const changeSeedMode=(mode:"birth"|"manual"|"random")=>{
    if(mode!=="manual") persistedSeedMode.current=mode;
    setSeedMode(mode);
    if(current?.context) {
      const context={...current.context,seedMode:mode};
      setCompleted({...current,context});
      publish(current.request,current.result,context);
    } else if(pendingContext.current?.context) {
      pendingContext.current.context={...pendingContext.current.context,seedMode:mode};
    }
  };
  const commitPlace=(next:NativeTarotContext)=>{
    try {
      const value=validateContext(next);
      initialArchiveFault.current="";
      legacyContext.current=undefined; setContextKnown(true);
      setCastTime(value.castTime); setGeo({lat:value.lat,lon:value.lon});
      setZone(value.zone); setCoords(value.cityName);
      // One explicit request is made here; suppress the matching dependency effect.
      const changed=canonicalSourceValue(value)!==appliedKey;
      const nextKey=canonicalSourceValue(value);
      const nextSettings=seedMode==="birth" ? {...settings,question:questionDraft} : settings;
      const questionChanged=nextSettings.question!==settings.question;
      skipDependencyChange.current=changed || !contextKnown || questionChanged;
      if(changed) setAppliedPlace(value);
      if(seedMode!=="birth") {
        // The reference only redraws on a time/place change in birth mode.
        // Preserve the current cards while updating the context saved with them.
        if(pendingContext.current?.serial===epoch.current) {
          pendingContext.current.context=value;
          pendingContext.current.key=nextKey;
        } else if(current) {
          setCompleted({...current,context:value,appliedKey:nextKey});
          publish(current.request,current.result,value);
        } else if (!currentRequest.current) {
          const seed = seedMode === "manual" ? (manualSeed.trim() ? manualSeed : "0") : nextRandomSeed();
          void run({ deckId, spreadType: sourceSpread, seed, settings, reportOptions: { clarifier } }, value, nextKey);
        }
        setError("");
        return;
      }
      if(questionChanged) setSettings(nextSettings);
      const seed=sourceSeed(value.castTime,chart,value);
      void run({deckId,spreadType:sourceSpread,seed,settings:nextSettings,reportOptions:{clarifier}},value,nextKey);
    } catch (e) { setError(e instanceof Error?e.message:String(e)); }
  };
  const draftPlace=():NativeTarotContext=>({castTime,lat:geo.lat,lon:geo.lon,zone,cityName:coords,seedMode});
  const adjustTime=(direction:number)=>{
    try {
      const [date,time]=castTime.split(" ");
      const shifted=shiftAstroCivilTime(date||"",time||"",stepSize,direction<0?-1:1);
      commitPlace({...draftPlace(),castTime:`${shifted.date} ${shifted.time}`});
    } catch (e) { setError(e instanceof Error?e.message:String(e)); }
  };
  const setNow=()=>{
    try {
      const now=chartZoneCurrentCivil(new Date(),zone);
      commitPlace({...draftPlace(),castTime:`${now.date} ${now.time}`});
    } catch(e) { setError(e instanceof Error?e.message:String(e)); }
  };
  const confirmTime=(value?: DivinationMoment)=>commitPlace(value
    ? {...draftPlace(),castTime:`${value.date} ${value.time}`,zone:value.zone}
    : draftPlace());
  const draw=()=>{
    if(!spread)return;
    try {
      const context=validateContext(appliedPlace);
      initialArchiveFault.current="";
      legacyContext.current=undefined; setContextKnown(true);
      const seed=seedMode==="manual"?(manualSeed.trim()?manualSeed:"0"):
        seedMode==="birth"?sourceSeed(context.castTime,chart,context):nextRandomSeed();
      // The seed mode describes this draw, even if the place has not changed.
      const drawContext={...context,seedMode};
      const changed=canonicalSourceValue(drawContext)!==appliedKey;
      const nextSettings={...settings,question:questionDraft};
      const questionChanged=nextSettings.question!==settings.question;
      skipDependencyChange.current=changed || !contextKnown || questionChanged;
      if(changed) setAppliedPlace(drawContext);
      if(questionChanged) setSettings(nextSettings);
      void run({deckId,spreadType:sourceSpread,seed,settings:nextSettings,reportOptions:{clarifier}},drawContext,canonicalSourceValue(drawContext));
    } catch(e) { setError(e instanceof Error?e.message:String(e)); }
  };
  const lockSeed=()=>{
    const previous=currentRequest.current;
    if(!previous || !result)return;
    changeSeedMode("manual");
    setManualSeed(previous.seed);
    setNotice("已锁定本次原生种子，后续抽牌可复现");
  };
  const save=()=>{
    if(!lastRequest||!result)return;
    try {
      saveNativeTarotArchive(lastRequest,result,current?.context,cardStyle);
      setNotice("已保存完整原生档案，本机再次载入将重新调用 Rust 核对");
      setError("");
    }catch(e){setError(e instanceof Error?e.message:String(e));}
  };
  const restore=async()=>{
    const serial=++epoch.current;
    setBusy(true);setError("");setNotice("");
    try {
      const snapshot=loadNativeTarotArchive();
      // Must verify source output before updating visible state.
      const recomputed=await readNativeStarque(snapshot.request);
      if(serial!==epoch.current)return;
      compareNativeTarotArchive(snapshot,recomputed);
      const r=snapshot.request;
      const restoredPlace=snapshot.context ? validateContext(snapshot.context) : appliedPlace;
      initialArchiveFault.current="";
      // Loading parses a fresh settings object, so the dependency effect will run.
      skipDependencyChange.current=true;
      setDeckId(r.deckId); setSpreadId(r.spreadType); setSettings(r.settings);
      setQuestionDraft(r.settings.question);
      setClarifier(r.reportOptions.clarifier);
      if(snapshot.cardStyle) {
        latestCardStyle.current=snapshot.cardStyle;
        setCardStyle(snapshot.cardStyle);
      }
      setSeedMode(snapshot.context?.seedMode || "manual"); setManualSeed(r.seed);
      legacyContext.current=undefined; setContextKnown(Boolean(snapshot.context));
      if(snapshot.context) {
        setCastTime(restoredPlace.castTime);setGeo({lat:restoredPlace.lat,lon:restoredPlace.lon});
        setZone(restoredPlace.zone);setCoords(restoredPlace.cityName);setAppliedPlace(restoredPlace);
      }
      currentRequest.current=r;
      setCompleted({request:r,result:recomputed,context:snapshot.context,appliedKey:canonicalSourceValue(restoredPlace)});
      setSelectedIdx(0); setDetailCard(null); publish(r,recomputed,snapshot.context);
      setNotice(snapshot.context ? "已按历史原种子、时地和参数由 Rust 重新核对并恢复"
        : "已按历史种子和参数由 Rust 重新核对；旧档案未记录时地");
    }catch(e){if(serial===epoch.current)setError(e instanceof Error?e.message:String(e));}
    finally{if(serial===epoch.current)setBusy(false);}
  };
  const exportTxt=async()=>{
    if(!result?.reportPreview) {
      setError("当前牌系尚未取得完整 Rust 报告，不能导出模拟文本");
      return;
    }
    const filename="horosa-tarot-"+deckId+"-"+Date.now()+".txt";
    const text=result.reportPreview;
    setError("");
    try {
      if(typeof navigator.share==="function" && typeof navigator.canShare==="function" &&
        typeof File!=="undefined") {
        const file=new File([text],filename,{type:"text/plain;charset=utf-8"});
        if(navigator.canShare({files:[file]})) {
          try {
            await navigator.share({files:[file],title:"塔罗完整报告"});
            setNotice("已打开系统文件分享，请在系统中确认保存");
            return;
          } catch (error) {
            // Cancellation is intentional; unavailable or denied sharing can
            // still fall back to the browser's normal file download.
            if(typeof error==="object" && error!==null && "name" in error && error.name==="AbortError") return;
          }
        }
      }
      const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
      try {
        const a=document.createElement("a");a.href=url;a.download=filename;
        document.body.appendChild(a);
        try {a.click();}finally{a.remove();}
        setNotice("已发起 TXT 下载，请确认 WebView 实际保存");
      }finally{URL.revokeObjectURL(url);}
    }catch(e){
      if(e instanceof Error && e.name==="AbortError")return;
      setError(e instanceof Error?e.message:String(e));
    }
  };

  const drawsList = displayed?.result.reading.draws ?? [];
  const detailDraw = result?.reading.draws[selectedIdx];
  const detailRow = result?.displayRows?.[selectedIdx];
  const detailDisplay = detailRow?.cardId === detailDraw?.cardId ? detailRow : undefined;
  const openCardDetail = (card: any, opener?: HTMLButtonElement) => {
    const active = document.activeElement;
    detailOpener.current = opener ?? (active instanceof HTMLElement && active !== document.body ? active : null);
    const index = drawsList.findIndex((draw: any) => draw.card === card);
    if (index >= 0) setSelectedIdx(index);
    setDetailCard(card);
  };

  // AI 快照：仅在 Rust 原生抽牌结果真实返回后注册；网页预览/失败时绝不注册示例牌面。
  useEffect(() => {
    if (!result || !lastRequest || drawsList.length === 0) {
      invalidateTechniqueSnapshot("tarot");
      return;
    }
    const text = buildTarotSnapshotText(result, lastRequest, current?.context);
    saveTechniqueSnapshot("tarot",text,{tab:"牌阵",...(chart ? {sourceSignature:sourceSignature(chart)} : {})});
    return registerAiSnapshot("tarot.reading", () => ({
      id: "tarot.reading",
      title: "塔罗原生抽牌（Rust Starque 引擎实算）",
      text,
      ...(chart ? {sourceSignature:sourceSignature(chart)} : {}),
    }));
  }, [result, lastRequest, current?.context, chart]);

  const openLensMeanings = () => {
    setDetailCard(null);
    setActiveTab("meanings");
    if (phone) setDetailsOpen(true);
    else if (compactTarot) setMobilePane("lens");
  };
  const settingsPanel = (<TarotSidebarSettings castTime={castTime} setCastTime={setCastTime}
        stepSize={stepSize} setStepSize={setStepSize} coords={coords || "未指定地点"}
        adjustTime={adjustTime} handleSetNow={setNow}
        school={deckId} setSchool={changeDeck} spreadMode={sourceSpread}
        setSpreadMode={setSpreadId} cardStyle={cardStyle} setCardStyle={changeCardStyle}
        deckHasRealArt={sourceDeckHasRealArt(deckId)}
        allowReversed={settings.reversals} setAllowReversed={v=>changeSetting("reversals",v)}
        showAdvanced={settings.showCorrespondences} setShowAdvanced={v=>changeSetting("showCorrespondences",v)}
        hasBaseCard={settings.showBottomCard} setHasBaseCard={v=>changeSetting("showBottomCard",v)}
        hasCutCard={settings.showCutCard} setHasCutCard={v=>changeSetting("showCutCard",v)}
        majorCover={settings.majorsOverlay} setMajorCover={v=>changeSetting("majorsOverlay",v)}
        hasBlankCard={settings.includeBlank} setHasBlankCard={v=>changeSetting("includeBlank",v)}
        snapshotActions={<TarotBottomDock handleSaveLocalSnapshot={save}
          handleLoadLocalSnapshot={()=>{void restore();}} handleSaveCase={onSaveCase}
          hasReading={Boolean(result)} busy={busy} />}
        native={{deck,spreadId:sourceSpread,settings,changeSetting,
          seedMode,setSeedMode:changeSeedMode,manualSeed,setManualSeed,
          questionDraft,setQuestionDraft,commitQuestion:()=>changeSetting("question",questionDraft),
          lockSeed,currentSeed:displayed?.request.seed,canLockSeed:Boolean(lastRequest) && !busy,geo,
          zone,openLocation:()=>setPickerOpen(true),confirmTime}} />);
  const drawControl = <ShadcnButton type="button" className="tarot-draw-action" size={phone ? "default" : "sm"} disabled={busy} onClick={draw}>
    <Shuffle aria-hidden="true" data-icon="inline-start" /><span>{phone ? "抽牌" : "重新洗牌"}</span>
  </ShadcnButton>;
  const cardsStage = (<TarotCardsStage spread={[]} selectedIdx={selectedIdx}
        setSelectedIdx={setSelectedIdx} school={deckId}
        cardStyle={effectiveCardStyle} handleToggleCardOrientation={()=>{}}
        native={{reading:displayed?.result.reading||null,displayRows:displayed?.result.displayRows,deckId,spreadId:sourceSpread,
          busy,drawControl,
          showingPrevious:Boolean(displayed && !current),
          onOpenCardDetail:result ? openCardDetail : undefined,
          onUnsupportedOrientation:()=>setNotice("正逆位由 Rust 洗牌参数决定；不可在前端伪造翻转")}} />);
  const lensPanel = (<TarotLensStage activeTab="overview" setActiveTab={()=>{}}
        stats={{} as any} activeCardPos={{} as any}
        activeSchoolVariant={{}} school={deckId} spread={[]}
        dailyDeckId={deckId} dailySeed={sourceSeed(appliedPlace.castTime, chart, appliedPlace)}
        dailyReversals={settings.reversals}
        native={{result,previousResult:displayed?.result,selectedIdx,spreadId:sourceSpread,setSelectedIdx,
          tab:activeTab,setTab:setActiveTab,
          settings:{...settings,question:questionDraft},changeSetting,clarifier,setClarifier,
          busy:busy || Boolean(completed && !current),
          onOpenCardDetail:result ? openCardDetail : undefined,
          exportTxt,copyReport:async()=>{
            if(!result?.reportPreview)return;
            try{await navigator.clipboard.writeText(result.reportPreview);setNotice("已复制原生完整报告");}
            catch{setError("剪贴板不可用，请在报告框内手动复制");}
          }}}/>);
  const feedback = (busy||error) ? <div className="tarot-native-feedback" role={error?"alert":"status"}>
    {busy?"正在更新塔罗牌阵…":error}
  </div> : null;
  return <section className="horosa-tarot-super-container" aria-label="塔罗全真工作台">
    <TechniqueQuickFunctions kind="tarot" label="塔罗" save hasResult={Boolean(result) && !busy} onSave={onSaveCase} />
    <XQToastNotice message={notice} onConsumed={()=>setNotice("")} />
    <ResponsiveWorkbench title="塔罗" className="tarot-workbench-shell" overlayClassName="tarot-mobile-workbench-overlay"
      detailsOpen={detailsOpen} onDetailsOpenChange={setDetailsOpen}
      desktopContent={<>
        {/* 移动端极速牌阵切换与Segmented视图导航栏 (桌面端隐藏) */}
    <div className="tarot-mobile-top-console">
      <RadioGroup<"all" | "cards" | "lens" | "settings"> liquidTabs
        className="horosa-mobile-workbench-tabs tarot-mobile-seg-bar flex" aria-label="塔罗移动端视图切换"
        value={mobilePane} onValueChange={setMobilePane}>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="all"
          className={`horosa-mobile-seg-btn ${mobilePane === "all" ? "is-active" : ""}`}
        >
          ✦ 全览
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="cards"
          className={`horosa-mobile-seg-btn ${mobilePane === "cards" ? "is-active" : ""}`}
        >
          牌阵 ({drawsList.length || spread?.count || 0})
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="lens"
          className={`horosa-mobile-seg-btn ${mobilePane === "lens" ? "is-active" : ""}`}
        >
          解牌报告
        </RadioGroupItem>
        <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="settings"
          className={`horosa-mobile-seg-btn ${mobilePane === "settings" ? "is-active" : ""}`}
        >
          牌系设置
        </RadioGroupItem>
      </RadioGroup>

      {/* 移动端高频牌阵一键切换胶囊条 */}
      <div className="tarot-mobile-quick-spreads-bar">
        <span className="quick-spreads-label">常用阵法:</span>
        <RadioGroup<string> className="tarot-quick-spread-options flex" aria-label="常用牌阵速切"
          value={sourceSpread} onValueChange={setSpreadId}>
        {[
          { id: "single", short: "单张神谕" },
          { id: "three", short: "三张流转" },
          { id: "triangle", short: "圣三角" },
          { id: "four_elements", short: "四要素" },
          { id: "horseshoe", short: "马蹄铁" },
          { id: "celtic", short: "凯尔特十字" },
        ]
          .filter((item) => deck.caps.spreads.includes(item.id) && STARQUE_SPREADS[item.id])
          .map((item) => (
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={item.id}
              value={item.id}
              className={`tarot-quick-spread-pill ${sourceSpread === item.id ? "is-active" : ""}`}
            >
              {item.short}
            </RadioGroupItem>
          ))}
        </RadioGroup>
        <ShadcnButton unstyled
          type="button"
          className="tarot-quick-spread-pill more-pill"
          aria-expanded={mobilePane === "settings"}
          onClick={() => setMobilePane(mobilePane === "settings" ? "all" : "settings")}
        >
          {mobilePane === "settings"
            ? "▲ 收起设置"
            : `更多${sourceSpreadCount(deck)}阵 ▾`}
        </ShadcnButton>
      </div>
    </div>
        <WorkbenchLayout columns="standard" className={`tarot-workspace-grid tarot-mobile-mode-${mobilePane}`}>
          {settingsPanel}
          <div className="tarot-workbench-center">
            {feedback}{cardsStage}
          </div>
          {lensPanel}
        </WorkbenchLayout>
      </>}
      settings={<>{feedback}{settingsPanel}</>}
      stage={<div className="tarot-mobile-stage">{feedback}{cardsStage}</div>}
      details={<>{feedback}{lensPanel}</>}
    />
    <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={castTime.split(" ")[0]}
        initialCityName={coords || "当前坐标"} initialLatitude={liuyaoCoordinate(geo.lat,"latitude")}
        initialLongitude={liuyaoCoordinate(geo.lon,"longitude")} initialZone={zone || undefined}
        onCancel={()=>setPickerOpen(false)} onConfirm={location=>{
          setPickerOpen(false);
          commitPlace({...draftPlace(),lat:String(location.latitude),lon:String(location.longitude),
            zone:location.zone,cityName:location.fullName || location.city});
        }} />

    <TarotCardDetailDrawer
      card={detailCard}
      opener={detailOpener}
      deck={deck}
      visible={Boolean(detailCard)}
      onClose={()=>setDetailCard(null)}
      onOpenReading={openLensMeanings}
      reading={detailDraw?.card === detailCard ? {
        positionMeaning: detailDraw?.position?.meaning,
        meaning: detailDisplay?.meaning,
        correspondence: settings.showCorrespondences ? detailDisplay?.correspondence : undefined,
        dignity: detailDraw?.dignity?.strength,
      } : undefined}
      draws={drawsList}
      selectedIdx={selectedIdx}
      onSelectDraw={(idx:number)=>{
        if (drawsList[idx]?.card) {
          setSelectedIdx(idx);
          setDetailCard(drawsList[idx].card);
        }
      }}
      view={correspondenceView(deck,settings,deck.caps)}
    />
  </section>;
}
