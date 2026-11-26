import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { MaximizeIcon, ZoomInIcon } from "lucide-react";
import React, { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { SpreadPosition } from "./tarotTypes";
import { getCardSchoolVariant, getCardArtUrl } from "../tarotData";
import { sourceCardArtUrl } from "./starqueCardArt";
import { STARQUE_SPREADS, sourceDeck } from "./starqueNativeContract";
import { fitTarotGeometry, fitTarotGrid, type TarotSpreadPoint } from "./tarotSpreadLayout";
import { usePanZoomViewport } from "../../hooks/usePanZoomViewport";
import { displayNameCn } from "./engine/cardSchema.js";
import { getDeckCards } from "./engine/deckRegistry.js";
import {
  drawOrientation,
  nativeCardName,
} from "./tarotCardFields";

const CARD_ACTION_STYLE: React.CSSProperties = {
  position: "absolute", top: -22, right: 0, bottom: 0, left: 0,
  zIndex: 1, minWidth: 0, minHeight: 0, margin: 0, padding: 0,
  border: 0, background: "transparent", cursor: "pointer",
};
function TarotStageHeader({ title, detail, action }: { title: string; detail: ReactNode; action?: ReactNode }) {
  return <header className="tarot-stage-header-strip tarot-native-stage-header">
    <div className="grid min-w-0 gap-0.5">
      <h3 className="tarot-stage-spread-title">{title}</h3>
      <div className="tarot-stage-meta">{detail}</div>
    </div>
    {action}
  </header>;
}

/** The opening has its own five-operation layout in the reference workbench. */
function OpeningOfKeyStage({ reading, busy, deckId, drawControl, showingPrevious }: {
  reading: Record<string, any> | null; busy?: boolean; deckId: string;
  drawControl?: ReactNode; showingPrevious?: boolean;
}) {
  const opening = reading?.ook;
  const operations = Array.isArray(opening?.operations) ? opening.operations : [];
  const significator = reading?.significator?.card;
  return <main className={`tarot-cards-stage tarot-opening-stage${busy ? " is-calculating" : ""}`}
    aria-label="牌阵视窗" aria-busy={busy}>
    <TarotStageHeader title="开钥五操作（分堆视图）" detail={sourceDeck(deckId).title} action={drawControl} />
    {showingPrevious && <p className="tarot-stage-feedback">显示上次牌阵</p>}
    {!reading ? <p className="tarot-native-empty">{busy ? "正在计算开钥…" : "等待原生排盘结果。"}</p>
      : !opening ? <p className="tarot-native-empty">开钥结果不可用，请选择有效的牌组和指示牌。</p>
      : opening.error ? <p className="tarot-native-empty" role="status">{opening.error}</p>
      : <div className="tarot-opening-content" role="region" aria-label="开钥五操作结果" tabIndex={0}>
        {significator && <p className="tarot-opening-anchor">指示牌锚点：<b>{displayNameCn(significator, sourceDeck(deckId)) || nativeCardName(significator)}</b>
          {significator.symbol && <span aria-hidden="true"> {significator.symbol}</span>}</p>}
        <div className="tarot-opening-zones">
          {operations.map((operation: any, index: number) => <section className="tarot-opening-zone"
            key={`${operation.op ?? index}-${index}`} aria-label={`操作${operation.op ?? index + 1}`}>
            <div className="tarot-opening-zone-head">
              <b>操作{operation.op ?? index + 1}</b><span>{operation.name}</span>
              <span>落「{operation.pileLabel}」 · {operation.pileSize} 张</span>
            </div>
            {Array.isArray(operation.chain) && operation.chain.length > 0
              ? <ol className="tarot-opening-chain">{operation.chain.map((item: any, cardIndex: number) =>
                <li className={`tarot-opening-mini${cardIndex === 0 ? " is-significator" : ""}`}
                  key={`${item.card?.id ?? cardIndex}-${cardIndex}`}>
                  <span className={item.isReversed ? "tarot-opening-symbol is-reversed" : "tarot-opening-symbol"}
                    aria-hidden="true">{item.card?.symbol || "✦"}</span>
                  <span>{item.card ? displayNameCn(item.card, sourceDeck(deckId)) || nativeCardName(item.card) : "牌"}</span><small>{item.isReversed ? "逆位" : "正位"}</small>
                </li>)}</ol>
              : <p className="tarot-opening-empty">指示牌未落此堆</p>}
          </section>)}
          {opening.op5 && <section className="tarot-opening-zone tarot-opening-summary" aria-label="操作5">
            <div className="tarot-opening-zone-head"><b>操作5</b><span>{opening.op5.name}</span></div>
            <p>{opening.op5.summary}</p>
          </section>}
        </div>
      </div>}
  </main>;
}

export interface TarotCardsStageProps {
  spread: SpreadPosition[];
  selectedIdx: number;
  setSelectedIdx: (idx: number) => void;
  school: string;
  cardStyle: "symbol" | "real";
  handleToggleCardOrientation: (idx: number) => void;
  native?: {
    reading: Record<string, any> | null;
    displayRows?: { cardId: number; nameCn: string; nameEn: string; meaning: string;
      correspondence: string; overlayMeaning: string | null }[];
    deckId: string;
    spreadId: string;
    onUnsupportedOrientation: () => void;
    onOpenCardDetail?: (card: any, opener?: HTMLButtonElement) => void;
    busy?: boolean;
    drawControl?: ReactNode;
    showingPrevious?: boolean;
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
  const isNarrowMobile=useMediaQuery(RESPONSIVE_QUERIES.tarotCardsNarrow,false,{widthFallback:true});
  const [layoutMode, setLayoutMode] = useState<"auto" | "altar" | "grid">("auto");
  const normalSpread = Boolean(native && native.spreadId !== "opening_of_key");
  const draws: any[] = Array.isArray(native?.reading?.draws) ? native.reading.draws : [];
  const zoomEnabled = normalSpread && draws.length > 0;
  const viewportKey = [native?.deckId, native?.spreadId, native?.reading?.seed, layoutMode, isNarrowMobile].join("|");
  const { viewportRef, contentRef, zoomed, resetView, toggleZoom, viewportEvents } = usePanZoomViewport(zoomEnabled, viewportKey);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const canvas = viewportRef.current;
    if (!normalSpread || !canvas) return;
    let previousWidth = -1;
    let previousHeight = -1;
    const measure = () => {
      // Leave room for the focus outline around cards on the edges.
      const width = Math.max(0, canvas.clientWidth - 8);
      const height = Math.max(0, canvas.clientHeight - 8);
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
  }, [normalSpread, resetView, viewportRef]);

  if (native) {
    if (native.spreadId === "opening_of_key") return <OpeningOfKeyStage {...native} />;

    const spreadDef = STARQUE_SPREADS[native.spreadId];
    const deck = sourceDeck(native.deckId);
    const significator = native.reading?.significator?.card;
    const fixedCenter = draws.length && spreadDef?.fixedCenter
      ? getDeckCards(native.deckId).find((card: any) => card.sid === spreadDef.fixedCenter)
      : null;
    const matrixDef = spreadDef?.layout === "matrix" ? spreadDef.matrix : undefined;
    const points: TarotSpreadPoint[] = draws.flatMap((draw, index) => {
      const position = spreadDef?.positions[index];
      if (typeof position?.x !== "number" || typeof position.y !== "number") return [];
      return [{ x: position.x, y: position.y, crossed: draw.crossed === true }];
    });
    const canChooseGeometry = !matrixDef && draws.length >= 4 && points.length === draws.length;
    const isAltarView = canChooseGeometry && (layoutMode === "altar" ||
      (layoutMode === "auto" && (!isNarrowMobile || draws.length <= 4)));
    const centerPoint = { x: 0.5, y: 0.5 };
    const sizeKnown = canvasSize.width > 0 && canvasSize.height > 0;
    const geometry = isAltarView && sizeKnown
      ? fitTarotGeometry(canvasSize, fixedCenter ? [...points, centerPoint] : points, native.spreadId)
      : undefined;
    const grid = !isAltarView && sizeKnown ? fitTarotGrid(canvasSize, draws.length, matrixDef && {
      columns: matrixDef.cols, rows: matrixDef.rowLabels.length, columnLabels: Boolean(matrixDef.colLabels?.length),
    }) : undefined;
    const coordinates = geometry?.positions ?? points;
    const layout = geometry || grid;
    const boardStyle = {
      "--tarot-columns": grid?.columns ?? (matrixDef?.cols || Math.min(3, Math.max(1, draws.length))),
      "--tarot-slot-width": layout && `${layout.slotWidth}px`,
      "--tarot-slot-height": layout && `${layout.slotHeight}px`,
      "--tarot-slot-gap": grid && `${grid.gap}px`,
      "--tarot-axis-width": grid && `${grid.rowHeader}px`,
      "--tarot-axis-height": grid && `${grid.colHeader}px`,
      "--tarot-board-width": isAltarView && sizeKnown ? `${canvasSize.width}px` : undefined,
      "--tarot-board-height": geometry && `${geometry.boardHeight}px`,
      "--tarot-inset-x": geometry && `${geometry.horizontalInset}px`,
      "--tarot-inset-y": geometry && `${geometry.verticalInset}px`,
    } as CSSProperties;
    const positionStyle = ({ x, y }: TarotSpreadPoint): CSSProperties => ({
      left: `calc(${100 * x}% + ${1 - 2 * x} * var(--tarot-inset-x))`,
      top: `calc(${100 * y}% + ${1 - 2 * y} * var(--tarot-inset-y))`,
    });
    const fixedCenterNode = fixedCenter ? <section className="tarot-fixed-center" aria-label="图钥（不入抽）"
      style={isAltarView ? positionStyle(coordinates[draws.length] ?? centerPoint) : undefined}>
      <span>图钥</span><strong>{displayNameCn(fixedCenter, deck) || nativeCardName(fixedCenter)}</strong>
    </section> : null;
    const dense = layout && layout.slotWidth < 78;

    const renderCard = (entry: any, index: number) => {
      const card = entry.card || {};
      const row = native.displayRows?.[index];
      const label = (row?.cardId === entry.cardId && row?.nameCn) || nativeCardName(card);
      const position = entry.position?.label || `牌位 ${index + 1}`;
      const art = cardStyle === "real" ? sourceCardArtUrl(native.deckId, card) : null;
      const crossed = entry.crossed === true;
      const reversed = entry.isReversed === true;
      const orientation = drawOrientation(entry);
      const selected = selectedIdx === index;
      const cardLabel = `查看${position}牌位：${label}（${orientation}）`;

      return <div key={`${index}-${entry.cardId ?? card.id ?? index}-${native.reading?.seed ?? ""}`}
        className={`tarot-card-slot${selected ? " is-selected" : ""}${crossed ? " is-crossed-slot" : ""}`}
        style={isAltarView ? positionStyle(coordinates[index]) : undefined}>
        <div className="tarot-card-presence" style={{ animationDelay: `${Math.min(index * 24, 160)}ms` }}>
          <ShadcnButton unstyled type="button"
            className={`tarot-card-body tarot-card-select ${reversed ? "is-reversed" : "is-upright"}`}
            aria-label={cardLabel} aria-current={selected || undefined} title={cardLabel}
            onClick={event => { setSelectedIdx(index); native.onOpenCardDetail?.(card, event.currentTarget); }}>
            <span className="card-illustration-box">
              {art && <img src={art} alt={label} className="card-artwork-img" loading="lazy" decoding="async" draggable={false}
                onError={event => {
                  const image = event.currentTarget;
                  image.hidden = true;
                  const glyph = image.nextElementSibling as HTMLElement | null;
                  if (glyph) glyph.hidden = false;
                }} />}
              <span className="card-glyph-large" hidden={Boolean(art)} aria-hidden="true">{card.symbol || "✦"}</span>
            </span>
            <span className="tarot-slot-copy">
              <span className="slot-position-title">{position}</span>
              <span className="tarot-face-caption">
                <strong className="card-name-cn">{label}</strong>
                <span className={`tarot-face-orientation ${crossed ? "cross" : reversed ? "rev" : "up"}`}>
                  {dense ? orientation[0] : orientation}
                </span>
              </span>
            </span>
          </ShadcnButton>
        </div>
      </div>;
    };

    const layoutControl = canChooseGeometry && <RadioGroup<"altar" | "grid"> liquidTabs
      className="tarot-stage-view-toggle" aria-label="牌阵布局" value={isAltarView ? "altar" : "grid"} onValueChange={setLayoutMode}>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
        value="altar" className="tarot-view-mode-btn" aria-label="几何阵形" title="几何阵形">
        阵形
      </RadioGroupItem>
      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
        value="grid" className="tarot-view-mode-btn" aria-label="平铺矩阵" title="平铺矩阵">
        平铺
      </RadioGroupItem>
    </RadioGroup>;

    return <main className={`tarot-cards-stage tarot-fitted-stage${native.busy ? " is-calculating" : ""}`}
      aria-label="牌阵视窗" aria-busy={native.busy} data-small={draws.length > 1 && draws.length <= 3 || undefined}>
      <TarotStageHeader title={spreadDef?.label || native.spreadId}
        detail={<>
          <span title={deck.title}>{draws.length || spreadDef?.count || 0} 张牌</span>
          {significator && <span role="region" aria-label="指示牌">指示牌<b>{displayNameCn(significator, deck) || nativeCardName(significator)}</b></span>}
          {native.showingPrevious && <span>显示上次牌阵</span>}
          {!isAltarView && fixedCenterNode}
        </>}
        action={<div className="tarot-stage-actions">{layoutControl}
          {zoomEnabled && <ShadcnButton type="button" variant="ghost" size="icon-sm" onClick={toggleZoom}
            aria-label={zoomed ? "恢复牌阵全览" : "放大牌阵"}
            title={zoomed ? "恢复牌阵全览" : "放大牌阵（也可滚轮缩放）"}>
            {zoomed ? <MaximizeIcon aria-hidden="true" /> : <ZoomInIcon aria-hidden="true" />}
          </ShadcnButton>}
          {native.drawControl}
        </div>} />
      <div className="tarot-stage-canvas-scroller tarot-fit-canvas" ref={viewportRef}
        role="region" aria-label={isAltarView ? "几何阵形" : "牌阵画布"}
        aria-description={zoomEnabled ? "滚轮或加减键缩放。放大后可拖动，也可用方向键平移。按 0 恢复全览。" : undefined}
        tabIndex={zoomEnabled ? 0 : undefined} {...viewportEvents}>
        {!draws.length ? <p className="tarot-native-empty" role="status">{native.reading?.firstReversal?.error ||
          (native.busy ? "正在计算牌阵…" : "请选择牌阵后抽牌。")}</p>
          : <div ref={contentRef} style={boardStyle} data-dense={dense || undefined}
            data-orbit={(isAltarView && native.spreadId === "year_wheel13") || undefined}
            className={matrixDef ? "tarot-matrix-grid horosa-tarot-matrix" :
              `tarot-native-card-row ${isAltarView ? "is-altar-canvas" : "is-adaptive-flow"}${fixedCenter ? " has-fixed-center" : ""}`}>
            {matrixDef ? <>
              {Boolean(matrixDef.colLabels?.length) && <>
                <div className="tarot-matrix-corner" />
                {matrixDef.colLabels?.map((label, index) => <div key={index} className="tarot-matrix-col-label">{label}</div>)}
              </>}
              {matrixDef.rowLabels.map((label, row) => <React.Fragment key={row}>
                <div className="tarot-matrix-row-label">{label}</div>
                {Array.from({ length: matrixDef.cols }, (_, col) => {
                  const index = spreadDef.positions.findIndex(position => position.row === row && position.col === col);
                  const draw = draws[index];
                  return <div key={col} className={`tarot-matrix-cell${draw ? " has-card" : ""}`}>
                    {draw ? renderCard(draw, index) : <span className="tarot-matrix-empty" aria-hidden="true">·</span>}
                  </div>;
                })}
              </React.Fragment>)}
            </> : <>{isAltarView && fixedCenterNode}{draws.map(renderCard)}</>}
          </div>}
      </div>
    </main>;
  }

  // Fallback non-native branch (preserves backward compatibility)
  const countTierFallback =
    spread.length === 1
      ? "hero"
      : spread.length <= 3
      ? "large"
      : spread.length <= 6
      ? "medium"
      : "compact";

  return (
    <main className="tarot-cards-stage" aria-label="牌阵视窗">
      <div className="tarot-stage-header-strip">
        <div className="tarot-stage-title-wrap">
          <span className="tarot-stage-deck-badge">✦ {school.toUpperCase()}</span>
          <span className="tarot-stage-spread-title">塔罗牌阵视窗</span>
          {spread.length > 0 && (
            <span className="tarot-stage-count-pill">{spread.length} 张牌</span>
          )}
        </div>
      </div>

      <div className="tarot-stage-canvas-scroller">
        <div className={`cards-spread-row tarot-tier-${countTierFallback} is-adaptive-flow`}>
          {spread.map((item, idx) => {
            const isSelected = selectedIdx === idx;
            const schoolVar = getCardSchoolVariant(item.card, school);
            const kws = item.isReversed
              ? item.card.reversedKeywords
              : item.card.uprightKeywords;
            return (
              <div
                key={`spread-card-${idx}`}
                className={`tarot-card-slot ${isSelected ? "is-selected" : ""}`}
              >
                <div
                  className="tarot-card-presence"
                  style={{ animationDelay: `${Math.min(idx * 40, 500)}ms` }}
                >
                  <div className="slot-position-title">{item.positionLabel}</div>

                  <div
                    className={`tarot-card-body ${
                      item.isReversed ? "is-reversed" : "is-upright"
                    }`}
                  >
                    <ShadcnButton unstyled type="button" className="tarot-card-select" style={CARD_ACTION_STYLE}
                      aria-label={`查看${item.positionLabel}牌位：${schoolVar.nameZh}（${item.isReversed ? "逆位" : "正位"}）`}
                      onClick={() => setSelectedIdx(idx)} />
                    <div className="card-top-row">
                      <span className="card-roman-num">{schoolVar.numeral}</span>
                      <ShadcnButton unstyled
                        type="button"
                        className={`card-orient-badge ${item.isReversed ? "rev" : "up"}`}
                        style={{ position: "relative", zIndex: 2 }}
                        onClick={(event) => {
                          event.stopPropagation();
                          handleToggleCardOrientation(idx);
                        }}
                        title="点击翻转正逆位"
                        aria-label={`翻转${schoolVar.nameZh}正逆位，当前为${
                          item.isReversed ? "逆位" : "正位"
                        }`}
                      >
                        {item.isReversed ? "逆位" : "正位"}
                      </ShadcnButton>
                    </div>

                    <div className="card-illustration-box">
                      {cardStyle === "real" && getCardArtUrl(item.card, school) ? (
                        <img
                          src={getCardArtUrl(item.card, school)!}
                          alt={schoolVar.nameZh}
                          className="card-artwork-img"
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                            const fallback = event.currentTarget.parentElement?.querySelector(
                              ".card-glyph-large"
                            ) as HTMLElement;
                            if (fallback) fallback.style.display = "block";
                          }}
                        />
                      ) : null}
                      <span
                        className="card-glyph-large"
                        style={{
                          display:
                            cardStyle === "real" && getCardArtUrl(item.card, school)
                              ? "none"
                              : "block",
                        }}
                      >
                        {item.card.symbol}
                      </span>
                      <div className="card-glow-halo" />
                    </div>

                    <div className="card-names-block">
                      <strong className="card-name-cn">{schoolVar.nameZh}</strong>
                      <span className="card-name-en">{schoolVar.nameEn}</span>
                      <span
                        className={`orient-indicator ${item.isReversed ? "rev" : "up"}`}
                      >
                        {item.isReversed ? "逆位" : "正位"}
                      </span>
                    </div>

                    <div className="card-keywords-summary">
                      {kws.slice(0, 3).join("、")}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="tarot-footer-citation">
        牌库完备收录全量 78 张牌（22 大阿卡纳 + 56 小阿卡纳：权杖、圣杯、宝剑、星币/圆盘）· 流派支持 RWS / 马赛 / 透特
      </div>
    </main>
  );
}
