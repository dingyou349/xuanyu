import React, { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { pageAtOffset } from "../dianjiBlocks";
import type { DianjiEntityHit } from "../dianjiEntities";
import type { ConvertedParaNoteItem } from "../DianjiParagraphRow";
import type { DianjiUiState } from "../dianjiState";
import { classifyParagraph } from "../dianjiText";
import type { DianjiBlock, DianjiChapterResponse } from "../dianjiTypes";
import { DianjiFigure } from "../DianjiFigures";
import { DianjiFolios, GoldNote } from "./DianjiFolio";
import { renderDianjiRichText } from "./dianjiInlineRender";
import {
  locateInFolios,
  locateInParagraphs,
  paraByRatio,
  unitsIntoPage,
  type FolioGoldMatch,
  type ParaGoldMatch,
} from "./folioMark";

export interface DianjiComparisonViewProps {
  bookId: string;
  chapterData: DianjiChapterResponse;
  bothGridRef: RefObject<HTMLDivElement | null>;
  state: DianjiUiState;
  paperStyle: React.CSSProperties;
  sourceTexts: readonly string[];
  convertedSourceTexts: readonly string[];
  blocks?: readonly DianjiBlock[];
  convertedBlocks?: readonly DianjiBlock[];
  paraPages: readonly string[];
  notesByPara: Map<number, ConvertedParaNoteItem[]>;
  entsByPara?: ReadonlyArray<readonly DianjiEntityHit[]>;
  combinedHighlights: string[];
  openInlineNoteKey: string | null;
  activePage?: string;
  activeEntityKey?: string;
  displayText?: (s: string) => string;
  onChangeOpenInlineNoteKey: (key: string | null) => void;
  onOpenNoteInRail: (noteId?: string) => void;
  onOpenEntity?: (key: string) => void;
  onSelectPage?: (pageId: string) => void;
}

/**
 * Side-by-side Reading Layer vs Base Layer collation view (`state.layer === "both"`),
 * featuring vertical `basePages` folio transcription and `folioMark` gold-line selection sync.
 */
export function DianjiComparisonView({
  bookId,
  chapterData,
  bothGridRef,
  state,
  paperStyle,
  sourceTexts,
  convertedSourceTexts,
  blocks,
  convertedBlocks,
  paraPages,
  notesByPara,
  entsByPara,
  combinedHighlights,
  openInlineNoteKey,
  activePage = "",
  activeEntityKey = "",
  displayText,
  onChangeOpenInlineNoteKey,
  onOpenNoteInRail,
  onOpenEntity,
  onSelectPage,
}: DianjiComparisonViewProps) {
  const readingColRef = useRef<HTMLElement | null>(null);
  const folioRefs = useRef<Record<string, HTMLElement | null>>({});
  const [hasSelection, setHasSelection] = useState(false);
  const [folioGold, setFolioGold] = useState<FolioGoldMatch | null>(null);
  const [paraGold, setParaGold] = useState<ParaGoldMatch | null>(null);
  const [viewPage, setViewPage] = useState(activePage || chapterData.basePages?.[0]?.id || "");

  const hasBasePages = Array.isArray(chapterData.basePages) && chapterData.basePages.length > 0;

  useEffect(() => {
    setHasSelection(false);
    setFolioGold(null);
    setParaGold(null);
    setViewPage(activePage || chapterData.basePages?.[0]?.id || "");
  }, [bookId, chapterData.idx, activePage, chapterData.basePages]);

  const jumpToFolio = useCallback(
    (pageId: string) => {
      setViewPage(pageId);
      onSelectPage?.(pageId);
      folioRefs.current[pageId]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
    [onSelectPage],
  );

  const syncGoldSelection = useCallback(() => {
    if (typeof window === "undefined" || !readingColRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setHasSelection(false);
      setFolioGold(null);
      setParaGold(null);
      return;
    }
    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (text.length < 2) {
      setHasSelection(false);
      setFolioGold(null);
      setParaGold(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const startEl =
      range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
    const paraEl = startEl?.closest<HTMLElement>("[data-dj-para]");
    if (!paraEl || !readingColRef.current.contains(paraEl)) return;
    const paraIdx = Number(paraEl.dataset.djPara);
    if (!Number.isInteger(paraIdx) || paraIdx < 0) return;

    const raw = sourceTexts[paraIdx] || "";
    const conv = convertedSourceTexts[paraIdx] || raw;
    let srcOff = raw.indexOf(text);
    if (srcOff < 0) {
      const convOff = conv.indexOf(text);
      srcOff = convOff >= 0 ? Math.min(convOff, Math.max(0, raw.length - 1)) : 0;
    }

    setHasSelection(true);
    if (hasBasePages && chapterData.basePages) {
      const startPage = blocks?.[paraIdx]
        ? pageAtOffset(blocks[paraIdx], paraPages[paraIdx] || "", srcOff)
        : paraPages[paraIdx] || chapterData.firstPage || "";
      const near = unitsIntoPage(blocks, paraIdx, srcOff);
      const hit = locateInFolios(chapterData.basePages, startPage, text, near);
      setFolioGold(hit);
      setParaGold(null);
      if (hit?.page) jumpToFolio(hit.page);
    } else {
      const baseParas = chapterData.base || [];
      const prefer = paraByRatio(sourceTexts, paraIdx, srcOff, baseParas);
      const before = raw.slice(Math.max(0, srcOff - 32), srcOff);
      const after = raw.slice(srcOff + text.length, srcOff + text.length + 32);
      const hit = locateInParagraphs(baseParas, prefer, text, srcOff, { before, after });
      setParaGold(hit);
      setFolioGold(null);
    }
  }, [blocks, chapterData.base, chapterData.basePages, chapterData.firstPage, convertedSourceTexts, hasBasePages, jumpToFolio, paraPages, sourceTexts]);

  const renderBlockBody = (idx: number, blk: DianjiBlock | undefined, fallbackText: string) => {
    const openSeg = openInlineNoteKey?.startsWith(`${idx}-`) ? Number(openInlineNoteKey.split("-")[1]) : null;
    const renderRich = (converted: string) =>
      renderDianjiRichText({
        converted,
        paraIdx: idx,
        paraNotes: notesByPara.get(idx),
        paraEntities: entsByPara?.[idx],
        combinedHighlights,
        foldNotes: state.foldNotes,
        openInlineNoteIndex: openSeg,
        activeEntityKey,
        view: displayText,
        onToggleInlineNote: (p, s) => onChangeOpenInlineNoteKey(s === null ? null : `${p}-${s}`),
        onOpenNoteInRail,
        onOpenEntity,
      });

    if (blk) {
      if (blk.k === "h") return <h3 className="xy-dianji-heading-block">{renderRich(blk.t || "")}</h3>;
      if (blk.k === "by") return <p className="xy-dianji-byline-block">{renderRich(blk.t || "")}</p>;
      if (blk.k === "n") return <div className="xy-dianji-note-block">{renderRich(blk.t || "")}</div>;
      if (blk.k === "v") return <div className="xy-dianji-verse-block">{renderRich((blk.lines || []).join("\n"))}</div>;
      if (blk.k === "fig" || blk.k === "f") {
        return <DianjiFigure key={blk.img || `cmp-f-${idx}`} book={bookId} img={blk.img} caption={blk.t ?? ""} />;
      }
      if (blk.k === "tbl") {
        return <pre className="xy-dianji-table-block">{(blk.rows || []).map((r) => `| ${r.join(" | ")} |`).join("\n")}</pre>;
      }
      return <p className="xy-dianji-prose-p">{renderRich(blk.t || "")}</p>;
    }
    const cls = classifyParagraph(fallbackText);
    if (cls.kind === "heading") return <h3 className="xy-dianji-heading-block">{renderRich(cls.text)}</h3>;
    if (cls.kind === "figure") return <div className="xy-dianji-fig-block">〔原书插图说明：{cls.text}〕</div>;
    if (cls.kind === "table") return <pre className="xy-dianji-table-block">{cls.text}</pre>;
    if (cls.kind === "verse") return <div className="xy-dianji-verse-block">{renderRich(cls.text)}</div>;
    return <p className="xy-dianji-prose-p">{renderRich(cls.text)}</p>;
  };

  return (
    <div
      ref={bothGridRef}
      className={`xy-dianji-both-grid${state.justify ? " is-justify" : ""}${state.firstLineIndent ? " is-indent" : ""}`}
      data-paper-tint={state.paperTint}
      style={paperStyle}
      data-testid="dianji-comparison-view"
    >
      <section
        ref={readingColRef}
        className="xy-dianji-both-col"
        onMouseUp={syncGoldSelection}
        onKeyUp={syncGoldSelection}
      >
        <div className="mb-3 flex items-center justify-between border-b border-xy-border pb-2 font-sans text-xs font-semibold text-xy-accent">
          <span>阅读层（选中文字可在右侧描金对校）</span>
          <span className="xy-telemetry-num">{sourceTexts.length} 段</span>
        </div>
        {convertedSourceTexts.map((txt, idx) => (
          <div key={idx} id={`xy-dj-p-${idx}`} data-dj-para={idx} className="xy-dianji-both-para xuanyu-script-classic">
            {renderBlockBody(idx, convertedBlocks?.[idx], txt)}
          </div>
        ))}
      </section>

      <section className="xy-dianji-both-col">
        <div className="mb-3 flex items-center justify-between border-b border-xy-border pb-2 font-sans text-xs font-semibold text-xy-text-muted">
          <span>{hasBasePages ? "底本层（原书行款竖排）" : "底本层（原始行款）"}</span>
          <span className="xy-telemetry-num">
            {hasBasePages ? `${chapterData.basePages!.length} 叶` : `${(chapterData.base || []).length} 段`}
          </span>
        </div>
        {hasSelection && hasBasePages && (
          <GoldNote gold={folioGold} viewId={viewPage} onBack={jumpToFolio} />
        )}
        <DianjiFolios
          data={chapterData}
          activePage={viewPage}
          folioGold={folioGold}
          paraGold={paraGold}
          figureBook={bookId}
          onRef={(pid, el) => {
            folioRefs.current[pid] = el;
          }}
        />
      </section>
    </div>
  );
}
