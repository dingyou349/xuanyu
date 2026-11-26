import { useMemo } from "react";
import { XQSideSection } from "../../../components/xq-ui";
import { ResponsiveWorkbench } from "../../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../../components/workbench/WorkbenchCanvas";
import { WorkbenchInfoTabs } from "../../../components/workbench/WorkbenchInfoTabs";
import { useAuxiliaryLabResult, useLabSettings } from "../useAuxiliaryLabResult";
import { validateZodiacResult } from "../labResults";
import { LabNotice, LabSelect } from "../LabControls";
import { buildZodiacSnapshotContent, saveLabSnapshot } from "../labSnapshot";
import type { AuxiliaryLabPanelProps } from "../transform/TransformChartPanel";
import { buildZodiacRequest, zodiacSettingsStore, ZODIAC_VERSIONS, type ZodiacSettings } from "./zodiacSettings";
import { ZodiacRing } from "./ZodiacRing";
import { ZodiacTables } from "./ZodiacTables";
import { useLabSource } from "../useLabSource";
import "../auxiliary-labs.css";

export function ZodiacSystemsPanel({chart,chartParams,sourceChart,active=true,desktopFill=false,natalLoading,natalError,onRetryNatal,onRecalculate}:AuxiliaryLabPanelProps) {
  const settings=useLabSettings<ZodiacSettings>(zodiacSettingsStore);
  const radix=useLabSource(chart,chartParams,sourceChart,"zodiacsystems",onRecalculate);
  const request=buildZodiacRequest(radix.params,settings),sourceKey=radix.sourceKey;
  const validate=useMemo(()=> (raw:unknown)=> {
    const result=validateZodiacResult(raw);if (result.version!==settings.version) throw Error("黄道制结果与当前版本不一致");return result;
  },[settings.version]);
  const resultState=useAuxiliaryLabResult({method:"zodiacsystems",params:request,sourceKey,hasBirth:radix.hasBirth&&!natalLoading&&!natalError,active,validate,
    publicationKey:radix.publicationKey,onResult:result=>saveLabSnapshot("zodiacsystems",buildZodiacSnapshotContent(result),request,sourceKey)});
  const result=resultState.result;
  const stage=<WorkbenchCanvas fit="square" aria-label="黄道制盘面">{result ? <ZodiacRing result={result} /> :
    <LabNotice title="黄道制" hasBirth={radix.hasBirth} reason={radix.reason} natalLoading={natalLoading} natalError={natalError} onRetryNatal={onRetryNatal}
      error={resultState.error} retry={resultState.retry} />}</WorkbenchCanvas>;
  const controls=<aside data-workbench-settings="" className="xy-chart-side-settings grid content-start gap-2">
    <XQSideSection title="黄道设置" collapsible={false} className="m-0">
      <p className="text-xs leading-relaxed text-xy-text-secondary">外圈为所选版本，内圈为回归十二座。切换版本只改变黄道分段。</p>
      <LabSelect label="黄道版本" value={settings.version} groups={[{items:ZODIAC_VERSIONS}]} onChange={version=>zodiacSettingsStore.save({version:version as ZodiacSettings["version"]})} />
    </XQSideSection>
    <XQSideSection title="分段与跨界说明" defaultOpen={false} className="m-0 text-xs leading-relaxed text-xy-text-secondary">
      <p>十二段不等分的座头固定；十三、十四星座的座头随岁差移动。星体按真实赤经赤纬查88星座边界，有黄纬的星可能落在黄道外。</p>
      <p>银河黄道以银心为0点。十三宫从上升起，依次取十三星座甲本各座的长度为宫宽，不随所选版本改变。</p>
      <p>上次与下次换星座按真实边界搜索。一年跨界不列月亮；无事件表示搜索范围内未查到，不代表永远不换星座。</p>
    </XQSideSection>
  </aside>;
  const tables=<div className="xy-chart-side-results min-w-0">{result && <WorkbenchInfoTabs<ZodiacSettings["view"]>
    label="黄道制结果表" value={settings.view} onChange={view=>zodiacSettingsStore.save({view})}
    items={[
      { value:"rows", label:"各点落段" },
      { value:"houses13", label:"十三宫" },
      { value:"around", label:"上次与下次" },
      { value:"year", label:"一年跨界" },
    ]}>
    <ZodiacTables result={result} view={settings.view} />
  </WorkbenchInfoTabs>}</div>;
  return <ResponsiveWorkbench title="黄道制" className="aux-lab-workbench" overlayClassName="aux-lab-overlay" desktopColumns="chart-side-stacked" desktopStageFirst preserveStage active={active}
    desktopFill={desktopFill} settings={controls} stage={stage} details={tables} detailsLabel="结果" showDetails={!!result} />;
}
