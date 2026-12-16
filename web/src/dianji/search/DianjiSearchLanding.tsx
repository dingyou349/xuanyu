import React from "react";
import { Clock, Trash2 } from "lucide-react";

const HOT_TERM_GROUPS: ReadonlyArray<{ label: string; terms: readonly string[] }> = [
  { label: "八字命理", terms: ["羊刃", "贵人", "伤官", "日干", "用神", "驿马"] },
  { label: "三式占卜", terms: ["奇门", "六壬", "太乙", "值符", "三传", "世应"] },
  { label: "星象堪舆", terms: ["紫微", "化禄", "七政", "生气", "罗经", "三合"] },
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
  return (
    <div className="xy-dianji-search-landing">
      <div className="text-center">
        <h2 className="m-0 font-serif text-lg font-semibold tracking-wider text-xy-text">
          全库 186 种 · 662 万字古籍离线全文检索
        </h2>
        <p className="mt-1.5 text-xs text-xy-text-muted">
          默认自动展开繁简异体词形（例如搜「羊刃」同步匹配「陽刃」），支持分布图表筛选、同段共现词与关系图谱。
        </p>
      </div>

      {history.length > 0 && (
        <div className="xy-dianji-search-section">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-xy-text-muted">
              <Clock className="size-3.5" /> 最近检索
            </span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-[11px] text-xy-text-muted hover:text-xy-danger"
              onClick={onClearHistory}
            >
              <Trash2 className="size-3" /> 清空历史
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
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
        {HOT_TERM_GROUPS.map((group) => (
          <div key={group.label} className="xy-dianji-hot-card">
            <div className="xy-dianji-hot-title">{group.label}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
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
        ))}
      </div>
    </div>
  );
}
