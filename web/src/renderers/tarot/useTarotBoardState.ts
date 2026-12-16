import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { buildTarotSnapshotText } from "../../ai/tarotSnapshot";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import type { AstroCivilStep } from "../shared/civilTime";
import {
  enforceSourceCaps,
  readNativeStarque,
  sourceDeck,
  sourceTabsFor,
  STARQUE_SPREADS,
  type NativeStarqueRequest,
  type NativeStarqueResult,
  type NativeStarqueTab,
  type StarqueSettings,
  type TarotDrawnEntry,
} from "./starqueNativeContract";
import { drawnFits } from "./engine/manualDraw.js";
import { sourceDeckHasRealArt } from "./starqueCardArt";
import { persistStarqueUiPrefs } from "./starqueUiPrefs";
import {
  compareNativeTarotArchive,
  type NativeTarotContext,
} from "./starqueNativeArchive";
import { nextRandomSeed, sourceSeed, validateContext } from "./tarotBoardHelpers";
import {
  buildInitialTarotBoardState,
  type TarotBoardProps,
  type TarotCompletedReading,
} from "./tarotBoardInit";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";
import type { TarotPlainTab } from "./TarotPlainDeck";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";

export function useTarotBoardState(
  { chart, defaultRitualOnFreshEntry = false, onUpdate }: TarotBoardProps,
  resetRevealState: (faceDown: boolean, ritualDeal?: boolean) => void,
) {
  const [init] = useState(() => buildInitialTarotBoardState(chart, defaultRitualOnFreshEntry));

  const [deckId, setDeckId] = useState(init.initialDeck);
  const [spreadId, setSpreadId] = useState(init.initialSpread);
  const [settings, setSettings] = useState<StarqueSettings>(init.initialSettings);
  const [questionDraft, setQuestionDraft] = useState(init.initialSettings.question);
  const [castTime, setCastTime] = useState(init.initialPlace.castTime);
  const [geo, setGeo] = useState({ lat: init.initialPlace.lat, lon: init.initialPlace.lon });
  const [zone, setZone] = useState(init.initialPlace.zone);
  const [coords, setCoords] = useState(init.initialPlace.cityName);
  const [appliedPlace, setAppliedPlace] = useState(init.initialPlace);
  const [contextKnown, setContextKnown] = useState(!init.chartArchive || Boolean(init.chartArchive.context));
  const [stepSize, setStepSize] = useState<AstroCivilStep>("4m");
  const [cardStyle, setCardStyle] = useState<"symbol" | "real">(init.initialCardStyle);
  const [seedMode, setSeedMode] = useState<"birth" | "manual" | "random" | "physical">(init.initialSeedMode);
  const [manualSeed, setManualSeed] = useState(init.initialManualSeed);
  const [drawn, setDrawn] = useState<TarotDrawnEntry[] | null>(init.initialDrawn);
  const [drawnInput, setDrawnInput] = useState<PhysicalDrawnRowInput[]>(init.initialDrawnInput);
  const [completed, setCompleted] = useState<TarotCompletedReading | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [detailCard, setDetailCard] = useState<TarotCardRecord | null>(null);
  const [activeTab, setActiveTab] = useState<NativeStarqueTab>("overview");
  const [plainTab, setPlainTab] = useState<TarotPlainTab>("summary");
  const [workspacePhase, setWorkspacePhase] = useState<"reading" | "ritual">(init.initialWorkspacePhase);
  const [clarifier, setClarifier] = useState(init.initialClarifier);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(init.archiveError);
  const [notice, setNotice] = useState("");

  const initialArchiveFault = useRef(init.archiveError);
  const initialArchive = useRef(init.chartArchive);
  const previousChartRef = useRef(init.previousChart);
  const legacyContext = useRef<NativeTarotContext | undefined>(undefined);
  const latestCardStyle = useRef(cardStyle);
  const seedModeRef = useRef(seedMode);
  seedModeRef.current = seedMode;
  const persistedSeedMode = useRef<"birth" | "random">(init.initialPersistedSeedMode);
  const drawnRef = useRef(drawn);
  drawnRef.current = drawn;
  const lastVisibleReading = useRef<TarotCompletedReading | null>(null);
  useLayoutEffect(() => {
    if (completed) lastVisibleReading.current = completed;
  }, [completed]);

  const currentRequest = useRef<NativeStarqueRequest | null>(null);
  const epoch = useRef(0);
  const pendingContext = useRef<{ serial: number; context?: NativeTarotContext; key: string } | null>(null);
  const skipDependencyChange = useRef(false);
  const latestUpdate = useRef(onUpdate);
  latestUpdate.current = onUpdate;
  const chartRef = useRef(chart);
  chartRef.current = chart;

  const deck = sourceDeck(deckId);
  const sourceSpread = deck.caps.spreads.includes(spreadId) ? spreadId : deck.caps.spreads[0];
  const spread = STARQUE_SPREADS[sourceSpread];
  const appliedKey = canonicalSourceValue(appliedPlace);
  const current =
    completed &&
    completed.appliedKey === appliedKey &&
    completed.request.deckId === deckId &&
    completed.request.spreadType === sourceSpread &&
    canonicalSourceValue(completed.request.settings) === canonicalSourceValue(settings) &&
    completed.request.reportOptions.clarifier === clarifier &&
    canonicalSourceValue(completed.request.drawn ?? null) === canonicalSourceValue(drawn ?? null)
      ? completed
      : null;
  const result = current?.result || null;
  const lastRequest = current?.request || null;
  const previous = lastVisibleReading.current;
  const displayed =
    current || (previous?.request.deckId === deckId && previous.request.spreadType === sourceSpread ? previous : null);
  const effectiveCardStyle: "symbol" | "real" = sourceDeckHasRealArt(deckId) ? cardStyle : "symbol";
  const drawsList: TarotDraw[] = displayed?.result.reading.draws ?? [];

  const publish = useCallback(
    (request: NativeStarqueRequest, output: NativeStarqueResult, context?: NativeTarotContext) => {
      const currentStyle = latestCardStyle.current;
      latestUpdate.current?.({
        school: request.deckId,
        spreadMode: request.spreadType,
        ...(context ? { castTime: context.castTime, coords: context.cityName } : {}),
        cardStyle: currentStyle,
        allowReversed: request.settings.reversals,
        nativeSnapshot: {
          version: 1,
          formatRevision: 2,
          savedAt: new Date().toISOString(),
          request,
          result: output,
          cardStyle: currentStyle,
          ...(context ? { context } : {}),
        },
      });
    },
    [],
  );

  const run = useCallback(
    async (request: NativeStarqueRequest, context: NativeTarotContext | undefined, contextKey: string) => {
      const serial = ++epoch.current;
      pendingContext.current = { serial, context, key: contextKey };
      setCompleted(null);
      setDetailCard(null);
      invalidateTechniqueSnapshot("tarot");
      latestUpdate.current?.(null);
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const output = await readNativeStarque(request);
        if (serial !== epoch.current) return;
        const latest =
          pendingContext.current?.serial === serial ? pendingContext.current : { context, key: contextKey };
        const prevReq = currentRequest.current;
        currentRequest.current = request;
        setCompleted({ request, result: output, context: latest.context, appliedKey: latest.key });
        if (
          prevReq?.deckId !== request.deckId ||
          prevReq?.spreadType !== request.spreadType ||
          prevReq?.seed !== request.seed ||
          canonicalSourceValue(prevReq?.drawn ?? null) !== canonicalSourceValue(request.drawn ?? null)
        ) {
          setSelectedIdx(0);
        } else {
          const count = Array.isArray(output.reading.draws) ? output.reading.draws.length : 0;
          setSelectedIdx((idx) => Math.min(idx, Math.max(0, count - 1)));
        }
        publish(request, output, latest.context);
      } catch (e) {
        if (serial === epoch.current) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (serial === epoch.current) {
          pendingContext.current = null;
          setBusy(false);
        }
      }
    },
    [publish],
  );

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!spread || initialArchiveFault.current) return;
    if (skipDependencyChange.current) {
      skipDependencyChange.current = false;
      return;
    }
    const archived = initialArchive.current;
    if (archived) {
      initialArchive.current = null;
      const serial = ++epoch.current;
      pendingContext.current = { serial, context: archived.context, key: appliedKey };
      setCompleted(null);
      invalidateTechniqueSnapshot("tarot");
      latestUpdate.current?.(null);
      setBusy(true);
      setError("");
      void readNativeStarque(archived.request)
        .then((output) => {
          if (serial !== epoch.current) return;
          compareNativeTarotArchive(archived, output);
          currentRequest.current = archived.request;
          let context = archived.context;
          const prevCastTime = previousChartRef.current?.castTime;
          if (!context && prevCastTime) {
            try {
              context = validateContext({
                castTime: String(prevCastTime),
                lat: "",
                lon: "",
                zone: "",
                cityName: "",
                seedMode: "manual",
              });
            } catch {
              /* legacy chart did not preserve valid time */
            }
          }
          const latest = pendingContext.current?.serial === serial ? pendingContext.current : null;
          if (latest?.context) context = latest.context;
          legacyContext.current = archived.context ? undefined : context;
          resetRevealState(false, false);
          setWorkspacePhase("reading");
          setCompleted({
            request: archived.request,
            result: output,
            context,
            appliedKey: latest?.key || appliedKey,
          });
          publish(archived.request, output, context);
          setNotice(
            archived.request.drawn?.length
              ? "已按录入的实体牌面恢复图表档案"
              : "已按原抽牌记录核验并恢复",
          );
        })
        .catch((e) => {
          if (serial === epoch.current) setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          if (serial === epoch.current) {
            pendingContext.current = null;
            setBusy(false);
          }
        });
      return;
    }
    const prevReq = currentRequest.current;
    const activeDrawn = drawnRef.current;
    const sameReq = Boolean(
      prevReq &&
        prevReq.deckId === deckId &&
        prevReq.spreadType === sourceSpread &&
        prevReq.settings === settings &&
        prevReq.reportOptions.clarifier === clarifier &&
        current,
    );
    const runOrFail = (req: NativeStarqueRequest) => {
      try {
        const context = contextKnown ? validateContext(appliedPlace) : legacyContext.current;
        void runRef.current(req, context, appliedKey);
      } catch (e) {
        ++epoch.current;
        setCompleted(null);
        invalidateTechniqueSnapshot("tarot");
        latestUpdate.current?.(null);
        setBusy(false);
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    if (activeDrawn && activeDrawn.length) {
      if (sameReq && canonicalSourceValue(prevReq?.drawn ?? null) === canonicalSourceValue(activeDrawn)) return;
      const fit = drawnFits(deckId, sourceSpread, activeDrawn, enforceSourceCaps(deck, settings, sourceSpread));
      if (!fit.ok) {
        ++epoch.current;
        setDrawn(null);
        setCompleted(null);
        invalidateTechniqueSnapshot("tarot");
        latestUpdate.current?.(null);
        setBusy(false);
        setNotice(`${fit.message}；实体牌局请按当前牌阵重新录入后点「排出」`);
        return;
      }
      runOrFail({ deckId, spreadType: sourceSpread, seed: "", settings, reportOptions: { clarifier }, drawn: activeDrawn });
      return;
    }
    if (seedModeRef.current === "physical" || workspacePhase === "ritual" || (sameReq && seedModeRef.current !== "birth")) return;
    const seed =
      prevReq?.seed ??
      (appliedPlace.seedMode === "random"
        ? nextRandomSeed()
        : appliedPlace.seedMode === "manual"
          ? manualSeed.trim() ? manualSeed : "0"
          : sourceSeed(appliedPlace.castTime, chartRef.current, appliedPlace));
    runOrFail({ deckId, spreadType: sourceSpread, seed, settings, reportOptions: { clarifier } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, deckId, sourceSpread, settings, clarifier, appliedPlace, spread, contextKnown, drawn, workspacePhase]);

  useEffect(() => () => { epoch.current += 1; }, []);

  useEffect(() => {
    try {
      persistStarqueUiPrefs({
        deckId,
        spreadId: sourceSpread,
        settings,
        seedMode: persistedSeedMode.current,
        artStyle: cardStyle === "real" ? "image" : "symbol",
        geometry: false,
      });
    } catch {
      /* Preferences are optional */
    }
  }, [deckId, sourceSpread, settings, seedMode, cardStyle]);

  useEffect(() => {
    const currentReading = result?.reading?.deckId === deckId ? result.reading : null;
    const tabs = sourceTabsFor(deck, currentReading, sourceSpread);
    if (!tabs.some((tab) => tab.key === activeTab)) setActiveTab("overview");
  }, [deck, deckId, result, sourceSpread, activeTab]);

  // AI 快照：仅在 Rust 原生抽牌结果真实返回后注册；网页预览/失败时绝不注册示例牌面。
  useEffect(() => {
    if (!result || !lastRequest || drawsList.length === 0) {
      invalidateTechniqueSnapshot("tarot");
      return;
    }
    const text = buildTarotSnapshotText(result, lastRequest, current?.context);
    saveTechniqueSnapshot("tarot", text, {
      tab: "牌阵",
      ...(chart ? { sourceSignature: sourceSignature(chart) } : {}),
    });
    return registerAiSnapshot("tarot.reading", () => ({
      id: "tarot.reading",
      title: "塔罗牌阵实算记录",
      text,
      ...(chart ? { sourceSignature: sourceSignature(chart) } : {}),
    }));
  }, [result, lastRequest, current?.context, chart, drawsList.length]);

  return {
    chart,
    isFreshSession: init.isFreshSession,
    deckId, setDeckId,
    spreadId, setSpreadId,
    settings, setSettings,
    questionDraft, setQuestionDraft,
    castTime, setCastTime,
    geo, setGeo,
    zone, setZone,
    coords, setCoords,
    appliedPlace, setAppliedPlace,
    contextKnown, setContextKnown,
    stepSize, setStepSize,
    cardStyle, setCardStyle,
    seedMode, setSeedMode,
    manualSeed, setManualSeed,
    drawn, setDrawn,
    drawnInput, setDrawnInput,
    completed, setCompleted,
    selectedIdx, setSelectedIdx,
    detailCard, setDetailCard,
    activeTab, setActiveTab,
    plainTab, setPlainTab,
    workspacePhase, setWorkspacePhase,
    clarifier, setClarifier,
    busy, setBusy,
    error, setError,
    notice, setNotice,
    deck, sourceSpread, spread, appliedKey,
    current, result, lastRequest, displayed,
    effectiveCardStyle, drawsList,
    publish, run, resetRevealState,
    refs: {
      initialArchiveFault,
      legacyContext,
      latestCardStyle,
      persistedSeedMode,
      currentRequest,
      epoch,
      pendingContext,
      skipDependencyChange,
      latestUpdate,
    },
  };
}

export type TarotBoardState = ReturnType<typeof useTarotBoardState>;
