import React, { useMemo, useState } from "react";
import { LayoutGrid, List, SlidersHorizontal, Star, X } from "lucide-react";
import { BottomSheet } from "../../components/ui/adaptive-dialog";
import { Button } from "../../components/ui/button";
import { NativeSelect } from "../../components/ui/native-select";
import { haptic } from "../../mobile/mobileHaptics";
import type { DianjiListMode, DianjiUiState } from "../dianjiState";
import type {
  DianjiBookSummary,
  DianjiCategoryStat,
  DianjiShelfSort,
  DianjiShelfSortDir,
} from "../dianjiTypes";
import type { DianjiShelfScope } from "./DianjiShelfFilters";
import { SHELF_SORT_OPTIONS, computeShelfFilterCounts, type ShelfFilterState } from "./shelfModel";

export interface DianjiShelfMobileSheetProps {
  categories: readonly DianjiCategoryStat[];
  totalBooks: number;
  readingCount: number;
  favoritesCount: number;
  shelfScope: DianjiShelfScope;
  pool: readonly DianjiBookSummary[];
  matchedCount: number;
  activeCategory: string;
  listMode: DianjiListMode;
  sortKey: DianjiShelfSort;
  filt: ShelfFilterState;
  onChangeScope: (scope: DianjiShelfScope) => void;
  onSelectSort: (key: DianjiShelfSort, dir: DianjiShelfSortDir) => void;
  onPatchState: (patch: Partial<DianjiUiState>) => void;
  onResetAll: () => void;
}

/**
 * 移动端 186 部古籍书架单行精简工具栏 + 合并集合/门类/排序/时代/完残/来源的底部抽屉。
 */
export function DianjiShelfMobileSheet({
  categories,
  totalBooks,
  readingCount,
  favoritesCount,
  shelfScope,
  pool,
  matchedCount,
  activeCategory,
  listMode,
  sortKey,
  filt,
  onChangeScope,
  onSelectSort,
  onPatchState,
  onResetAll,
}: DianjiShelfMobileSheetProps) {
  const [open, setOpen] = useState(false);
  const counts = useMemo(() => computeShelfFilterCounts(pool, filt), [pool, filt]);
  const filterCount = [
    shelfScope !== "all" ? shelfScope : "",
    activeCategory,
    filt.completeness,
    filt.era,
    filt.provider,
  ].filter(Boolean).length;

  return (
    <>
      <div className="flex flex-col gap-2" data-testid="dianji-shelf-mobile-bar">
        <div className="flex items-center justify-between gap-2">
          <div className="xy-dj-mobile-cat-rail flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            <button
              type="button"
              className={`xy-dianshi-subpill min-h-9 shrink-0${shelfScope === "all" && !activeCategory ? " is-active" : ""}`}
              onClick={() => {
                haptic("selection");
                onChangeScope("all");
                onPatchState({ category: "" });
              }}
            >
              全部 ({totalBooks})
            </button>
            <button
              type="button"
              className={`xy-dianshi-subpill min-h-9 shrink-0${shelfScope === "favorites" ? " is-active" : ""}`}
              onClick={() => {
                haptic("selection");
                onChangeScope(shelfScope === "favorites" ? "all" : "favorites");
              }}
            >
              <Star className="size-3" fill={shelfScope === "favorites" ? "currentColor" : "none"} />
              藏书{favoritesCount > 0 ? ` (${favoritesCount})` : ""}
            </button>
            {readingCount > 0 && (
              <button
                type="button"
                className={`xy-dianshi-subpill min-h-9 shrink-0${shelfScope === "reading" ? " is-active" : ""}`}
                onClick={() => {
                  haptic("selection");
                  onChangeScope(shelfScope === "reading" ? "all" : "reading");
                }}
              >
                在读 ({readingCount})
              </button>
            )}
            {categories.slice(0, 6).map((c) => {
              const active = activeCategory === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  className={`xy-dianshi-subpill min-h-9 shrink-0${active ? " is-active" : ""}`}
                  onClick={() => {
                    haptic("selection");
                    onPatchState({ category: active ? "" : c.name });
                  }}
                >
                  {c.name}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={filterCount > 0 ? "default" : "outline"}
              className="min-h-9 rounded-full px-3"
              onClick={() => {
                haptic("selection");
                setOpen(true);
              }}
            >
              <SlidersHorizontal className="size-3.5" />
              <span>筛选{filterCount > 0 ? ` (${filterCount})` : ""}</span>
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              className="size-9 rounded-full"
              aria-label={listMode === "spines" ? "切换为书目表" : "切换为书函视图"}
              onClick={() => {
                haptic("selection");
                onPatchState({ listMode: listMode === "spines" ? "table" : "spines" });
              }}
            >
              {listMode === "spines" ? <List className="size-4" /> : <LayoutGrid className="size-4" />}
            </Button>
          </div>
        </div>

        {filterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-xy-text-muted">已筛 {matchedCount} 种</span>
            {shelfScope !== "all" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-xy-accent-soft px-2.5 py-0.5 text-xy-accent">
                {shelfScope === "favorites" ? "我的藏书" : "在读典籍"}
                <button type="button" aria-label="返回全部典籍" onClick={() => onChangeScope("all")}>
                  <X className="size-3" />
                </button>
              </span>
            )}
            {activeCategory && (
              <span className="inline-flex items-center gap-1 rounded-full bg-xy-accent-soft px-2.5 py-0.5 text-xy-accent">
                {activeCategory}
                <button type="button" aria-label="清除门类" onClick={() => onPatchState({ category: "" })}>
                  <X className="size-3" />
                </button>
              </span>
            )}
            {filt.era && (
              <span className="inline-flex items-center gap-1 rounded-full bg-xy-surface-sunken px-2.5 py-0.5 text-xy-text">
                {filt.era}
                <button type="button" aria-label="清除时代" onClick={() => onPatchState({ filterEra: "" })}>
                  <X className="size-3" />
                </button>
              </span>
            )}
            <button type="button" className="ml-auto text-xy-accent" onClick={onResetAll}>
              清空
            </button>
          </div>
        )}
      </div>

      <BottomSheet
        open={open}
        title="门类、排序与筛选"
        onClose={() => setOpen(false)}
        footer={
          <div className="flex w-full items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 flex-1 rounded-full"
              onClick={() => {
                onResetAll();
                setOpen(false);
              }}
            >
              重置全部
            </Button>
            <Button
              type="button"
              size="sm"
              className="min-h-10 flex-[1.6] rounded-full"
              onClick={() => setOpen(false)}
            >
              查看 {matchedCount} 种典籍
            </Button>
          </div>
        }
      >
        <div className="flex max-h-[64dvh] flex-col gap-4 overflow-y-auto px-4 pb-5">
          <section className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-xy-text-muted">排序方式</span>
            <div className="flex flex-wrap gap-1.5">
              {SHELF_SORT_OPTIONS.map((opt) => {
                const active = sortKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`xy-dianshi-subpill min-h-9${active ? " is-active" : ""}`}
                    onClick={() => {
                      haptic("selection");
                      onSelectSort(opt.key, opt.dir);
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-xy-text-muted">典籍门类（{categories.length} 门）</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                className={`xy-dianshi-subpill min-h-9${!activeCategory ? " is-active" : ""}`}
                onClick={() => onPatchState({ category: "" })}
              >
                全部 ({totalBooks})
              </button>
              {categories.map((c) => {
                const active = activeCategory === c.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    className={`xy-dianshi-subpill min-h-9${active ? " is-active" : ""}`}
                    onClick={() => onPatchState({ category: active ? "" : c.name })}
                  >
                    {c.name} ({c.count})
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-xy-text-muted">完整程度</span>
            <div className="flex flex-wrap gap-1.5">
              {counts.completenessOrder.map((opt) => {
                const on = (filt.completeness || "") === opt.value;
                return (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    className={`xy-dianshi-subpill min-h-9${on ? " is-active" : ""}`}
                    onClick={() => onPatchState({ filterCompleteness: on && opt.value ? "" : opt.value })}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs text-xy-text-muted">
              <span>成书时代</span>
              <NativeSelect
                size="sm"
                aria-label="按时代筛选"
                value={filt.era}
                onChange={(e) => onPatchState({ filterEra: e.target.value })}
              >
                <option value="">全部时代</option>
                {counts.eraOrder.map((era) => (
                  <option key={era} value={era}>
                    {era} ({counts.era[era] || 0})
                  </option>
                ))}
              </NativeSelect>
            </label>

            <label className="flex flex-col gap-1 text-xs text-xy-text-muted">
              <span>文献来源</span>
              <NativeSelect
                size="sm"
                aria-label="按数字文本来源筛选"
                value={filt.provider}
                onChange={(e) => onPatchState({ filterProvider: e.target.value })}
              >
                <option value="">全部来源</option>
                {counts.providerOrder.map((prov) => (
                  <option key={prov.value} value={prov.value}>
                    {prov.label} ({counts.provider[prov.value] || 0})
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
