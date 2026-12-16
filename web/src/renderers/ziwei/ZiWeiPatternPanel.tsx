import { Compass, Sparkles, ChevronDown } from "lucide-react";
import React, { useMemo, useState } from "react";
import {
  type ZiWeiPatternResult,
  opToText,
  detectPatterns,
} from "./ziweiPatterns";
import type { ZiWeiChartLike } from "./ziweiTypes";

export interface ZiWeiPatternPanelProps {
  patterns?: ZiWeiPatternResult[];
  chart?: ZiWeiChartLike | null;
  onAskAi?: (prompt: string) => void;
}

const CAT_ORDER = ["富贵", "文贵", "武贵", "破格"];
const CAT_CLASS: Record<string, string> = {
  富贵: "fugui",
  文贵: "wengui",
  武贵: "wugui",
  破格: "poge",
};

export const ZiWeiPatternPanel: React.FC<ZiWeiPatternPanelProps> = ({
  patterns: propPatterns,
  chart,
  onAskAi,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [filterCat, setFilterCat] = useState<string>("all");

  // 若外部未直接提供 patterns，则从当前 chart 自动识别
  const patterns = useMemo(() => {
    if (Array.isArray(propPatterns) && propPatterns.length > 0) {
      return propPatterns;
    }
    if (chart && chart.houses) {
      return detectPatterns(chart);
    }
    return [];
  }, [propPatterns, chart]);

  const toggle = (name: string) => {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const sorted = useMemo(
    () =>
      patterns.toSorted((a, b) => {
        const ca = CAT_ORDER.indexOf(a.category);
        const cb = CAT_ORDER.indexOf(b.category);
        return (ca < 0 ? 99 : ca) - (cb < 0 ? 99 : cb);
      }),
    [patterns],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of sorted) {
      const cat = p.broken ? "破格" : p.category || "富贵";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return counts;
  }, [sorted]);

  const visiblePatterns = useMemo(() => {
    if (filterCat === "all") return sorted;
    return sorted.filter((p) => (p.broken ? "破格" : p.category || "富贵") === filterCat);
  }, [sorted, filterCat]);

  if (!patterns || patterns.length === 0) {
    return (
      <div className="xuanyu-ziwei-pattern-empty ziwei-pattern-empty-v2">
        <div className="ziwei-pattern-empty-emblem" aria-hidden="true">
          <Compass size={22} />
        </div>
        <h4>本盘暂无命中收录格局</h4>
        <p>紫微斗数收录 50+ 经典吉凶格局（如三奇嘉会、紫府同宫、机月同梁等）。当前命盘结构均衡，暂未触发特定成格门槛，可重点观察主星庙旺与大限行运配合。</p>
      </div>
    );
  }

  return (
    <div className="xuanyu-ziwei-pattern-scroll ziwei-pattern-v2">
      <div className="xuanyu-ziwei-pattern-count ziwei-pattern-v2-summary">
        <div className="ziwei-pattern-v2-count-main">
          <span>命中格局</span>
          <strong>{patterns.length}</strong>
        </div>
        <small className="pattern-sub-hint">典籍传本吉凶富贵成局检测</small>
      </div>

      {/* 分类筛选胶囊 */}
      <div className="ziwei-pattern-filter-bar" role="group" aria-label="格局分类筛选">
        <button
          type="button"
          className={`ziwei-pattern-filter-pill ${filterCat === "all" ? "is-active" : ""}`}
          aria-pressed={filterCat === "all"}
          onClick={() => setFilterCat("all")}
        >
          全部 ({sorted.length})
        </button>
        {CAT_ORDER.filter((cat) => (categoryCounts.get(cat) || 0) > 0).map((cat) => (
          <button
            key={cat}
            type="button"
            className={`ziwei-pattern-filter-pill cat-${CAT_CLASS[cat]} ${filterCat === cat ? "is-active" : ""}`}
            aria-pressed={filterCat === cat}
            onClick={() => setFilterCat(cat)}
          >
            {cat} ({categoryCounts.get(cat)})
          </button>
        ))}
      </div>

      <div className="xuanyu-ziwei-pattern-list">
        {visiblePatterns.map((p) => {
          const cls = CAT_CLASS[p.category] || "fugui";
          const open = Boolean(expanded[p.name]);
          const conds = Array.isArray(p.conditions) ? p.conditions : [];
          const breakers = Array.isArray(p.breakers) ? p.breakers : [];
          const condTexts = conds.map(opToText).filter(Boolean);
          const breakerTexts = breakers.map(opToText).filter(Boolean);
          const logicTip = p.logic === "OR" ? "满足其一即可" : "需同时满足";

          return (
            <article
              key={p.name}
              className={`xuanyu-ziwei-pattern-item ziwei-pattern-card-v2 cat-${cls} ${open ? "is-open" : ""}`}
            >
              <div
                className="xuanyu-ziwei-pattern-head"
                onClick={() => toggle(p.name)}
              >
                <div className="pattern-title-wrap">
                  <strong className="xuanyu-ziwei-pattern-name">{p.name}</strong>
                  <span className={`xuanyu-ziwei-pattern-cat cat-${cls}`}>
                    {p.category}
                  </span>
                  {p.broken && (
                    <span className="xuanyu-ziwei-pattern-broken">破格</span>
                  )}
                </div>
                <button
                  type="button"
                  className="xuanyu-ziwei-pattern-toggle ziwei-pattern-toggle-btn"
                  aria-expanded={open}
                  aria-label={`${p.name} ${open ? "收起" : "条件详情"}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(p.name);
                  }}
                >
                  <span>{open ? "收起" : "条件"}</span>
                  <ChevronDown size={13} aria-hidden="true" className={open ? "is-open" : ""} />
                </button>
              </div>

              <div className="xuanyu-ziwei-pattern-duanyi">{p.duanyi}</div>

              {open && (
                <div className="xuanyu-ziwei-pattern-detail">
                  {condTexts.length > 0 && (
                    <div className="xuanyu-ziwei-pattern-conds">
                      <div className="xuanyu-ziwei-pattern-detail-title">
                        成局条件（{logicTip}）
                      </div>
                      <ul>
                        {condTexts.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {breakerTexts.length > 0 && (
                    <div className="xuanyu-ziwei-pattern-breakers">
                      <div className="xuanyu-ziwei-pattern-detail-title">
                        破格条件{p.broken ? "（已触发煞忌冲破）" : "（未触发）"}
                      </div>
                      <ul>
                        {breakerTexts.map((t, i) => (
                          <li key={i} className={p.broken ? "is-broken" : ""}>
                            {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {p.source_ref && (
                    <div className="xuanyu-ziwei-pattern-detail-src">
                      出处：{p.source_ref}
                    </div>
                  )}
                </div>
              )}

              <div className="ziwei-pattern-card-foot">
                <span className="ziwei-pattern-src-label">
                  {p.source_ref ? `出处 · ${p.source_ref}` : "紫微典籍格局"}
                </span>
                {onAskAi && (
                  <button
                    type="button"
                    className="ziwei-pattern-ai-btn"
                    onClick={() =>
                      onAskAi(
                        `我的紫微命盘命中了「${p.name}」（${p.category}${p.broken ? "，有破格提示" : ""}），请结合我的全盘主星庙旺与四化，清晰详解这个格局在现实事业、财富与人生节奏中的实际表现和应对建议。`,
                      )
                    }
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    AI 深解此格
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
