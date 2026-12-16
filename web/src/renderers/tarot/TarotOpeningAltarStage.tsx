import React, { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, Eye, Layers, ShieldCheck } from "lucide-react";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { sourceDeck } from "./starqueNativeContract";
import { sourceCardArtUrl } from "./starqueCardArt";
import { displayNameCn } from "./engine/cardSchema.js";
import { nativeCardName } from "./tarotCardFields";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { TarotAmbienceToolbar } from "./TarotAmbienceToolbar";
import type { TarotAltarCloth } from "./tarotRitualPrefs";
import { playTarotCue } from "./tarotRitualAudio";
import type {
  TarotCardRecord,
  TarotOpeningChainItem,
  TarotOpeningOperation,
  TarotOpeningPair,
  TarotReadingRecord,
} from "./tarotTypes";

const YHVH_ZONES = [
  { idx: 3, hebrew: "ה", name: "Heh末 · 土", sub: "钱币界" },
  { idx: 2, hebrew: "ו", name: "Vav · 风", sub: "宝剑界" },
  { idx: 1, hebrew: "ה", name: "Heh · 水", sub: "圣杯界" },
  { idx: 0, hebrew: "י", name: "Yod · 火", sub: "权杖界" },
] as const;

export interface TarotOpeningAltarStageProps {
  reading: TarotReadingRecord | null;
  busy?: boolean;
  deckId: string;
  cardStyle?: "symbol" | "real";
  drawControl?: ReactNode;
  showingPrevious?: boolean;
  isRitualDeal?: boolean;
  altarCloth?: TarotAltarCloth;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onChangeAltarCloth?: (cloth: TarotAltarCloth) => void;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
}

/**
 * Interactive Opening of the Key (Book T / Thoth 5-Operation) visual altar:
 * - Visual Significator anchor card at top
 * - Progressive step-by-step ceremony (Op 1 YHVH -> Op 2 Houses -> Op 3 Decans -> Op 4 Tree -> Op 5 Synthesis)
 *   plus 1-click panoramic view showing all 5 operations at once
 * - Visual YHVH 4-element zone highlight for Op 1, clickable counting-chain mini cards, and dignity pairings
 */
export function TarotOpeningAltarStage({
  reading,
  busy,
  deckId,
  cardStyle = "real",
  drawControl,
  showingPrevious,
  isRitualDeal = false,
  altarCloth,
  soundEnabled = true,
  onToggleSound,
  onChangeAltarCloth,
  onOpenCardDetail,
}: TarotOpeningAltarStageProps) {
  const opening = reading?.ook;
  const operations: TarotOpeningOperation[] = Array.isArray(opening?.operations) ? opening.operations : [];
  const significator = reading?.significator?.card;
  const deck = sourceDeck(deckId);

  const [viewAll, setViewAll] = useState(!isRitualDeal);
  const [unlockedOps, setUnlockedOps] = useState(isRitualDeal ? 1 : 5);
  const [activeOp, setActiveOp] = useState(1);

  useEffect(() => {
    if (isRitualDeal) {
      setViewAll(false);
      setUnlockedOps(1);
      setActiveOp(1);
    } else {
      setViewAll(true);
      setUnlockedOps(5);
      setActiveOp(1);
    }
  }, [reading?.seed, isRitualDeal]);

  const totalSteps = operations.length + (opening?.op5 ? 1 : 0);

  const handleAdvanceOp = () => {
    const next = Math.min(totalSteps, unlockedOps + 1);
    setUnlockedOps(next);
    setActiveOp(next);
    playTarotCue(next >= totalSteps ? "complete" : "flip", soundEnabled);
  };

  const handleRevealAllOps = () => {
    setUnlockedOps(totalSteps);
    setViewAll(true);
    playTarotCue("complete", soundEnabled);
  };

  const renderOperationCard = (operation: TarotOpeningOperation, index: number) => {
    const opNum = operation.op ?? index + 1;
    const chain: TarotOpeningChainItem[] = Array.isArray(operation.chain) ? operation.chain : [];
    const pairs: TarotOpeningPair[] = Array.isArray(operation.pairs) ? operation.pairs : [];

    return (
      <section
        className="tarot-opening-zone tarot-ook-op-card"
        key={`${opNum}-${index}`}
        aria-label={`操作${opNum}`}
      >
        <div className="tarot-opening-zone-head">
          <div className="tarot-ook-op-title-group">
            <span className="tarot-ook-op-badge">操作 {opNum}</span>
            <strong>{operation.name}</strong>
          </div>
          <span className="tarot-ook-pile-pill">
            落「{operation.pileLabel}」 · {operation.pileSize} 张
          </span>
        </div>

        {opNum === 1 ? (
          <div className="tarot-ook-yhvh-strip" aria-label="YHVH 四界定位">
            {YHVH_ZONES.map((z) => {
              const hit = operation.pileIndex === z.idx;
              return (
                <div key={z.idx} className={`tarot-ook-yhvh-cell${hit ? " is-hit" : ""}`}>
                  <span className="tarot-ook-yhvh-letter">{z.hebrew}</span>
                  <strong>{z.name}</strong>
                  <small>{hit ? "指示牌落此界" : z.sub}</small>
                </div>
              );
            })}
          </div>
        ) : null}

        {chain.length > 0 ? (
          <div className="tarot-ook-section">
            <span className="tarot-ook-section-label">环形计数链（点击任意牌查看全景详情）</span>
            <ol className="tarot-opening-chain">
              {chain.map((item, cardIndex) => {
                const card = item.card;
                const name = card ? displayNameCn(card, deck) || nativeCardName(card) : "牌";
                return (
                  <li key={`${card?.id ?? cardIndex}-${cardIndex}`}>
                    <button
                      type="button"
                      className={`tarot-opening-mini tarot-ook-chain-btn${
                        cardIndex === 0 ? " is-significator" : ""
                      }`}
                      disabled={!card || !onOpenCardDetail}
                      onClick={(e) => card && onOpenCardDetail?.(card, e.currentTarget)}
                    >
                      <span
                        className={
                          item.isReversed
                            ? "tarot-opening-symbol is-reversed"
                            : "tarot-opening-symbol"
                        }
                        aria-hidden="true"
                      >
                        {card?.symbol || "✦"}
                      </span>
                      <span>{name}</span>
                      <small>{cardIndex === 0 ? "锚点" : item.isReversed ? "逆位" : "正位"}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <p className="tarot-opening-empty">指示牌未落此堆</p>
        )}

        {pairs.length > 0 ? (
          <div className="tarot-ook-section">
            <span className="tarot-ook-section-label">首尾配对 · 元素尊位</span>
            <div className="tarot-ook-pairs-row">
              {pairs.slice(0, 6).map((pair, pIdx) => {
                const nameA = pair.a ? displayNameCn(pair.a, deck) || nativeCardName(pair.a) : "";
                const nameB = pair.b ? displayNameCn(pair.b, deck) || nativeCardName(pair.b) : "";
                return (
                  <span key={pIdx} className="tarot-ook-pair-chip">
                    <b>{nameA}</b>
                    {nameB ? ` × ${nameB}` : "（中心独牌）"}
                    {pair.strength ? <small> · {pair.strength}</small> : null}
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
    );
  };

  const sigArt = significator && cardStyle === "real" ? sourceCardArtUrl(deckId, significator) : null;

  return (
    <main
      className={`tarot-cards-stage tarot-opening-stage tarot-altar-surface${busy ? " is-calculating" : ""}`}
      data-altar-cloth={altarCloth && altarCloth !== "auto" ? altarCloth : undefined}
      aria-label="牌阵视窗"
      aria-busy={busy}
      data-testid="tarot-opening-altar"
    >
      <header className="tarot-altar-header tarot-native-stage-header">
        <div className="tarot-altar-heading-wrap">
          <div className="tarot-altar-title-row">
            <h3 className="tarot-altar-title tarot-stage-spread-title">开钥五操作 · 赫尔墨斯祭台</h3>
            <span className="tarot-altar-deck-tag">{deck.title}</span>
          </div>
          <div className="tarot-altar-meta tarot-stage-meta">
            <span>78 张原典开钥推演</span>
            {showingPrevious ? <span>显示上次牌阵</span> : null}
          </div>
        </div>
        <div className="tarot-altar-actions tarot-stage-actions">
          {opening && !opening.error ? (
            <button
              type="button"
              className="tarot-altar-ghost-btn"
              onClick={() => {
                setViewAll((v) => !v);
                setUnlockedOps(totalSteps);
              }}
            >
              <Layers size={13} aria-hidden="true" />
              <span>{viewAll ? "单步聚焦" : "全景五操作"}</span>
            </button>
          ) : null}
          {onToggleSound && onChangeAltarCloth ? (
            <TarotAmbienceToolbar
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              altarCloth={altarCloth ?? "auto"}
              onChangeAltarCloth={onChangeAltarCloth}
              compact
            />
          ) : null}
          {drawControl}
        </div>
      </header>

      {!reading ? (
        <p className="tarot-native-empty">{busy ? "正在计算开钥…" : "等待原生排盘结果。"}</p>
      ) : !opening ? (
        <p className="tarot-native-empty">开钥结果不可用，请选择金色黎明或托特牌系并选定指示牌。</p>
      ) : opening.error ? (
        <p className="tarot-native-empty" role="status">
          {opening.error}
        </p>
      ) : (
        <div className="tarot-opening-content" role="region" aria-label="开钥五操作结果" tabIndex={0}>
          {significator ? (
            <div className="tarot-ook-anchor-banner">
              <div className="tarot-ook-anchor-thumb" aria-hidden="true">
                {sigArt ? (
                  <img src={sigArt} alt="" />
                ) : (
                  <TarotVectorCardFace card={significator} deckId={deckId} compact />
                )}
              </div>
              <div className="tarot-ook-anchor-copy">
                <span className="tarot-ook-anchor-eyebrow">
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>指示牌锚点（五操作定位核心）</span>
                </span>
                <strong>
                  {displayNameCn(significator, deck) || nativeCardName(significator)}
                  {significator.symbol ? ` ${significator.symbol}` : ""}
                </strong>
              </div>
              {onOpenCardDetail ? (
                <button
                  type="button"
                  className="tarot-altar-ghost-btn"
                  onClick={(e) => onOpenCardDetail(significator, e.currentTarget)}
                >
                  牌面档案
                </button>
              ) : null}
            </div>
          ) : null}

          {!viewAll ? (
            <div className="tarot-ook-stepper">
              <TabNavigation<string>
                variant="sub-segmented"
                fill={false}
                aria-label="开钥五操作步骤"
                value={String(activeOp)}
                onValueChange={(next) => setActiveOp(Number(next))}
                items={[
                  ...operations.map((op, idx) => {
                    const opNum = op.op ?? idx + 1;
                    return {
                      value: String(opNum),
                      label: `Op ${opNum} · ${(op.name || "").split(" ")[0]}`,
                      disabled: opNum > unlockedOps,
                    };
                  }),
                  ...(opening.op5
                    ? [{ value: "5", label: "Op 5 · 收束", disabled: 5 > unlockedOps }]
                    : []),
                ]}
              />
              {unlockedOps < totalSteps ? (
                <button
                  type="button"
                  className="tarot-altar-ghost-btn is-primary tarot-ook-inline-advance"
                  onClick={handleAdvanceOp}
                >
                  <span>展开操作 {unlockedOps + 1}</span>
                  <ChevronRight size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="tarot-opening-zones">
            {viewAll
              ? operations.map((op, i) => renderOperationCard(op, i))
              : activeOp <= operations.length && operations[activeOp - 1]
                ? renderOperationCard(operations[activeOp - 1], activeOp - 1)
                : null}

            {opening.op5 && (viewAll || activeOp === 5) ? (
              <section className="tarot-opening-zone tarot-ook-op-card tarot-opening-summary" aria-label="操作5">
                <div className="tarot-opening-zone-head">
                  <div className="tarot-ook-op-title-group">
                    <span className="tarot-ook-op-badge">操作 5</span>
                    <strong>{opening.op5.name}</strong>
                  </div>
                </div>
                <p>{opening.op5.summary}</p>
              </section>
            ) : null}
          </div>

          {!viewAll && unlockedOps < totalSteps ? (
            <div className="tarot-altar-actions tarot-ook-footer-actions">
              <button
                type="button"
                className="tarot-altar-ghost-btn"
                onClick={handleRevealAllOps}
              >
                <Eye size={13} aria-hidden="true" />
                <span>一键展开全部五操作</span>
              </button>
            </div>
          ) : null}
        </div>
      )}
    </main>
  );
}
