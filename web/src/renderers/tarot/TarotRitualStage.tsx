import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, RotateCcw, Sparkles } from "lucide-react";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRitualMotion } from "@/components/ritual";
import {
  STARQUE_SPREADS,
  originalDefaults,
  type NativeStarqueResult,
  type SourceDeck,
  type StarqueSettings,
} from "./starqueNativeContract";
import { type TarotAltarCloth } from "./tarotRitualPrefs";
import { TarotAmbienceToolbar } from "./TarotAmbienceToolbar";
import { getTarotRitualProfile } from "./tarotRitualLineages";
import { TarotRitualIntentStep } from "./TarotRitualIntentStep";
import { TarotRitualPhysicalStep } from "./TarotRitualPhysicalStep";
import { TarotRitualShuffleStep } from "./TarotRitualShuffleStep";
import { TarotRitualFingersStep } from "./TarotRitualFingersStep";
import { TarotRitualCutStep } from "./TarotRitualCutStep";
import { TarotRitualFanStep } from "./TarotRitualFanStep";
import { TarotRitualSequentialDealStep } from "./TarotRitualSequentialDealStep";
import { TarotRitualFirstReversalStep } from "./TarotRitualFirstReversalStep";
import { useTarotRitualFlow } from "./useTarotRitualFlow";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";

export interface TarotRitualStageProps {
  deck: SourceDeck;
  spreadId: string;
  settings?: StarqueSettings;
  onChangeSetting?: <K extends keyof StarqueSettings>(key: K, value: StarqueSettings[K]) => void;
  seedMode?: "birth" | "manual" | "random" | "physical";
  onChangeSeedMode?: (mode: "birth" | "manual" | "random" | "physical") => void;
  drawnInput?: PhysicalDrawnRowInput[];
  onUpdateDrawnInput?: (index: number, patch: Partial<PhysicalDrawnRowInput>) => void;
  onAddDrawnRow?: () => void;
  onRemoveDrawnRow?: (index: number) => void;
  onExecutePhysicalDraw?: () => void;
  cardStyle?: "symbol" | "real";
  onPrepareFirstReversal?: (seed: string, question: string) => Promise<NativeStarqueResult>;
  onCommitPreparedReading?: (result: NativeStarqueResult, seed: string, question: string) => void;
  questionDraft: string;
  busy: boolean;
  hasExistingReading: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  altarCloth?: TarotAltarCloth;
  onChangeAltarCloth?: (cloth: TarotAltarCloth) => void;
  onQuestionChange: (next: string) => void;
  onSelectSpread: (spreadId: string) => void;
  onOpenPicker: (tab?: "spreads" | "decks") => void;
  onCompleteRitual: (payload: { seed: string; question: string; dealtFaceDown: boolean }) => void;
  onSkipToDirectDraw: (question: string) => void;
  onCancel: () => void;
}

/**
 * Full-coverage lineage-authentic Tarot & Oracle ritual stage covering all 14 decks
 * (6 categories) and all 71 spreads, delegating state choreography to `useTarotRitualFlow`.
 */
export function TarotRitualStage({
  deck,
  spreadId,
  settings: providedSettings,
  onChangeSetting,
  seedMode = "random",
  onChangeSeedMode,
  drawnInput = [],
  onUpdateDrawnInput,
  onAddDrawnRow,
  onRemoveDrawnRow,
  onExecutePhysicalDraw,
  cardStyle = "real",
  onPrepareFirstReversal,
  onCommitPreparedReading,
  questionDraft,
  busy,
  soundEnabled = true,
  onToggleSound,
  altarCloth = "auto",
  onChangeAltarCloth,
  onQuestionChange,
  onSelectSpread,
  onOpenPicker,
  onCompleteRitual,
  onSkipToDirectDraw,
}: TarotRitualStageProps) {
  const settings = useMemo(() => providedSettings ?? originalDefaults(deck), [providedSettings, deck]);
  const spread = STARQUE_SPREADS[spreadId];
  const profile = useMemo(() => getTarotRitualProfile(deck, spreadId, settings), [deck, spreadId, settings]);
  const targetCount = Math.max(1, spread?.count || 3);

  const { reducedMotion, fireTossCue, fireLandCue, fireFlipCue, fireDetentCue, fireScrubCue } =
    useRitualMotion();
  const isCoarsePointer = useMediaQuery("(pointer: coarse)", false);
  const isPhoneViewport = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false);
  const enableTouchScrub = isCoarsePointer || isPhoneViewport;

  const flow = useTarotRitualFlow({
    deck,
    spreadId,
    profile,
    seedMode,
    targetCount,
    questionDraft,
    busy,
    reducedMotion,
    soundEnabled,
    fireFlipCue,
    onPrepareFirstReversal,
    onCompleteRitual,
  });

  const stepIndex = flow.ritualSteps.findIndex((s) => s.id === flow.step);
  const prevStepIdxRef = useRef(stepIndex);
  const [stepDir, setStepDir] = useState<"forward" | "backward" | "none">("none");
  useEffect(() => {
    if (stepIndex >= 0 && prevStepIdxRef.current >= 0 && stepIndex !== prevStepIdxRef.current) {
      setStepDir(stepIndex > prevStepIdxRef.current ? "forward" : "backward");
      prevStepIdxRef.current = stepIndex;
    } else if (stepIndex >= 0 && prevStepIdxRef.current < 0) {
      prevStepIdxRef.current = stepIndex;
    }
  }, [stepIndex]);
  const canChangeSetting = onChangeSetting ?? (() => {});

  return (
    <section
      className="tarot-altar-surface tarot-ritual-stage"
      data-altar-cloth={altarCloth !== "auto" ? altarCloth : undefined}
      data-ritual-lineage={deck.id}
      aria-label={`${profile.ritualNoun}沉浸占卜仪式台`}
      data-testid="tarot-ritual-stage"
    >
      {flow.step === "intent" ? <span className="tarot-breath-halo" aria-hidden="true" /> : null}

      <header className="tarot-ritual-topbar">
        <span className="tarot-ritual-eyebrow">
          <Sparkles size={13} aria-hidden="true" />
          <span>{profile.eyebrowLabel}</span>
        </span>
        <div className="tarot-altar-actions">
          {onToggleSound && onChangeAltarCloth ? (
            <TarotAmbienceToolbar
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              altarCloth={altarCloth}
              onChangeAltarCloth={onChangeAltarCloth}
              compact={isPhoneViewport}
            />
          ) : null}
          {!isPhoneViewport ? (
            <button
              type="button"
              className="tarot-altar-ghost-btn"
              onClick={() => onOpenPicker("spreads")}
            >
              <Compass size={14} aria-hidden="true" />
              <span>更换牌阵 / 牌系</span>
            </button>
          ) : null}
          <button
            type="button"
            className="tarot-altar-ghost-btn"
            disabled={busy || flow.settlingDeal}
            aria-label="跳过仪式 · 直接发牌"
            onClick={() => onSkipToDirectDraw(questionDraft.trim())}
          >
            {isPhoneViewport ? "直接发牌" : "跳过仪式 · 直接发牌"}
          </button>
        </div>
      </header>

      {flow.step !== "physical" ? (
        <ol className="tarot-ritual-stepper" aria-label="占问仪式步骤">
          {flow.ritualSteps.map((item, idx) => {
            const isCurrent = item.id === flow.step;
            const isCompleted = stepIndex >= 0 && idx < stepIndex;
            const canJumpBack = isCompleted && !busy && !flow.settlingDeal;
            return (
              <li
                key={item.id}
                className={`tarot-ritual-step-item${isCurrent ? " is-current" : ""}${
                  isCompleted ? " is-done" : ""
                }`}
                aria-current={isCurrent ? "step" : undefined}
              >
                {canJumpBack ? (
                  <button
                    type="button"
                    className="tarot-ritual-step-btn"
                    onClick={() => {
                      if (item.id === "intent" || item.id === "shuffling") flow.setPickedSlots([]);
                      flow.setStep(item.id);
                    }}
                  >
                    <span className="tarot-ritual-step-num">{item.num}</span>
                    <span>{item.label}</span>
                  </button>
                ) : (
                  <span className="tarot-ritual-step-label">
                    <span className="tarot-ritual-step-num">{item.num}</span>
                    <span>{item.label}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}

      <div
        key={flow.step}
        className="tarot-ritual-center tarot-ritual-step-stage"
        data-step-dir={stepDir}
      >
        {flow.step === "intent" ? (
          <TarotRitualIntentStep
            deck={deck}
            spreadId={spreadId}
            profile={profile}
            settings={settings}
            questionDraft={questionDraft}
            busy={busy}
            onQuestionChange={onQuestionChange}
            onSelectSpread={onSelectSpread}
            onChangeSetting={canChangeSetting}
            onStartShuffle={() => {
              flow.setPickedSlots([]);
              flow.setFingerPicks([]);
              flow.setShuffleCount(1);
              flow.setStep("shuffling");
            }}
            onOpenPhysicalEntry={
              onUpdateDrawnInput && onExecutePhysicalDraw
                ? () => {
                    onChangeSeedMode?.("physical");
                    flow.setStep("physical");
                  }
                : undefined
            }
          />
        ) : null}

        {flow.step === "physical" && onUpdateDrawnInput && onExecutePhysicalDraw ? (
          <TarotRitualPhysicalStep
            deck={deck}
            spreadId={spreadId}
            settings={settings}
            drawnInput={drawnInput}
            busy={busy}
            onUpdateDrawnInput={onUpdateDrawnInput}
            onAddDrawnRow={onAddDrawnRow ?? (() => {})}
            onRemoveDrawnRow={onRemoveDrawnRow ?? (() => {})}
            onExecutePhysicalDraw={onExecutePhysicalDraw}
            onBackToDigital={() => {
              onChangeSeedMode?.("random");
              flow.setStep("intent");
            }}
          />
        ) : null}

        {flow.step === "shuffling" ? (
          <TarotRitualShuffleStep
            deckId={deck.id}
            question={questionDraft.trim()}
            shuffleStyle={profile.shuffleStyle}
            title={profile.shuffleTitle}
            activeTitle={profile.shuffleActiveTitle}
            subtitle={profile.shuffleSubtitle}
            actionLabel={profile.shuffleActionLabel}
            poolBadge={profile.poolBadge}
            nextLabel={profile.usesFingers3Step ? "完成洗牌 · 命运三指" : "完成洗牌 · 去切牌"}
            reducedMotion={reducedMotion}
            soundEnabled={soundEnabled}
            busy={busy}
            shuffleCount={flow.shuffleCount}
            onShuffleIncrement={() => flow.setShuffleCount((c) => c + 1)}
            onFireTossCue={fireTossCue}
            onFireLandCue={fireLandCue}
            onProceedToCut={() => flow.setStep(profile.usesFingers3Step ? "fingers3" : "cutting")}
          />
        ) : null}

        {flow.step === "fingers3" ? (
          <TarotRitualFingersStep
            deckId={deck.id}
            reducedMotion={reducedMotion}
            soundEnabled={soundEnabled}
            busy={busy}
            onFireDetentCue={fireDetentCue}
            onFireLandCue={fireLandCue}
            onCompleteFingers={(indices) => {
              flow.setFingerPicks(indices);
              flow.setStep("cutting");
            }}
          />
        ) : null}

        {flow.step === "cutting" ? (
          <TarotRitualCutStep
            deckId={deck.id}
            cutStyle={profile.cutStyle}
            piles={profile.cutPiles}
            title={profile.cutTitle}
            subtitle={profile.cutSubtitle}
            quickLabel={profile.cutQuickLabel}
            showCutCardHint={Boolean(settings.showCutCard)}
            nextStepHint={
              profile.dealArchetype === "opening_of_key"
                ? "四界已合，正在为你展开开钥五操作祭台…"
                : profile.dealArchetype === "first_reversal"
                  ? "牌堆已定，即将进入逐张翻至首逆环节…"
                  : profile.dealArchetype === "grand_tableau"
                    ? "牌堆已定，即将铺展 36 张全景大牌阵…"
                    : "牌堆已收拢归位，即将为你展开抽牌步骤。"
            }
            reducedMotion={reducedMotion}
            soundEnabled={soundEnabled}
            busy={busy}
            onFireDetentCue={fireDetentCue}
            onFireLandCue={fireLandCue}
            onCompleteCut={flow.handleCompleteCut}
          />
        ) : null}

        {flow.step === "picking" && profile.dealArchetype === "fan" ? (
          <TarotRitualFanStep
            deckId={deck.id}
            deck={deck}
            spread={spread}
            spreadId={spreadId}
            fanCardCount={profile.fanCardCount}
            poolBadge={profile.poolBadge}
            ritualNoun={profile.ritualNoun}
            targetCount={targetCount}
            pickedSlots={flow.pickedSlots}
            busy={busy}
            settlingDeal={flow.settlingDeal}
            enableTouchScrub={enableTouchScrub}
            soundEnabled={soundEnabled}
            onFireScrubCue={fireScrubCue}
            onPickCard={flow.handlePickFanCard}
          />
        ) : null}

        {flow.step === "picking" &&
        (profile.dealArchetype === "grand_tableau" ||
          profile.dealArchetype === "large_sequential") ? (
          <TarotRitualSequentialDealStep
            deckId={deck.id}
            deck={deck}
            spreadId={spreadId}
            spread={spread}
            mode={profile.dealArchetype}
            poolBadge={profile.poolBadge}
            reducedMotion={reducedMotion}
            soundEnabled={soundEnabled}
            busy={busy}
            onFireFlipCue={fireFlipCue}
            onFireLandCue={fireLandCue}
            onCompleteDeal={(anchors) => flow.emitCompletion(anchors, flow.cutOrder, flow.shuffleCount, true)}
          />
        ) : null}

        {flow.step === "picking" && profile.dealArchetype === "first_reversal" ? (
          <TarotRitualFirstReversalStep
            deck={deck}
            cardStyle={cardStyle}
            preparedResult={flow.firstRevResult}
            preparing={flow.firstRevPreparing}
            prepareError={flow.firstRevError}
            soundEnabled={soundEnabled}
            onFireFlipCue={fireFlipCue}
            onFireLandCue={fireLandCue}
            onEnterAltar={() => {
              if (flow.firstRevResult && onCommitPreparedReading) {
                onCommitPreparedReading(flow.firstRevResult, flow.firstRevSeed, questionDraft.trim());
              } else {
                flow.emitCompletion([], flow.cutOrder, flow.shuffleCount, false);
              }
            }}
            onReshuffle={() => {
              flow.setFirstRevResult(null);
              flow.setFirstRevError("");
              flow.setShuffleCount((c) => c + 1);
              flow.setStep("shuffling");
            }}
          />
        ) : null}
      </div>

      {!(isPhoneViewport && flow.step === "intent") ? (
        <footer className="tarot-ritual-footer">
          <span className="tarot-altar-meta">
            <span>
              牌系：<strong>{deck.title}</strong>
            </span>
            <span>
              牌阵：<strong>{spread?.label || spreadId}</strong>
            </span>
          </span>
          <div className="tarot-altar-actions">
            {flow.step === "picking" && profile.dealArchetype === "fan" ? (
              <>
                <button
                  type="button"
                  className="tarot-altar-ghost-btn"
                  disabled={busy || flow.settlingDeal}
                  onClick={() => {
                    flow.setPickedSlots([]);
                    flow.setShuffleCount((c) => c + 1);
                    flow.setStep("shuffling");
                  }}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>重新洗牌</span>
                </button>
                <button
                  type="button"
                  className="tarot-altar-ghost-btn is-primary"
                  disabled={busy || flow.settlingDeal}
                  onClick={flow.handleAutoFinishFanPicks}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{flow.pickedSlots.length > 0 ? "自动补齐并落阵" : "切牌一键发牌"}</span>
                </button>
              </>
            ) : null}
          </div>
        </footer>
      ) : null}
    </section>
  );
}
