import React from "react";
import { canRenderRareChar, RARE_CHARS, rareCharFallback } from "../../platform/rareChars";
import { DIANJI_ENTITY_KIND_LABELS, type DianjiEntityHit } from "../dianjiEntities";
import type { DianjiNoteColor, DianjiNoteEntry, ResolvedAnchor } from "../dianjiState";
import { NOTE_CLOSE, NOTE_OPEN, parseInterlinearNotes, splitByQueries } from "../dianjiText";

const RARE_SPLIT = /([\u{20000}-\u{3FFFF}])/u;
const GAIJI_OR_LACUNA_RE = /&KR(\d+);|\?/g;

export interface ParaNoteSpanItem {
  note: DianjiNoteEntry;
  resolved: ResolvedAnchor;
  convertedExact: string;
}

/**
 * Renders Ext B+ CJK characters (`U+20000-U+3FFFF`) with a fallback overlay (`data-skip="1"`)
 * whenever the host cannot render the glyph, keeping the original astral character intact
 * for copy, selection, and search.
 */
export function rareNodes(
  text: string,
  keyBase: string,
  view?: (s: string) => string,
): React.ReactNode[] {
  if (!RARE_SPLIT.test(text)) return [text];
  return text
    .split(RARE_SPLIT)
    .filter((x) => x !== "")
    .map((x, i) => {
      if (!RARE_SPLIT.test(x) || canRenderRareChar(x)) return x;
      const cp = `U+${(x.codePointAt(0) ?? 0).toString(16).toUpperCase()}`;
      const entry = RARE_CHARS[x];
      if (!entry) {
        return (
          <span
            key={`${keyBase}r${i}`}
            className="xy-dj-rare is-missing"
            title={`本机字体缺这个字（${cp}）；复制、检索、导出仍保留原字`}
          >
            {x}
          </span>
        );
      }
      const fb = rareCharFallback(x);
      const sub = typeof view === "function" ? view(fb) || fb : fb;
      const one = Array.from(sub).length === 1;
      const gloss = one && entry.parts ? entry.parts : "";
      return (
        <span
          key={`${keyBase}r${i}`}
          className={`xy-dj-rare ${one ? "is-same" : "is-parts"}`}
          title={`原字「${x}」（${cp}）本机字体缺字，以「${sub}」代显${gloss ? `：${gloss}` : ""}；复制、检索、导出仍用原字`}
        >
          <span className="xy-dj-rare-sub" data-skip="1">
            {sub}
          </span>
          <span className="xy-dj-rare-orig" aria-hidden="true">
            {x}
          </span>
        </span>
      );
    });
}

export function plainNodes(
  text: string,
  keyBase: string,
  view?: (s: string) => string,
): React.ReactNode[] {
  const s = `${text || ""}`;
  const out: React.ReactNode[] = [];
  let last = 0;
  let k = 0;
  GAIJI_OR_LACUNA_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = GAIJI_OR_LACUNA_RE.exec(s)) !== null) {
    if (m.index > last) out.push(...rareNodes(s.slice(last, m.index), `${keyBase}a${k}`, view));
    if (m[0] === "?") {
      out.push(
        <span key={`${keyBase}l${k}`} className="xy-dj-lac" title="来源转录此处为「?」（缺字或存疑）">
          ?
        </span>,
      );
    } else {
      out.push(
        <span
          key={`${keyBase}g${k}`}
          className="xy-dj-gaiji"
          data-src-len={m[0].length}
          title={`罕用字（来源编号 KR${m[1]}）`}
        >
          〓
        </span>,
      );
    }
    k += 1;
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(...rareNodes(s.slice(last), `${keyBase}z`, view));
  return out;
}

function renderQuerySplits(
  textSlice: string,
  highlights: readonly string[],
  keyPrefix: string,
  view?: (s: string) => string,
): React.ReactNode {
  if (!highlights.length) return plainNodes(textSlice, keyPrefix, view);
  const chunks = splitByQueries(textSlice, [...highlights]);
  return chunks.map((c, ci) =>
    c.hit ? (
      <mark key={`${keyPrefix}-${ci}`} className="xy-dianji-mark">
        {plainNodes(c.text, `${keyPrefix}h${ci}`, view)}
      </mark>
    ) : (
      <React.Fragment key={`${keyPrefix}-${ci}`}>
        {plainNodes(c.text, `${keyPrefix}p${ci}`, view)}
      </React.Fragment>
    ),
  );
}

interface HighlightCell {
  noteId: string;
  color: DianjiNoteColor;
}

export interface RenderRichTextOptions {
  converted: string;
  paraIdx: number;
  paraNotes?: readonly ParaNoteSpanItem[];
  paraEntities?: readonly DianjiEntityHit[];
  combinedHighlights: readonly string[];
  foldNotes: boolean;
  openInlineNoteIndex: number | null;
  hotMeipiId?: string;
  activeEntityKey?: string;
  view?: (s: string) => string;
  onToggleInlineNote?: (paraIdx: number, segIdx: number | null) => void;
  onOpenNoteInRail?: (noteId?: string) => void;
  onOpenEntity?: (key: string) => void;
}

export function renderDianjiRichText({
  converted,
  paraIdx,
  paraNotes,
  paraEntities,
  combinedHighlights,
  foldNotes,
  openInlineNoteIndex,
  hotMeipiId = "",
  activeEntityKey = "",
  view,
  onToggleInlineNote,
  onOpenNoteInRail,
  onOpenEntity,
}: RenderRichTextOptions): React.ReactNode {
  const notes = paraNotes && paraNotes.length > 0 ? paraNotes : null;
  const entities = paraEntities && paraEntities.length > 0 ? paraEntities : null;

  let hlMap: Array<HighlightCell | null> | null = null;
  if (notes) {
    hlMap = new Array<HighlightCell | null>(converted.length).fill(null);
    for (const { note, resolved, convertedExact } of notes) {
      if (!note.color && !note.note.trim()) continue;
      const color: DianjiNoteColor = note.color || "yellow";
      let spanStart = -1;
      let spanEnd = -1;
      if (convertedExact) {
        const hint = Math.max(0, resolved.start - 6);
        const found = converted.indexOf(convertedExact, hint);
        const at = found >= 0 ? found : converted.indexOf(convertedExact);
        if (at >= 0) {
          spanStart = at;
          spanEnd = Math.min(converted.length, at + convertedExact.length);
        }
      }
      if (spanStart < 0 && resolved.end > resolved.start) {
        spanStart = Math.max(0, Math.min(converted.length, resolved.start));
        spanEnd = Math.max(spanStart, Math.min(converted.length, resolved.end));
      }
      if (spanStart < 0) {
        spanStart = 0;
        spanEnd = converted.length;
      }
      const cell: HighlightCell = { noteId: note.id, color };
      for (let i = spanStart; i < spanEnd; i += 1) hlMap[i] = cell;
    }
  }

  const segments = parseInterlinearNotes(converted);
  const plainLen = segments.reduce((sum, seg) => sum + seg.text.length, 0);

  let entMap: Array<{ key: string; hit: DianjiEntityHit } | null> | null = null;
  if (entities) {
    // Entity hits are matched on inlineSourceText (NOTE_OPEN/NOTE_CLOSE stripped),
    // so index entMap in plain-text coordinates to prevent 2*N drift after interlinear notes.
    entMap = new Array<{ key: string; hit: DianjiEntityHit } | null>(plainLen).fill(null);
    for (const hit of entities) {
      const a = Math.max(0, Math.min(plainLen, hit.start));
      const b = Math.max(a, Math.min(plainLen, hit.end));
      const entry = { key: `${paraIdx}:${hit.start}`, hit };
      for (let i = a; i < b; i += 1) entMap[i] = entry;
    }
  }

  let cursor = 0;
  let plainCursor = 0;

  return segments.map((seg, si) => {
    if (seg.isNote) {
      const openAt = converted.indexOf(NOTE_OPEN, cursor);
      if (openAt >= 0) cursor = openAt + NOTE_OPEN.length;
    }
    const segStart = cursor;
    const segPlainStart = plainCursor;
    cursor += seg.text.length;
    plainCursor += seg.text.length;
    if (seg.isNote && converted[cursor] === NOTE_CLOSE) cursor += NOTE_CLOSE.length;

    if (seg.isNote) {
      if (foldNotes && onToggleInlineNote) {
        const expanded = openInlineNoteIndex === si;
        return (
          <span key={si} className="xy-dianji-inline-note-folded">
            <button
              type="button"
              className={`xy-dianji-note-chip${expanded ? " is-open" : ""}`}
              aria-expanded={expanded}
              aria-label="查看夹注"
              title={expanded ? "收起夹注" : "点击查看夹注"}
              onClick={(e) => {
                e.stopPropagation();
                onToggleInlineNote(paraIdx, expanded ? null : si);
              }}
            >
              注
            </button>
            {expanded && (
              <span className="xy-dianji-note-inline-card" role="note">
                <span className="xy-dianji-note-inline-label">原书夹注</span>
                <span>{renderQuerySplits(seg.text, combinedHighlights, `n-${si}`, view)}</span>
              </span>
            )}
          </span>
        );
      }
      return (
        <span key={si} className="xy-dianji-inline-note">
          {renderQuerySplits(seg.text, combinedHighlights, `n-${si}`, view)}
        </span>
      );
    }

    if (!hlMap && !entMap) {
      return (
        <React.Fragment key={si}>
          {renderQuerySplits(seg.text, combinedHighlights, `t-${si}`, view)}
        </React.Fragment>
      );
    }

    const runs: Array<{
      text: string;
      hl: HighlightCell | null;
      ent: { key: string; hit: DianjiEntityHit } | null;
    }> = [];
    let runStart = 0;
    let curHl = hlMap?.[segStart] ?? null;
    let curEnt = entMap?.[segPlainStart] ?? null;
    for (let i = 1; i <= seg.text.length; i += 1) {
      const nextHl = i < seg.text.length ? (hlMap?.[segStart + i] ?? null) : undefined;
      const nextEnt = i < seg.text.length ? (entMap?.[segPlainStart + i] ?? null) : undefined;
      if (
        i === seg.text.length ||
        nextHl?.noteId !== curHl?.noteId ||
        nextEnt?.key !== curEnt?.key
      ) {
        runs.push({ text: seg.text.slice(runStart, i), hl: curHl, ent: curEnt });
        runStart = i;
        curHl = nextHl ?? null;
        curEnt = nextEnt ?? null;
      }
    }

    return (
      <React.Fragment key={si}>
        {runs.map((run, ri) => {
          let node: React.ReactNode = renderQuerySplits(
            run.text,
            combinedHighlights,
            `r-${si}-${ri}`,
            view,
          );
          if (run.ent) {
            const { key, hit } = run.ent;
            const ent = hit.ent;
            const kindLabel = DIANJI_ENTITY_KIND_LABELS[ent.kind] || "";
            const isActive = activeEntityKey === key;
            node = (
              <span
                key={`e-${ri}`}
                data-ent={key}
                role={!run.hl && onOpenEntity ? "button" : undefined}
                tabIndex={!run.hl && onOpenEntity ? -1 : undefined}
                className={`xy-dj-ent is-${ent.kind}${isActive ? " is-active" : ""}`}
                title={`${kindLabel}：${ent.label}`}
                aria-label={`${ent.label}（${kindLabel}，点开查看说明）`}
                onClick={
                  !run.hl && onOpenEntity
                    ? (e) => {
                        e.stopPropagation();
                        onOpenEntity(key);
                      }
                    : undefined
                }
              >
                {node}
              </span>
            );
          }
          if (run.hl) {
            const isHot = Boolean(hotMeipiId && hotMeipiId === run.hl.noteId);
            return (
              <mark
                key={`h-${ri}`}
                data-ann={run.hl.noteId}
                className={`xy-dj-hl-${run.hl.color} xy-dj-hl-mark${isHot ? " is-mei-hot" : ""}`}
                title="点击在右侧栏查看或编辑批注"
                onClick={() => onOpenNoteInRail?.(run.hl?.noteId)}
              >
                {node}
              </mark>
            );
          }
          return <React.Fragment key={`p-${ri}`}>{node}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
}
