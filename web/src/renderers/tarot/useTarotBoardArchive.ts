import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { normalizeDrawn } from "./engine/pool.js";
import {
  readNativeStarque,
  type NativeStarqueRequest,
  type NativeStarqueResult,
  type TarotDrawnEntry,
} from "./starqueNativeContract";
import {
  compareNativeTarotArchive,
  loadNativeTarotArchive,
  saveNativeTarotArchive,
} from "./starqueNativeArchive";
import { drawnToInput, validateContext } from "./tarotBoardHelpers";
import type { TarotBoardState } from "./useTarotBoardState";

export function useTarotBoardArchive(state: TarotBoardState) {
  const {
    lastRequest,
    result,
    current,
    cardStyle,
    appliedPlace,
    setBusy,
    setError,
    setNotice,
    setDeckId,
    setSpreadId,
    setSettings,
    setQuestionDraft,
    setClarifier,
    setCardStyle,
    setDrawn,
    setDrawnInput,
    setSeedMode,
    setManualSeed,
    setContextKnown,
    setCastTime,
    setGeo,
    setZone,
    setCoords,
    setAppliedPlace,
    setWorkspacePhase,
    setCompleted,
    setSelectedIdx,
    setDetailCard,
    resetRevealState,
    publish,
    refs,
  } = state;

  const save = () => {
    if (!lastRequest || !result) return;
    try {
      saveNativeTarotArchive(lastRequest, result, current?.context, cardStyle);
      setNotice("已保存抽牌记录，下次打开将按原记录核验恢复");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const restore = async () => {
    const serial = ++refs.epoch.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const snapshot = loadNativeTarotArchive();
      const recomputed: NativeStarqueResult = await readNativeStarque(snapshot.request);
      if (serial !== refs.epoch.current) return;
      compareNativeTarotArchive(snapshot, recomputed);
      const r: NativeStarqueRequest = snapshot.request;
      const restoredPlace = snapshot.context ? validateContext(snapshot.context) : appliedPlace;
      refs.initialArchiveFault.current = "";
      refs.skipDependencyChange.current = true;
      setDeckId(r.deckId);
      setSpreadId(r.spreadType);
      setSettings(r.settings);
      setQuestionDraft(r.settings.question);
      setClarifier(r.reportOptions.clarifier);
      if (snapshot.cardStyle) {
        refs.latestCardStyle.current = snapshot.cardStyle;
        setCardStyle(snapshot.cardStyle);
      }
      const restoredDrawn = normalizeDrawn(r.drawn) as TarotDrawnEntry[] | null;
      setDrawn(restoredDrawn);
      setDrawnInput(drawnToInput(r.deckId, restoredDrawn));
      setSeedMode(restoredDrawn ? "physical" : snapshot.context?.seedMode || "manual");
      setManualSeed(r.seed);
      refs.legacyContext.current = undefined;
      setContextKnown(Boolean(snapshot.context));
      if (snapshot.context) {
        setCastTime(restoredPlace.castTime);
        setGeo({ lat: restoredPlace.lat, lon: restoredPlace.lon });
        setZone(restoredPlace.zone);
        setCoords(restoredPlace.cityName);
        setAppliedPlace(restoredPlace);
      }
      refs.currentRequest.current = r;
      resetRevealState(false, false);
      setWorkspacePhase("reading");
      setCompleted({
        request: r,
        result: recomputed,
        context: snapshot.context,
        appliedKey: canonicalSourceValue(restoredPlace),
      });
      setSelectedIdx(0);
      setDetailCard(null);
      publish(r, recomputed, snapshot.context);
      setNotice(
        restoredDrawn
          ? "已按录入的实体牌面和参数恢复档案"
          : snapshot.context
            ? "已按历史原种子、时地和参数核验并恢复"
            : "已按历史种子和参数核验恢复；旧档案未记录时地",
      );
    } catch (e) {
      if (serial === refs.epoch.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (serial === refs.epoch.current) setBusy(false);
    }
  };

  return { save, restore };
}
