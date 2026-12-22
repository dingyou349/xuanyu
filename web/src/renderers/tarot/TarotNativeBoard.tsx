import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useRef, useState } from "react";
import { Shuffle } from "lucide-react";
import { TarotSidebarSettings } from "./TarotSidebarSettings";
import { TarotCardsStage } from "./TarotCardsStage";
import { TarotLensStage } from "./TarotLensStage";
import { TarotBottomDock } from "./TarotBottomDock";
import { TarotRitualStage } from "./TarotRitualStage";
import { TarotNativeCommandBar } from "./TarotNativeCommandBar";
import { TarotNativeLayout } from "./TarotNativeLayout";
import { TarotNativeModals } from "./TarotNativeModals";
import { useTarotRitualPrefs } from "./tarotRitualPrefs";
import { useTarotRevealChoreography } from "./useTarotRevealChoreography";
import { useTarotBoardState } from "./useTarotBoardState";
import { useTarotBoardArchive } from "./useTarotBoardArchive";
import { useTarotBoardCommands } from "./useTarotBoardCommands";
import type { TarotBoardProps } from "./tarotBoardInit";
import { sourceDeckHasRealArt } from "./starqueCardArt";
import { sourceSeed } from "./tarotBoardHelpers";
import { saveTarotReportFile } from "./tarotReportExport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { sourceSignature } from "../../ai/sourceIdentity";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { ToastNotice } from "../../components/shared";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import type { TarotCardRecord } from "./tarotTypes";
import "../../components/workbench/workbench-canvas.css";
import "./tarot-parity.css";
import "@/styles/modules/tarot/tarot-styles";

export function TarotNativeBoard(props: TarotBoardProps) {
  return <TarotNativeBoardInner key={`${sourceSignature(props.chart)}|${props.chart?.name || ""}`} {...props} />;
}

function TarotNativeBoardInner(props: TarotBoardProps) {
  const { chart, onSaveCase } = props;
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("tarot");
  const { soundEnabled, toggleSound, altarCloth, setAltarCloth } = useTarotRitualPrefs();
  const {
    revealedIndices,
    justRevealedIdx,
    isRitualDeal,
    resetRevealState,
    revealCard,
    revealAllWave,
  } = useTarotRevealChoreography(soundEnabled);

  const state = useTarotBoardState(props, resetRevealState);
  const archive = useTarotBoardArchive(state);
  const commands = useTarotBoardCommands(state);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [focusAltar, setFocusAltar] = useState(false);
  const [showDignityOverlay, setShowDignityOverlay] = useState(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [visualPicker, setVisualPicker] = useState<{ open: boolean; tab: "spreads" | "decks" }>({
    open: false,
    tab: "spreads",
  });
  const detailOpener = useRef<HTMLElement | null>(null);
  const settingsTriggerRef = useRef<HTMLElement | null>(null);
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);

  const exportTxt = async () => {
    if (!state.result?.reportPreview) {
      state.setError("当前牌组暂不支持导出全文报告");
      return;
    }
    state.setError("");
    try {
      const msg = await saveTarotReportFile(
        state.deckId,
        state.result.reportPreview,
        "已保存到本机，如未看到请刷新列表",
      );
      if (msg) state.setNotice(msg);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      state.setError(e instanceof Error ? e.message : String(e));
    }
  };

  const openCardDetail = (card: TarotCardRecord, opener?: HTMLButtonElement) => {
    const active = document.activeElement;
    detailOpener.current = opener ?? (active instanceof HTMLElement && active !== document.body ? active : null);
    const index = state.drawsList.findIndex((item) => item.card === card);
    if (index >= 0) state.setSelectedIdx(index);
    state.setDetailCard(card);
  };

  const openLensMeanings = () => {
    state.setDetailCard(null);
    if (viewMode === "plain") state.setPlainTab("cards");
    else state.setActiveTab("meanings");
    if (phone) setDetailsOpen(true);
    setFocusAltar(false);
  };

  const handleRevealCard = (idx: number) => revealCard(idx, state.drawsList);
  const handleRevealAll = () => revealAllWave(state.drawsList);
  const handleAskAiPrompt = (prompt: string) => requestQuickAsk({ origin: "workbench", prompt });

  const settingsPanel = (
    <TarotSidebarSettings
      castTime={state.castTime}
      setCastTime={state.setCastTime}
      stepSize={state.stepSize}
      setStepSize={state.setStepSize}
      coords={state.coords || "未指定地点"}
      adjustTime={commands.adjustTime}
      handleSetNow={commands.setNow}
      school={state.deckId}
      setSchool={commands.changeDeck}
      spreadMode={state.sourceSpread}
      setSpreadMode={commands.changeSpread}
      cardStyle={state.cardStyle}
      setCardStyle={commands.changeCardStyle}
      deckHasRealArt={sourceDeckHasRealArt(state.deckId)}
      allowReversed={state.settings.reversals}
      setAllowReversed={(v) => commands.changeSetting("reversals", v)}
      showAdvanced={state.settings.showCorrespondences}
      setShowAdvanced={(v) => commands.changeSetting("showCorrespondences", v)}
      hasBaseCard={state.settings.showBottomCard}
      setHasBaseCard={(v) => commands.changeSetting("showBottomCard", v)}
      hasCutCard={state.settings.showCutCard}
      setHasCutCard={(v) => commands.changeSetting("showCutCard", v)}
      majorCover={state.settings.majorsOverlay}
      setMajorCover={(v) => commands.changeSetting("majorsOverlay", v)}
      hasBlankCard={state.settings.includeBlank}
      setHasBlankCard={(v) => commands.changeSetting("includeBlank", v)}
      snapshotActions={
        <TarotBottomDock
          handleSaveLocalSnapshot={archive.save}
          handleLoadLocalSnapshot={() => {
            void archive.restore();
          }}
          handleSaveCase={onSaveCase}
          hasReading={Boolean(state.result)}
          busy={state.busy}
        />
      }
      native={{
        deck: state.deck,
        spreadId: state.sourceSpread,
        settings: state.settings,
        changeSetting: commands.changeSetting,
        seedMode: state.seedMode,
        setSeedMode: commands.changeSeedMode,
        manualSeed: state.manualSeed,
        setManualSeed: state.setManualSeed,
        drawnInput: state.drawnInput,
        setDrawnInput: commands.updateDrawnInput,
        addDrawnRow: commands.addDrawnRow,
        removeDrawnRow: commands.removeDrawnRow,
        isPhysicalReading: Boolean(state.displayed?.result.reading?.manual || state.drawn?.length),
        onExecuteDraw: commands.draw,
        questionDraft: state.questionDraft,
        setQuestionDraft: state.setQuestionDraft,
        commitQuestion: () => commands.changeSetting("question", state.questionDraft),
        lockSeed: commands.lockSeed,
        currentSeed: state.displayed?.request.seed,
        canLockSeed: Boolean(state.lastRequest && !state.lastRequest.drawn?.length) && !state.busy,
        geo: state.geo,
        zone: state.zone,
        openLocation: () => setPickerOpen(true),
        confirmTime: commands.confirmTime,
        onOpenVisualPicker: (tab = "spreads") => {
          setSettingsDrawerOpen(false);
          setDetailsOpen(false);
          setVisualPicker({ open: true, tab });
        },
      }}
    />
  );

  const drawControl = (
    <button
      type="button"
      className="tarot-altar-ghost-btn tarot-draw-action"
      disabled={state.busy}
      onClick={commands.draw}
    >
      <Shuffle size={13} aria-hidden="true" />
      <span>{state.seedMode === "physical" ? "排出" : phone ? "抽牌" : "重新洗牌"}</span>
    </button>
  );

  const cardsStage = (
    <TarotCardsStage
      spread={[]}
      selectedIdx={state.selectedIdx}
      setSelectedIdx={state.setSelectedIdx}
      school={state.deckId}
      cardStyle={state.effectiveCardStyle}
      handleToggleCardOrientation={() => {}}
      native={{
        reading: state.displayed?.result.reading || null,
        displayRows: state.displayed?.result.displayRows,
        deckId: state.deckId,
        spreadId: state.sourceSpread,
        busy: state.busy,
        drawControl,
        showingPrevious: Boolean(state.displayed && !state.current),
        revealedIndices,
        onRevealCard: handleRevealCard,
        onRevealAll: handleRevealAll,
        justRevealedIdx,
        isRitualDeal,
        altarCloth,
        soundEnabled,
        onToggleSound: toggleSound,
        onChangeAltarCloth: setAltarCloth,
        showDignityBadges: viewMode === "pro" && showDignityOverlay && Boolean(state.settings.dignities),
        questionDraft: state.questionDraft,
        onQuestionChange: state.setQuestionDraft,
        onCommitQuestion: () => commands.changeSetting("question", state.questionDraft),
        onOpenCardDetail: state.result ? openCardDetail : undefined,
        onUnsupportedOrientation: () =>
          state.setNotice(
            state.displayed?.result.reading?.manual
              ? "实体牌正逆位请在参数栏的「实体牌录入」里勾选"
              : "正逆位随本次洗牌结果锁定，不可手动改动",
          ),
      }}
    />
  );

  const lensPanel = (
    <TarotLensStage
      activeTab="overview"
      setActiveTab={() => {}}
      school={state.deckId}
      spread={[]}
      dailyDeckId={state.deckId}
      dailySeed={sourceSeed(state.appliedPlace.castTime, chart, state.appliedPlace)}
      dailyReversals={state.settings.reversals}
      native={{
        result: state.result,
        previousResult: state.displayed?.result,
        selectedIdx: state.selectedIdx,
        spreadId: state.sourceSpread,
        setSelectedIdx: state.setSelectedIdx,
        tab: state.activeTab,
        setTab: state.setActiveTab,
        plainTab: state.plainTab,
        setPlainTab: state.setPlainTab,
        viewMode,
        onSwitchToPro: () => setViewMode("pro"),
        cardStyle: state.effectiveCardStyle,
        revealedIndices,
        onRevealCard: handleRevealCard,
        onRevealAll: handleRevealAll,
        soundEnabled,
        dailyInteractiveFlip: state.isFreshSession,
        settings: { ...state.settings, question: state.questionDraft },
        changeSetting: commands.changeSetting,
        clarifier: state.clarifier,
        setClarifier: state.setClarifier,
        busy: state.busy || Boolean(state.completed && !state.current),
        onOpenCardDetail: state.result ? openCardDetail : undefined,
        onAskAiPrompt: handleAskAiPrompt,
        exportTxt,
        copyReport: async () => {
          if (!state.result?.reportPreview) return;
          try {
            await navigator.clipboard.writeText(state.result.reportPreview);
            state.setNotice("已复制完整报告");
          } catch {
            state.setError("剪贴板不可用，请在报告框内手动复制");
          }
        },
      }}
    />
  );

  const ritualStageNode = (
    <TarotRitualStage
      deck={state.deck}
      spreadId={state.sourceSpread}
      settings={state.settings}
      onChangeSetting={commands.changeSetting}
      seedMode={state.seedMode}
      onChangeSeedMode={commands.changeSeedMode}
      drawnInput={state.drawnInput}
      onUpdateDrawnInput={commands.updateDrawnInput}
      onAddDrawnRow={commands.addDrawnRow}
      onRemoveDrawnRow={commands.removeDrawnRow}
      onExecutePhysicalDraw={commands.draw}
      cardStyle={state.effectiveCardStyle}
      onPrepareFirstReversal={commands.prepareFirstReversalReading}
      onCommitPreparedReading={commands.commitPreparedReading}
      questionDraft={state.questionDraft}
      busy={state.busy}
      hasExistingReading={Boolean(state.displayed)}
      soundEnabled={soundEnabled}
      onToggleSound={toggleSound}
      altarCloth={altarCloth}
      onChangeAltarCloth={setAltarCloth}
      onQuestionChange={state.setQuestionDraft}
      onSelectSpread={commands.changeSpread}
      onOpenPicker={(tab = "spreads") => setVisualPicker({ open: true, tab })}
      onCompleteRitual={({ seed, question, dealtFaceDown }) => {
        commands.executeDraw({
          explicitSeed: seed,
          questionOverride: question,
          dealtFaceDown,
        });
      }}
      onSkipToDirectDraw={(question) => {
        commands.executeDraw({ questionOverride: question, dealtFaceDown: false });
      }}
      onCancel={() => state.setWorkspacePhase("reading")}
    />
  );

  const feedback =
    state.busy || state.error ? (
      <div className="tarot-native-feedback" role={state.error ? "alert" : "status"}>
        {state.busy ? "正在更新塔罗牌阵…" : state.error}
      </div>
    ) : null;

  const commandBar = (
    <TarotNativeCommandBar
      viewMode={viewMode}
      onChangeViewMode={(next) => {
        setViewMode(next);
        if (next === "plain") setFocusAltar(false);
      }}
      phone={phone}
      workspacePhase={state.workspacePhase}
      onToggleWorkspacePhase={() =>
        state.setWorkspacePhase((prev) => (prev === "ritual" ? "reading" : "ritual"))
      }
      hasDisplayed={Boolean(state.displayed)}
      hasResult={Boolean(state.result)}
      busy={state.busy}
      deck={state.deck}
      spread={state.spread}
      sourceSpread={state.sourceSpread}
      visualPickerOpen={visualPicker.open}
      onOpenVisualPicker={() => setVisualPicker({ open: true, tab: "spreads" })}
      showDignityOverlay={showDignityOverlay}
      onToggleDignityOverlay={() => setShowDignityOverlay((v) => !v)}
      focusAltar={focusAltar}
      onToggleFocusAltar={() => setFocusAltar((v) => !v)}
      pinnedSidebar={pinnedSidebar}
      onTogglePinnedSidebar={togglePinnedSidebar}
      settingsDrawerOpen={settingsDrawerOpen}
      onOpenSettingsDrawer={(trigger) => {
        if (trigger) settingsTriggerRef.current = trigger;
        setSettingsDrawerOpen(true);
      }}
      onSaveCase={onSaveCase}
    />
  );

  const selectedCardName = state.drawsList[state.selectedIdx]?.card
    ? `${state.drawsList[state.selectedIdx].position?.label || `牌位${state.selectedIdx + 1}`}·${state.drawsList[state.selectedIdx].card?.name_cn || ""}`
    : "";

  return (
    <section className="xuanyu-tarot-super-container tarot-studio-root" aria-label="塔罗全真工作台">
      <ToastNotice message={state.notice} onConsumed={() => state.setNotice("")} />

      <TarotNativeLayout
        phone={phone}
        viewMode={viewMode}
        workspacePhase={state.workspacePhase}
        focusAltar={focusAltar}
        pinnedSidebar={pinnedSidebar}
        settingsDrawerOpen={settingsDrawerOpen}
        onSettingsDrawerClose={() => setSettingsDrawerOpen(false)}
        settingsTriggerRef={settingsTriggerRef}
        detailsOpen={detailsOpen}
        onDetailsOpenChange={setDetailsOpen}
        peekSummary={
          selectedCardName
            ? `${selectedCardName} · ${state.drawsList.length || state.spread?.count || 0}张`
            : `${state.spread?.label || state.sourceSpread} · ${state.drawsList.length || state.spread?.count || 0}张`
        }
        commandBar={commandBar}
        feedback={feedback}
        settingsPanel={settingsPanel}
        cardsStage={cardsStage}
        lensPanel={lensPanel}
        ritualStageNode={ritualStageNode}
      />

      <TarotNativeModals
        visualPicker={visualPicker}
        onCloseVisualPicker={() => setVisualPicker((prev) => ({ ...prev, open: false }))}
        deck={state.deck}
        sourceSpread={state.sourceSpread}
        onSelectDeck={commands.changeDeck}
        onSelectSpread={commands.changeSpread}
        pickerOpen={pickerOpen}
        onCancelCityPicker={() => setPickerOpen(false)}
        castTime={state.castTime}
        coords={state.coords}
        geo={state.geo}
        zone={state.zone}
        draftPlace={commands.draftPlace}
        onCommitPlace={commands.commitPlace}
        detailCard={state.detailCard}
        detailOpener={detailOpener}
        effectiveCardStyle={state.effectiveCardStyle}
        onCloseDetail={() => state.setDetailCard(null)}
        onOpenReading={openLensMeanings}
        onAskAi={handleAskAiPrompt}
        result={state.result}
        settings={state.settings}
        drawsList={state.drawsList}
        selectedIdx={state.selectedIdx}
        onSelectDraw={(idx) => {
          const nextCard = state.drawsList[idx]?.card;
          if (nextCard) {
            state.setSelectedIdx(idx);
            state.setDetailCard(nextCard);
          }
        }}
      />
    </section>
  );
}
