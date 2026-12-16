import { useEffect, useMemo, useState } from "react";
import { Switch } from "../../../components/ui/switch";
import { Field, FieldLabel } from "../../../components/ui/field";
import { SidebarSection } from "../../../components/shared";
import { InspectorTabStrip } from "../../../components/workbench/InspectorTabStrip";
import { StudioCommandBar, StudioModeSwitch } from "../../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../../components/workbench/StudioProActions";
import { StudioWorkspaceShell } from "../../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useStudioPreferences } from "../../../hooks/useStudioPreferences";
import { ReferenceSingleWheel } from "../../relative/ReferenceSingleWheel";
import { useRelativeWheelSettings } from "../../relative/useRelativeWheelSettings";
import { useAuxiliaryLabResult, useLabSettings } from "../useAuxiliaryLabResult";
import { validateTransformRequestResult } from "../labResults";
import { LabNotice, LabSelect } from "../LabControls";
import { pointName } from "../labText";
import { buildTransformSnapshotContent, saveLabSnapshot } from "../labSnapshot";
import {
  buildTransformRequest,
  transformKindDefinition,
  transformSettingsStore,
  TRANSFORM_GROUPS,
  TRANSFORM_HOUSES,
  TRANSFORM_PLANETS,
  type TransformKind,
  type TransformSettings,
} from "./transformSettings";
import { TransformTables } from "./TransformTables";
import { useLabSource } from "../useLabSource";
import { asRecord, asString, type AstroRecord } from "../../astro/astroTypes";
import { buildTransformPlainModel } from "../auxPlainInsights";
import { AuxiliaryPlainDeck } from "../AuxiliaryPlainDeck";
import "../auxiliary-labs.css";

export type AuxiliaryLabPanelProps = {
  chart: unknown;
  chartParams: AstroRecord;
  sourceChart: unknown;
  active?: boolean;
  desktopFill?: boolean;
  natalLoading?: boolean;
  natalError?: string;
  onRetryNatal?: () => void;
  onRecalculate?: (params: AstroRecord) => void;
};

export function TransformChartPanel({
  chart,
  chartParams,
  sourceChart,
  active = true,
  natalLoading,
  natalError,
  onRetryNatal,
  onRecalculate,
}: AuxiliaryLabPanelProps) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const settings = useLabSettings<TransformSettings>(transformSettingsStore);
  const radix = useLabSource(chart, chartParams, sourceChart, "transformchart", onRecalculate);
  const request = buildTransformRequest(radix.params, settings);
  const sourceKey = radix.sourceKey;
  const wheelSettings = useRelativeWheelSettings();
  const definition = transformKindDefinition(settings.kind);
  const options = definition.options || [];
  const highlight = useChartCrossHighlight(`${sourceKey}:${settings.kind}:${settings.planet}:${settings.variant}`);

  const validate = useMemo(
    () => (raw: unknown) => {
      const result = validateTransformRequestResult(raw, request);
      if (result.kind !== settings.kind) throw Error("变换结果与当前方法不一致");
      return result;
    },
    [settings.kind, JSON.stringify(request)],
  );

  const resultState = useAuxiliaryLabResult({
    method: "transformchart",
    params: request,
    sourceKey,
    hasBirth: radix.hasBirth && !natalLoading && !natalError,
    active,
    validate,
    publicationKey: radix.publicationKey,
    onResult: (result) =>
      saveLabSnapshot("transformchart", buildTransformSnapshotContent(result, settings, request), request, sourceKey),
  });
  const result = resultState.result;
  const view = settings.view === "vertical" && !result?.vertical?.length ? "positions" : settings.view;

  useEffect(() => {
    if (settings.view === "vertical" && settings.kind !== "vertical") transformSettingsStore.save({ view: "positions" });
  }, [settings.kind, settings.view]);

  const plainModel = useMemo(
    () => (result ? buildTransformPlainModel(result, settings) : null),
    [result, settings],
  );

  const getSummaryText = useMemo(
    () => (result ? () => buildTransformSnapshotContent(result, settings, request) : undefined),
    [result, settings, request],
  );

  const stage = (
    <WorkbenchCanvas fit="square" aria-label="变换盘盘面">
      <ReferenceSingleWheel
        settings={wheelSettings}
        selectedId={highlight.selectedId}
        hoveredId={highlight.hoveredId}
        onSelectObject={(obj) => {
          if (obj?.id) highlight.toggleSelect(String(obj.id));
        }}
        chartData={result?.chart ? { ...asRecord(chart), name: asString(asRecord(sourceChart).name) || undefined, params: request, result: result.chart } : null}
        placeholder={
          <LabNotice
            title="变换盘"
            hasBirth={radix.hasBirth}
            reason={radix.reason}
            natalLoading={natalLoading}
            natalError={natalError}
            onRetryNatal={onRetryNatal}
            error={resultState.error}
            retry={resultState.retry}
            unsolved={result?.momentFailed}
          />
        }
      />
    </WorkbenchCanvas>
  );

  const controls = (
    <aside data-workbench-settings="" className="xy-chart-side-settings grid content-start gap-2">
      <SidebarSection title="变换设置" collapsible={false} className="m-0">
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{definition.desc}</p>
        <LabSelect
          label="变换"
          value={settings.kind}
          groups={TRANSFORM_GROUPS.map((group) => ({ label: group.label, items: group.kinds }))}
          onChange={(kind) => transformSettingsStore.save({ kind: kind as TransformKind })}
        />
        <div className="aux-lab-option-grid">
          {options.includes("planet") && (
            <LabSelect
              label="基准星"
              value={settings.planet}
              groups={[{ items: TRANSFORM_PLANETS.map((value) => ({ value, label: pointName(value) })) }]}
              onChange={(planet) => transformSettingsStore.save({ planet: planet as TransformSettings["planet"] })}
            />
          )}
          {options.includes("variant") && (
            <LabSelect
              label="口径"
              value={settings.variant}
              groups={[{ items: [{ value: "improved", label: "改进" }, { value: "classic", label: "经典" }] }]}
              onChange={(variant) => transformSettingsStore.save({ variant: variant as TransformSettings["variant"] })}
            />
          )}
          {options.includes("house") && (
            <LabSelect
              label="对应本命宫头"
              value={String(settings.house)}
              groups={[{ items: TRANSFORM_HOUSES.map((house) => ({ value: String(house), label: `第 ${house} 宫` })) }]}
              onChange={(house) => transformSettingsStore.save({ house: Number(house) })}
            />
          )}
          {options.includes("shift") && (
            <Field orientation="horizontal" className="aux-lab-switch">
              <FieldLabel htmlFor="transform-house-shift">宫位同转</FieldLabel>
              <Switch
                id="transform-house-shift"
                checked={settings.shift}
                onCheckedChange={(shift) => transformSettingsStore.save({ shift })}
              />
            </Field>
          )}
        </div>
        {result?.moment && <p className="m-0 text-xs tabular-nums text-xy-text-secondary">起盘时刻 {result.moment}</p>}
      </SidebarSection>
      <SidebarSection title="变换与读盘说明" defaultOpen={false} className="m-0 text-xs leading-relaxed text-xy-text-secondary">
        <p>前后位置使用当前变换；现代宫主和黄金分割点按本命盘计算。仅显示当前变换使用的选项。</p>
        <p>类比盘的黄经是换算量。赤经赤纬、方位高度、出界和平行等仍可能采用本命事实，以结果说明为准。</p>
        <p>人格盘和受孕盘需要搜索时刻；没有解时不显示替代盘。</p>
      </SidebarSection>
    </aside>
  );

  const proDeck = (
    <div className="aux-lab-stack" data-testid="aux-transform-pro-deck">
      {result?.chart ? (
        <>
          <InspectorTabStrip<TransformSettings["view"]>
            aria-label="变换盘结果表"
            value={view}
            onValueChange={(nextView) => transformSettingsStore.save({ view: nextView })}
            items={[
              { value: "positions", label: "前后位置" },
              { value: "rulers", label: "现代宫主" },
              { value: "golden", label: "黄金分割" },
              ...(result.vertical?.length ? [{ value: "vertical" as const, label: "赤纬两解" }] : []),
            ]}
          />
          <TransformTables
            result={result}
            settings={{ ...settings, view }}
            selectedId={highlight.selectedId}
            hoveredId={highlight.hoveredId}
            onSelectId={highlight.toggleSelect}
            onHoverId={highlight.hover}
          />
        </>
      ) : null}
    </div>
  );

  const deck =
    viewMode === "plain" && plainModel ? (
      <AuxiliaryPlainDeck
        model={plainModel}
        onSwitchToPro={() => setViewMode("pro")}
        onFocusPoint={highlight.toggleSelect}
        selectedFocusId={highlight.selectedId}
        testId="aux-transform-plain-deck"
      />
    ) : (
      proDeck
    );

  return (
    <StudioWorkspaceShell
      dataMode={viewMode}
      dataTestId="aux-transform-studio"
      commandBar={
        <StudioCommandBar
          ariaLabel="变换盘工作台控制栏"
          left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel="变换盘视图模式" />}
          center={<span className="text-xs font-medium text-xy-text-secondary">变换：{definition.label}</span>}
          actions={
            <StudioProActions
              compact={phone}
              disabled={!result}
              getSummaryText={getSummaryText}
              aiPrompt={plainModel?.aiPrompts[0]?.prompt}
            />
          }
          sidebarControl={{
            canPin: !phone,
            pinned: pinnedSidebar,
            onTogglePin: togglePinnedSidebar,
            drawerOpen,
            onOpenDrawer: () => setDrawerOpen(true),
            settingsLabel: "变换参数",
          }}
        />
      }
      settings={controls}
      pinnedSidebar={!phone && pinnedSidebar}
      settingsDrawerOpen={drawerOpen}
      onSettingsDrawerClose={() => setDrawerOpen(false)}
      settingsDrawerTitle="变换盘参数"
      stage={stage}
      deck={deck}
    />
  );
}
