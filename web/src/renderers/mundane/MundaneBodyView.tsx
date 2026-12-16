import type { ElectionGeo } from "../../platform/election/electionNative";
import type { MundaneCyclePreferences, MundaneCycleYears } from "../../platform/mundane/mundaneCycleSettings";
import { MundaneCycleTables } from "./MundaneCycleTables";
import { MundaneChorographyBlock, MundaneJudgeBlocks, MundaneStarsBlock } from "./MundaneSharedBlocks";
import { MundaneProgressionBlock, MundaneScanBlocks } from "./MundaneProgressionAndScanViews";
import { MundaneIngressOverviewBlocks } from "./MundaneIngressOverview";
import {
  MundaneHoraryBlock,
  MundaneRegionOverviewBlocks,
  MundaneSolunarAngularityBlock,
  MundaneSolunarOverviewBlock,
} from "./MundaneRegionAndSolunarViews";
import {
  MundaneBarbaultBlock,
  MundaneGreatConjBlocks,
  MundaneGreatYearBlock,
  MundaneVedicDashaBlock,
  MundaneVedicKpBlock,
  MundaneVedicNavanayakaBlock,
  MundaneVedicOverviewBlocks,
  MundaneVedicTransitBlock,
  MundaneVedicWeatherBlock,
} from "./MundaneVedicAndLegacyCyclesViews";
import type {
  MundaneBackendTask,
  MundaneBarbaultResult,
  MundaneCapital,
  MundaneChartResult,
  MundaneEclipseDetail,
  MundaneFacts,
  MundaneGeo,
  MundaneGreatConjRow,
  MundaneNavanayakaData,
  MundanePatternsResult,
  MundaneRecord,
  MundaneRectificationRow,
  MundaneRulesetConfig,
  MundaneScanRow,
  MundaneSeasonalSeed,
  MundaneSecondaryResult,
  MundaneSolarReturnRow,
} from "./mundaneTypes";

export interface MundaneBodyViewProps {
  type: string;
  activeTab: string;
  referenceLayout: boolean;
  calculationVisible: boolean;
  yearNow: number;
  rulesetKey: string;
  cfg: MundaneRulesetConfig;
  orbScheme: string;
  ingressRule: string;
  ingressTerm: string;
  ingressMoment: string;
  solunarTypeKey: string;
  solunarWeights: string;
  solunarOrb: number;
  vedicYearLen: number;
  mhKind: string;
  foundingYear: number | null;
  regionTargetYear: number;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventBusy: boolean;
  geo: MundaneGeo;
  rectYearPick: number;
  rectYears: number[];
  relocCity: string;
  garbhaDate: string;
  selectedMoment: string;
  sarosFirstDate: string;
  sarosError: string;
  value: MundaneChartResult | null;
  facts: MundaneFacts | null;
  cycleParams: MundaneRecord | null;
  caseCycleSettings: MundaneCyclePreferences | null;
  hasCaseCycleYears: boolean;
  cycleYears: MundaneCycleYears;
  canRunPatterns: boolean;
  scan: MundaneBackendTask<MundaneScanRow[]>;
  seasonal: MundaneBackendTask<MundaneSeasonalSeed>;
  eclipseDetail: MundaneBackendTask<MundaneEclipseDetail>;
  greatConj: MundaneBackendTask<MundaneGreatConjRow[]>;
  barbault: MundaneBackendTask<MundaneBarbaultResult>;
  ingressRoot: MundaneBackendTask<{ moment: string }>;
  navanayaka: MundaneBackendTask<MundaneNavanayakaData>;
  solarReturn: MundaneBackendTask<MundaneSolarReturnRow>;
  secondary: MundaneBackendTask<MundaneSecondaryResult>;
  relocated: MundaneBackendTask<MundaneFacts>;
  rectification: MundaneBackendTask<MundaneRectificationRow[]>;
  patterns: MundaneBackendTask<MundanePatternsResult>;
  visiblePatterns: MundanePatternsResult | null;
  onSetCaseCycleSettings: (next: MundaneCyclePreferences) => void;
  onSetCaseCycleYears: (next: MundaneCycleYears) => void;
  onRunPatterns: () => void;
  onFoundingYearChange: (year: number | null) => void;
  onRegionTargetYearChange: (year: number) => void;
  onRunSolarReturn: (target: number) => void;
  onRunSecondary: (target: number) => void;
  onRunIngressRoot: (eventKey: string, kind: "solunar" | "vedic") => void;
  onRunNavanayaka: () => void;
  onGarbhaDateChange: (value: string) => void;
  onRunBarbault: () => void;
  onRunGreatConj: () => void;
  onChangeEventMoment: (next: { date: string; time: string }) => void;
  onEventError: (message: string) => void;
  onRectYearPickChange: (year: number) => void;
  onRectYearsChange: (years: number[]) => void;
  onRunRectification: () => void;
  onRunRelocation: (city: MundaneCapital) => void;
  onRunScan: () => void;
  onSelectScanRow: (row: MundaneScanRow) => void;
  onSarosFirstDateChange: (date: string) => void;
  onSarosError: (message: string) => void;
  onSelectSarosMoment: (moment: string, geo: ElectionGeo) => void;
  onRunSeasonal: () => void;
  onCastSeasonalIngress: (term: string, time: string) => void;
}

export function MundaneBodyView(p: MundaneBodyViewProps) {
  if (p.type === "cycles") {
    if (p.activeTab === "cycletables") {
      return (
        <MundaneCycleTables
          params={p.cycleParams}
          active={p.calculationVisible}
          settings={p.caseCycleSettings ?? undefined}
          years={p.hasCaseCycleYears ? p.cycleYears : undefined}
          onSettingsChange={p.caseCycleSettings ? p.onSetCaseCycleSettings : undefined}
          onYearsChange={p.hasCaseCycleYears ? p.onSetCaseCycleYears : undefined}
        />
      );
    }
    if (p.referenceLayout) return null;
    if (p.activeTab === "greatyear") return <MundaneGreatYearBlock yearNow={p.yearNow} />;
    if (p.activeTab === "barbault") return <MundaneBarbaultBlock barbault={p.barbault} onRunBarbault={p.onRunBarbault} />;
    return <MundaneGreatConjBlocks greatConj={p.greatConj} onRunGreatConj={p.onRunGreatConj} />;
  }
  if (p.activeTab === "judge") {
    return (
      <MundaneJudgeBlocks
        facts={p.facts} value={p.value} rulesetKey={p.rulesetKey} cfg={p.cfg}
        referenceLayout={p.referenceLayout} patterns={p.patterns} visiblePatterns={p.visiblePatterns}
        canRunPatterns={p.canRunPatterns} onRunPatterns={p.onRunPatterns}
      />
    );
  }
  if (p.activeTab === "choro") return <MundaneChorographyBlock facts={p.facts} cfg={p.cfg} />;
  if (p.activeTab === "stars") return <MundaneStarsBlock facts={p.facts} value={p.value} yearNow={p.yearNow} />;
  if (p.activeTab === "prog") {
    return (
      <MundaneProgressionBlock
        facts={p.facts} referenceLayout={p.referenceLayout} type={p.type} yearNow={p.yearNow}
        foundingYear={p.foundingYear} regionTargetYear={p.regionTargetYear}
        solarReturn={p.solarReturn} secondary={p.secondary}
        onFoundingYearChange={p.onFoundingYearChange} onRegionTargetYearChange={p.onRegionTargetYearChange}
        onRunSolarReturn={p.onRunSolarReturn} onRunSecondary={p.onRunSecondary}
      />
    );
  }
  if (p.type === "solunar") {
    return p.activeTab === "angularity"
      ? <MundaneSolunarAngularityBlock facts={p.facts} solunarOrb={p.solunarOrb} />
      : <MundaneSolunarOverviewBlock solunarTypeKey={p.solunarTypeKey} solunarWeights={p.solunarWeights} solunarOrb={p.solunarOrb} facts={p.facts} referenceLayout={p.referenceLayout} ingressRoot={p.ingressRoot} onRunIngressRoot={p.onRunIngressRoot} />;
  }
  if (p.type === "vedicmundane") {
    if (p.activeTab === "navanayaka") return <MundaneVedicNavanayakaBlock navanayaka={p.navanayaka} onRunNavanayaka={p.onRunNavanayaka} />;
    if (p.activeTab === "dasha") return <MundaneVedicDashaBlock facts={p.facts} ingressMoment={p.ingressRoot.data?.moment} yearNow={p.yearNow} vedicYearLen={p.vedicYearLen} />;
    if (p.activeTab === "kp") return <MundaneVedicKpBlock facts={p.facts} />;
    if (p.activeTab === "weather") return <MundaneVedicWeatherBlock garbhaDate={p.garbhaDate} onGarbhaDateChange={p.onGarbhaDateChange} />;
    if (p.activeTab === "transit") return <MundaneVedicTransitBlock />;
    return <MundaneVedicOverviewBlocks facts={p.facts} yearNow={p.yearNow} referenceLayout={p.referenceLayout} ingressRoot={p.ingressRoot} onRunIngressRoot={p.onRunIngressRoot} />;
  }
  if (p.type === "mundanehorary") return <MundaneHoraryBlock facts={p.facts} mhKind={p.mhKind} />;
  if (p.type === "region") {
    return (
      <MundaneRegionOverviewBlocks
        facts={p.facts} type={p.type} referenceLayout={p.referenceLayout}
        eventDate={p.eventDate} eventTime={p.eventTime} rectYearPick={p.rectYearPick} rectYears={p.rectYears}
        rectification={p.rectification} relocCity={p.relocCity} relocated={p.relocated}
        onChangeEventMoment={p.onChangeEventMoment} onEventError={p.onEventError}
        onRectYearPickChange={p.onRectYearPickChange} onRectYearsChange={p.onRectYearsChange}
        onRunRectification={p.onRunRectification} onRunRelocation={p.onRunRelocation}
      />
    );
  }
  if (p.type === "newmoon" || p.type === "fullmoon" || p.type === "solecl" || p.type === "lunecl") {
    return (
      <MundaneScanBlocks
        type={p.type} yearNow={p.yearNow} referenceLayout={p.referenceLayout}
        selectedMoment={p.selectedMoment} facts={p.facts} orbScheme={p.orbScheme} cfg={p.cfg}
        scan={p.scan} eclipseDetail={p.eclipseDetail} sarosFirstDate={p.sarosFirstDate} sarosError={p.sarosError}
        eventDate={p.eventDate} eventZone={p.eventZone} eventBusy={p.eventBusy} geo={p.geo}
        onRunScan={p.onRunScan} onSelectScanRow={p.onSelectScanRow}
        onSarosFirstDateChange={p.onSarosFirstDateChange} onSarosError={p.onSarosError}
        onSelectSarosMoment={p.onSelectSarosMoment}
      />
    );
  }
  return (
    <MundaneIngressOverviewBlocks
      referenceLayout={p.referenceLayout} ingressMoment={p.ingressMoment} ingressTerm={p.ingressTerm}
      ingressRule={p.ingressRule} yearNow={p.yearNow} value={p.value} facts={p.facts} type={p.type}
      cfg={p.cfg} seasonal={p.seasonal} onRunSeasonal={p.onRunSeasonal} onCastSeasonalIngress={p.onCastSeasonalIngress}
    />
  );
}
