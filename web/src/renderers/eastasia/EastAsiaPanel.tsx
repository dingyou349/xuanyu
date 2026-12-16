import {useEffect,useMemo,useSyncExternalStore} from "react";
import type {Chart} from "../../types";
import {Button} from "../../components/ui/button";
import {Input} from "../../components/ui/input";
import {Field,FieldLabel} from "../../components/ui/field";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "../../components/ui/tabs";
import {ResponsiveWorkbench} from "../../components/workbench/ResponsiveWorkbench";
import {TechniqueQuickFunctions} from "../../components/workbench/TechniqueQuickFunctions";
import {DualPersonaStudioFrame} from "../../components/workbench/DualPersonaStudioFrame";
import {StudioPlainInsightDeck} from "../../components/workbench/StudioPlainInsightDeck";
import {buildEastAsiaPlainModel} from "../mingother/mingOtherPlainInsights";
import {buildEastAsiaModel,eastAsiaSnapshotLines,EAST_ASIA_TABS} from "../../platform/eastasia/model";
import {saveArtsSnapshot} from "../arts/artsSnapshot";
import {invalidateTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {eastAsiaSettingsStore,type EastAsiaSettings,readArtsFlowYear,setArtsFlowYear,subscribeArtsFlowYear} from "../../platform/eastasia/settings";
import {ArtsSourceControls,ArtsSelect,ArtsRetry,useArtsSource,useArtsSettings,useArtsGlobals} from "../arts/ArtsControls";
import {artsCalculationParams,loadEastAsiaNatal} from "../arts/artsCalculation";
import {useArtsRemote} from "../arts/useArtsRemote";
import {useArtsClock} from "../arts/useArtsClock";
import EastAsiaBoard from "./EastAsiaBoard.jsx";
import {EastAsiaTables} from "./EastAsiaTables";
import "../arts/arts-workbench.css";

type EastAsiaTabItem={key:string;label:string;full:string};
const EAST_ASIA_TAB_ITEMS=EAST_ASIA_TABS as readonly EastAsiaTabItem[];

export function EastAsiaPanel({chart,onRecalculate,active=true}:{chart:Chart;onRecalculate?:(params:Record<string,unknown>)=>void;active?:boolean}){
  const source=useArtsSource(chart,onRecalculate),settings=useArtsSettings<EastAsiaSettings>(eastAsiaSettingsStore);
  useArtsGlobals();
  const now=useArtsClock(source.params,active);
  const flowYear=useSyncExternalStore(subscribeArtsFlowYear,()=>readArtsFlowYear(source.sourceKey),()=>null);
  let params:Record<string,unknown>|null=null,reason="";
  try{params=artsCalculationParams(source.params);}catch(error){reason=error instanceof Error?error.message:String(error);}
  const nativeKey=JSON.stringify([source.sourceKey,params]);
  const natal=useArtsRemote(nativeKey,!!params,()=>loadEastAsiaNatal(source.params),active);
  const model=useMemo(()=>buildEastAsiaModel(source.params,natal.result,{...settings,flowYear},now),[source.sourceKey,natal.result,settings.fenyeVersion,settings.ichingMerge,flowYear,now]);
  useEffect(()=>{
    if(!natal.visible)return;
    if(!model||natal.loading){invalidateTechniqueSnapshot("dongya");return;}
    saveArtsSnapshot("dongya",source.chart,eastAsiaSnapshotLines(model).join("\n"),now);
  },[source.sourceKey,model,natal.loading,natal.visible,now]);
  const emptyReason=Number(source.params.ad)<0?"公元前出生暂不排东亚诸术：干支历只覆盖公元 1 年以后。":reason||"这份出生资料排不出东亚诸术(日期超出干支历范围)。";
  const setYear=(year:number|null)=>setArtsFlowYear(source.sourceKey,year);
  const year=flowYear??model?.flowYear??new Date(now).getFullYear();
  const controls=<aside data-workbench-settings="" className="arts-settings"><h2>东亚诸术设置</h2>
    <ArtsSourceControls label="东亚" params={source.params} commit={source.commit} error={source.error} gender/>
    <Field><FieldLabel htmlFor="arts-flow-year">流年</FieldLabel><Input id="arts-flow-year" type="number" min={1} max={9999} value={year}
      onChange={event=>{const text=event.target.value;if(text==="")setYear(null);else if(/^\d+$/.test(text))setYear(Number(text));}}/></Field>
    <div className="arts-year-actions"><Button type="button" aria-label="上一年" disabled={!model||year<=1} onClick={()=>setYear(year-1)}>上一年</Button>
      <Button type="button" aria-label="回今年" disabled={flowYear===null} onClick={()=>setYear(null)}>回今年</Button>
      <Button type="button" aria-label="下一年" disabled={!model||year>=9999} onClick={()=>setYear(year+1)}>下一年</Button></div>
    <ArtsSelect label="算命学藏干表" value={settings.fenyeVersion} choices={[["common","通行版"],["fajue","法诀版"]]} onChange={value=>eastAsiaSettingsStore.save({fenyeVersion:value as EastAsiaSettings["fenyeVersion"]})}/>
    <ArtsSelect label="易卦星卦合入" value={settings.ichingMerge} choices={[["horizon","按地平上下"],["upper","恒合上卦"],["lower","恒合下卦"]]} onChange={value=>eastAsiaSettingsStore.save({ichingMerge:value as EastAsiaSettings["ichingMerge"]})}/>
    <ArtsRetry label="本命" loading={natal.loading} error={natal.error} onRetry={natal.retry}/>
    <details className="arts-note"><summary>日界与历法说明</summary><p>藏历按出生地平太阳时 5 点换民用日；三柱按直接时间、0 点换日。出生前流年不排流年八卦与洛书。易卦读取同出生资料的真实本命星位。</p></details>
  </aside>;
  const tabs=<div className="arts-results"><h2>东亚诸术</h2><Tabs value={settings.tab} onValueChange={tab=>eastAsiaSettingsStore.save({tab:tab as EastAsiaSettings["tab"]})}>
    <TabsList variant="line" fill aria-label="东亚诸术结果">{EAST_ASIA_TAB_ITEMS.map(tab=><TabsTrigger key={tab.key} value={tab.key} title={tab.full}>{tab.label}</TabsTrigger>)}</TabsList>
    <TabsContent value={settings.tab}>{model?<EastAsiaTables model={model} tab={settings.tab}/>:<p role="alert" className="arts-notice">{emptyReason}</p>}</TabsContent>
  </Tabs></div>;
  const label=EAST_ASIA_TAB_ITEMS.find(tab=>tab.key===settings.tab)?.full||settings.tab;
  const plainModel=useMemo(()=>buildEastAsiaPlainModel({tabLabel:String(label),year,hasModel:Boolean(model),emptyReason}),[label,year,model,emptyReason]);
  return <DualPersonaStudioFrame
    studio="mingother"
    title="东亚诸术"
    testId="eastasia-dual-studio"
    guideSummary={plainModel.guideLine}
    commandCenter={<span className="xy-telemetry-num text-xs text-xy-text-secondary">{label} · {year}年</span>}
    getSummaryText={()=>model?eastAsiaSnapshotLines(model).join("\n"):undefined}
    aiPrompt={plainModel.aiPrompts[0]?.prompt}
    plainDeck={({setViewMode})=><StudioPlainInsightDeck model={plainModel} onSwitchToPro={()=>setViewMode("pro")} testId="eastasia-plain-deck"/>}
  ><TechniqueQuickFunctions kind="dongya" label="东亚诸术" actions={[
    {label:"上一年",onClick:()=>setYear(year-1),disabled:!model||year<=1},
    {label:"回今年",onClick:()=>setYear(null),disabled:flowYear===null},
    {label:"下一年",onClick:()=>setYear(year+1),disabled:!model||year>=9999},
  ]}/><ResponsiveWorkbench title="东亚" className="arts-workbench" overlayClassName="arts-overlay" desktopColumns="standard" desktopFill preserveStage active={active}
    settings={controls} stage={<div className="arts-stage"><EastAsiaBoard model={model} tab={settings.tab} label={`${label}盘图`} emptyReason={model?"":emptyReason}/></div>}
    details={tabs} detailsLabel="结果"/></DualPersonaStudioFrame>;
}
