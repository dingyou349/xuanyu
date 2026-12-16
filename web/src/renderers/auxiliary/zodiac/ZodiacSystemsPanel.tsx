import { useMemo, useState } from "react";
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
import { useAuxiliaryLabResult, useLabSettings } from "../useAuxiliaryLabResult";
import { validateZodiacResult } from "../labResults";
import { LabNotice, LabSelect } from "../LabControls";
import { buildZodiacSnapshotContent, saveLabSnapshot } from "../labSnapshot";
import type { AuxiliaryLabPanelProps } from "../transform/TransformChartPanel";
import { buildZodiacRequest, zodiacSettingsStore, zodiacVersionLabel, ZODIAC_VERSIONS, type ZodiacSettings } from "./zodiacSettings";
import { ZodiacRing } from "./ZodiacRing";
import { ZodiacTables } from "./ZodiacTables";
import { useLabSource } from "../useLabSource";
import { buildZodiacPlainModel } from "../auxPlainInsights";
import { AuxiliaryPlainDeck } from "../AuxiliaryPlainDeck";
import "../auxiliary-labs.css";

export function ZodiacSystemsPanel({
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
  const settings = useLabSettings<ZodiacSettings>(zodiacSettingsStore);
  const radix = useLabSource(chart, chartParams, sourceChart, "zodiacsystems", onRecalculate);
  const request = buildZodiacRequest(radix.params, settings);
  const sourceKey = radix.sourceKey;
  const highlight = useChartCrossHighlight(`${sourceKey}:${settings.version}`);

  const validate = useMemo(
    () => (raw: unknown) => {
      const result = validateZodiacResult(raw);
      if (result.version !== settings.version) throw Error("黄道制结果与当前版本不一致");
      return result;
    },
    [settings.version],
  );

  const resultState = useAuxiliaryLabResult({
    method: "zodiacsystems",
    params: request,
    sourceKey,
    hasBirth: radix.hasBirth && !natalLoading && !natalError,
    active,
    validate,
    publicationKey: radix.publicationKey,
    onResult: (result) => saveLabSnapshot("zodiacsystems", buildZodiacSnapshotContent(result), request, sourceKey),
  });
  const result = resultState.result;

  const plainModel = useMemo(() => (result ? buildZodiacPlainModel(result) : null), [result]);
  const getSummaryText = useMemo(
    () => (result ? () => buildZodiacSnapshotContent(result) : undefined),
    [result],
  );

  const stage = (
    <WorkbenchCanvas fit="square" aria-label="黄道制盘面">
      {result ? (
        <ZodiacRing
          result={result}
          selectedId={highlight.selectedId}
          hoveredId={highlight.hoveredId}
          onSelectId={highlight.toggleSelect}
        />
      ) : (
        <LabNotice
          title="黄道制"
          hasBirth={radix.hasBirth}
          reason={radix.reason}
          natalLoading={natalLoading}
          natalError={natalError}
          onRetryNatal={onRetryNatal}
          error={resultState.error}
          retry={resultState.retry}
        />
      )}
    </WorkbenchCanvas>
  );

  const controls = (
    <aside data-workbench-settings="" className="xy-chart-side-settings grid content-start gap-2">
      <SidebarSection title="黄道设置" collapsible={false} className="m-0">
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
          外圈为所选版本，内圈为回归十二座。切换版本只改变黄道分段。
        </p>
        <LabSelect
          label="黄道版本"
          value={settings.version}
          groups={[{ items: ZODIAC_VERSIONS }]}
          onChange={(version) => zodiacSettingsStore.save({ version: version as ZodiacSettings["version"] })}
        />
      </SidebarSection>
      <SidebarSection title="分段与跨界说明" defaultOpen={false} className="m-0 text-xs leading-relaxed text-xy-text-secondary">
        <p>十二段不等分的座头固定；十三、十四星座的座头随岁差移动。星体按真实赤经赤纬查 88 星座边界，有黄纬的星可能落在黄道外。</p>
        <p>银河黄道以银心为 0 点。十三宫从上升起，依次取十三星座甲本各座的长度为宫宽，不随所选版本改变。</p>
        <p>上次与下次换星座按真实边界搜索。一年跨界不列月亮；无事件表示搜索范围内未查到，不代表永远不换星座。</p>
      </SidebarSection>
    </aside>
  );

  const proDeck = (
    <div className="aux-lab-stack" data-testid="aux-zodiac-pro-deck">
      {result ? (
        <>
          <InspectorTabStrip<ZodiacSettings["view"]>
            aria-label="黄道制结果表"
            value={settings.view}
            onValueChange={(view) => zodiacSettingsStore.save({ view })}
            items={[
              { value: "rows", label: "各点落段" },
              { value: "houses13", label: "十三宫" },
              { value: "around", label: "上次与下次" },
              { value: "year", label: "一年跨界" },
            ]}
          />
          <ZodiacTables
            result={result}
            view={settings.view}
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
        testId="aux-zodiac-plain-deck"
      />
    ) : (
      proDeck
    );

  return (
    <StudioWorkspaceShell
      dataMode={viewMode}
      dataTestId="aux-zodiac-studio"
      commandBar={
        <StudioCommandBar
          ariaLabel="黄道制工作台控制栏"
          left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel="黄道制视图模式" />}
          center={<span className="text-xs font-medium text-xy-text-secondary">版本：{zodiacVersionLabel(settings.version)}</span>}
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
            settingsLabel: "黄道版本",
          }}
        />
      }
      settings={controls}
      pinnedSidebar={!phone && pinnedSidebar}
      settingsDrawerOpen={drawerOpen}
      onSettingsDrawerClose={() => setDrawerOpen(false)}
      settingsDrawerTitle="黄道制参数"
      stage={stage}
      deck={deck}
    />
  );
}
