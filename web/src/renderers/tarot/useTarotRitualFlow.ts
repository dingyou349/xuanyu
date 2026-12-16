import { useEffect, useMemo, useRef, useState } from "react";
import { newEntropySeed, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";
import type { NativeStarqueResult, SourceDeck, StarqueSettings } from "./starqueNativeContract";
import { playTarotCue } from "./tarotRitualAudio";
import type { TarotRitualProfile } from "./tarotRitualLineages";

const DEAL_SETTLE_MS = 280;

export type RitualStep = "intent" | "physical" | "shuffling" | "fingers3" | "cutting" | "picking";

export interface RitualStepperItem {
  id: RitualStep;
  num: string;
  label: string;
}

export interface UseTarotRitualFlowOptions {
  deck: SourceDeck;
  spreadId: string;
  profile: TarotRitualProfile;
  seedMode: "birth" | "manual" | "random" | "physical";
  targetCount: number;
  questionDraft: string;
  busy: boolean;
  reducedMotion: boolean;
  soundEnabled: boolean;
  fireFlipCue: () => void;
  onPrepareFirstReversal?: (seed: string, question: string) => Promise<NativeStarqueResult>;
  onCompleteRitual: (payload: { seed: string; question: string; dealtFaceDown: boolean }) => void;
}

export function buildRitualSeed(
  indices: number[],
  order: number[],
  shuffles: number,
  fingers: number[],
): string {
  const rawEntropy = newEntropySeed(TAROT_ENTROPY_BYTES);
  const shortEntropy = rawEntropy.replace(/^tr1-/, "").slice(0, 14);
  const pickTag = indices.length
    ? indices.map((n) => String(n + 1).padStart(2, "0")).join("-")
    : "seq";
  const cutTag = order.join("");
  const fingerTag = fingers.length ? `f${fingers.join("")}` : "";
  return `pick:${pickTag}|s${shuffles}c${cutTag}${fingerTag}-${shortEntropy}`;
}

export function useTarotRitualFlow({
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
}: UseTarotRitualFlowOptions) {
  const [step, setStep] = useState<RitualStep>(() => (seedMode === "physical" ? "physical" : "intent"));
  const [shuffleCount, setShuffleCount] = useState(1);
  const [fingerPicks, setFingerPicks] = useState<number[]>([]);
  const [cutOrder, setCutOrder] = useState<number[]>([2, 3, 1]);
  const [pickedSlots, setPickedSlots] = useState<number[]>([]);
  const [settlingDeal, setSettlingDeal] = useState(false);
  const [firstRevSeed, setFirstRevSeed] = useState("");
  const [firstRevResult, setFirstRevResult] = useState<NativeStarqueResult | null>(null);
  const [firstRevPreparing, setFirstRevPreparing] = useState(false);
  const [firstRevError, setFirstRevError] = useState("");
  const dealTimerRef = useRef<number | null>(null);
  const firstRevReqIdRef = useRef(0);

  useEffect(() => {
    setPickedSlots([]);
    setFingerPicks([]);
    setShuffleCount(1);
    setCutOrder(profile.cutStyle === "yhvh_four" ? [1, 2, 3, 4] : [2, 3, 1]);
    setSettlingDeal(false);
    setFirstRevResult(null);
    setFirstRevError("");
    setFirstRevPreparing(false);
    setStep(seedMode === "physical" ? "physical" : "intent");
  }, [deck.id, spreadId, seedMode, profile.cutStyle]);

  useEffect(
    () => () => {
      if (dealTimerRef.current !== null) window.clearTimeout(dealTimerRef.current);
    },
    [],
  );

  const emitCompletion = (
    indices: number[],
    order: number[],
    shuffles: number,
    dealtFaceDown = true,
  ) => {
    const seed = buildRitualSeed(indices, order, shuffles, fingerPicks);
    onCompleteRitual({ seed, question: questionDraft.trim(), dealtFaceDown });
  };

  const finishWithPicks = (indices: number[], order = cutOrder, dealtFaceDown = true) => {
    if (reducedMotion) {
      emitCompletion(indices, order, shuffleCount, dealtFaceDown);
      return;
    }
    setSettlingDeal(true);
    dealTimerRef.current = window.setTimeout(() => {
      emitCompletion(indices, order, shuffleCount, dealtFaceDown);
    }, DEAL_SETTLE_MS);
  };

  const handleCompleteCut = (order: number[]) => {
    setCutOrder(order);
    if (profile.dealArchetype === "opening_of_key") {
      emitCompletion([], order, shuffleCount, false);
      return;
    }
    if (profile.dealArchetype === "first_reversal") {
      const seed = buildRitualSeed([], order, shuffleCount, fingerPicks);
      setFirstRevSeed(seed);
      setFirstRevResult(null);
      setFirstRevError("");
      setStep("picking");
      if (onPrepareFirstReversal) {
        const reqId = ++firstRevReqIdRef.current;
        setFirstRevPreparing(true);
        void onPrepareFirstReversal(seed, questionDraft.trim())
          .then((res) => {
            if (reqId === firstRevReqIdRef.current) setFirstRevResult(res);
          })
          .catch((err) => {
            if (reqId === firstRevReqIdRef.current) {
              setFirstRevError(err instanceof Error ? err.message : String(err));
            }
          })
          .finally(() => {
            if (reqId === firstRevReqIdRef.current) setFirstRevPreparing(false);
          });
      } else {
        emitCompletion([], order, shuffleCount, false);
      }
      return;
    }
    setStep("picking");
  };

  const handlePickFanCard = (fanIndex: number) => {
    if (busy || settlingDeal || step !== "picking" || pickedSlots.includes(fanIndex)) return;
    fireFlipCue();
    playTarotCue("deal", soundEnabled);
    const next = [...pickedSlots, fanIndex];
    setPickedSlots(next);
    if (next.length >= targetCount) {
      finishWithPicks(next);
    }
  };

  const handleAutoFinishFanPicks = () => {
    if (busy || settlingDeal) return;
    const remaining: number[] = [];
    for (let i = 0; i < profile.fanCardCount; i += 1) {
      if (!pickedSlots.includes(i)) remaining.push(i);
    }
    const needed = Math.max(0, Math.min(targetCount, profile.fanCardCount) - pickedSlots.length);
    const chosen = [...pickedSlots];
    for (let k = 0; k < needed && remaining.length > 0; k += 1) {
      const idx = Math.floor((k * 7 + shuffleCount * 3) % remaining.length);
      chosen.push(remaining.splice(idx, 1)[0]);
    }
    setPickedSlots(chosen);
    playTarotCue("deal", soundEnabled);
    finishWithPicks(chosen);
  };

  const ritualSteps = useMemo<RitualStepperItem[]>(() => {
    const shuffleLabel =
      profile.shuffleStyle === "brassage"
        ? "桌面旋洗"
        : profile.shuffleStyle === "overhand"
          ? "过手洗牌"
          : "交互洗牌";
    const cutLabel =
      profile.cutStyle === "yhvh_four"
        ? "YHVH四界切"
        : profile.cutStyle === "left_hand_three"
          ? "左手切牌"
          : "亲手切牌";
    const dealLabel =
      profile.dealArchetype === "opening_of_key"
        ? "五操作展开"
        : profile.dealArchetype === "first_reversal"
          ? "翻至首逆"
          : profile.dealArchetype === "grand_tableau"
            ? "36宫落阵"
            : profile.dealArchetype === "large_sequential"
              ? "定锚落阵"
              : "扇面抽牌";

    const list: RitualStepperItem[] = [
      { id: "intent", num: "01", label: "静心设问" },
      { id: "shuffling", num: "02", label: shuffleLabel },
    ];
    if (profile.usesFingers3Step) list.push({ id: "fingers3", num: "2B", label: "命运三指" });
    list.push({ id: "cutting", num: "03", label: cutLabel });
    if (profile.dealArchetype !== "opening_of_key") {
      list.push({ id: "picking", num: "04", label: dealLabel });
    }
    return list;
  }, [profile]);

  return {
    step,
    setStep,
    shuffleCount,
    setShuffleCount,
    setFingerPicks,
    cutOrder,
    pickedSlots,
    setPickedSlots,
    settlingDeal,
    firstRevSeed,
    firstRevResult,
    setFirstRevResult,
    firstRevPreparing,
    firstRevError,
    setFirstRevError,
    ritualSteps,
    emitCompletion,
    handleCompleteCut,
    handlePickFanCard,
    handleAutoFinishFanPicks,
  };
}
