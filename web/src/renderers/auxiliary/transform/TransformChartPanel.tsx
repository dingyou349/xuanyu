import { useEffect, useMemo } from "react";
import { Switch } from "../../../components/ui/switch";
import { Field, FieldLabel } from "../../../components/ui/field";
import { XQSideSection } from "../../../components/xq-ui";
import { ResponsiveWorkbench } from "../../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../../components/workbench/WorkbenchCanvas";
import { WorkbenchInfoTabs } from "../../../components/workbench/WorkbenchInfoTabs";
import { ReferenceSingleWheel } from "../../relative/ReferenceSingleWheel";
import { useRelativeWheelSettings } from "../../relative/useRelativeWheelSettings";
import { useAuxiliaryLabResult, useLabSettings } from "../useAuxiliaryLabResult";
import { validateTransformRequestResult } from "../labResults";
import { LabNotice, LabSelect } from "../LabControls";
import { pointName } from "../labText";
import { buildTransformSnapshotContent, saveLabSnapshot } from "../labSnapshot";
import { buildTransformRequest, transformKindDefinition, transformSettingsStore, TRANSFORM_GROUPS, TRANSFORM_HOUSES, TRANSFORM_PLANETS, type TransformKind, type TransformSettings } from "./transformSettings";
import { TransformTables } from "./TransformTables";
import { useLabSource } from "../useLabSource";
import "../auxiliary-labs.css";

export type AuxiliaryLabPanelProps={chart:any;chartParams:Record<string,any>;sourceChart:any;active?:boolean;desktopFill?:boolean;
  natalLoading?:boolean;natalError?:string;onRetryNatal?:()=>void;onRecalculate?:(params:Record<string,any>)=>void};
export function TransformChartPanel({chart,chartParams,sourceChart,active=true,desktopFill=false,natalLoading,natalError,onRetryNatal,onRecalculate}:AuxiliaryLabPanelProps) {
  const settings=useLabSettings<TransformSettings>(transformSettingsStore);
  const radix=useLabSource(chart,chartParams,sourceChart,"transformchart",onRecalculate);
  const request=buildTransformRequest(radix.params,settings), sourceKey=radix.sourceKey;
  const wheelSettings=useRelativeWheelSettings();
  const definition=transformKindDefinition(settings.kind), options=definition.options||[];
  const validate=useMemo(()=> (raw:unknown)=> {
    const result=validateTransformRequestResult(raw,request);
    if (result.kind!==settings.kind) throw Error("变换结果与当前方法不一致");
    return result;
  },[settings.kind,JSON.stringify(request)]);
  const resultState=useAuxiliaryLabResult({method:"transformchart",params:request,sourceKey,hasBirth:radix.hasBirth&&!natalLoading&&!natalError,
    active,validate,publicationKey:radix.publicationKey,onResult:result=>saveLabSnapshot("transformchart",buildTransformSnapshotContent(result,settings,request),request,sourceKey)});
  const result=resultState.result;
  const view=settings.view==="vertical" && !result?.vertical?.length ? "positions" : settings.view;
  useEffect(()=> {
    if (settings.view==="vertical" && settings.kind!=="vertical") transformSettingsStore.save({view:"positions"});
  },[settings.kind,settings.view]);
  const stage=<WorkbenchCanvas fit="square" aria-label="变换盘盘面">
    <ReferenceSingleWheel settings={wheelSettings} chartData={result?.chart ? {...chart,name:sourceChart?.name,params:request,result:result.chart}:null}
      placeholder={<LabNotice title="变换盘" hasBirth={radix.hasBirth} reason={radix.reason} natalLoading={natalLoading} natalError={natalError}
        onRetryNatal={onRetryNatal} error={resultState.error} retry={resultState.retry} unsolved={result?.momentFailed} />} />
  </WorkbenchCanvas>;
  const controls=<aside data-workbench-settings="" className="xy-chart-side-settings grid content-start gap-2">
    <XQSideSection title="变换设置" collapsible={false} className="m-0">
    <p className="text-xs leading-relaxed text-xy-text-secondary">{definition.desc}</p>
    <LabSelect label="变换" value={settings.kind} groups={TRANSFORM_GROUPS.map(group=>({label:group.label,items:group.kinds}))}
      onChange={kind=>transformSettingsStore.save({kind:kind as TransformKind})} />
    <div className="aux-lab-option-grid">
      {options.includes("planet") && <LabSelect label="基准星" value={settings.planet} groups={[{items:TRANSFORM_PLANETS.map(value=>({value,label:pointName(value)}))}]}
        onChange={planet=>transformSettingsStore.save({planet:planet as TransformSettings["planet"]})} />}
      {options.includes("variant") && <LabSelect label="口径" value={settings.variant} groups={[{items:[{value:"improved",label:"改进"},{value:"classic",label:"经典"}]}]}
        onChange={variant=>transformSettingsStore.save({variant:variant as TransformSettings["variant"]})} />}
      {options.includes("house") && <LabSelect label="对应本命宫头" value={String(settings.house)} groups={[{items:TRANSFORM_HOUSES.map(house=>({value:String(house),label:`第 ${house} 宫`}))}]}
        onChange={house=>transformSettingsStore.save({house:Number(house)})} />}
      {options.includes("shift") && <Field orientation="horizontal" className="aux-lab-switch"><FieldLabel htmlFor="transform-house-shift">宫位同转</FieldLabel>
        <Switch id="transform-house-shift" checked={settings.shift} onCheckedChange={shift=>transformSettingsStore.save({shift})} /></Field>}
    </div>
    {result?.moment && <p className="text-xs tabular-nums text-xy-text-secondary">起盘时刻 {result.moment}</p>}
    </XQSideSection>
    <XQSideSection title="变换与读盘说明" defaultOpen={false} className="m-0 text-xs leading-relaxed text-xy-text-secondary">
      <p>前后位置使用当前变换；现代宫主和黄金分割点按本命盘计算。仅显示当前变换使用的选项。</p>
      <p>类比盘的黄经是换算量。赤经赤纬、方位高度、出界和平行等仍可能采用本命事实，以结果说明为准。</p>
      <p>人格盘和受孕盘需要搜索时刻；没有解时不显示替代盘。</p>
    </XQSideSection>
  </aside>;
  const tables=<div className="xy-chart-side-results min-w-0">
    {result?.chart && <WorkbenchInfoTabs<TransformSettings["view"]> label="变换盘结果表" value={view}
      onChange={view=>transformSettingsStore.save({view})}
      items={[
        { value:"positions", label:"前后位置" },
        { value:"rulers", label:"现代宫主" },
        { value:"golden", label:"黄金分割" },
        ...(result.vertical?.length ? [{ value:"vertical" as const, label:"赤纬两解" }] : []),
      ]}>
      <TransformTables result={result} settings={{...settings,view}} />
    </WorkbenchInfoTabs>}
  </div>;
  return <ResponsiveWorkbench title="变换盘" className="aux-lab-workbench" overlayClassName="aux-lab-overlay" desktopColumns="chart-side-stacked" desktopStageFirst preserveStage
    desktopFill={desktopFill} active={active} settings={controls} stage={stage} details={tables} showDetails={!!result?.chart} detailsLabel="结果" />;
}
