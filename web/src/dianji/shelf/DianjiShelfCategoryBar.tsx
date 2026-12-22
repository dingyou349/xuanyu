import React, { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { MotionCollapse, MotionSharedPill } from "../../components/motion/MotionPrimitives";
import type { DianjiCategoryStat } from "../dianjiTypes";

const PRIMARY_CATEGORY_COUNT = 7;

export interface DianjiShelfCategoryBarProps {
  categories: readonly DianjiCategoryStat[];
  totalBooks: number;
  activeCategory: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  onSelectCategory: (category: string) => void;
}

/**
 * 单栏通透门类轻轨：首行固定展示「全部 + 核心 8 门」，其余门类收纳于
 * MotionCollapse 流畅展开托盘，绝不发生首行横向跳动或孤立换行。
 */
export function DianjiShelfCategoryBar({
  categories,
  totalBooks,
  activeCategory,
  expanded,
  onToggleExpanded,
  onSelectCategory,
}: DianjiShelfCategoryBarProps) {
  const { primaryCats, overflowCats, activeInOverflow } = useMemo(() => {
    const primary = categories.slice(0, PRIMARY_CATEGORY_COUNT);
    const overflow = categories.slice(PRIMARY_CATEGORY_COUNT);
    const inOverflow = Boolean(activeCategory && overflow.some((c) => c.name === activeCategory));
    return { primaryCats: primary, overflowCats: overflow, activeInOverflow: inOverflow };
  }, [categories, activeCategory]);

  const pillDependency = activeCategory || "__all__";
  const moreHoldsPill = !expanded && activeInOverflow;

  return (
    <nav className="xy-dj-cat-deck" aria-label="典籍门类筛选">
      <div className="xy-dj-cat-row" role="group" aria-label="核心门类">
        <button
          type="button"
          className={`xy-dj-cat-pill relative isolate${!activeCategory ? " is-active" : ""}`}
          aria-pressed={!activeCategory}
          onClick={() => onSelectCategory("")}
        >
          {!activeCategory && (
            <MotionSharedPill
              layoutId="dianji-shelf-cat-pill"
              layoutDependency={pillDependency}
              className="xy-dj-cat-pill-bg"
            />
          )}
          <span>全部门类</span>
          <span className="xy-dj-cat-pill-count xy-telemetry-num">{totalBooks}</span>
        </button>

        {primaryCats.map((cat) => {
          const active = activeCategory === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              className={`xy-dj-cat-pill relative isolate${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => onSelectCategory(active ? "" : cat.name)}
            >
              {active && (
                <MotionSharedPill
                  layoutId="dianji-shelf-cat-pill"
                  layoutDependency={pillDependency}
                  className="xy-dj-cat-pill-bg"
                />
              )}
              <span>{cat.name}</span>
              <span className="xy-dj-cat-pill-count xy-telemetry-num">{cat.count}</span>
            </button>
          );
        })}

        {overflowCats.length > 0 && (
          <button
            type="button"
            data-testid="dianji-cat-overflow-toggle"
            className={`xy-dj-cat-more-btn relative isolate${moreHoldsPill ? " is-active" : ""}${expanded ? " is-open" : ""}`}
            aria-expanded={expanded}
            onClick={onToggleExpanded}
          >
            {moreHoldsPill && (
              <MotionSharedPill
                layoutId="dianji-shelf-cat-pill"
                layoutDependency={pillDependency}
                className="xy-dj-cat-pill-bg"
              />
            )}
            <span>
              {moreHoldsPill
                ? `${activeCategory} · 更多 (${overflowCats.length})`
                : expanded
                  ? "收起门类"
                  : `更多门类 (${overflowCats.length})`}
            </span>
            <ChevronDown className="xy-dj-cat-more-chev size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {overflowCats.length > 0 && (
        <MotionCollapse open={expanded}>
          <div className="xy-dj-cat-overflow-tray" role="group" aria-label="更多典籍门类">
            {overflowCats.map((cat) => {
              const active = activeCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  className={`xy-dj-cat-pill relative isolate${active ? " is-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => onSelectCategory(active ? "" : cat.name)}
                >
                  {active && expanded && (
                    <MotionSharedPill
                      layoutId="dianji-shelf-cat-pill"
                      layoutDependency={pillDependency}
                      className="xy-dj-cat-pill-bg"
                    />
                  )}
                  <span>{cat.name}</span>
                  <span className="xy-dj-cat-pill-count xy-telemetry-num">{cat.count}</span>
                </button>
              );
            })}
          </div>
        </MotionCollapse>
      )}
    </nav>
  );
}
