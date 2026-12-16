import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { chartZoneCurrentCivil, shiftAstroCivilTime } from "../shared/civilTime";
import type { DivinationMoment } from "../shared/DivinationTimeField";
import {
  enforceSourceCaps,
  originalDefaults,
  readNativeStarque,
  sourceDeck,
  type NativeStarqueRequest,
  type NativeStarqueResult,
  type StarqueSettings,
  type TarotDrawnEntry,
} from "./starqueNativeContract";
import { getDeckCards } from "./engine/deckRegistry.js";
import { drawnCountOf, drawnFits, resolveDrawnInput } from "./engine/manualDraw.js";
import type { NativeTarotContext } from "./starqueNativeArchive";
import { nextRandomSeed, sourceSeed, validateContext } from "./tarotBoardHelpers";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";
import type { TarotBoardState } from "./useTarotBoardState";

export function useTarotBoardCommands(state: TarotBoardState) {
  const {
    chart,
    deckId, setDeckId,
    setSpreadId,
    settings, setSettings,
    questionDraft, setQuestionDraft,
    castTime, setCastTime,
    geo, setGeo,
    zone, setZone,
    coords, setCoords,
    appliedPlace, setAppliedPlace,
    contextKnown, setContextKnown,
    stepSize,
    setCardStyle,
    seedMode, setSeedMode,
    manualSeed, setManualSeed,
    drawn, setDrawn,
    drawnInput, setDrawnInput,
    setCompleted,
    setSelectedIdx,
    setDetailCard,
    workspacePhase, setWorkspacePhase,
    clarifier,
    setError,
    setNotice,
    deck, sourceSpread, spread, appliedKey,
    current, result,
    publish, run, resetRevealState,
    refs,
  } = state;

  const changeDeck = (id: string) => {
    const next = sourceDeck(id);
    const defaults = originalDefaults(next);
    if (drawn?.length || drawnInput.length) {
      const oldSid: Record<number, string> = {};
      for (const c of getDeckCards(deckId) as Array<{ id: number; sid?: string }>) {
        if (c?.sid) oldSid[c.id] = c.sid;
      }
      const newId: Record<string, number> = {};
      for (const c of getDeckCards(id) as Array<{ id: number; sid?: string }>) {
        if (c?.sid) newId[c.sid] = c.id;
      }
      setDrawnInput((prev) => prev.map((v) => (v?.sid && newId[v.sid] !== undefined ? v : {})));
      if (drawn?.length) {
        const remapped = drawn.map((d) => ({ id: newId[oldSid[d.id]], reversed: Boolean(d.reversed) }));
        if (remapped.every((d) => Number.isInteger(d.id))) {
          setDrawn(remapped);
        } else {
          setDrawn(null);
          setCompleted(null);
          invalidateTechniqueSnapshot("tarot");
          refs.latestUpdate.current?.(null);
          setNotice("新牌组里没有录入的那几张牌；实体牌局请按新牌组重新录入后点「排出」");
        }
      }
    }
    setDeckId(id);
    setSpreadId((curr) => (next.caps.spreads.includes(curr) ? curr : next.caps.spreads[0]));
    resetRevealState(false, false);
    setSettings((curr) => ({
      ...curr,
      question: questionDraft,
      reversals: defaults.reversals,
      dignities: defaults.dignities,
      variant: defaults.variant,
      showCorrespondences: defaults.showCorrespondences,
      meaningSystem: defaults.meaningSystem,
    }));
  };

  const changeSpread = (id: string) => {
    resetRevealState(false, false);
    const need = drawnCountOf(id);
    setDrawnInput((prev) => {
      if (!prev.length) return prev;
      if (need === null) {
        let lastPicked = -1;
        prev.forEach((v, i) => {
          if (v?.sid) lastPicked = i;
        });
        return prev.slice(0, lastPicked + 1);
      }
      return prev.slice(0, need);
    });
    setSpreadId(id);
  };

  const updateDrawnInput = (index: number, patch: Partial<PhysicalDrawnRowInput>) => {
    setDrawnInput((prev) => {
      const next = prev.slice();
      next[index] = { ...(next[index] || {}), ...patch };
      return next;
    });
  };

  const addDrawnRow = () => {
    setDrawnInput((prev) => prev.concat([{}]));
  };

  const removeDrawnRow = (index: number) => {
    setDrawnInput((prev) => {
      const next = prev.slice();
      next.splice(index, 1);
      return next;
    });
  };

  const changeSetting = <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => {
    setSettings((prev) =>
      prev.question === questionDraft && Object.is(prev[key], value)
        ? prev
        : { ...prev, question: questionDraft, [key]: value },
    );
  };

  const changeCardStyle = (style: "symbol" | "real") => {
    refs.latestCardStyle.current = style;
    setCardStyle(style);
    if (current) publish(current.request, current.result, current.context);
  };

  const changeSeedMode = (mode: "birth" | "manual" | "random" | "physical") => {
    if (mode === "birth" || mode === "random") refs.persistedSeedMode.current = mode;
    setSeedMode(mode);
    if (current?.context) {
      const context = { ...current.context, seedMode: mode };
      setCompleted({ ...current, context });
      publish(current.request, current.result, context);
    } else if (refs.pendingContext.current?.context) {
      refs.pendingContext.current.context = { ...refs.pendingContext.current.context, seedMode: mode };
    }
  };

  const commitPlace = (next: NativeTarotContext) => {
    try {
      const value = validateContext(next);
      refs.initialArchiveFault.current = "";
      refs.legacyContext.current = undefined;
      setContextKnown(true);
      setCastTime(value.castTime);
      setGeo({ lat: value.lat, lon: value.lon });
      setZone(value.zone);
      setCoords(value.cityName);
      const changed = canonicalSourceValue(value) !== appliedKey;
      const nextKey = canonicalSourceValue(value);
      const nextSettings = seedMode === "birth" ? { ...settings, question: questionDraft } : settings;
      const questionChanged = nextSettings.question !== settings.question;
      refs.skipDependencyChange.current = changed || !contextKnown || questionChanged;
      if (changed) setAppliedPlace(value);
      if (seedMode !== "birth") {
        if (refs.pendingContext.current?.serial === refs.epoch.current) {
          refs.pendingContext.current.context = value;
          refs.pendingContext.current.key = nextKey;
        } else if (current) {
          setCompleted({ ...current, context: value, appliedKey: nextKey });
          publish(current.request, current.result, value);
        } else if (!refs.currentRequest.current && seedMode !== "physical") {
          const seed = seedMode === "manual" ? (manualSeed.trim() ? manualSeed : "0") : nextRandomSeed();
          void run({ deckId, spreadType: sourceSpread, seed, settings, reportOptions: { clarifier } }, value, nextKey);
        }
        setError("");
        return;
      }
      if (questionChanged) setSettings(nextSettings);
      const seed = sourceSeed(value.castTime, chart, value);
      setDrawn(null);
      resetRevealState(false, false);
      void run(
        { deckId, spreadType: sourceSpread, seed, settings: nextSettings, reportOptions: { clarifier } },
        value,
        nextKey,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const draftPlace = (): NativeTarotContext => ({
    castTime,
    lat: geo.lat,
    lon: geo.lon,
    zone,
    cityName: coords,
    seedMode,
  });

  const adjustTime = (direction: number) => {
    try {
      const [date, time] = castTime.split(" ");
      const shifted = shiftAstroCivilTime(date || "", time || "", stepSize, direction < 0 ? -1 : 1);
      commitPlace({ ...draftPlace(), castTime: `${shifted.date} ${shifted.time}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const setNow = () => {
    try {
      const now = chartZoneCurrentCivil(new Date(), zone);
      commitPlace({ ...draftPlace(), castTime: `${now.date} ${now.time}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const confirmTime = (value?: DivinationMoment) =>
    commitPlace(
      value ? { ...draftPlace(), castTime: `${value.date} ${value.time}`, zone: value.zone } : draftPlace(),
    );

  const executeDraw = (options?: { explicitSeed?: string; questionOverride?: string; dealtFaceDown?: boolean }) => {
    if (!spread) return;
    try {
      const context = validateContext(appliedPlace);
      refs.initialArchiveFault.current = "";
      refs.legacyContext.current = undefined;
      setContextKnown(true);
      const finalQuestion = options?.questionOverride !== undefined ? options.questionOverride : questionDraft;
      const nextSettings = { ...settings, question: finalQuestion };
      const questionChanged = nextSettings.question !== settings.question;
      const commitAndRun = (
        drawContext: NativeTarotContext,
        req: NativeStarqueRequest,
        extraChanged: boolean,
        afterCommit: () => void,
      ) => {
        const changed = canonicalSourceValue(drawContext) !== appliedKey;
        const phaseChanged = workspacePhase !== "reading";
        refs.skipDependencyChange.current = changed || !contextKnown || questionChanged || extraChanged || phaseChanged;
        if (options?.questionOverride !== undefined) setQuestionDraft(finalQuestion);
        if (changed) setAppliedPlace(drawContext);
        if (questionChanged) setSettings(nextSettings);
        afterCommit();
        resetRevealState(Boolean(options?.dealtFaceDown), Boolean(options?.explicitSeed));
        setWorkspacePhase("reading");
        void run(req, drawContext, canonicalSourceValue(drawContext));
      };
      if (seedMode === "physical" && !options?.explicitSeed) {
        const need = drawnCountOf(sourceSpread);
        const n = need === null ? drawnInput.filter((v) => v && v.sid).length : need;
        const list: Array<{ card: string; reversed: boolean }> = [];
        for (let i = 0; i < n; i += 1) {
          const entry = drawnInput[i];
          if (!entry || !entry.sid) {
            setError(`第 ${i + 1} 张还没选牌`);
            return;
          }
          list.push({ card: entry.sid, reversed: Boolean(entry.reversed) });
        }
        if (!list.length) {
          setError("还没录入牌面");
          return;
        }
        const effective = enforceSourceCaps(deck, nextSettings, sourceSpread);
        const resolved = resolveDrawnInput(deckId, sourceSpread, list, effective) as {
          ok: boolean;
          drawn?: TarotDrawnEntry[];
          message?: string;
        };
        if (!resolved.ok || !resolved.drawn) {
          setError(resolved.message || "实体牌录入有误");
          return;
        }
        const fit = drawnFits(deckId, sourceSpread, resolved.drawn, effective) as { ok: boolean; message?: string };
        if (!fit.ok) {
          setError(fit.message || "录入的牌面与当前牌阵不符");
          return;
        }
        const drawContext: NativeTarotContext = { ...context, seedMode: "physical" };
        commitAndRun(
          drawContext,
          { deckId, spreadType: sourceSpread, seed: "", settings: nextSettings, reportOptions: { clarifier }, drawn: resolved.drawn },
          canonicalSourceValue(drawn ?? null) !== canonicalSourceValue(resolved.drawn),
          () => setDrawn(resolved.drawn!),
        );
        return;
      }
      const effectiveSeedMode = options?.explicitSeed ? "random" : seedMode;
      const seed =
        options?.explicitSeed ??
        (seedMode === "manual"
          ? manualSeed.trim() ? manualSeed : "0"
          : seedMode === "birth"
            ? sourceSeed(context.castTime, chart, context)
            : nextRandomSeed());
      commitAndRun(
        { ...context, seedMode: effectiveSeedMode },
        { deckId, spreadType: sourceSpread, seed, settings: nextSettings, reportOptions: { clarifier } },
        Boolean(drawn?.length),
        () => {
          if (drawn?.length) setDrawn(null);
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const draw = () => executeDraw({ dealtFaceDown: false });

  const lockSeed = () => {
    if (drawn?.length || refs.currentRequest.current?.drawn?.length) {
      setNotice("实体牌局按录入的牌面存档，不用锁定种子");
      return;
    }
    const prevReq = refs.currentRequest.current;
    if (!prevReq || !result) return;
    changeSeedMode("manual");
    setManualSeed(prevReq.seed);
    setNotice("已锁定本次抽牌种子，后续抽牌可复现");
  };

  const prepareFirstReversalReading = async (seed: string, question: string) => {
    const nextSettings: StarqueSettings = {
      ...settings,
      question,
      reversals: deck.caps.reversals ? true : settings.reversals,
    };
    return readNativeStarque({
      deckId,
      spreadType: sourceSpread,
      seed,
      settings: nextSettings,
      reportOptions: { clarifier },
    });
  };

  const commitPreparedReading = (output: NativeStarqueResult, seed: string, question: string) => {
    try {
      const context = validateContext(appliedPlace);
      const drawContext: NativeTarotContext = { ...context, seedMode: "random" };
      const nextSettings: StarqueSettings = {
        ...settings,
        question,
        reversals: deck.caps.reversals ? true : settings.reversals,
      };
      const req: NativeStarqueRequest = {
        deckId,
        spreadType: sourceSpread,
        seed,
        settings: nextSettings,
        reportOptions: { clarifier },
      };
      const nextKey = canonicalSourceValue(drawContext);
      refs.skipDependencyChange.current = true;
      refs.initialArchiveFault.current = "";
      refs.legacyContext.current = undefined;
      setContextKnown(true);
      setQuestionDraft(question);
      setSettings(nextSettings);
      if (nextKey !== appliedKey) setAppliedPlace(drawContext);
      if (drawn?.length) setDrawn(null);
      refs.currentRequest.current = req;
      resetRevealState(false, true);
      setWorkspacePhase("reading");
      setCompleted({ request: req, result: output, context: drawContext, appliedKey: nextKey });
      setSelectedIdx(0);
      setDetailCard(null);
      setError("");
      publish(req, output, drawContext);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return {
    changeDeck,
    changeSpread,
    updateDrawnInput,
    addDrawnRow,
    removeDrawnRow,
    changeSetting,
    changeCardStyle,
    changeSeedMode,
    commitPlace,
    draftPlace,
    adjustTime,
    setNow,
    confirmTime,
    executeDraw,
    draw,
    lockSeed,
    prepareFirstReversalReading,
    commitPreparedReading,
  };
}
