import React, { useMemo } from "react";
import { X } from "lucide-react";
import { NativeSelect } from "../../components/ui/native-select";
import { rareSafeText } from "../../platform/rareChars";
import type { DianjiUiState } from "../dianjiState";
import type { DianjiBookSummary } from "../dianjiTypes";
import {
  COMPLETENESS_LABELS,
  PROVIDER_LABELS,
  computeShelfFilterCounts,
  type ShelfFilterState,
} from "./shelfModel";

export interface DianjiShelfFiltersProps {
  pool: readonly DianjiBookSummary[];
  inCategoryCount: number;
  matchedCount: number;
  filt: ShelfFilterState;
  query: string;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onClearQuery?: () => void;
  onClearAll: () => void;
}

export function DianjiShelfFilters({
  pool,
  inCategoryCount,
  matchedCount,
  filt,
  query,
  onPatchState,
  onClearQuery,
  onClearAll,
}: DianjiShelfFiltersProps) {
  const counts = useMemo(() => computeShelfFilterCounts(pool, filt), [pool, filt]);
  const trimmedQ = query.trim();

  const compLabel = filt.completeness
    ? counts.completenessOrder.find((o) => o.value === filt.completeness)?.label ||
      COMPLETENESS_LABELS[filt.completeness] ||
      filt.completeness
    : "";
  const provLabel = filt.provider ? PROVIDER_LABELS[filt.provider] || filt.provider : "";

  const tokens: Array<{ key: string; body: React.ReactNode; off: () => void; ariaLabel: string }> = [];
  if (trimmedQ) {
    tokens.push({
      key: "q",
      body: (
        <>
          书名 / 作者含「<b className="xuanyu-script-keep">{rareSafeText(trimmedQ)}</b>」
          <small>繁简都认</small>
        </>
      ),
      off: () => onClearQuery?.(),
      ariaLabel: `去掉筛选词「${trimmedQ}」`,
    });
  }
  if (filt.completeness) {
    tokens.push({
      key: "comp",
      body: (
        <>
          完整程度：<b>{compLabel}</b>
        </>
      ),
      off: () => onPatchState({ filterCompleteness: "" }),
      ariaLabel: `去掉完整程度「${compLabel}」`,
    });
  }
  if (filt.era) {
    tokens.push({
      key: "era",
      body: (
        <>
          时代：<b>{filt.era}</b>
        </>
      ),
      off: () => onPatchState({ filterEra: "" }),
      ariaLabel: `去掉时代「${filt.era}」`,
    });
  }
  if (filt.provider) {
    tokens.push({
      key: "prov",
      body: (
        <>
          来源：<b>{provLabel}</b>
        </>
      ),
      off: () => onPatchState({ filterProvider: "" }),
      ariaLabel: `去掉来源「${provLabel}」`,
    });
  }

  return (
    <div className="xy-dj-filter-stack">
      <div className="xy-dj-filters-bar" role="group" aria-label="书目筛选">
        <div className="xy-dj-ftags" role="group" aria-label="按完整程度筛选">
          <span className="xy-dj-flab" aria-hidden="true">
            完整程度
          </span>
          {counts.completenessOrder.map((opt) => {
            const on = (filt.completeness || "") === opt.value;
            const n = opt.value ? counts.completeness[opt.value] || 0 : counts.completenessAll;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                className={`xy-dj-ftag${on ? " is-on" : ""}`}
                aria-pressed={on}
                aria-label={`${opt.label}，${n} 种`}
                onClick={() => onPatchState({ filterCompleteness: on && opt.value ? "" : opt.value })}
              >
                <span>{opt.label}</span>
                <i className="xy-telemetry-num" aria-hidden="true">
                  {n}
                </i>
              </button>
            );
          })}
        </div>

        <span className="xy-dj-fsep" aria-hidden="true" />

        <div className="xy-dj-fselects">
          <label className={`xy-dj-fdd${filt.era ? " is-on" : ""}`}>
            <span className="xy-dj-flab">时代</span>
            <NativeSelect
              size="sm"
              aria-label="按时代筛选"
              value={filt.era}
              onChange={(e) => onPatchState({ filterEra: e.target.value })}
            >
              <option value="">全部时代 ({counts.eraAll})</option>
              {counts.eraOrder.map((era) => (
                <option key={era} value={era}>
                  {era} ({counts.era[era] || 0})
                </option>
              ))}
            </NativeSelect>
          </label>

          <label className={`xy-dj-fdd${filt.provider ? " is-on" : ""}`}>
            <span className="xy-dj-flab">来源</span>
            <NativeSelect
              size="sm"
              aria-label="按数字文本来源筛选"
              value={filt.provider}
              onChange={(e) => onPatchState({ filterProvider: e.target.value })}
            >
              <option value="">全部来源 ({counts.providerAll})</option>
              {counts.providerOrder.map((prov) => (
                <option key={prov.value} value={prov.value}>
                  {prov.label} ({counts.provider[prov.value] || 0})
                </option>
              ))}
            </NativeSelect>
          </label>
        </div>
      </div>

      {tokens.length > 0 && (
        <div className="xy-dj-fon" data-testid="dianji-shelf-active-filters">
          <span className="xy-dj-fon-label">已筛</span>
          {tokens.map((tok) => (
            <span key={tok.key} className="xy-dj-ftok">
              <span>{tok.body}</span>
              <button type="button" onClick={tok.off} aria-label={tok.ariaLabel}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          <span className="xy-dj-fon-count xy-telemetry-num" role="status">
            筛出 {matchedCount} 种（共 {inCategoryCount} 种）
          </span>
          <button type="button" className="xy-dj-fon-clear" onClick={onClearAll}>
            清空筛选
          </button>
        </div>
      )}
    </div>
  );
}
