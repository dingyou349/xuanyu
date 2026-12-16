import React from "react";
import { baseFigBlock, pageIdOf, pageLabel } from "../dianjiBlocks";
import { DianjiFigure } from "../DianjiFigures";
import type { DianjiBasePage, DianjiChapterResponse } from "../dianjiTypes";
import {
  goldPages,
  goldRangesOn,
  splitGold,
  type FolioGoldMatch,
  type LineRangeMap,
  type ParaGoldMatch,
} from "./folioMark";

export const BASE_HEAD_RE = /^(#{1,6})[ \t\u3000]+(\S.*)$/;

export type FolioRun =
  | { text: string; at: number }
  | { note: [string, string]; at: [number, number] };

/**
 * Splits a vertical transcription line into plain runs and double-line interlinear notes `(右/左)`,
 * tracking UTF-16 start indices so gold-line collation highlights align accurately.
 */
export function folioRuns(line: string | null | undefined): FolioRun[] {
  const s = `${line || ""}`;
  const out: FolioRun[] = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === "(") {
      const j = s.indexOf(")", i);
      const inner = j < 0 ? s.slice(i + 1) : s.slice(i + 1, j);
      const k = inner.indexOf("/");
      out.push({
        note: k < 0 ? [inner, ""] : [inner.slice(0, k), inner.slice(k + 1)],
        at: [i + 1, k < 0 ? i + 1 + inner.length : i + 2 + k],
      });
      i = j < 0 ? s.length : j + 1;
    } else {
      const j = s.indexOf("(", i);
      const end = j < 0 ? s.length : j;
      out.push({ text: s.slice(i, end), at: i });
      i = end;
    }
  }
  return out;
}

/** Longest column cell count in a folio page (sizes the vertical grid uniformly). */
export function folioCells(lines: readonly string[] | null | undefined): number {
  let max = 0;
  for (const ln of lines || []) {
    const n = folioRuns(ln).reduce(
      (acc, r) => acc + ("text" in r ? r.text.length : Math.max(r.note[0].length, r.note[1].length)),
      0,
    );
    if (n > max) max = n;
  }
  return max;
}

function goldNodes(
  text: string,
  gold: ReadonlyArray<[number, number]> | undefined,
  at: number,
  key: string,
): React.ReactNode {
  if (!gold || !gold.length) return text;
  return splitGold(text, gold, at).map((part, idx) =>
    part.gold ? (
      <span key={`${key}g${idx}`} className="xy-dj-folio-mark">
        {part.text}
      </span>
    ) : (
      <React.Fragment key={`${key}t${idx}`}>{part.text}</React.Fragment>
    ),
  );
}

export interface FolioProps {
  page: DianjiBasePage;
  chapterTitle?: string;
  active?: boolean;
  refCb?: (el: HTMLElement | null) => void;
  mark?: LineRangeMap | null;
}

export function Folio({ page, chapterTitle = "", active = false, refCb, mark }: FolioProps) {
  const lines = (page.lines || []).filter((ln) => !ln.startsWith("* "));
  const label = pageLabel(page.id);
  const cells = Math.max(10, folioCells(lines));

  return (
    <figure
      className={`xy-dj-folio${active ? " is-active" : ""}`}
      data-page={page.id}
      data-testid={`dianji-folio-${page.id}`}
      ref={refCb}
    >
      <figcaption className="xy-dj-folio-cap">
        <strong>{label.long}</strong>
        <span>
          {chapterTitle ? `${chapterTitle} · ` : ""}
          {pageIdOf(page.id)}
        </span>
      </figcaption>
      <div
        className="xy-dj-folio-body xuanyu-script-keep"
        style={{ "--xy-dj-cells": String(cells) } as React.CSSProperties}
        role="group"
        aria-label={`底本${label.long}，原书行款竖排`}
      >
        {lines.length > 0 ? (
          lines.map((ln, li) => (
            <span key={li} className="xy-dj-folio-col">
              {folioRuns(ln).map((run, ri) =>
                "text" in run ? (
                  <React.Fragment key={ri}>
                    {goldNodes(run.text, mark?.[li], run.at, `${li}-${ri}`)}
                  </React.Fragment>
                ) : (
                  <span key={ri} className="xy-dj-wari">
                    <span>{goldNodes(run.note[0], mark?.[li], run.at[0], `${li}-${ri}r`)}</span>
                    <span>{goldNodes(run.note[1], mark?.[li], run.at[1], `${li}-${ri}l`)}</span>
                  </span>
                ),
              )}
            </span>
          ))
        ) : (
          <span className="xy-dj-folio-col is-empty">（来源此页无文字）</span>
        )}
      </div>
    </figure>
  );
}

export function GoldNote({
  gold,
  viewId,
  onBack,
}: {
  gold: FolioGoldMatch | null;
  viewId: string;
  onBack: (pageId: string) => void;
}) {
  if (!gold) {
    return (
      <p className="xy-dj-compare-note" role="status">
        底本这几页里未对上这一句（用字或分页与阅读层不同），未描金线。
      </p>
    );
  }
  const seq = goldPages(gold);
  const pos = seq.findIndex((x) => x.page === viewId);
  if (pos >= 0) {
    const tail =
      seq.length > 1
        ? `（此句跨页，${pos > 0 ? `起头在${pageLabel(seq[0].page).long}` : `接着在${pageLabel(seq[1].page).long}`}，本页仅描此截）`
        : gold.partial
          ? "（此句跨页，本页描至页边）"
          : "";
    return (
      <p className="xy-dj-compare-note" role="status">
        金线标出阅读层选中句子在底本中的对应位置{tail}
      </p>
    );
  }
  return (
    <p className="xy-dj-compare-note is-away" role="status">
      <span>选中句子在底本{pageLabel(gold.page).long}，不在当前页</span>
      <button type="button" className="xy-dj-link-btn ml-2" onClick={() => onBack(gold.page)}>
        回到那一页
      </button>
    </p>
  );
}

export interface DianjiFoliosProps {
  data: Pick<DianjiChapterResponse, "title" | "base" | "basePages"> | null | undefined;
  activePage?: string;
  onRef?: (pageId: string, el: HTMLElement | null) => void;
  folioGold?: FolioGoldMatch | null;
  paraGold?: ParaGoldMatch | null;
  figureBook?: string;
}

export function DianjiFolios({
  data,
  activePage = "",
  onRef,
  folioGold = null,
  paraGold = null,
  figureBook,
}: DianjiFoliosProps) {
  if (data && Array.isArray(data.basePages) && data.basePages.length > 0) {
    return (
      <div className="xy-dj-folios" data-testid="dianji-folios">
        {data.basePages.map((page) => (
          <Folio
            key={page.id}
            page={page}
            chapterTitle={data.title}
            active={page.id === activePage}
            refCb={onRef ? (el) => onRef(page.id, el) : undefined}
            mark={goldRangesOn(folioGold, page.id)}
          />
        ))}
      </div>
    );
  }

  const paras = data?.base || [];
  return (
    <div className="xy-dj-baseflow xuanyu-script-keep" data-testid="dianji-baseflow">
      {paras.map((p, i) => {
        const blk = baseFigBlock(p);
        if (blk) {
          return figureBook ? (
            <div key={i} className="xy-dj-baseflow-fig">
              <DianjiFigure book={figureBook} img={blk.img} caption={blk.t ?? ""} />
            </div>
          ) : (
            <p key={i} className="xy-dianji-fig-block" role="note">
              原书此处有图：{blk.t}
            </p>
          );
        }
        const part = !paraGold
          ? null
          : paraGold.para === i
            ? paraGold
            : (paraGold.parts || []).find((x) => x.para === i) || null;
        const ranges = part?.ranges;
        const h = BASE_HEAD_RE.exec(p);
        if (h) {
          const lv = Math.min(Math.max(h[1].length - 2, 1), 3);
          return (
            <p key={i} className={`xy-dj-baseflow-h is-lv${lv}`}>
              {ranges ? goldNodes(h[2], ranges, p.length - h[2].length, `bh-${i}`) : h[2]}
            </p>
          );
        }
        return (
          <p key={i} className="xy-dj-baseflow-p">
            {ranges ? goldNodes(p, ranges, 0, `bp-${i}`) : p}
          </p>
        );
      })}
    </div>
  );
}
