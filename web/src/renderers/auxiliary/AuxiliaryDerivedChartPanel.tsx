import { ResultFeedback } from "@/components/ui/feedback";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { asRecord, asString, extractAstroEnvelope, extractRawObjects, type AstroRecord } from "../astro/astroTypes";
import { buildVerifiedAstroRadix } from "../astro/astroOriginalRadixParams";
import { AstroInfoDeck } from "../astro/AstroInfoDeck";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import { AuxiliaryDerivedSidebar, divisionalClassicalOverrides } from "./AuxiliaryDerivedSidebar";
import { ReferenceSingleWheel } from "../relative/ReferenceSingleWheel";
import { useRelativeWheelSettings } from "../relative/useRelativeWheelSettings";
import { saveDerivedAstroSnapshot } from "../../ai/original/astro/derivedAstroSnapshot";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { PlanetIcon, ZodiacIcon, resolveZodiacSign } from "../../components/shared";
import { InspectorTabStrip } from "../../components/workbench/InspectorTabStrip";
import { StudioCommandBar, StudioModeSwitch } from "../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../components/workbench/StudioProActions";
import { StudioDeltaBadge, StudioProTable, type StudioProColumn } from "../../components/workbench/StudioProTable";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { auxTableHighlightProps } from "./labText";
import { auxPlanetCn, auxSignCn, buildDivisionalPlainModel } from "./auxPlainInsights";
import { AuxiliaryPlainDeck } from "./AuxiliaryPlainDeck";

type Method = "chart13" | "chart12";
type Response = { chart?: AstroRecord; parityLimit?: string };
type DivRow = {
  id: string;
  natalSign?: string;
  natalDeg?: number;
  derivedSign?: string;
  derivedDeg?: number;
  derivedHouse: number | null;
  signChanged: boolean;
  isAngular: boolean;
};

function fmtDeg(v?: number): string {
  return typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(2)}°` : "—";
}

function parseHouse(h: unknown): number | null {
  if (typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 12) return h;
  const m = typeof h === "string" ? /\d+/.exec(h) : null;
  return m ? Number(m[0]) : null;
}

export function AuxiliaryDerivedChartPanel({
  method,
  chart,
  chartParams,
  sourceChart,
  onRecalculate,
  natalLoading,
  natalError,
  onRetryNatal,
  active = true,
}: {
  method: Method;
  chart: unknown;
  chartParams: AstroRecord;
  sourceChart: unknown;
  onRecalculate?: (updatedParams: AstroRecord) => void;
  natalLoading?: boolean;
  natalError?: string;
  onRetryNatal?: () => void;
  active?: boolean;
  desktopFill?: boolean;
}) {
  const parentVisible = useContext(TechniqueVisibility);
  const phone = useCompactViewport("(max-width: 1023px)");
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const radix = useMemo(() => buildVerifiedAstroRadix(chart, chartParams), [chart, chartParams]);
  const [localOverrides, setLocalOverrides] = useState<AstroRecord>({});
  const [revision, setRevision] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<AstroInfoDeckTab>("info");
  const [proSection, setProSection] = useState<"compare" | "deck">("compare");

  const request = useMemo(() => {
    const p = asRecord(radix.params);
    const options = asRecord(p.options);
    const params: AstroRecord = {
      ...options,
      ...Object.fromEntries(Object.entries(p).filter(([, value]) => value !== undefined)),
      ...localOverrides,
    };
    params.strongRecption ??= 0;
    return params;
  }, [radix.params, localOverrides]);

  const key = method === "chart13" ? "hellenastro" : "dwadasamsa";
  const requestKey = `${method}:${JSON.stringify(request)}:${sourceSignature(sourceChart)}:${revision}`;
  const highlight = useChartCrossHighlight(requestKey);
  const [state, setState] = useState<{ key: string; result?: Response; error?: string } | null>(null);
  const settings = useRelativeWheelSettings();

  const apply = (changes: AstroRecord) => {
    if (onRecalculate) {
      const options = asRecord(chartParams.options);
      onRecalculate({ ...chartParams, ...changes, options: { ...options, ...changes } });
    } else {
      setLocalOverrides((previous) => ({ ...previous, ...changes }));
      setRevision((value) => value + 1);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!active) return () => { cancelled = true; };
    if (!radix.hasBirth) {
      invalidateTechniqueSnapshot(key);
      return () => { cancelled = true; };
    }
    if (state?.key === requestKey && state.result) {
      saveDerivedAstroSnapshot(key, state.result.chart, request, null, sourceSignature(sourceChart));
      return () => { cancelled = true; };
    }
    invalidateTechniqueSnapshot(key);
    invokeAstroPredictiveNative<Response>("astro_predictive_native", { method, params: request })
      .then((result) => {
        if (cancelled) return;
        const body = asRecord(asRecord(result?.chart).chart);
        if (!Array.isArray(body.objects) || !body.objects.length || !Array.isArray(body.houses) || !body.houses.length) {
          throw new Error("派生盘结果缺少星体或宫位");
        }
        setState({ key: requestKey, result });
        saveDerivedAstroSnapshot(key, result.chart, request, null, sourceSignature(sourceChart));
      })
      .catch((error) => {
        if (!cancelled) setState({ key: requestKey, error: error instanceof Error ? error.message : String(error) });
      });
    return () => { cancelled = true; };
  }, [key, method, radix.hasBirth, requestKey, active]);

  const current = state?.key === requestKey ? state : null;
  const result = current?.result;
  const chartRec = asRecord(chart);
  const sourceName = asString(asRecord(sourceChart).name) || "本命盘";
  const derivedChart = result ? { ...chartRec, name: sourceName, params: request, result: result.chart } : null;
  const readyChart = !natalLoading && !natalError && radix.hasBirth && !current?.error ? derivedChart : null;

  const placeholder = natalLoading ? (
    <ResultFeedback status={<>正在计算本命基准盘…</>} />
  ) : natalError ? (
    <ResultFeedback
      error={<>本命基准盘计算失败：{natalError}</>}
      action={onRetryNatal ? <ShadcnButton size="sm" variant="outline" type="button" onClick={onRetryNatal}>重试</ShadcnButton> : undefined}
    />
  ) : !radix.hasBirth ? (
    <ResultFeedback error={<>{radix.reason || "缺少完整本命资料"}</>} />
  ) : current?.error ? (
    <ResultFeedback
      error={<>派生盘计算失败：{current.error}</>}
      action={<ShadcnButton size="sm" variant="outline" type="button" onClick={() => setRevision((v) => v + 1)}>重试</ShadcnButton>}
    />
  ) : (
    <ResultFeedback status={<>正在计算派生盘…</>} />
  );

  const title = method === "chart13" ? "十三分盘" : "十二分盘";

  const compareRows: DivRow[] = useMemo(() => {
    const natalEnv = extractAstroEnvelope(chart);
    const derivedEnv = extractAstroEnvelope(readyChart);
    const natalObjs = extractRawObjects(natalEnv.result, natalEnv.chart);
    const derivedObjs = extractRawObjects(derivedEnv.result, derivedEnv.chart);
    const natalMap = new Map(
      natalObjs
        .filter((o): o is typeof o & { id: string } => typeof o.id === "string")
        .map((o) => [o.id, o]),
    );
    return derivedObjs
      .filter((d): d is typeof d & { id: string } => typeof d.id === "string")
      .map((d) => {
        const n = natalMap.get(d.id);
        const h = parseHouse(d.house);
        return {
          id: d.id,
          natalSign: typeof n?.sign === "string" ? n.sign : undefined,
          natalDeg: typeof n?.signlon === "number" ? n.signlon : (typeof n?.lon === "number" ? n.lon % 30 : undefined),
          derivedSign: typeof d.sign === "string" ? d.sign : undefined,
          derivedDeg: typeof d.signlon === "number" ? d.signlon : (typeof d.lon === "number" ? d.lon % 30 : undefined),
          derivedHouse: h,
          signChanged: Boolean(n?.sign && d.sign && n.sign !== d.sign),
          isAngular: h !== null && [1, 4, 7, 10].includes(h),
        };
      });
  }, [chart, readyChart]);

  const plainModel = useMemo(
    () => (readyChart ? buildDivisionalPlainModel({ method, natalChart: chart, derivedChart: readyChart }) : null),
    [method, chart, readyChart],
  );

  const getSummaryText = useMemo(() => {
    if (!readyChart || !compareRows.length) return undefined;
    return () =>
      [
        `【${title}摘要】共 ${compareRows.length} 个实算点位`,
        ...compareRows.slice(0, 14).map((r) =>
          `  ${auxPlanetCn(r.id)}：本命 ${auxSignCn(r.natalSign)} ${fmtDeg(r.natalDeg)} → ${title} ${auxSignCn(r.derivedSign)} ${fmtDeg(r.derivedDeg)}${r.derivedHouse ? `（${r.derivedHouse}宫${r.isAngular ? "·角" : ""}）` : ""}`,
        ),
      ].join("\n");
  }, [readyChart, compareRows, title]);

  const compareColumns: StudioProColumn<DivRow>[] = useMemo(
    () => [
      {
        key: "id",
        header: "点位",
        nowrap: true,
        sortable: true,
        sortValue: (row) => auxPlanetCn(row.id),
        searchValue: (row) => `${row.id} ${auxPlanetCn(row.id)} ${auxSignCn(row.natalSign)} ${auxSignCn(row.derivedSign)}`,
        render: (row) => (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <PlanetIcon planet={row.id} size="1.05em" fallback={null} />
            <span>{auxPlanetCn(row.id)}</span>
          </span>
        ),
      },
      {
        key: "natal",
        header: "本命",
        nowrap: true,
        render: (row) => (
          <span className="aux-lab-degree-inline">
            {resolveZodiacSign(row.natalSign) ? <ZodiacIcon sign={row.natalSign} size="1em" /> : null}
            <span>{auxSignCn(row.natalSign)}</span>
            <span className="aux-lab-degree-num">{fmtDeg(row.natalDeg)}</span>
          </span>
        ),
      },
      {
        key: "derived",
        header: title,
        nowrap: true,
        render: (row) => (
          <span className="aux-lab-degree-inline">
            {resolveZodiacSign(row.derivedSign) ? <ZodiacIcon sign={row.derivedSign} size="1em" /> : null}
            <span>{auxSignCn(row.derivedSign)}</span>
            <span className="aux-lab-degree-num">{fmtDeg(row.derivedDeg)}</span>
          </span>
        ),
      },
      {
        key: "house",
        header: "宫 / 变",
        align: "right",
        nowrap: true,
        sortable: true,
        sortValue: (row) => row.derivedHouse ?? 99,
        render: (row) => (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            {row.derivedHouse ? (
              <StudioDeltaBadge tone={row.isAngular ? "angular" : "neutral"}>
                {row.derivedHouse}宫{row.isAngular ? "·角" : ""}
              </StudioDeltaBadge>
            ) : null}
            {row.signChanged ? <StudioDeltaBadge tone="shift">换座</StudioDeltaBadge> : null}
          </span>
        ),
      },
    ],
    [title],
  );

  const sidebar = (
    <AuxiliaryDerivedSidebar
      params={{ ...chartParams, ...localOverrides }}
      onApply={apply}
      active={active}
    />
  );

  const wheel = (
    <WorkbenchCanvas fit="square" aria-label={`${title}盘面`}>
      <ReferenceSingleWheel
        chartData={readyChart}
        settings={settings}
        placeholder={placeholder}
        selectedId={highlight.selectedId}
        hoveredId={highlight.hoveredId}
        highlightedAspectPair={highlight.highlightedPair}
        onSelectObject={(obj) => {
          if (obj?.id) highlight.toggleSelect(String(obj.id));
        }}
        wheelSettings={{
          values: divisionalClassicalOverrides({ ...chartParams, ...localOverrides }),
          onTermsSaved: (table) => apply({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night }),
        }}
      />
    </WorkbenchCanvas>
  );

  const proDeck = (
    <div className="aux-lab-stack" data-testid={`aux-${method}-pro-deck`}>
      <InspectorTabStrip<"compare" | "deck">
        aria-label={`${title}专业面板`}
        value={proSection}
        onValueChange={setProSection}
        items={[
          { value: "compare", label: "本命→分盘对照" },
          { value: "deck", label: "完整古典 8 页" },
        ]}
      />
      {proSection === "compare" ? (
        <StudioProTable
          title={`本命 → ${title}位置对照`}
          note={
            method === "chart13"
              ? "按出生刻实算月/日日行速比 r 折算并整宫排布；点击任意行联动星盘。"
              : "每座均分 12 段（2°30′，希腊化十二分度 / D12），不同于 H12 调波；点击任意行联动星盘。"
          }
          rows={compareRows}
          columns={compareColumns}
          {...auxTableHighlightProps(highlight)}
          searchable
          filters={[
            { key: "angular", label: "仅看角宫", predicate: (r) => r.isAngular },
            { key: "changed", label: "仅看换座", predicate: (r) => r.signChanged },
          ]}
          interactionHint="点击或悬停行，左侧分盘即时高亮对应星体"
        />
      ) : readyChart ? (
        <div className="xy-workbench-fit-deck">
          <AstroInfoDeck
            chartData={readyChart}
            settings={settings}
            persistNatalSnapshot={false}
            referenceTabsOnly
            initialTab={inspectorTab}
            onTabChange={setInspectorTab}
          />
        </div>
      ) : null}
    </div>
  );

  const deck =
    viewMode === "plain" && plainModel ? (
      <AuxiliaryPlainDeck
        model={plainModel}
        onSwitchToPro={() => setViewMode("pro")}
        onFocusPoint={(id) => highlight.toggleSelect(id)}
        selectedFocusId={highlight.selectedId}
        testId={`aux-${method}-plain-deck`}
      />
    ) : (
      proDeck
    );

  return (
    <TechniqueVisibility.Provider value={parentVisible && active}>
      <section className="xy-workbench-frame min-w-0" aria-label={method === "chart13" ? "十三分形星盘" : "十二分星盘"}>
        <StudioWorkspaceShell
          dataMode={viewMode}
          dataTestId={`aux-${method}-studio`}
          commandBar={
            <StudioCommandBar
              ariaLabel={`${title}工作台控制栏`}
              left={
                <StudioModeSwitch
                  value={viewMode}
                  onChange={setViewMode}
                  compact={phone}
                  ariaLabel={`${title}视图模式`}
                />
              }
              center={
                <span className="text-xs text-xy-text-secondary">
                  {method === "chart13" ? "月日行速比细分 · 折算整宫" : "每座 2°30′ 十二分度 · 折算整宫"}
                </span>
              }
              actions={
                <StudioProActions
                  compact={phone}
                  disabled={!readyChart}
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
                settingsLabel: "分盘参数",
              }}
            />
          }
          settings={sidebar}
          pinnedSidebar={!phone && pinnedSidebar}
          settingsDrawerOpen={drawerOpen}
          onSettingsDrawerClose={() => setDrawerOpen(false)}
          settingsDrawerTitle={`${title}参数`}
          stage={wheel}
          deck={deck}
        />
      </section>
    </TechniqueVisibility.Provider>
  );
}
