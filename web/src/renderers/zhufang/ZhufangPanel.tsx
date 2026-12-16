import {useEffect,useMemo} from "react";
import type {Chart} from "../../types";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "../../components/ui/tabs";
import {ResponsiveWorkbench} from "../../components/workbench/ResponsiveWorkbench";
import {TechniqueQuickFunctions} from "../../components/workbench/TechniqueQuickFunctions";
import {DualPersonaStudioFrame} from "../../components/workbench/DualPersonaStudioFrame";
import {StudioPlainInsightDeck} from "../../components/workbench/StudioPlainInsightDeck";
import {buildZhufangPlainModel} from "../mingother/mingOtherPlainInsights";
import {localZhufangModel,zhufangSnapshotLines,ZHUFANG_TABS,MAYAN_CORRELATIONS} from "../../platform/zhufang/model";
import {saveArtsSnapshot} from "../arts/artsSnapshot";
import {invalidateTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {zhufangSettingsStore,type ZhufangSettings} from "../../platform/eastasia/settings";
import {ArtsSourceControls,ArtsSelect,ArtsRetry,useArtsSource,useArtsSettings,useArtsGlobals} from "../arts/ArtsControls";
import {artsCalculationParams,loadZhufang} from "../arts/artsCalculation";
import {useArtsRemote} from "../arts/useArtsRemote";
import ZhufangBoard from "./ZhufangBoard.jsx";
import {ZhufangTables} from "./ZhufangTables";
import "../arts/arts-workbench.css";

type ZhufangTabItem={key:string;label:string};
const ZHUFANG_TAB_ITEMS=ZHUFANG_TABS as readonly ZhufangTabItem[];

export function ZhufangPanel({chart,onRecalculate,active=true}:{chart:Chart;onRecalculate?:(params:Record<string,unknown>)=>void;active?:boolean}){
  const source=useArtsSource(chart,onRecalculate),settings=useArtsSettings<ZhufangSettings>(zhufangSettingsStore);
  useArtsGlobals();
  let params:Record<string,unknown>|null=null,reason="";
  try{params=artsCalculationParams(source.params);}catch(error){reason=error instanceof Error?error.message:String(error);}
  const nativeKey=JSON.stringify([source.sourceKey,params,settings.hdTrueNode,settings.spiritQuadrant]);
  const native=useArtsRemote(nativeKey,!!params,()=>loadZhufang(source.params,settings),active);
  const local=localZhufangModel(source.params,settings);
  const text=local?zhufangSnapshotLines(local,native.result??null,settings).join("\n"):"";
  useEffect(()=>{
    if(!native.visible)return;
    if(!local||native.loading){invalidateTechniqueSnapshot("zhufang");return;}
    saveArtsSnapshot("zhufang",source.chart,text);
  },[source.sourceKey,text,native.loading,native.visible]);
  const controls=<aside data-workbench-settings="" className="arts-settings"><h2>诸方设置</h2>
    <ArtsSourceControls label="诸方" params={source.params} commit={source.commit} error={source.error}/>
    <ArtsSelect label="玛雅历关联常数" value={String(settings.mayanCorrelation)} choices={MAYAN_CORRELATIONS.map((n:number)=>[String(n),String(n)] as const)} onChange={value=>zhufangSettingsStore.save({mayanCorrelation:Number(value)})}/>
    <ArtsSelect label="人类图交点" value={settings.hdTrueNode?"true":"mean"} choices={[["true","真交点"],["mean","平交点"]]} onChange={value=>zhufangSettingsStore.save({hdTrueNode:value==="true"})}/>
    <ArtsSelect label="灵名象限" value={String(settings.spiritQuadrant)} choices={[["1","1 · 4 · 7 · 10 宫"],["2","2 · 5 · 8 · 11 宫"],["3","3 · 6 · 9 · 12 宫"]]} onChange={value=>zhufangSettingsStore.save({spiritQuadrant:Number(value)})}/>
    {reason&&<p role="alert" className="arts-notice">{reason}</p>}
    <ArtsRetry label="诸方" loading={native.loading} error={native.error} onRetry={native.retry}/>
    <details className="arts-note"><summary>历法与天文口径</summary><p>十三月亮历 2 月 29 日不计数；7 月 25 日是无时间日。人类图设计时刻按太阳前 88° 搜索。灵名字母固定回归黄道，并使用当前宫制与古典计分口径。</p></details>
  </aside>;
  const tabs=<div className="arts-results"><h2>诸方杂术</h2><Tabs value={settings.tab} onValueChange={tab=>zhufangSettingsStore.save({tab:tab as ZhufangSettings["tab"]})}>
    <TabsList variant="segmented" shape="rounded" fill aria-label="诸方结果">{ZHUFANG_TAB_ITEMS.map(tab=><TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>)}</TabsList>
    <TabsContent value={settings.tab}><ZhufangTables local={local} remote={native.result} settings={settings}/></TabsContent>
  </Tabs></div>;
  const label=ZHUFANG_TAB_ITEMS.find(tab=>tab.key===settings.tab)?.label||settings.tab;
  const plainModel=useMemo(()=>buildZhufangPlainModel({
    tabLabel:String(label),
    hasLocal:Boolean(local),
    hasRemote:Boolean(native.result),
    mayanCorrelation:settings.mayanCorrelation,
    hdTrueNode:settings.hdTrueNode,
  }),[label,local,native.result,settings.mayanCorrelation,settings.hdTrueNode]);
  return <DualPersonaStudioFrame
    studio="mingother"
    title="诸方杂术"
    testId="zhufang-dual-studio"
    guideSummary={plainModel.guideLine}
    commandCenter={<span className="xy-telemetry-num text-xs text-xy-text-secondary">{label} · 关联 {settings.mayanCorrelation}</span>}
    getSummaryText={()=>text||undefined}
    aiPrompt={plainModel.aiPrompts[0]?.prompt}
    plainDeck={({setViewMode})=><StudioPlainInsightDeck model={plainModel} onSwitchToPro={()=>setViewMode("pro")} testId="zhufang-plain-deck"/>}
  ><TechniqueQuickFunctions kind="zhufang" label="诸方杂术" actions={[
    {label:"重算",onClick:native.retry,disabled:!params||native.loading},
  ]}/><ResponsiveWorkbench title="诸方" className="arts-workbench" overlayClassName="arts-overlay" desktopColumns="standard" desktopFill preserveStage active={active}
    settings={controls} stage={<div className="arts-stage">{local?<ZhufangBoard local={local} remote={native.result} tab={settings.tab} label={`${label}盘图`}/>:<p role="alert">出生日期无效，历法未算出。</p>}</div>}
    details={tabs} detailsLabel="结果"/></DualPersonaStudioFrame>;
}
