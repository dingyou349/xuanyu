import type { MutableRefObject } from "react";
import type { Chart } from "../types";
import type { UnknownRecord } from "./directionTypes";
import type { GivenYearSession } from "./AstroGivenYearOriginalPanel";
import type { ProfectionSession } from "./AstroProfectionOriginalPanel";
import type { TimedPredictiveSession } from "./timedPredictiveSession";
import type { EphemerisViewState } from "./AstroEphemerisOriginalPanel";
import type { ReturnPanelSession } from "./AstroSolarLunarReturnOriginalPanel";
import { DirectionNowOverviewPanel } from "./DirectionNowOverviewPanel";
import {
  AstroPrimaryDirectionTable,
  AstroGivenYearOriginalPanel,
  AstroSolarArcOriginalPanel,
  AstroDecennialsOriginalPanel,
  AstroPrenatalSyzygyOriginalPanel,
  AstroExtraReturnsOriginalPanel,
  AstroTriplicityOriginalPanel,
  AstroBalbillusOriginalPanel,
  AstroYearSystem129OriginalPanel,
  AstroDeclinationOriginalPanel,
  AstroMichonPanel,
  AstroTimeLordsPanel,
  AstroDirectedFiguresPanel,
  AstroAgePointOriginalPanel,
  AstroPlanetaryAgesOriginalPanel,
  AstroKeypointsOriginalPanel,
  AstroProfectionOriginalPanel,
  AstroSiderealProgressionPanel,
  AstroUnifiedProgressionPanel,
  DesktopProgressionPanel,
  AstroReturnTimelineOriginalPanel,
  AstroEphemerisOriginalPanel,
  AstroMobileEphemerisPanel,
  AstroTermDistributionsPanel,
  AstroSolarLunarReturnOriginalPanel,
  SecondaryProgressionPanel,
  ReturnTimelinePanel,
  PrimaryDirChartPanel,
  PrimaryDirSpherePanel,
  WesternTimeLordsPanel,
} from "./directionPanelWorkspaces";

export interface DirectionStageRouterProps {
  currentTab: string;
  effectiveChart: Chart;
  queryParams: UnknownRecord;
  returnParams: UnknownRecord;
  nativeNatalParams: UnknownRecord;
  desktopProgression: boolean;
  compactViewport: boolean;
  ephemerisViewRef: MutableRefObject<EphemerisViewState | null>;
  returnSessionsRef: MutableRefObject<Partial<Record<"solar" | "lunar", ReturnPanelSession>>>;
  givenYearSessionRef: MutableRefObject<GivenYearSession | undefined>;
  profectionSessionRef: MutableRefObject<ProfectionSession | undefined>;
  solarArcSessionRef: MutableRefObject<TimedPredictiveSession | undefined>;
  onSelectTechnique?: (tab: string) => void;
  onOpenTechniqueDrawer?: () => void;
}

export function DirectionStageRouter({
  currentTab,
  effectiveChart,
  queryParams,
  returnParams,
  nativeNatalParams,
  desktopProgression,
  compactViewport,
  ephemerisViewRef,
  returnSessionsRef,
  givenYearSessionRef,
  profectionSessionRef,
  solarArcSessionRef,
  onSelectTechnique,
  onOpenTechniqueDrawer,
}: DirectionStageRouterProps) {
  switch (currentTab) {
    case "overview":
      return (
        <DirectionNowOverviewPanel
          chart={effectiveChart}
          queryParams={queryParams}
          onSelectTechnique={onSelectTechnique}
          onOpenTechniqueDrawer={onOpenTechniqueDrawer}
        />
      );
    case "primarydirect":
      return <AstroPrimaryDirectionTable chartParams={queryParams} chart={effectiveChart} />;
    case "jaynesprog":
      return <AstroDeclinationOriginalPanel chartParams={queryParams} chart={effectiveChart} />;
    case "vedicprog":
      return desktopProgression ? (
        <AstroUnifiedProgressionPanel mode="sidereal" chartParams={queryParams} chart={effectiveChart} />
      ) : (
        <AstroSiderealProgressionPanel chartParams={queryParams} chart={effectiveChart} />
      );
    case "progressions":
      return desktopProgression ? (
        <DesktopProgressionPanel chartParams={queryParams} chart={effectiveChart} />
      ) : (
        <SecondaryProgressionPanel
          chartParams={queryParams}
          chart={effectiveChart}
          initialTargetMode="date"
          snapshotModule="prog"
        />
      );
    case "distributions":
      return <AstroTermDistributionsPanel chartParams={queryParams} chart={effectiveChart} />;
    case "agepoint":
      return <AstroAgePointOriginalPanel chartParams={queryParams} chart={effectiveChart} />;
    case "ephemeris":
      return desktopProgression ? (
        <AstroEphemerisOriginalPanel
          chartParams={queryParams}
          chart={effectiveChart}
          savedView={ephemerisViewRef.current}
          onViewChange={(view) => {
            ephemerisViewRef.current = view;
          }}
        />
      ) : (
        <AstroMobileEphemerisPanel
          chartParams={queryParams}
          derivedChartParams={nativeNatalParams}
          chart={effectiveChart}
          savedView={ephemerisViewRef.current}
          onViewChange={(view) => {
            ephemerisViewRef.current = view;
          }}
        />
      );
    case "returntimeline":
      return (
        <AstroReturnTimelineOriginalPanel
          chartParams={queryParams}
          chart={effectiveChart}
          supplement={
            compactViewport ? (
              <ReturnTimelinePanel chartParams={queryParams} chart={effectiveChart} />
            ) : undefined
          }
        />
      );
    case "primarydirchart":
      return <PrimaryDirChartPanel chartParams={queryParams} chart={effectiveChart} />;
    case "primarydirsphere":
      return <PrimaryDirSpherePanel chartParams={queryParams} chart={effectiveChart} />;
    case "profection":
      return (
        <AstroProfectionOriginalPanel
          chart={effectiveChart}
          chartParams={queryParams}
          savedSession={profectionSessionRef.current}
          onSessionChange={(session) => {
            profectionSessionRef.current = session;
          }}
        />
      );
    case "solararc":
      return (
        <AstroSolarArcOriginalPanel
          chart={effectiveChart}
          chartParams={queryParams}
          savedSession={solarArcSessionRef.current}
          onSessionChange={(session) => {
            solarArcSessionRef.current = session;
          }}
        />
      );
    case "solarreturn":
      return (
        <AstroSolarLunarReturnOriginalPanel
          type="solar"
          chart={effectiveChart}
          chartParams={returnParams}
          savedSession={returnSessionsRef.current.solar}
          onSessionChange={(session) => {
            returnSessionsRef.current.solar = session;
          }}
        />
      );
    case "lunarreturn":
      return (
        <AstroSolarLunarReturnOriginalPanel
          type="lunar"
          chart={effectiveChart}
          chartParams={returnParams}
          savedSession={returnSessionsRef.current.lunar}
          onSessionChange={(session) => {
            returnSessionsRef.current.lunar = session;
          }}
        />
      );
    case "givenyear":
      return (
        <AstroGivenYearOriginalPanel
          chart={effectiveChart}
          chartParams={queryParams}
          savedSession={givenYearSessionRef.current}
          onSessionChange={(session) => {
            givenYearSessionRef.current = session;
          }}
        />
      );
    case "firdaria":
      return (
        <WesternTimeLordsPanel
          key="firdaria"
          chart={(effectiveChart || {}) as Chart}
          initialMethod="firdaria"
          autoCalculate
        />
      );
    case "decennials":
      return <AstroDecennialsOriginalPanel chart={effectiveChart} chartParams={queryParams} />;
    case "planetaryages":
      return <AstroPlanetaryAgesOriginalPanel chart={effectiveChart} />;
    case "yearsystem129":
      return <AstroYearSystem129OriginalPanel chart={effectiveChart} />;
    case "balbillus":
      return <AstroBalbillusOriginalPanel chart={effectiveChart} />;
    case "triplicityrulers":
      return (
        <AstroTriplicityOriginalPanel
          chart={effectiveChart}
          tripSystem={typeof queryParams.triplicity === "string" ? queryParams.triplicity : undefined}
        />
      );
    case "keypoints":
      return <AstroKeypointsOriginalPanel chart={effectiveChart} />;
    case "prenatalsyzygy":
      return <AstroPrenatalSyzygyOriginalPanel chart={effectiveChart} chartParams={queryParams} />;
    case "extrareturns":
      return <AstroExtraReturnsOriginalPanel chart={effectiveChart} chartParams={queryParams} />;
    case "michon":
      return <AstroMichonPanel chart={effectiveChart} chartParams={queryParams} />;
    case "timelords":
      return <AstroTimeLordsPanel chart={effectiveChart} chartParams={queryParams} />;
    case "neroman":
    case "bezzafigure":
    case "jayprofection":
      return (
        <AstroDirectedFiguresPanel
          key={currentTab}
          method={currentTab}
          chart={effectiveChart}
          chartParams={queryParams}
        />
      );
    default:
      return null;
  }
}
