import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { haptic } from "../../mobile/mobileHaptics";
import { rareSafeText } from "../../platform/rareChars";
import { resolveDianjiCategoryPlate, type DianjiPlateKey } from "../dianjiPlate";
import type { DianjiRecentEntry } from "../dianjiState";
import { bookSizeText, type pickCuratedClassics } from "../dianjiText";
import type { DianjiBookSummary } from "../dianjiTypes";
import { DianjiBookCoverEmblem, resolveBookBindingSpec, type CodexShade } from "./DianjiBookCoverEmblem";
import { coverTitle, dynastyShort } from "./shelfModel";
import plateStyles from "../dianji-curated-plate.module.css";

export { DianjiShelfSpineGrid } from "./DianjiShelfBookCard";

const identityText = (s: string) => s;

function MiniCodexVolume({
  plateKey,
  plateSrc,
  showPlate,
  shade,
  silkPos,
  title,
  sealText,
  compact = false,
  onPlateError,
}: {
  plateKey: DianjiPlateKey;
  plateSrc: string;
  showPlate: boolean;
  shade: CodexShade;
  silkPos: string;
  title: string;
  sealText?: string;
  compact?: boolean;
  onPlateError: () => void;
}) {
  const chars = Array.from(title.trim());
  const limit = compact ? 5 : 6;
  const slipText = chars.slice(0, limit).join("");
  const isDense = compact ? chars.length >= 5 : chars.length >= 5;
  return (
    <span
      className={`${plateStyles.miniVolume}${compact ? ` ${plateStyles.miniVolumeCompact}` : ""}`}
      data-plate={plateKey}
      data-shade={shade}
      data-dense={isDense ? "true" : undefined}
      aria-hidden="true"
    >
      <span className={plateStyles.miniFace}>
        {showPlate && (
          <img
            src={plateSrc}
            alt=""
            width={140}
            height={186}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={plateStyles.miniSilk}
            style={{ objectPosition: silkPos }}
            onError={onPlateError}
          />
        )}
        <span className={plateStyles.miniTint} />
        <span className={plateStyles.miniEdge} />
        {!compact && <DianjiBookCoverEmblem plate={plateKey} shade={shade} />}
        <span className={plateStyles.miniSlip}>
          <span className={`${plateStyles.miniSlipText} xuanyu-script-keep`}>
            {rareSafeText(slipText)}
          </span>
        </span>
        {sealText && !compact && (
          <span className={`${plateStyles.miniSeal} xuanyu-script-keep`}>{sealText}</span>
        )}
      </span>
      <span className={plateStyles.miniBind}>
        <i />
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}

export interface DianjiShelfShowcaseProps {
  recent: DianjiRecentEntry[];
  curated: ReturnType<typeof pickCuratedClassics>;
  bookMap: Map<string, DianjiBookSummary>;
  favoriteSet?: ReadonlySet<string>;
  displayText?: (s: string) => string;
  onToggleFavorite?: (bookId: string) => void;
  onOpenBook: (bookId: string, chapter?: number, paragraph?: number) => void;
}

export function DianjiShelfShowcase({
  recent,
  curated,
  bookMap,
  favoriteSet,
  displayText = identityText,
  onToggleFavorite,
  onOpenBook,
}: DianjiShelfShowcaseProps) {
  const [failedPlates, setFailedPlates] = useState<Partial<Record<DianjiPlateKey, boolean>>>({});
  const trackRef = useRef<HTMLDivElement | null>(null);
  const prevBtnRef = useRef<HTMLButtonElement | null>(null);
  const nextBtnRef = useRef<HTMLButtonElement | null>(null);
  const [scrollEdges, setScrollEdges] = useState({ canPrev: false, canNext: false });

  const syncCarouselEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const nextCanPrev = el.scrollLeft > 8;
    const nextCanNext = maxScroll - el.scrollLeft > 8;
    setScrollEdges((prev) =>
      prev.canPrev === nextCanPrev && prev.canNext === nextCanNext
        ? prev
        : { canPrev: nextCanPrev, canNext: nextCanNext },
    );
  }, []);

  useEffect(() => {
    syncCarouselEdges();
    const el = trackRef.current;
    if (!el) return undefined;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncCarouselEdges();
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncCarouselEdges) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      ro?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [curated.length, syncCarouselEdges]);

  const scrollCurated = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * step, behavior: reduce ? "auto" : "smooth" });
    window.setTimeout(() => {
      syncCarouselEdges();
      if (dir === -1 && el.scrollLeft <= 8 && document.activeElement === prevBtnRef.current) {
        nextBtnRef.current?.focus();
      } else if (
        dir === 1 &&
        el.scrollWidth - el.clientWidth - el.scrollLeft <= 8 &&
        document.activeElement === nextBtnRef.current
      ) {
        prevBtnRef.current?.focus();
      }
    }, 340);
  };

  return (
    <div className="xy-dianji-showcase">
      {recent.length > 0 && (
        <section className="xy-dianji-continue-section" aria-label="案头续读">
          <div className="xy-dianji-section-head">
            <div className="xy-dianji-section-title-row">
              <h2 className="xy-dianji-section-title">案头续读</h2>
              <span className="xy-dianji-section-sub">接着上次的卷目与段落继续研读</span>
            </div>
            <span className="xy-telemetry-num text-xs text-xy-text-muted">最近 {recent.length} 部</span>
          </div>

          <div className="xy-dianji-continue-grid">
            {recent.slice(0, 4).map((r) => {
              const summary = bookMap.get(r.book);
              const totalChapters = Math.max(1, r.totalChapters || summary?.chapterCount || 1);
              const currentChapter = Math.min(totalChapters, Math.max(1, (r.chapter || 0) + 1));
              const pct = Math.min(100, Math.max(1, Math.round((currentChapter / totalChapters) * 100)));
              const category = r.category || summary?.category || "";
              const plate = resolveDianjiCategoryPlate(category);
              const cleanTitle = displayText(r.title);
              const mainTitle = coverTitle(cleanTitle).main;
              const binding = resolveBookBindingSpec(
                summary ?? {
                  id: r.book,
                  dynasty: "",
                  era: "",
                  chapterCount: totalChapters,
                  charCount: 0,
                  completeness: "complete",
                  completenessLabel: "",
                  layout: "reflow",
                },
                mainTitle,
              );
              const fallbackSub = summary
                ? [dynastyShort(summary.dynasty) || summary.era, summary.author || "佚名"]
                    .filter(Boolean)
                    .join(" · ")
                : "";
              return (
                <button
                  key={r.book}
                  type="button"
                  data-slot="glass-card"
                  className="xy-ios-glass-card xy-dianji-continue-card xy-dj-continue-hero"
                  onClick={() => onOpenBook(r.book, r.chapter, r.paragraph)}
                >
                  <MiniCodexVolume
                    plateKey={plate.key}
                    plateSrc={plate.src}
                    showPlate={!failedPlates[plate.key]}
                    shade={binding.shade}
                    silkPos={binding.silkPos}
                    title={mainTitle}
                    compact
                    onPlateError={() =>
                      setFailedPlates((prev) => ({
                        ...prev,
                        [plate.key]: true,
                      }))
                    }
                  />

                  <div className="xy-dj-continue-content">
                    <div className="xy-dianji-continue-top">
                      <span className="xy-dianji-continue-book xuanyu-script-keep">
                        《{rareSafeText(cleanTitle)}》
                      </span>
                      {category && <span className="xy-dianji-continue-cat">{category}</span>}
                    </div>
                    <div className="xy-dianji-continue-chapter">
                      <BookOpen className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />
                      <span className="truncate xuanyu-script-keep">
                        {rareSafeText(displayText(r.chapterTitle || `第 ${currentChapter} 卷`))}
                      </span>
                    </div>
                    {(r.snippet || fallbackSub) && (
                      <p className="xy-dianji-continue-snippet xuanyu-script-keep">
                        {rareSafeText(displayText(r.snippet || fallbackSub))}
                      </p>
                    )}
                    <div className="xy-dianji-continue-foot">
                      <div className="xy-dianji-progress-bar" aria-hidden="true">
                        <div className="xy-dianji-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="xy-dianji-continue-meta">
                        <span className="xy-telemetry-num">
                          卷 {currentChapter}/{totalChapters} · {pct}%
                        </span>
                        <span className="xy-dianji-continue-cta">
                          续读 <ArrowRight className="size-3" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {curated.length > 0 && (
        <section
          className="xy-dianji-curated-section"
          role="region"
          aria-roledescription="carousel"
          aria-label="经典必读"
        >
          <div className="xy-dianji-section-head">
            <div className="xy-dianji-section-title-row">
              <h2 className="xy-dianji-section-title">经典必读</h2>
              <span className="xy-dianji-section-sub">各门术数入门与精研代表作</span>
            </div>
            <div className="xy-dj-curated-head-right">
              <span className="xy-telemetry-num text-xs text-xy-text-muted">精选 {curated.length} 部</span>
              {(scrollEdges.canPrev || scrollEdges.canNext) && (
                <div className="xy-dj-curated-arrows" role="group" aria-label="浏览经典必读">
                  <button
                    ref={prevBtnRef}
                    type="button"
                    className="xy-dj-curated-arrow-btn"
                    aria-label="向左浏览经典必读"
                    disabled={!scrollEdges.canPrev}
                    onClick={() => scrollCurated(-1)}
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    ref={nextBtnRef}
                    type="button"
                    className="xy-dj-curated-arrow-btn"
                    aria-label="向右浏览经典必读"
                    disabled={!scrollEdges.canNext}
                    onClick={() => scrollCurated(1)}
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div
            ref={trackRef}
            className="xy-dianji-curated-track xy-dj-curated-ribbon"
            data-fade-start={scrollEdges.canPrev ? "true" : "false"}
            data-fade-end={scrollEdges.canNext ? "true" : "false"}
            role="group"
            aria-label="精选经典书目"
          >
            {curated.map(({ book, seal, blurb }, idx) => {
              const plate = resolveDianjiCategoryPlate(book.category, seal);
              const isFav = Boolean(favoriteSet?.has(book.id));
              const displayTitle = displayText(book.title);
              const mainTitle = coverTitle(displayTitle).main;
              const binding = resolveBookBindingSpec(book, mainTitle);
              return (
                <article
                  key={book.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`第 ${idx + 1} 部，共 ${curated.length} 部：${displayTitle}`}
                  data-slot="glass-card"
                  className={`xy-ios-glass-card xy-dianji-curated-card xy-dj-curated-hardcover ${plateStyles.curatedShowcase}`}
                  data-plate={plate.key}
                  onClick={() => onOpenBook(book.id, 0)}
                >
                  <MiniCodexVolume
                    plateKey={plate.key}
                    plateSrc={plate.src}
                    showPlate={!failedPlates[plate.key]}
                    shade={binding.shade}
                    silkPos={binding.silkPos}
                    title={mainTitle}
                    sealText={displayText(binding.sealText)}
                    onPlateError={() =>
                      setFailedPlates((prev) => ({
                        ...prev,
                        [plate.key]: true,
                      }))
                    }
                  />

                  <div className={plateStyles.curatedCopy}>
                    <div className="xy-dianji-curated-head">
                      <span className="xy-dianji-seal-tag xuanyu-script-keep">{displayText(seal)}</span>
                      <div className="xy-dj-curated-head-meta">
                        <span className="xy-dianji-curated-cat">{book.category}</span>
                        {onToggleFavorite && (
                          <button
                            type="button"
                            className={`xy-dj-fav-btn xy-dj-fav-btn--sm${isFav ? " is-fav" : ""}`}
                            aria-pressed={isFav}
                            aria-label={isFav ? `取消收藏《${displayTitle}》` : `收藏《${displayTitle}》`}
                            onClick={(e) => {
                              e.stopPropagation();
                              haptic("selection");
                              onToggleFavorite(book.id);
                            }}
                          >
                            <Star className="size-3" fill={isFav ? "currentColor" : "none"} />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-slot="card-trigger"
                      className="xy-dianji-curated-title xy-dj-curated-trigger xuanyu-script-keep"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBook(book.id, 0);
                      }}
                    >
                      {rareSafeText(displayTitle)}
                    </button>

                    <p className="xy-dianji-curated-blurb xuanyu-script-keep">{displayText(blurb)}</p>

                    <div className="xy-dianji-curated-foot">
                      <span className="xy-telemetry-num">{bookSizeText(book)}</span>
                      <span className="xy-dianji-curated-open" aria-hidden="true">
                        开卷 <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
