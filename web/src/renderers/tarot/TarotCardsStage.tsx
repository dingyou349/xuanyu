import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useCompactViewport } from "@/hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Input } from "@/components/ui/input";
import { Eye, MaximizeIcon, ZoomInIcon } from "lucide-react";
import React, { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import {
  type SpreadPosition,
  type TarotCardRecord,
  type TarotDisplayRow,
  type TarotDraw,
  type TarotReadingRecord,
} from "./tarotTypes";
import { resolveTarotArtSrc, sourceCardArtUrl } from "./starqueCardArt";
import { STARQUE_SPREADS, sourceDeck } from "./starqueNativeContract";
import { computeTarotStageLayout, positionStyleOf } from "./tarotStageLayoutHelper";
import { usePanZoomViewport } from "../../hooks/usePanZoomViewport";
import { displayNameCn } from "./engine/cardSchema.js";
import { getDeckCards } from "./engine/deckRegistry.js";
import { drawOrientation, nativeCardName } from "./tarotCardFields";
import { TarotAltarCard } from "./TarotAltarCard";
import { TarotAmbienceToolbar } from "./TarotAmbienceToolbar";
import { TarotOpeningAltarStage } from "./TarotOpeningAltarStage";
import {
  TarotGrandTableauBar,
  resolveGrandTableauHighlightSet,
  type GrandTableauLens,
} from "./TarotGrandTableauBar";
import { TarotSpecialCardsTray } from "./TarotSpecialCardsTray";
import { TarotLegacyCardsStage } from "./TarotLegacyCardsStage";
import { TarotHoverLoupe, TarotStageHeader, TarotStageLayoutToggle } from "./TarotStageChrome";
import { TarotStageBoardGrid } from "./TarotStageBoardGrid";
import type { TarotAltarCloth } from "./tarotRitualPrefs";
import { useRitualMotion } from "@/components/ritual";

export interface TarotCardsStageProps {
  spread: SpreadPosition[];
  selectedIdx: number;
  setSelectedIdx: (idx: number) => void;
  school: string;
  cardStyle: "symbol" | "real";
  handleToggleCardOrientation: (idx: number) => void;
  native?: {
    reading: TarotReadingRecord | null;
    displayRows?: TarotDisplayRow[];
    deckId: string;
    spreadId: string;
    onUnsupportedOrientation: () => void;
    onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
    busy?: boolean;
    drawControl?: ReactNode;
    showingPrevious?: boolean;
    /** Null means all cards face-up; Set tracks individually flipped card indices after a ritual deal. */
    revealedIndices?: ReadonlySet<number> | null;
    onRevealCard?: (idx: number) => void;
    onRevealAll?: () => void;
    justRevealedIdx?: number | null;
    isRitualDeal?: boolean;
    altarCloth?: TarotAltarCloth;
    soundEnabled?: boolean;
    onToggleSound?: () => void;
    onChangeAltarCloth?: (cloth: TarotAltarCloth) => void;
    showDignityBadges?: boolean;
    questionDraft?: string;
    onQuestionChange?: (next: string) => void;
    onCommitQuestion?: () => void;
  };
}

export function TarotCardsStage({
  spread,
  selectedIdx,
  setSelectedIdx,
  school,
  cardStyle,
  handleToggleCardOrientation,
  native,
}: TarotCardsStageProps) {
  const isNarrowMobile = useMediaQuery(RESPONSIVE_QUERIES.tarotCardsNarrow, false, { widthFallback: true });
  const isPhone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { fireFlipCue } = useRitualMotion();
  const [layoutMode, setLayoutMode] = useState<"auto" | "altar" | "grid" | "carousel">("auto");
  const [gtLens, setGtLens] = useState<GrandTableauLens>("all");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [brokenArtKeys, setBrokenArtKeys] = useState<Record<string, boolean>>({});

  const normalSpread = Boolean(native && native.spreadId !== "opening_of_key");
  const draws: TarotDraw[] = Array.isArray(native?.reading?.draws) ? native.reading.draws : [];
  const isCarousel = (isPhone || isNarrowMobile) && layoutMode === "carousel" && draws.length > 1;
  const zoomEnabled = normalSpread && draws.length > 0 && !isCarousel;
  const viewportKey = [native?.deckId, native?.spreadId, native?.reading?.seed, layoutMode, isNarrowMobile].join("|");
  const { viewportRef, contentRef, zoomed, resetView, toggleZoom, viewportEvents } = usePanZoomViewport(
    zoomEnabled,
    viewportKey,
  );
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    setHoveredIdx(null);
    setGtLens("all");
    setBrokenArtKeys({});
  }, [native?.deckId, native?.spreadId, native?.reading?.seed]);

  useEffect(() => {
    if (!isPhone && !isNarrowMobile && layoutMode === "carousel") {
      setLayoutMode("auto");
    }
  }, [isPhone, isNarrowMobile, layoutMode]);

  useLayoutEffect(() => {
    const canvas = viewportRef.current;
    if (!normalSpread || !canvas || isCarousel) return;
    let previousWidth = -1;
    let previousHeight = -1;
    const measure = () => {
      const width = Math.max(0, canvas.clientWidth - 12);
      const height = Math.max(0, canvas.clientHeight - 12);
      if (previousWidth === width && previousHeight === height) return;
      previousWidth = width;
      previousHeight = height;
      resetView();
      setCanvasSize({ width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [normalSpread, isCarousel, resetView, viewportRef]);

  if (!native) {
    return (
      <TarotLegacyCardsStage
        spread={spread}
        selectedIdx={selectedIdx}
        setSelectedIdx={setSelectedIdx}
        school={school}
        cardStyle={cardStyle}
        handleToggleCardOrientation={handleToggleCardOrientation}
      />
    );
  }

  if (native.spreadId === "opening_of_key") {
    return <TarotOpeningAltarStage {...native} cardStyle={cardStyle} />;
  }

  const spreadDef = STARQUE_SPREADS[native.spreadId];
  const deck = sourceDeck(native.deckId);
  const significator = native.reading?.significator?.card;
  const gtData =
    native.spreadId === "grand_tableau" && native.reading?.lenormand?.kind === "gt"
      ? (native.reading.lenormand.gt ?? null)
      : null;
  const gtHighlightSet = gtData ? resolveGrandTableauHighlightSet(gtData, draws, gtLens) : null;
  const fixedCenter =
    draws.length && spreadDef?.fixedCenter
      ? (getDeckCards(native.deckId) as TarotCardRecord[]).find((card) => card.sid === spreadDef.fixedCenter) ?? null
      : null;
  const matrixDef = spreadDef?.layout === "matrix" ? spreadDef.matrix : undefined;
  const {
    canChooseGeometry,
    isAltarView,
    coordinates,
    slotWidth,
    boardStyle,
    dense,
    centerPoint,
  } = computeTarotStageLayout({
    draws,
    spreadDef,
    spreadId: native.spreadId,
    matrixDef,
    fixedCenter,
    layoutMode,
    isCarousel,
    isNarrowMobile,
    canvasSize,
  });
  const fixedCenterNode = fixedCenter ? (
    <section
      className="tarot-fixed-center"
      aria-label="图钥（不入抽）"
      style={isAltarView ? positionStyleOf(coordinates[draws.length] ?? centerPoint) : undefined}
    >
      <span>图钥</span>
      <strong>{displayNameCn(fixedCenter, deck) || nativeCardName(fixedCenter)}</strong>
    </section>
  ) : null;

  const revealedSet = native.revealedIndices ?? null;
  const unrevealedCount =
    revealedSet === null ? 0 : draws.reduce((acc, _, idx) => acc + (revealedSet.has(idx) ? 0 : 1), 0);

  const renderCard = (entry: TarotDraw, index: number, inCarousel = false) => {
    const card: TarotCardRecord = entry.card || {};
    const row = native.displayRows?.[index];
    const label = (row?.cardId === entry.cardId && row?.nameCn) || nativeCardName(card);
    const position = entry.position?.label || `牌位 ${index + 1}`;
    const artKey = `${native.deckId}-${entry.cardId ?? card.id ?? index}`;
    const rawArt = cardStyle === "real" ? resolveTarotArtSrc(sourceCardArtUrl(native.deckId, card)) : null;
    const art = rawArt && !brokenArtKeys[artKey] ? rawArt : null;
    const crossed = entry.crossed === true;
    const reversed = entry.isReversed === true;
    const orientation = drawOrientation(entry);
    const selected = selectedIdx === index;
    const isFaceDown = revealedSet !== null && !revealedSet.has(index);
    const dignityStrength =
      native.showDignityBadges && !isFaceDown && entry.dignity?.strength
        ? String(entry.dignity.strength)
        : "";
    const dignityTone = /强|增|友善/.test(dignityStrength)
      ? "is-strong"
      : /弱|损|敌/.test(dignityStrength)
        ? "is-weak"
        : "";

    return (
      <TarotAltarCard
        key={`${index}-${entry.cardId ?? card.id ?? index}-${native.reading?.seed ?? ""}`}
        index={index}
        total={draws.length}
        seedKey={String(native.reading?.seed ?? "")}
        deckId={native.deckId}
        card={card}
        label={label}
        position={position}
        orientation={orientation}
        art={art}
        artKey={artKey}
        crossed={crossed}
        reversed={reversed}
        selected={selected}
        isFaceDown={isFaceDown}
        dense={dense}
        isPhone={isPhone}
        inCarousel={inCarousel}
        isJustRevealed={native.justRevealedIdx === index}
        isDealingEntry={Boolean(native.isRitualDeal)}
        dignityStrength={dignityStrength}
        dignityTone={dignityTone}
        highlightState={gtHighlightSet ? (gtHighlightSet.has(index) ? "focus" : "dim") : null}
        slotStyle={!inCarousel && isAltarView ? positionStyleOf(coordinates[index]) : undefined}
        onBrokenArt={(key) => setBrokenArtKeys((prev) => ({ ...prev, [key]: true }))}
        onHoverChange={(idx) =>
          setHoveredIdx((curr) => (idx === null ? (curr === index ? null : curr) : idx))
        }
        onSelect={setSelectedIdx}
        onRevealCard={native.onRevealCard}
        onOpenCardDetail={native.onOpenCardDetail}
      />
    );
  };

  const showCarouselOption = (isPhone || isNarrowMobile) && draws.length > 1 && !matrixDef;
  const currentViewValue: "altar" | "grid" | "carousel" = isCarousel
    ? "carousel"
    : isAltarView
      ? "altar"
      : "grid";
  const showHoverLoupe =
    !isNarrowMobile &&
    hoveredIdx !== null &&
    draws.length >= 6 &&
    Boolean(slotWidth !== undefined && slotWidth < 96) &&
    (revealedSet === null || revealedSet.has(hoveredIdx));
  const hoveredDraw = showHoverLoupe && hoveredIdx !== null ? draws[hoveredIdx] ?? null : null;

  return (
    <main
      className={`tarot-cards-stage tarot-fitted-stage tarot-altar-surface${native.busy ? " is-calculating" : ""}`}
      data-altar-cloth={native.altarCloth && native.altarCloth !== "auto" ? native.altarCloth : undefined}
      aria-label="牌阵视窗"
      aria-busy={native.busy}
      data-small={(draws.length > 1 && draws.length <= 3) || undefined}
    >
      <TarotStageHeader
        compactHeading
        title={spreadDef?.label || native.spreadId}
        deckTitle={deck.title}
        detail={
          <>
            <span className="tarot-stage-count-chip">{draws.length || spreadDef?.count || 0} 张牌</span>
            {unrevealedCount > 0 ? (
              <span className="tarot-stage-progress-chip">已翻 {draws.length - unrevealedCount}/{draws.length}</span>
            ) : null}
            {significator && (
              <span role="region" aria-label="指示牌">
                指示牌 <strong>{displayNameCn(significator, deck) || nativeCardName(significator)}</strong>
              </span>
            )}
            {native.showingPrevious && <span>显示上次牌阵</span>}
            {!isAltarView && fixedCenterNode}
          </>
        }
        action={
          <div className="tarot-altar-actions tarot-stage-actions">
            {unrevealedCount > 0 && native.onRevealAll ? (
              <button
                type="button"
                className="tarot-altar-ghost-btn is-primary"
                onClick={() => {
                  fireFlipCue();
                  native.onRevealAll?.();
                }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>一键全翻 ({unrevealedCount})</span>
              </button>
            ) : null}
            {native.onToggleSound && native.onChangeAltarCloth ? (
              <TarotAmbienceToolbar
                soundEnabled={native.soundEnabled ?? true}
                onToggleSound={native.onToggleSound}
                altarCloth={native.altarCloth ?? "auto"}
                onChangeAltarCloth={native.onChangeAltarCloth}
                compact
              />
            ) : null}
            <TarotStageLayoutToggle
              canChooseGeometry={canChooseGeometry}
              showCarouselOption={showCarouselOption}
              value={currentViewValue}
              onChange={(next) => setLayoutMode(next)}
            />
            {zoomEnabled && (
              <button
                type="button"
                className="tarot-altar-ghost-btn"
                onClick={toggleZoom}
                aria-label={zoomed ? "恢复牌阵全览" : "放大牌阵"}
                title={zoomed ? "恢复牌阵全览" : "放大牌阵（也可滚轮缩放）"}
              >
                {zoomed ? <MaximizeIcon size={14} aria-hidden="true" /> : <ZoomInIcon size={14} aria-hidden="true" />}
              </button>
            )}
            {native.drawControl}
          </div>
        }
      />

      {native.onQuestionChange ? (
        <div className="tarot-altar-question-bar">
          <span className="tarot-altar-question-label">✦ 所问</span>
          <Input
            unstyled
            type="text"
            className="tarot-altar-question-input"
            aria-label="牌桌占问主题"
            value={native.questionDraft ?? ""}
            placeholder={isPhone ? "记下此刻心中所问…" : "点击这里记下此刻心中所问之事（回车生效）…"}
            onChange={(e) => native.onQuestionChange?.(e.target.value)}
            onBlur={() => native.onCommitQuestion?.()}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </div>
      ) : null}

      {gtData && draws.length > 0 ? (
        <TarotGrandTableauBar gt={gtData} lens={gtLens} onChangeLens={setGtLens} />
      ) : null}

      {native.reading?.cutCard?.card || native.reading?.bottomCard?.card ? (
        <TarotSpecialCardsTray
          deckId={native.deckId}
          seedKey={String(native.reading?.seed ?? "")}
          cardStyle={cardStyle}
          cutCard={native.reading?.cutCard}
          bottomCard={native.reading?.bottomCard}
          allMainRevealed={unrevealedCount === 0}
          isRitualDeal={Boolean(native.isRitualDeal)}
          soundEnabled={native.soundEnabled ?? true}
          onOpenCardDetail={native.onOpenCardDetail}
        />
      ) : null}

      {isCarousel ? (
        <div className="tarot-mobile-carousel" role="region" aria-label="单牌横滑精览">
          {draws.map((entry, idx) => (
            <div key={`${idx}-${entry.cardId ?? idx}`} className="tarot-mobile-carousel-item">
              {renderCard(entry, idx, true)}
            </div>
          ))}
        </div>
      ) : (
        <div
          className="tarot-stage-canvas-scroller tarot-fit-canvas"
          ref={viewportRef}
          role="region"
          aria-label={isAltarView ? "几何阵形" : "牌阵画布"}
          aria-description={
            zoomEnabled ? "滚轮或加减键缩放。放大后可拖动，也可用方向键平移。按 0 恢复全览。" : undefined
          }
          tabIndex={zoomEnabled ? 0 : undefined}
          {...viewportEvents}
        >
          {!draws.length ? (
            <p className="tarot-native-empty" role="status">
              {native.reading?.firstReversal?.error || (native.busy ? "正在计算牌阵…" : "请选择牌阵后抽牌。")}
            </p>
          ) : (
            <TarotStageBoardGrid
              contentRef={contentRef}
              boardStyle={boardStyle}
              dense={dense}
              isAltarView={isAltarView}
              spreadId={native.spreadId}
              spreadDef={spreadDef}
              matrixDef={matrixDef}
              hasFixedCenter={Boolean(fixedCenter)}
              fixedCenterNode={fixedCenterNode}
              draws={draws}
              renderCard={renderCard}
            />
          )}

          <TarotHoverLoupe
            draw={hoveredDraw}
            hoveredIdx={hoveredIdx}
            deck={deck}
            cardStyle={cardStyle}
            gtData={gtData}
          />
        </div>
      )}
    </main>
  );
}
