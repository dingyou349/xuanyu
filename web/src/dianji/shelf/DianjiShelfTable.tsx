import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Table } from "../../components/ui/table";
import { rareSafeText } from "../../platform/rareChars";
import { bookCharText } from "../dianjiText";
import type { DianjiBookSummary, DianjiShelfSort, DianjiShelfSortDir } from "../dianjiTypes";
import {
  COMPLETENESS_ICON,
  completenessTone,
  coverTitle,
  dynastyShort,
  hiddenTableCols,
  splitTitleHit,
  type CompletenessIconKind,
  type ShelfTableTightness,
} from "./shelfModel";

const SHELF_TIGHT_W = 760;
const SHELF_TIGHTER_W = 540;

const COMP_SVG: Record<CompletenessIconKind, React.ReactNode> = {
  tick: <path d="M3.5 8.5l3 3 6-7" />,
  half: (
    <>
      <circle cx="8" cy="8" r="5.3" />
      <path d="M8 2.7a5.3 5.3 0 0 1 0 10.6z" fill="currentColor" stroke="none" />
    </>
  ),
  frag: <path d="M3 5h10M3 8h5.5M3 11h8" />,
  scan: (
    <>
      <path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" />
      <circle cx="8" cy="8" r="1.6" />
    </>
  ),
  stack: (
    <>
      <rect x="2.8" y="5.2" width="8" height="8" rx="1" />
      <path d="M5.6 2.8h7.6v7.6" />
    </>
  ),
};

export function CompShapeIcon({ kind, size = 13 }: { kind: CompletenessIconKind; size?: number }) {
  return (
    <svg
      className={`xy-dj-comp-ic is-${kind}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {COMP_SVG[kind]}
    </svg>
  );
}

/** Completeness badge combining geometric shape + semantic tone so it never relies on color alone. */
export function CompBadge({
  book,
  alwaysChip = false,
}: {
  book: Pick<DianjiBookSummary, "completeness" | "completenessLabel">;
  alwaysChip?: boolean;
}) {
  const tone = completenessTone(book.completeness);
  const iconKind: CompletenessIconKind = COMPLETENESS_ICON[book.completeness || ""] || "stack";
  const label = book.completenessLabel || "";
  if (!label) return null;
  if (tone === "good" && !alwaysChip) {
    return (
      <span className="xy-dj-comp-plain">
        <CompShapeIcon kind={iconKind} size={13} />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className={`xy-dj-comp-chip is-${tone}`}>
      <CompShapeIcon kind={iconKind} size={13} />
      <span>{label}</span>
    </span>
  );
}

/** Surrogate-pair-safe query highlight renderer for book titles and author names. */
export function TitleHitText({ text, query }: { text: string; query: string }) {
  const safe = rareSafeText(text);
  if (!query.trim()) return <>{safe}</>;
  const chunks = splitTitleHit(safe, query);
  return (
    <>
      {chunks.map((c, idx) =>
        c.hit ? (
          <mark key={idx} className="xy-dianji-mark">
            {c.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{c.text}</React.Fragment>
        ),
      )}
    </>
  );
}

/** Four-hole traditional thread-bound book spine edge ornament. */
export function ThreadBoundEdge() {
  return (
    <span className="xy-dj-cover-binding" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export interface DianjiShelfGroup {
  name: string;
  books: DianjiBookSummary[];
}

export interface DianjiShelfTableProps {
  books: DianjiBookSummary[];
  groups: DianjiShelfGroup[];
  grouped: boolean;
  sortKey: DianjiShelfSort;
  sortDir: DianjiShelfSortDir;
  query: string;
  displayText?: (s: string) => string;
  onSort: (key: DianjiShelfSort) => void;
  onOpenBook: (bookId: string, chapter?: number) => void;
  onOpenDetail: (book: DianjiBookSummary) => void;
}

const TABLE_COLS: ReadonlyArray<{ key: DianjiShelfSort; label: string; cls: string; numeric?: boolean }> = [
  { key: "title", label: "书名", cls: "is-c-title" },
  { key: "author", label: "作者 · 朝代", cls: "is-c-author" },
  { key: "cat", label: "门类", cls: "is-c-cat" },
  { key: "comp", label: "完整度", cls: "is-c-comp" },
  { key: "chars", label: "字数", cls: "is-c-chars is-num", numeric: true },
  { key: "vol", label: "卷数", cls: "is-c-vol is-num", numeric: true },
];

const identityText = (s: string) => s;

export function DianjiShelfTable({
  books,
  groups,
  grouped,
  sortKey,
  sortDir,
  query,
  displayText = identityText,
  onSort,
  onOpenBook,
  onOpenDetail,
}: DianjiShelfTableProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [wrapW, setWrapW] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect?.width ?? 0;
      if (cw > 0) setWrapW(Math.round(cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tight: ShelfTableTightness =
    wrapW > 0 && wrapW < SHELF_TIGHTER_W ? "tighter" : wrapW > 0 && wrapW < SHELF_TIGHT_W ? "tight" : "";
  const hidden = hiddenTableCols(tight, sortKey);
  const visibleCols = TABLE_COLS.filter((c) => !hidden.includes(c.key));
  const show = (k: DianjiShelfSort) => !hidden.includes(k);

  const sections: DianjiShelfGroup[] = grouped ? groups : [{ name: "", books }];

  return (
    <Table
      density="compact"
      fitToPane
      containerProps={{ className: "xy-dianji-table-wrap xy-dj-table-wrap", ref: wrapRef, "data-testid": "dianji-shelf-table" } as React.ComponentProps<"div">}
      className={`xy-dianji-table xy-dj-table${tight ? ` is-${tight}` : ""}`}
    >
        <thead>
          <tr>
            {visibleCols.map((col) => {
              const active = sortKey === col.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  className={`${col.cls}${active ? " is-sorted" : ""}`}
                  aria-sort={active ? (sortDir === "desc" ? "descending" : "ascending") : "none"}
                >
                  <button
                    type="button"
                    className="xy-dj-sort-btn"
                    onClick={() => onSort(col.key)}
                    title={
                      active
                        ? `按${col.label}${sortDir === "desc" ? "倒序" : "顺序"}排着；再点一下换方向`
                        : `按${col.label}排序`
                    }
                  >
                    <span>{col.label}</span>
                    {active ? (
                      sortDir === "desc" ? (
                        <ArrowDown className="size-3 shrink-0" />
                      ) : (
                        <ArrowUp className="size-3 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="size-3 shrink-0 opacity-50" />
                    )}
                  </button>
                </th>
              );
            })}
            <th scope="col" className="is-c-act">
              操作
            </th>
          </tr>
        </thead>
        {sections.map((grp) => (
          <tbody key={grp.name || "all"}>
            {grouped && grp.name && (
              <tr className="xy-dj-table-group">
                <th colSpan={visibleCols.length + 1} scope="rowgroup">
                  <span>{grp.name}</span>
                  <i>{grp.books.length} 种</i>
                </th>
              </tr>
            )}
            {grp.books.map((book, idx) => {
              const displayTitle = displayText(book.title);
              const parts = coverTitle(displayTitle);
              const dn = displayText(dynastyShort(book.dynasty));
              const displayAuthor = book.author ? displayText(book.author) : "";
              return (
                <tr
                  key={book.id}
                  data-book={book.id}
                  className={idx % 2 === 1 ? "is-zebra" : undefined}
                  onClick={() => onOpenBook(book.id, 0)}
                >
                  <td className="xy-dj-table-title-cell xuanyu-script-keep">
                    <button
                      type="button"
                      className="xy-dj-table-title-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBook(book.id, 0);
                      }}
                    >
                      <span className="xy-dj-table-t">
                        <TitleHitText text={parts.main} query={query} />
                      </span>
                      {parts.note && <small className="xy-dj-table-note">{rareSafeText(parts.note)}</small>}
                    </button>
                  </td>
                  <td className="is-c-author xuanyu-script-keep">
                    <span>
                      {displayAuthor ? <TitleHitText text={displayAuthor} query={query} /> : "佚名"}
                    </span>
                    {dn && <span className="xy-dj-table-dy"> · {dn}</span>}
                  </td>
                  {show("cat") && <td className="is-c-cat">{book.category}</td>}
                  {show("comp") && (
                    <td className="is-c-comp">
                      <CompBadge book={book} />
                    </td>
                  )}
                  {show("chars") && (
                    <td className="is-c-chars is-num xy-telemetry-num">{bookCharText(book)}</td>
                  )}
                  {show("vol") && (
                    <td className="is-c-vol is-num xy-telemetry-num">
                      {book.chapterCount} {book.layout === "scan" ? "册" : "卷"}
                    </td>
                  )}
                  <td className="is-c-act">
                    <button
                      type="button"
                      className="xy-dianji-book-detail-btn"
                      aria-label={`查看《${displayTitle}》详情`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDetail(book);
                      }}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
    </Table>
  );
}
