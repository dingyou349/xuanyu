import React, { useState } from "react";
import { X } from "lucide-react";
import { Input } from "../../components/ui/input";
import { matchesUserQuery } from "../../locale/scriptMode.js";
import { rareSafeText } from "../../platform/rareChars";
import { DIANJI_ERAS } from "../dianjiText";
import type { DianjiSearchResponse } from "../dianjiTypes";

export const DIST_SHOW = 8;

export interface DistItem {
  key: string;
  label: string;
  count: number;
}

/** Ensures selected filter keys remain visible with count 0 even when current hits exclude them. */
export function withSelected(
  items: readonly DistItem[] | null | undefined,
  selected: readonly string[] | null | undefined,
  labelOf?: (key: string) => string,
): DistItem[] {
  const out = (items || []).slice();
  for (const k of selected || []) {
    if (!out.some((x) => x.key === k)) {
      out.push({ key: k, label: (labelOf && labelOf(k)) || k, count: 0 });
    }
  }
  return out;
}

/** Finds the earliest chronological era with hits (ignoring 年代待考). */
export function earliestEra(
  eraFacet: ReadonlyArray<{ name: string; count: number }> | null | undefined,
): string {
  const has = new Set((eraFacet || []).filter((x) => x.count > 0).map((x) => x.name));
  return DIANJI_ERAS.find((e) => e !== "年代待考" && has.has(e)) || "";
}

function matchesBookFilter(hay: string, needle: string): boolean {
  try {
    return matchesUserQuery(hay, needle, { ci: true, anyScript: true });
  } catch {
    return hay.toLowerCase().includes(needle.toLowerCase());
  }
}

interface BarListProps {
  title: string;
  hint?: string;
  unit: string;
  items: DistItem[];
  selected: readonly string[];
  onToggle: (key: string) => void;
  findable?: boolean;
  keepScript?: boolean;
  labelOf?: (key: string) => string;
  expanded?: boolean;
  onExpandedChange?: (next: boolean) => void;
  word?: string;
  onWordChange?: (next: string) => void;
}

function BarList({
  title,
  hint,
  unit,
  items,
  selected,
  onToggle,
  findable = false,
  keepScript = false,
  labelOf,
  expanded: expandedProp,
  onExpandedChange,
  word: wordProp,
  onWordChange,
}: BarListProps) {
  const [wordOwn, setWordOwn] = useState("");
  const [expandedOwn, setExpandedOwn] = useState(false);
  const [findFocused, setFindFocused] = useState(false);

  const word = wordProp !== undefined ? wordProp : wordOwn;
  const expanded = expandedProp !== undefined ? expandedProp : expandedOwn;
  const setWord = (v: string) => {
    onWordChange?.(v);
    if (wordProp === undefined) setWordOwn(v);
  };
  const setExpanded = (v: boolean) => {
    onExpandedChange?.(v);
    if (expandedProp === undefined) setExpandedOwn(v);
  };

  const sel = new Set(selected);
  const merged = withSelected(items, selected, labelOf);
  const w = word.trim();
  const shown = merged.filter((x) => !w || matchesBookFilter(x.label, w));
  const list = !expanded && !w ? shown.slice(0, DIST_SHOW) : shown;
  const max = Math.max(1, ...merged.map((x) => x.count));

  return (
    <section className="xy-dj-dist-card" aria-label={title}>
      <h3 className="xy-dj-dist-head">
        <span>{title}</span>
        {hint && <i>{hint}</i>}
      </h3>

      {findable && (merged.length > DIST_SHOW || Boolean(w) || findFocused) && (
        <div className="xy-dj-dist-find">
          <Input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            onFocus={() => setFindFocused(true)}
            onBlur={() => setFindFocused(false)}
            placeholder={`在 ${merged.length} 本里找`}
            aria-label={`在${title}里找`}
            className="h-7 pr-6 text-xs"
          />
          {word && (
            <button
              type="button"
              className="xy-dj-dist-find-clear"
              aria-label="清空找书关键词"
              onClick={() => setWord("")}
            >
              <X className="size-3" />
            </button>
          )}
        </div>
      )}

      <ul className="xy-dj-dist-bars">
        {list.map((x) => {
          const isOn = sel.has(x.key);
          const pct = Math.max(x.count ? 3 : 0, Math.round((x.count / max) * 100));
          const safeLabel = rareSafeText(x.label);
          const tip = `${safeLabel}：${x.count} ${unit}${isOn ? "（已选，再点取消）" : "（点击只看它）"}`;
          return (
            <li key={x.key}>
              <button
                type="button"
                className={`xy-dj-dist-bar${isOn ? " is-on" : ""}`}
                aria-pressed={isOn}
                aria-label={tip}
                title={tip}
                onClick={() => onToggle(x.key)}
              >
                <span className={`xy-dj-dist-label${keepScript ? " xuanyu-script-keep" : ""}`}>
                  {safeLabel}
                </span>
                <span className="xy-dj-dist-track" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <i className="xy-telemetry-num">{x.count}</i>
              </button>
            </li>
          );
        })}
      </ul>

      {!w && shown.length > DIST_SHOW && (
        <button
          type="button"
          className="xy-dj-dist-more"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : `其余 ${shown.length - DIST_SHOW} ${findable ? "本" : "类"}`}
        </button>
      )}
      {w && shown.length === 0 && (
        <p className="xy-dj-dist-none">没有书名含「{rareSafeText(w)}」的</p>
      )}
    </section>
  );
}

function EraColumns({
  items,
  selected,
  onToggle,
}: {
  items: DistItem[];
  selected: readonly string[];
  onToggle: (key: string) => void;
}) {
  const sel = new Set(selected);
  const merged = withSelected(items, selected);
  const byName = new Map(merged.map((x) => [x.key, x]));
  const cols = DIANJI_ERAS.filter((e) => byName.has(e)).map((e) => byName.get(e)!);
  const max = Math.max(1, ...cols.map((x) => x.count));
  const first = earliestEra(items.map((x) => ({ name: x.key, count: x.count })));

  return (
    <section className="xy-dj-dist-card" aria-label="按时代">
      <h3 className="xy-dj-dist-head">
        <span>按时代</span>
        {first && <i>最早见于{first}</i>}
      </h3>
      <ul className="xy-dj-dist-cols">
        {cols.map((x) => {
          const isOn = sel.has(x.key);
          const pct = Math.max(x.count ? 4 : 0, Math.round((x.count / max) * 100));
          const tip = `${x.label}：${x.count} 段${isOn ? "（已选，再点取消）" : "（点击只看这一时代）"}`;
          return (
            <li key={x.key}>
              <button
                type="button"
                className={`xy-dj-dist-col${isOn ? " is-on" : ""}`}
                aria-pressed={isOn}
                aria-label={tip}
                title={tip}
                onClick={() => onToggle(x.key)}
              >
                <i className="xy-telemetry-num">{x.count}</i>
                <span className="xy-dj-dist-colbar" aria-hidden="true">
                  <span style={{ height: `${pct}%` }} />
                </span>
                <span className="xy-dj-dist-col-label">{x.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export interface DianjiSearchChartsProps {
  facets: DianjiSearchResponse["facets"];
  selectedCats: readonly string[];
  selectedEras: readonly string[];
  selectedBooks: readonly string[];
  bookTitle: (bookId: string) => string;
  displayText?: (s: string) => string;
  onToggleCategory: (name: string) => void;
  onToggleEra: (name: string) => void;
  onToggleBook: (bookId: string) => void;
}

const identityText = (s: string) => s;

export function DianjiSearchCharts({
  facets,
  selectedCats,
  selectedEras,
  selectedBooks,
  bookTitle,
  displayText = identityText,
  onToggleCategory,
  onToggleEra,
  onToggleBook,
}: DianjiSearchChartsProps) {
  const f = facets || { category: [], era: [], book: [] };

  return (
    <div
      className="xy-dj-dists"
      role="group"
      aria-label="分布与筛选（点击一条即可筛选，支持多选）"
      data-testid="dianji-search-charts"
    >
      <BarList
        title="按门类"
        hint="点一条只看它"
        unit="段"
        items={f.category.map((x) => ({ key: x.name, label: x.name, count: x.count }))}
        selected={selectedCats}
        onToggle={onToggleCategory}
      />
      <EraColumns
        items={f.era.map((x) => ({ key: x.name, label: x.name, count: x.count }))}
        selected={selectedEras}
        onToggle={onToggleEra}
      />
      <BarList
        title="按书"
        unit="段"
        findable
        keepScript
        items={f.book.map((x) => ({ key: x.id, label: displayText(x.title), count: x.count }))}
        selected={selectedBooks}
        onToggle={onToggleBook}
        labelOf={bookTitle}
      />
    </div>
  );
}
