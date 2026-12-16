import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, Clock, RotateCcw, Sparkles, Zap } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useStaggeredApexToss } from "@/components/ritual";
import { randomInt } from "../../platform/castRandom";
import { yarrowYaoFromRoll } from "../../platform/liuyao/LiuYaoConst.js";
import { YONGSHEN_CATEGORIES } from "../../platform/liuyao/liuyaoYongShen.js";
import { LiuYaoSelect } from "./LiuYaoSelect";
import { AncientBronzeCoin } from "./AncientBronzeCoin";
import { HIGH_FREQ_ASK_TYPES, POS_LABEL_CN, POS_SHORT_CN } from "./liuyaoPlainCopy";
import type { LiuYaoYongShenCategory } from "./liuyaoTypes";
import ritualStyles from "./liuyao-coin-ritual.module.css";

const YONGSHEN_LIST = YONGSHEN_CATEGORIES as LiuYaoYongShenCategory[];

export const LIUYAO_COIN_DURATION_MS = 380;
export const LIUYAO_COIN_STAGGER_MS = 35;
export const LIUYAO_TOSS_TOTAL_MS = LIUYAO_COIN_DURATION_MS + LIUYAO_COIN_STAGGER_MS * 2;
export const LIUYAO_AUTO_STEP_PAUSE_MS = 120;

const COIN_ARC_STYLES: readonly CSSProperties[] = [
  { "--liuyao-coin-duration": `${LIUYAO_COIN_DURATION_MS}ms`, "--liuyao-coin-delay": "0ms", "--liuyao-coin-lift": "-28px", "--liuyao-coin-tilt-y": "18deg", "--liuyao-coin-tilt-z": "-10deg" } as CSSProperties,
  { "--liuyao-coin-duration": `${LIUYAO_COIN_DURATION_MS}ms`, "--liuyao-coin-delay": `${LIUYAO_COIN_STAGGER_MS}ms`, "--liuyao-coin-lift": "-34px", "--liuyao-coin-tilt-y": "-14deg", "--liuyao-coin-tilt-z": "7deg" } as CSSProperties,
  { "--liuyao-coin-duration": `${LIUYAO_COIN_DURATION_MS}ms`, "--liuyao-coin-delay": `${LIUYAO_COIN_STAGGER_MS * 2}ms`, "--liuyao-coin-lift": "-26px", "--liuyao-coin-tilt-y": "20deg", "--liuyao-coin-tilt-z": "11deg" } as CSSProperties,
];

type CoinFace = "standard" | "alt";
type RandomAlgo = "coins" | "yarrow";

interface TossRecord {
  /** 3 枚铜钱：1 = 背面（花纹/满文），0 = 字面（通宝） */
  coins: [0 | 1, 0 | 1, 0 | 1];
  value: 0 | 1;
  change: boolean;
  label: string;
}

export interface LiuYaoCoinRitualStageProps {
  question: string;
  onQuestionChange: (next: string) => void;
  askType: string;
  onAskTypeChange: (next: string) => void;
  coinFace: CoinFace;
  randomAlgo: RandomAlgo;
  hasExistingReading: boolean;
  onCompleteRitual: (payload: {
    lines: number[];
    moving: number[];
    coinFaces?: string;
    question: string;
  }) => void;
  onUseTimeCast: () => void;
  onCancel: () => void;
}

function classifyByYangBacks(yangBacks: number): { value: 0 | 1; change: boolean; label: string } {
  if (yangBacks === 3) return { value: 1, change: true, label: "老阳 · ○（动）" };
  if (yangBacks === 0) return { value: 0, change: true, label: "老阴 · ✕（动）" };
  if (yangBacks === 1) return { value: 1, change: false, label: "少阳 · 丶（静）" };
  return { value: 0, change: false, label: "少阴 · --（静）" };
}

function coinsForYao(value: 0 | 1, change: boolean, coinFace: CoinFace): [0 | 1, 0 | 1, 0 | 1] {
  const yangBacks = value === 1 ? (change ? 3 : 1) : (change ? 0 : 2);
  const rawBacks = coinFace === "alt" ? 3 - yangBacks : yangBacks;
  const arr: Array<0 | 1> = [
    rawBacks >= 1 ? 1 : 0,
    rawBacks >= 2 ? 1 : 0,
    rawBacks >= 3 ? 1 : 0,
  ];
  // 轻微打乱三枚铜钱左右排列，使落盘自然
  const shift = randomInt(3);
  return [arr[shift % 3], arr[(shift + 1) % 3], arr[(shift + 2) % 3]];
}

function rollOneToss(coinFace: CoinFace, randomAlgo: RandomAlgo): TossRecord {
  if (randomAlgo === "yarrow") {
    const rolled = yarrowYaoFromRoll(randomInt(16));
    const value: 0 | 1 = rolled.value ? 1 : 0;
    const change = Boolean(rolled.change);
    const coins = coinsForYao(value, change, coinFace);
    const rawBacks = coins[0] + coins[1] + coins[2];
    const yangBacks = coinFace === "alt" ? 3 - rawBacks : rawBacks;
    return { coins, value, change, label: classifyByYangBacks(yangBacks).label };
  }
  const coins: [0 | 1, 0 | 1, 0 | 1] = [
    randomInt(2) ? 1 : 0,
    randomInt(2) ? 1 : 0,
    randomInt(2) ? 1 : 0,
  ];
  const rawBacks = coins[0] + coins[1] + coins[2];
  const yangBacks = coinFace === "alt" ? 3 - rawBacks : rawBacks;
  const info = classifyByYangBacks(yangBacks);
  return { coins, ...info };
}

/**
 * 全宽「✦ 诚心摇卦台」：
 * - 先静心写下所问并选择占测事项（自动同步用神）；
 * - 三枚古铜钱逐爻诚心摇掷（初爻 → 上爻），或一键连掷六爻落定成卦；
 * - 严格复用本地 `coinFace` 与 `randomAlgo` 口径，零改动算源。
 */
export function LiuYaoCoinRitualStage({
  question,
  onQuestionChange,
  askType,
  onAskTypeChange,
  coinFace,
  randomAlgo,
  hasExistingReading,
  onCompleteRitual,
  onUseTimeCast,
  onCancel,
}: LiuYaoCoinRitualStageProps) {
  const { reducedMotion, runToss, clearTimers } = useStaggeredApexToss();
  const [tosses, setTosses] = useState<Array<TossRecord | null>>(() => Array(6).fill(null));
  const [displayCoins, setDisplayCoins] = useState<[0 | 1, 0 | 1, 0 | 1]>([1, 0, 1]);
  const [tossing, setTossing] = useState(false);
  const [tossRun, setTossRun] = useState(0);
  const [autoRunning, setAutoRunning] = useState(false);
  const [quickAskOpen, setQuickAskOpen] = useState(false);
  const timerRef = useRef<number | null>(null);

  const settledCount = useMemo(() => tosses.filter(Boolean).length, [tosses]);
  const completed = settledCount === 6;
  const lastToss = settledCount > 0 ? tosses[settledCount - 1] : null;

  useEffect(() => {
    return () => {
      clearTimers();
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [clearTimers]);

  const commitFinal = (finalList: TossRecord[]) => {
    const lines = finalList.map((item) => item.value);
    const moving = finalList.flatMap((item, idx) => (item.change ? [idx + 1] : []));
    const coinFaces =
      randomAlgo === "coins"
        ? finalList.map((item) => item.coins.join("")).join(",")
        : undefined;
    onCompleteRitual({ lines, moving, coinFaces, question });
  };

  const resetRitual = () => {
    clearTimers();
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setTossing(false);
    setAutoRunning(false);
    setTosses(Array(6).fill(null));
  };

  const tossThreeCoins = (targetCoins: [0 | 1, 0 | 1, 0 | 1], onDone: () => void) => {
    if (!reducedMotion) {
      setTossRun((n) => n + 1);
      setTossing(true);
    }
    runToss({
      count: 3,
      durationMs: LIUYAO_COIN_DURATION_MS,
      staggerMs: LIUYAO_COIN_STAGGER_MS,
      apexRatio: 0.5,
      onPieceApex: (coinIdx) => {
        setDisplayCoins((prev) => {
          const next: [0 | 1, 0 | 1, 0 | 1] = [...prev];
          next[coinIdx] = targetCoins[coinIdx];
          return next;
        });
      },
      onAllLanded: () => {
        setDisplayCoins(targetCoins);
        setTossing(false);
        onDone();
      },
    });
  };

  const handleTossNext = () => {
    if (tossing || autoRunning || completed) return;
    const nextIdx = settledCount;
    const result = rollOneToss(coinFace, randomAlgo);
    const nextList = [...tosses];
    nextList[nextIdx] = result;
    const isAllSettled = nextList.every((item): item is TossRecord => item !== null);
    tossThreeCoins(result.coins, () => {
      setTosses(nextList);
      if (isAllSettled) {
        const finalRecords = nextList as TossRecord[];
        if (reducedMotion) commitFinal(finalRecords);
        else timerRef.current = window.setTimeout(() => commitFinal(finalRecords), 420);
      }
    });
  };

  const handleAutoCastAll = () => {
    if (tossing || autoRunning) return;
    const generated: TossRecord[] = Array.from({ length: 6 }, (_, i) => tosses[i] ?? rollOneToss(coinFace, randomAlgo));
    if (reducedMotion) {
      setTosses(generated);
      setDisplayCoins(generated[5].coins);
      commitFinal(generated);
      return;
    }
    setAutoRunning(true);
    let step = settledCount;
    const runNext = () => {
      if (step >= 6) {
        setTossing(false);
        setAutoRunning(false);
        commitFinal(generated);
        return;
      }
      const currentIdx = step;
      tossThreeCoins(generated[currentIdx].coins, () => {
        setTosses((prev) => {
          const next = [...prev];
          next[currentIdx] = generated[currentIdx];
          return next;
        });
        step += 1;
        timerRef.current = window.setTimeout(runNext, LIUYAO_AUTO_STEP_PAUSE_MS);
      });
    };
    runNext();
  };

  void hasExistingReading;
  void onCancel;
  const activeCategory = YONGSHEN_LIST.find((c) => c.key === askType) || YONGSHEN_LIST[0];

  return (
    <section
      className={`liuyao-ritual-stage ${ritualStyles.ritualFlat}`}
      aria-label="六爻诚心摇卦台"
      data-testid="liuyao-ritual-stage"
    >
      <header className="liuyao-ritual-header">
        <div className="liuyao-ritual-title-group">
          <h2 className="liuyao-ritual-title">净念摇钱，逐爻成卦</h2>
          <p className="liuyao-ritual-subtitle">
            {randomAlgo === "yarrow"
              ? "大衍蓍草（老阳 3/16 · 老阴 1/16）"
              : coinFace === "alt"
                ? "字为阳（三字老阳动 · 三背老阴动）"
                : "背为阳（三背老阳动 · 三字老阴动）"}
          </p>
        </div>
        <div className="liuyao-ritual-top-actions">
          <ShadcnButton type="button" size="sm" variant="outline" onClick={onUseTimeCast}>
            <Clock size={13} aria-hidden="true" />
            <span>改用时间卦</span>
          </ShadcnButton>
        </div>
      </header>

      <div className="liuyao-ritual-intent-card">
        <div className="liuyao-ritual-intent-row">
          <label className="liuyao-ritual-question-field">
            <span className="liuyao-ritual-field-label">心中所问（选填）</span>
            <ShadcnInput
              value={question}
              onChange={(e) => onQuestionChange(e.target.value)}
              placeholder="例如：近期换工作是否顺利？"
              aria-label="摇卦所问之事"
            />
          </label>
          <div className="liuyao-ritual-ask-select">
            <span className="liuyao-ritual-field-label">占测事项 · 用神：{activeCategory?.yong || "世"}</span>
            <LiuYaoSelect
              aria-label="摇卦占测事项"
              searchable
              searchPlaceholder="搜索占测事项"
              value={askType}
              onChange={onAskTypeChange}
            >
              {YONGSHEN_LIST.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </LiuYaoSelect>
          </div>
        </div>
        <div className={ritualStyles.quickAskRow}>
          <button
            type="button"
            className={ritualStyles.quickAskToggle}
            aria-expanded={quickAskOpen}
            onClick={() => setQuickAskOpen((v) => !v)}
          >
            <span>常用事项快选</span>
            <ChevronDown size={13} aria-hidden="true" className={quickAskOpen ? ritualStyles.quickAskCaretOpen : undefined} />
          </button>
          {quickAskOpen ? (
            <div className="liuyao-ritual-ask-pills" role="group" aria-label="常用占测事项快捷选择">
              {HIGH_FREQ_ASK_TYPES.map((item) => {
                const active = askType === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    className={`liuyao-ritual-ask-pill${active ? " is-active" : ""}`}
                    onClick={() => onAskTypeChange(item.key)}
                  >
                    {item.short}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div className="liuyao-ritual-arena">
        <div className="liuyao-ritual-coin-well">
          <div className="liuyao-ritual-step-badge">
            {completed
              ? "六爻已全，正在装卦成盘…"
              : `第 ${settledCount + 1} / 6 次 · 待掷「${POS_LABEL_CN[settledCount]}」`}
          </div>

          <div className="liuyao-coin-trio" role="group" aria-label="三枚铜钱摇掷面">
            {displayCoins.map((face, idx) => (
              <AncientBronzeCoin
                key={`${idx}-${tossing ? tossRun : 0}`}
                isBack={face === 1}
                tossing={tossing}
                index={idx}
                tossRun={tossRun}
                arcStyle={COIN_ARC_STYLES[idx]}
              />
            ))}
          </div>

          <div className="liuyao-ritual-last-readout" role="status" aria-live="polite">
            {tossing
              ? "铜钱落盘中…"
              : lastToss
                ? `${POS_LABEL_CN[settledCount - 1]}落定：${lastToss.coins.map((c) => (c ? "背" : "字")).join("·")} → ${lastToss.label}`
                : "默念所问之事，点击下方按钮逐爻掷钱或一键成卦"}
          </div>

          <div className="liuyao-ritual-controls">
            <ShadcnButton
              type="button"
              size="default"
              disabled={tossing || autoRunning || completed}
              onClick={handleTossNext}
              className="liuyao-ritual-primary-btn"
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {completed ? "六爻已成" : `诚心掷第 ${settledCount + 1} 爻（${POS_SHORT_CN[settledCount]}爻）`}
              </span>
            </ShadcnButton>
            <ShadcnButton
              type="button"
              size="default"
              variant="outline"
              disabled={tossing || autoRunning || completed}
              onClick={handleAutoCastAll}
            >
              <Zap size={14} aria-hidden="true" />
              <span>一键连掷六爻</span>
            </ShadcnButton>
            {settledCount > 0 ? (
              <ShadcnButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={autoRunning}
                onClick={resetRitual}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>重摇</span>
              </ShadcnButton>
            ) : null}
          </div>
        </div>

        <aside className="liuyao-ritual-ladder" aria-label="成卦六爻进度">
          <div className="liuyao-ritual-ladder-head">
            <span>六爻成卦阶梯</span>
            <span className="xy-telemetry-num">{settledCount} / 6</span>
          </div>
          <ol className="liuyao-ritual-ladder-list">
            {[5, 4, 3, 2, 1, 0].map((idx) => {
              const rec = tosses[idx];
              const isCurrent = !completed && idx === settledCount;
              return (
                <li
                  key={idx}
                  className={`liuyao-ritual-ladder-row${rec ? " is-settled" : ""}${isCurrent ? " is-current" : ""}${rec?.change ? " is-moving" : ""}`}
                >
                  <span className="liuyao-ritual-ladder-pos">{POS_LABEL_CN[idx]}</span>
                  <span className="liuyao-ritual-ladder-bar" aria-hidden="true">
                    {rec ? (
                      <span className={`xy-ly-bar xy-ly-bar--${rec.value ? "yang" : "yin"}`}>
                        <i />
                        <i />
                      </span>
                    ) : (
                      <span className="xy-ly-bar xy-ly-bar--empty">
                        <i />
                        <i />
                      </span>
                    )}
                  </span>
                  <span className="liuyao-ritual-ladder-meta">
                    {rec ? rec.label : isCurrent ? "待掷" : "—"}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="liuyao-ritual-ladder-tip">
            依古法自初爻向上逐次装卦，六爻齐备即自动转入纳甲四盘与简明/专业解卦。
          </p>
        </aside>
      </div>
    </section>
  );
}
