import React from "react";
import { BookOpen, Clock, Compass, Sparkles, Trash2 } from "lucide-react";

const HOT_TERM_GROUPS: ReadonlyArray<{ label: string; sub: string; terms: readonly string[] }> = [
  { label: "八字命理", sub: "子平格局与神煞", terms: ["羊刃", "贵人", "伤官", "日干", "用神", "驿马"] },
  { label: "三式占卜", sub: "奇门六壬太乙", terms: ["奇门", "六壬", "太乙", "值符", "三传", "世应"] },
  { label: "星象堪舆", sub: "星垣理气与堪舆", terms: ["紫微", "化禄", "七政", "生气", "罗经", "三合"] },
];

export interface DianjiSearchLandingProps {
  history: readonly string[];
  onRunSearch: (query: string) => void;
  onClearHistory: () => void;
}

export function DianjiSearchLanding({
  history,
  onRunSearch,
  onClearHistory,
}: DianjiSearchLandingProps) {
  const icons = [BookOpen, Compass, Sparkles] as const;

  return (
    <div className="xy-dianji-search-landing xy-dj-ios-search-landing">
      <div className="xy-dj-search-hero">
        <span className="xy-dj-search-hero-kicker">古籍全文检索引擎</span>
        <h2 className="m-0 font-serif text-[22px] font-semibold tracking-[0.02em] text-xy-text">
          全库 186 种 · 662 万字古籍离线全文检索
        </h2>
        <p className="mx-auto mt-2 max-w-[540px] text-[13px] leading-relaxed text-xy-text-muted">
          默认自动展开繁简异体词形（例如搜「羊刃」同步匹配「陽刃」），支持分布图表筛选、同段共现词与关系图谱。
        </p>
      </div>

      {history.length > 0 && (
        <div className="xy-dianji-search-section xy-dj-ios-search-history">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-xy-text-secondary">
              <Clock className="size-3.5 text-xy-accent" /> 最近检索
            </span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[11.5px] text-xy-text-muted hover:text-xy-danger"
              onClick={onClearHistory}
            >
              <Trash2 className="size-3" /> 清空历史
            </button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {history.map((kw) => (
              <button
                key={kw}
                type="button"
                className="xy-dianji-term-pill"
                onClick={() => onRunSearch(kw)}
              >
                {kw}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="xy-dianji-hot-grid">
        {HOT_TERM_GROUPS.map((group, idx) => {
          const Icon = icons[idx % icons.length];
          return (
            <div key={group.label} data-slot="glass-card" className="xy-ios-glass-card xy-dianji-hot-card">
              <div className="xy-dj-hot-card-head">
                <span className="xy-dj-hot-card-ico" aria-hidden="true">
                  <Icon className="size-4" />
                </span>
                <div>
                  <div className="xy-dianji-hot-title">{group.label}</div>
                  <div className="xy-dj-hot-sub">{group.sub}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {group.terms.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    className="xy-dianji-term-pill"
                    onClick={() => onRunSearch(kw)}
                  >
                    {kw}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
