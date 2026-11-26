import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState } from "react";
import {
  type ZiWeiPatternResult,
  opToText,
  detectPatterns,
} from "./ziweiPatterns";

export interface ZiWeiPatternPanelProps {
  patterns?: ZiWeiPatternResult[];
  chart?: any;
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
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // 若外部未直接提供 patterns，则从当前 chart 自动识别
  const patterns = React.useMemo(() => {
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

  if (!patterns || patterns.length === 0) {
    return (
      <div className="horosa-ziwei-pattern-empty">
        <div className="empty-icon"></div>
        <h4>本盘暂无命中收录格局</h4>
        <p>紫微斗数收录 50+ 经典吉凶格局（如三奇嘉会、紫府同宫、机月同梁等）。当前命盘暂未触发已知格局门槛。</p>
      </div>
    );
  }

  const sorted = patterns.slice().sort((a, b) => {
    const ca = CAT_ORDER.indexOf(a.category);
    const cb = CAT_ORDER.indexOf(b.category);
    return (ca < 0 ? 99 : ca) - (cb < 0 ? 99 : cb);
  });

  return (
    <div className="horosa-ziwei-pattern-scroll">
      <div className="horosa-ziwei-pattern-count">
        <span>✦ 命中格局 · <strong>{patterns.length}</strong></span>
        <small className="pattern-sub-hint">典籍传本吉凶富贵成局检测</small>
      </div>

      <div className="horosa-ziwei-pattern-list">
        {sorted.map((p) => {
          const cls = CAT_CLASS[p.category] || "fugui";
          const open = Boolean(expanded[p.name]);
          const conds = Array.isArray(p.conditions) ? p.conditions : [];
          const breakers = Array.isArray(p.breakers) ? p.breakers : [];
          const condTexts = conds.map(opToText).filter(Boolean);
          const breakerTexts = breakers.map(opToText).filter(Boolean);
          const logicTip = p.logic === "OR" ? "满足其一即可" : "需同时满足";

          return (
            <div
              key={p.name}
              className={`horosa-ziwei-pattern-item cat-${cls} ${open ? "is-open" : ""}`}
            >
              <div
                className="horosa-ziwei-pattern-head"
                onClick={() => toggle(p.name)}
              >
                <div className="pattern-title-wrap">
                  <strong className="horosa-ziwei-pattern-name">{p.name}</strong>
                  <span className={`horosa-ziwei-pattern-cat cat-${cls}`}>
                    {p.category}
                  </span>
                  {p.broken && (
                    <span className="horosa-ziwei-pattern-broken">破格</span>
                  )}
                </div>
                <ShadcnButton unstyled
                  type="button"
                  className="horosa-ziwei-pattern-toggle"
                  aria-expanded={open}
                  aria-label={`${p.name} ${open ? "收起" : "条件详情"}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(p.name);
                  }}
                >
                  {open ? "收起" : "条件详情"}
                </ShadcnButton>
              </div>

              <div className="horosa-ziwei-pattern-duanyi">{p.duanyi}</div>

              {open && (
                <div className="horosa-ziwei-pattern-detail">
                  {condTexts.length > 0 && (
                    <div className="horosa-ziwei-pattern-conds">
                      <div className="horosa-ziwei-pattern-detail-title">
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
                    <div className="horosa-ziwei-pattern-breakers">
                      <div className="horosa-ziwei-pattern-detail-title">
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
                    <div className="horosa-ziwei-pattern-detail-src">
                      出处：{p.source_ref}
                    </div>
                  )}
                </div>
              )}

              {!open && p.source_ref && (
                <div className="horosa-ziwei-pattern-src">— {p.source_ref}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
