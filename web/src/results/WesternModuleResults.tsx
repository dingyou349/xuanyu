import { lazy, type ReactNode } from "react";
import { LazyData } from "../components/result/DataView";
import { TechniqueQuickFunctions } from "../components/workbench/TechniqueQuickFunctions";
import { StandalonePredictiveRadix } from "../direction/StandalonePredictiveRadix";
import { submittedPredictiveTarget } from "../direction/submittedPredictiveTarget";
import { CalendarSourceRecord } from "../renderers/calendar/CalendarSourceRecord";
import { ResultShell } from "../renderers/result-shell/ResultShell";
import {
  auxiliaryResultWorkspace,
  calendarResultWorkspace,
  derivedResultWorkspace,
  planetaryArcResultWorkspace,
  profectionResultWorkspace,
  progressionResultWorkspace,
  relativeResultWorkspace,
  solarArcResultWorkspace,
  solarLunarReturnResultWorkspace,
  spaceChartResultWorkspace,
  zodiacalReleaseResultWorkspace,
} from "../resultWorkspaceLoaders";
import type { Chart } from "../types";
import { object, type RecordData } from "../utils/resultValue";
import { Block, ChartView } from "./GenericResultBlocks";
import type { ModuleResultsProps } from "./resultTypes";

const SpaceChartWorkspace = spaceChartResultWorkspace.Component;
const CalendarAlmanacBoard = calendarResultWorkspace.Component;
const AstroTrueSolarArcTransitPanel = solarArcResultWorkspace.Component;
const AstroPlanetaryArcNativePanel = planetaryArcResultWorkspace.Component;
const AstroSolarLunarReturnOriginalPanel = solarLunarReturnResultWorkspace.Component;
const AstroProfectionOriginalPanel = profectionResultWorkspace.Component;
const SwissProgressionPanel = progressionResultWorkspace.Component;
const AstroOriginalDerivedPanel = derivedResultWorkspace.Component;
const AstroZodiacalReleaseOriginalPanel = zodiacalReleaseResultWorkspace.Component;
const RelativeWorkbench = relativeResultWorkspace.Component;
const AuxiliaryChartBoard = auxiliaryResultWorkspace.Component;

const TarotSpreadBoard = lazy(() =>
  import("../renderers/tarot/TarotSpread").then((m) => ({ default: m.TarotSpreadBoard })),
);
const LuoPanDial = lazy(() =>
  import("../renderers/luopan/LuoPanDial").then((m) => ({ default: m.LuoPanDial })),
);
const FenZhiJieQiBoard = lazy(() =>
  import("../renderers/fenzhi/FenZhiJieQiBoard").then((m) => ({ default: m.FenZhiJieQiBoard })),
);
const AstroAnalysisBoard = lazy(() =>
  import("../renderers/astro/AstroAnalysisBoard").then((m) => ({ default: m.AstroAnalysisBoard })),
);
const Gong12Board = lazy(() =>
  import("../renderers/auxiliary/Gong12Board").then((m) => ({ default: m.Gong12Board })),
);
const BaziPithyBoard = lazy(() =>
  import("../renderers/auxiliary/BaziPithyBoard").then((m) => ({ default: m.BaziPithyBoard })),
);
const GuaSymBoard = lazy(() =>
  import("../renderers/auxiliary/GuaSymBoard").then((m) => ({ default: m.GuaSymBoard })),
);
const PlanetariumMain = lazy(() =>
  import("../planetarium/PlanetariumMain").then((m) => ({ default: m.PlanetariumMain })),
);

export function renderWesternModuleResult(
  props: ModuleResultsProps,
  r: RecordData,
): ReactNode | null {
  const {
    chart,
    resultViewIdentity,
    theme,
    onRecalculate,
    calculating,
    variant,
    onSelectCalendarView,
    workspaceView,
    onOpenSingle,
    onOpenMulti,
  } = props;

  // E14：推运/派生 kind 的渲染出口在此（面板被 AstroResultStudio / AstroDirectBoard 复用，
  // 不能自带结果外壳，否则在星盘页里会嵌套两套面包屑）。统一在此包 ResultShell。
  const shelled = (node: ReactNode) => (
    <ResultShell
      kind={chart.kind}
      as="section"
      title={false}
      rootClassName="technique-sub-panel module-direction-shell"
      tools={{ kind: chart.kind, chart, onRecalculate }}
    >
      {node}
    </ResultShell>
  );

  if (chart.kind === "auxiliary-gong12") return <Gong12Board chart={chart} />;
  if (chart.kind === "auxiliary-pithy") return <BaziPithyBoard chart={chart} />;
  if (chart.kind === "auxiliary-guasym") return <GuaSymBoard chart={chart} />;

  const initialTarget = submittedPredictiveTarget(chart.params?.options);
  const withPredictiveRadix = (render: (radix: Chart) => ReactNode) => (
    <StandalonePredictiveRadix key={resultViewIdentity} source={chart}>
      {render}
    </StandalonePredictiveRadix>
  );

  if (chart.kind === "solararc") {
    return shelled(
      withPredictiveRadix((radix) => (
        <AstroTrueSolarArcTransitPanel
          chart={radix}
          chartParams={radix.params}
          method="solar_arc"
          initialTarget={initialTarget}
        />
      )),
    );
  }
  if (chart.kind === "planetaryarc") {
    return shelled(
      withPredictiveRadix((radix) => (
        <AstroPlanetaryArcNativePanel
          chart={radix}
          chartParams={radix.params}
          initialTarget={initialTarget}
        />
      )),
    );
  }
  if (chart.kind === "solarreturn" || chart.kind === "lunarreturn") {
    const type = chart.kind === "solarreturn" ? "solar" : "lunar";
    return shelled(
      withPredictiveRadix((radix) => (
        <AstroSolarLunarReturnOriginalPanel
          type={type}
          chart={radix}
          chartParams={radix.params}
          initialTarget={initialTarget}
        />
      )),
    );
  }
  if (chart.kind === "profection") {
    return shelled(
      withPredictiveRadix((radix) => (
        <AstroProfectionOriginalPanel chart={radix} initialTarget={initialTarget} />
      )),
    );
  }
  if (chart.kind === "secondary") {
    return withPredictiveRadix((radix) => (
      <SwissProgressionPanel
        chart={radix}
        chartParams={radix.params}
        exportChart={chart}
        initialTarget={initialTarget}
      />
    ));
  }
  if (chart.kind === "zodiacalrelease") {
    return (
      <AstroZodiacalReleaseOriginalPanel key={resultViewIdentity} chart={chart} standalone />
    );
  }
  if (chart.kind === "harmonic" || chart.kind === "draconic" || chart.kind === "relocation") {
    return shelled(
      <AstroOriginalDerivedPanel
        chart={chart}
        chartParams={chart.params as unknown as Record<string, unknown>}
        initialMethod={chart.kind as "harmonic" | "draconic" | "relocation"}
      />,
    );
  }
  if (chart.kind === "chart3d") {
    return (
      <SpaceChartWorkspace
        chart={chart}
        onRecalculate={onRecalculate}
        calculating={calculating}
      />
    );
  }
  if (chart.kind === "planetarium") {
    return (
      <PlanetariumMain
        chartParams={chart.params}
        fields={object(r.fields || r.astronomicalState || r)}
        theme={theme}
        active={true}
      />
    );
  }
  if (chart.kind === "calendar" || chart.kind === "nongli") {
    return (
      <>
        <CalendarAlmanacBoard
          key={JSON.stringify([
            chart.kind,
            chart.id,
            chart.params?.date,
            chart.params?.time,
            object(chart.params).hour,
            object(chart.params).ad,
            object(chart.params?.options).ad,
          ])}
          chart={chart}
          initialView={variant}
          onSelectView={onSelectCalendarView}
        />
        <CalendarSourceRecord chart={chart} result={r} />
      </>
    );
  }
  if (chart.kind === "germany") {
    return (
      <>
        <TechniqueQuickFunctions kind="germany" label="辅助盘" />
        <AuxiliaryChartBoard
          chart={chart}
          variant={variant}
          initialView={workspaceView}
          onRecalculate={onRecalculate}
          onOpenMulti={onOpenMulti}
        />
      </>
    );
  }
  if (chart.kind === "composite") {
    return (
      <>
        <AuxiliaryChartBoard chart={chart} onRecalculate={onRecalculate} />
        <ChartView title="实际星盘" value={r} />
        {Boolean(r.positions) && <Block title="转换位置" value={r.positions} />}
      </>
    );
  }
  if (chart.kind === "synastry") {
    return (
      <>
        <RelativeWorkbench
          chart={chart}
          theme={theme}
          variant={variant}
          onRecalculate={onRecalculate}
          onOpenSingle={onOpenSingle}
        />
        {!variant && (
          <>
            <ChartView title="第一人星盘" value={r.inner} />
            <ChartView title="第二人星盘" value={r.outer} />
            <LazyData
              title="双盘相位"
              value={{
                inner: object(r.inner).aspects,
                outer: object(r.outer).aspects,
              }}
            />
          </>
        )}
      </>
    );
  }
  if (chart.kind === "tarot") return <TarotSpreadBoard chart={chart} />;
  if (chart.kind === "fengshui") return <LuoPanDial chart={chart} />;
  if (chart.kind === "fenzhi") return <FenZhiJieQiBoard result={r} source={chart.params} />;
  if (chart.kind === "analysis") return <AstroAnalysisBoard chart={chart} result={r} />;
  return null;
}
