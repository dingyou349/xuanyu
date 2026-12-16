import type { Chart } from "../../types";
import {
  originalDefaults,
  sourceDeck,
  type NativeStarqueRequest,
  type NativeStarqueResult,
  type StarqueSettings,
  type TarotDrawnEntry,
} from "./starqueNativeContract";
import { normalizeDrawn } from "./engine/pool.js";
import { DEFAULT_TAROT_SEED_MODE, loadStarqueUiPrefs, type StarqueUiPrefs } from "./starqueUiPrefs";
import type { NativeTarotArchive, NativeTarotContext } from "./starqueNativeArchive";
import { archiveFromChart, coordinateText, drawnToInput, initialTime } from "./tarotBoardHelpers";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";
import { asRecord } from "./tarotRecordHelpers";

export interface TarotBoardProps {
  chart?: Chart;
  defaultRitualOnFreshEntry?: boolean;
  onUpdate?: (updated: Record<string, unknown> | null) => void;
  onSaveCase?: () => void;
}

export interface TarotCompletedReading {
  result: NativeStarqueResult;
  request: NativeStarqueRequest;
  context?: NativeTarotContext;
  appliedKey: string;
}

export interface TarotBoardInitState {
  previousChart: Record<string, unknown> | null;
  prefs: StarqueUiPrefs | null;
  chartArchive: NativeTarotArchive | null;
  archiveError: string;
  initialDeck: string;
  initialSpread: string;
  initialSettings: StarqueSettings;
  initialPlace: NativeTarotContext;
  initialCardStyle: "symbol" | "real";
  initialDrawn: TarotDrawnEntry[] | null;
  initialSeedMode: "birth" | "manual" | "random" | "physical";
  initialManualSeed: string;
  initialDrawnInput: PhysicalDrawnRowInput[];
  isFreshSession: boolean;
  initialWorkspacePhase: "reading" | "ritual";
  initialClarifier: boolean;
  initialPersistedSeedMode: "birth" | "random";
}

export function buildInitialTarotBoardState(
  chart?: Chart,
  defaultRitualOnFreshEntry = false,
): TarotBoardInitState {
  const resultRecord = asRecord(chart?.result);
  const previousChart = asRecord(resultRecord?.tarot);
  const prefs = loadStarqueUiPrefs();

  let chartArchive: NativeTarotArchive | null = null;
  let archiveError = "";
  try {
    chartArchive = archiveFromChart(previousChart?.nativeSnapshot);
  } catch (e) {
    archiveError = e instanceof Error ? e.message : String(e);
  }

  const prevSchool = typeof previousChart?.school === "string" ? previousChart.school : "";
  const candidate =
    chartArchive?.request.deckId ??
    prefs?.deckId ??
    (prevSchool === "Etteilla"
      ? "etteilla"
      : prevSchool === "Marseille"
        ? "tdm"
        : prevSchool === "Thoth"
          ? "thoth"
          : prevSchool || "rws");

  let initialDeck = "rws";
  try {
    initialDeck = sourceDeck(candidate).id;
  } catch {
    initialDeck = "rws";
  }

  const initialSpread =
    chartArchive?.request.spreadType || (prefs?.deckId === initialDeck ? prefs.spreadId : "three");

  const initialSettings: StarqueSettings = chartArchive?.request.settings || {
    ...originalDefaults(sourceDeck(initialDeck)),
    ...(prefs?.deckId === initialDeck ? prefs.savedSettings : {}),
  };

  const initialPlace: NativeTarotContext = chartArchive?.context || {
    castTime: initialTime(chart, previousChart),
    lat: coordinateText(chart?.params?.latitude, "latitude"),
    lon: coordinateText(chart?.params?.longitude, "longitude"),
    zone: String(chart?.params?.zone || ""),
    cityName: String(
      (typeof previousChart?.coords === "string" ? previousChart.coords : "") ||
        chart?.params?.place ||
        chart?.params?.cityName ||
        "",
    ),
    seedMode: chartArchive ? "manual" : (prefs?.seedMode ?? DEFAULT_TAROT_SEED_MODE),
  };

  const archivedStyle = chartArchive?.cardStyle ?? previousChart?.cardStyle;
  const initialCardStyle: "symbol" | "real" =
    archivedStyle === "symbol" || archivedStyle === "real"
      ? archivedStyle
      : prefs?.artStyle === "symbol"
        ? "symbol"
        : "real";

  const initialDrawn = normalizeDrawn(chartArchive?.request.drawn) as TarotDrawnEntry[] | null;
  const initialSeedMode: "birth" | "manual" | "random" | "physical" = initialDrawn
    ? "physical"
    : initialPlace.seedMode;
  const initialManualSeed = chartArchive?.request.seed || "0";
  const initialDrawnInput = drawnToInput(initialDeck, initialDrawn);
  const isFreshSession = Boolean(
    defaultRitualOnFreshEntry && !chartArchive && !previousChart?.nativeSnapshot,
  );

  return {
    previousChart,
    prefs,
    chartArchive,
    archiveError,
    initialDeck,
    initialSpread,
    initialSettings,
    initialPlace,
    initialCardStyle,
    initialDrawn,
    initialSeedMode,
    initialManualSeed,
    initialDrawnInput,
    isFreshSession,
    initialWorkspacePhase: isFreshSession ? "ritual" : "reading",
    initialClarifier: chartArchive?.request.reportOptions.clarifier || false,
    initialPersistedSeedMode: prefs?.seedMode ?? DEFAULT_TAROT_SEED_MODE,
  };
}
