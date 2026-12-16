import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  laneOf,
  MEI_COLS_MAX,
  MEI_GAP,
  MEI_LANES,
  MEI_MIN_CHARS,
  MEI_TEXT_MIN,
  meiBandPx,
  meiDriftMax,
  meiFontPx,
  meiPerCol,
  meiText,
  meiTextRoom,
  packMeipi,
} from "../dianjiBlocks";

export {
  laneOf,
  MEI_COLS_MAX,
  MEI_GAP,
  MEI_LANES,
  MEI_MIN_CHARS,
  MEI_TEXT_MIN,
  meiBandPx,
  meiDriftMax,
  meiFontPx,
  meiPerCol,
  meiText,
  meiTextRoom,
  packMeipi,
};

const LANE_STEP = 3;
const LANE_PX = MEI_LANES * LANE_STEP;

export interface DianjiMeipiItem {
  id: string;
  note: string;
  text: string;
}

interface MeasuredMeipiInput {
  id: string;
  note: string;
  quote: string;
  x: number;
  gx: number;
  y: number;
  detour: { x: number; y: number } | null;
  t: string;
  t1: string;
  w: number;
  w1: number;
}

type PlacedMeipiEntry =
  | (MeasuredMeipiInput & {
      left: number;
      cx: number;
      narrow?: boolean;
      hidden?: boolean;
      more?: false;
      text: string;
      top: number;
      h: number;
      lane: number;
    })
  | {
      more: true;
      id: string;
      ids: string[];
      x: number;
      left: number;
      cx: number;
      w: number;
      hidden?: false;
      top: number;
      h: number;
      lane: number;
    };

function firstAnnById(box: HTMLElement): Map<string, HTMLElement> {
  const map = new Map<string, HTMLElement>();
  box.querySelectorAll<HTMLElement>("[data-ann]").forEach((el) => {
    const id = el.getAttribute("data-ann");
    if (id && !map.has(id)) map.set(id, el);
  });
  return map;
}

export interface DianjiMeipiProps {
  boxRef: React.RefObject<HTMLElement | null>;
  items: readonly DianjiMeipiItem[];
  fs: number;
  bandPx: number;
  onOpen: (noteId: string) => void;
  onHot?: (noteId: string) => void;
  relayout?: string | number;
}

/**
 * Vertical reading top-band crimson margin notes (`眉批`):
 * packs notes RTL above their annotated columns, degrades dense clusters to 1 column
 * and `还有 N 条` overflow badges, draws 3-lane stepped leaders dodging gutter labels,
 * and emits hover focus (`onHot`) for `is-mei-hot` highlight framing.
 */
export function DianjiMeipi({
  boxRef,
  items,
  fs,
  bandPx,
  onOpen,
  onHot,
  relayout,
}: DianjiMeipiProps) {
  const [placed, setPlaced] = useState<PlacedMeipiEntry[]>([]);
  const perCol = meiPerCol(fs, bandPx);

  const measure = useCallback(() => {
    const box = boxRef.current;
    if (!box || !items.length || perCol < MEI_MIN_CHARS) {
      setPlaced((prev) => (prev.length ? [] : prev));
      return;
    }
    const br = box.getBoundingClientRect();
    const sx = box.scrollLeft || 0;
    const sy = box.scrollTop || 0;
    const top = 6;
    const h = Math.max(24, bandPx - 12 - LANE_PX);
    const els = firstAnnById(box);
    const col = meiFontPx(fs) * 1.5;

    const raw: MeasuredMeipiInput[] = [];
    items.forEach((it, idx) => {
      const el = els.get(it.id);
      const rects = el && typeof el.getClientRects === "function" ? Array.from(el.getClientRects()) : [];
      const r = rects.find((x) => x.width || x.height) || null;
      let x: number;
      let gx: number;
      let y: number;
      let detour: { x: number; y: number } | null = null;

      if (r) {
        const lh =
          typeof window !== "undefined" && window.getComputedStyle
            ? parseFloat(window.getComputedStyle(el!).lineHeight)
            : NaN;
        const gap = lh > r.width ? (lh - r.width) / 2 : r.width * 0.2;
        gx = r.left - br.left + sx - Math.max(2, gap);
        y = r.top - br.top + sy;
        x = (r.left + r.right) / 2 - br.left + sx;

        const para = el?.closest("[data-dj-para]");
        if (para) {
          para.querySelectorAll<HTMLElement>(".xy-dianji-para-gutter span").forEach((lab) => {
            const g = lab.getBoundingClientRect();
            if (!g.width || !g.height) return;
            const gl = g.left - br.left + sx;
            const gr = g.right - br.left + sx;
            const gb = g.bottom - br.top + sy;
            if (gx < gl - 2 || gx > gr + 2 || gb > y) return;
            detour = {
              x: Math.min(detour ? detour.x : Infinity, gl - 3),
              y: Math.max(detour ? detour.y : -Infinity, gb + 1),
            };
          });
        }
      } else {
        // Fallback coordinates when layout engine (e.g. jsdom) has zero rects
        x = Math.max(40, (br.width || 640) - 48 - idx * (col * 2.2));
        gx = x - col * 0.5;
        y = bandPx + 18;
      }

      const full = meiText(it.note, perCol, MEI_COLS_MAX);
      const one = meiText(it.note, perCol, 1);
      raw.push({
        id: it.id,
        note: it.note,
        quote: it.text,
        x,
        gx,
        y,
        detour,
        t: full.text,
        t1: one.text,
        w: full.cols * col + 8,
        w1: col + 8,
      });
    });

    const packed = packMeipi(raw, MEI_GAP, meiDriftMax(fs), col + 8);
    const shown = packed.filter((p): p is Extract<typeof p, { more?: false }> => !p.more && !p.hidden);
    const lanes = laneOf(shown.map((p) => [p.cx, p.detour ? p.detour.x : p.gx]));

    const next: PlacedMeipiEntry[] = packed.map((p) => {
      if (p.more) {
        return { ...p, top, h, lane: 0 };
      }
      const laneIdx = p.hidden ? 0 : lanes[shown.indexOf(p)] || 0;
      return {
        ...p,
        text: p.narrow ? p.t1 : p.t,
        top,
        h,
        lane: laneIdx,
      };
    });
    setPlaced((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [boxRef, items, fs, bandPx, perCol]);

  useLayoutEffect(() => {
    measure();
  }, [measure, relayout]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    ro?.observe(box);
    let live = true;
    document.fonts?.ready?.then(() => {
      if (live) measure();
    });
    return () => {
      live = false;
      if (frame) window.cancelAnimationFrame(frame);
      ro?.disconnect();
    };
  }, [boxRef, measure]);

  const onHotRef = useRef(onHot);
  onHotRef.current = onHot;
  const hotRef = useRef("");
  const setHot = useCallback((id: string) => {
    hotRef.current = id;
    onHotRef.current?.(id);
  }, []);

  useEffect(() => () => onHotRef.current?.(""), []);

  useEffect(() => {
    if (hotRef.current && !placed.some((p) => !p.more && !p.hidden && p.id === hotRef.current)) {
      setHot("");
    }
  }, [placed, setHot]);

  if (!placed.length) return null;

  const fpx = meiFontPx(fs);
  const quoteOf: Record<string, string> = {};
  for (const p of placed) {
    if (!p.more) quoteOf[p.id] = p.quote;
  }

  return (
    <div
      className="xy-dj-meipi-layer"
      data-testid="dianji-meipi-layer"
      style={{ "--xy-dj-mei-fs": `${fpx}px` } as React.CSSProperties}
    >
      {placed
        .filter((p) => !p.hidden)
        .map((p) => {
          if (p.more) {
            return (
              <button
                key={p.id}
                type="button"
                className="xy-dj-mei is-more"
                tabIndex={-1}
                data-skip="1"
                aria-hidden="true"
                style={{ left: p.left, top: p.top, width: p.w, height: p.h }}
                title={`此处批注较密，还有 ${p.ids.length} 条未在天头展开：${p.ids.map((id) => `「${quoteOf[id] || ""}」`).join("")}`}
                onClick={() => onOpen(p.ids[0])}
              >
                {`还有 ${p.ids.length} 条`}
              </button>
            );
          }

          const bottom = p.top + p.h;
          const ly = bottom + 2 + p.lane * LANE_STEP;
          const d = p.detour;
          const down = d ? d.x : p.gx;

          return (
            <React.Fragment key={p.id}>
              <i
                className="xy-dj-mei-lead is-v"
                aria-hidden="true"
                style={{ left: p.cx, top: bottom, height: Math.max(0, ly - bottom) }}
              />
              <i
                className="xy-dj-mei-lead is-h"
                aria-hidden="true"
                style={{ left: Math.min(p.cx, down), top: ly, width: Math.abs(p.cx - down) }}
              />
              {d ? (
                <>
                  <i
                    className="xy-dj-mei-lead is-v"
                    aria-hidden="true"
                    style={{ left: d.x, top: ly, height: Math.max(0, d.y - ly) }}
                  />
                  <i
                    className="xy-dj-mei-lead is-h"
                    aria-hidden="true"
                    style={{ left: Math.min(d.x, p.gx), top: d.y, width: Math.abs(p.gx - d.x) }}
                  />
                  <i
                    className="xy-dj-mei-lead is-v"
                    aria-hidden="true"
                    style={{ left: p.gx, top: d.y, height: Math.max(0, p.y - d.y - 2) }}
                  />
                </>
              ) : (
                <i
                  className="xy-dj-mei-lead is-v"
                  aria-hidden="true"
                  style={{ left: p.gx, top: ly, height: Math.max(0, p.y - ly - 2) }}
                />
              )}
              <button
                type="button"
                className="xy-dj-mei"
                tabIndex={-1}
                data-skip="1"
                data-mei={p.id}
                aria-hidden="true"
                style={{ left: p.left, top: p.top, width: p.w, height: p.h }}
                title={`${p.note}\n—— 批在「${p.quote}」上；点击查看批注`}
                onClick={() => onOpen(p.id)}
                onMouseEnter={() => setHot(p.id)}
                onMouseLeave={() => setHot("")}
              >
                {p.text}
              </button>
            </React.Fragment>
          );
        })}
    </div>
  );
}
