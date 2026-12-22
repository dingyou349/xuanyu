import { useId, useMemo, useState } from "react";
import { FEATURES } from "../../content/data";
import type { FeatureStatus, Locale, SiteCopy } from "../../content/types";
import { SiteGroupGlyph } from "../SiteGlyph";

const GROUP_ORDER = ["命", "卜", "工具"];

const STATUS_MARK: Record<FeatureStatus, string> = {
  ready: "is-ready",
  partial: "is-partial",
  "needs-backend": "is-backend",
  upcoming: "is-upcoming",
};

/**
 * 规格表风格技法目录：由 features.json 真实驱动，左侧采用共享 k=5 裂线（span-5）
 * 展示分组技法明细，右侧（span-7）展示实测覆盖率与分组分布图表。
 */
export function TechniqueIndex({
  locale,
  copy,
  compact = false,
}: {
  locale: Locale;
  copy: SiteCopy;
  compact?: boolean;
}) {
  const [group, setGroup] = useState<string>(compact ? "命" : "all");
  const gradUid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const readyGradId = `xy-gauge-ready-${gradUid}`;
  const partialGradId = `xy-gauge-partial-${gradUid}`;
  const items = useMemo(
    () => FEATURES.items.filter((item) => (group === "all" ? true : item.group === group)),
    [group],
  );
  const counts = FEATURES.counts;
  const isZh = locale === "zh";
  const densityClass = items.length > 14 ? "is-dense" : "is-grouped";
  const readyPct = Math.round((counts.byStatus.ready / Math.max(1, counts.menus)) * 100);

  const groupBars = useMemo(
    () =>
      FEATURES.groups.map((grp, idx) => {
        const groupItems = FEATURES.items.filter((item) => item.group === grp.id);
        const readyCount = groupItems.filter((item) => item.status === "ready").length;
        const partialCount = groupItems.length - readyCount;
        const totalWidth = 540;
        const readyWidth = Math.round((readyCount / Math.max(1, grp.menuCount)) * totalWidth);
        const partialWidth = Math.max(0, totalWidth - readyWidth);
        return {
          id: grp.id,
          name: copy.groups[grp.id]?.name ?? grp.id,
          menuCount: grp.menuCount,
          subtabCount: grp.subtabCount,
          readyCount,
          partialCount,
          readyWidth,
          partialWidth,
          y: 26 + idx * 54,
        };
      }),
    [copy.groups],
  );

  return (
    <div className={`xy-index${compact ? " xy-index--compact" : ""}`}>
      <div className="xy-index__bar">
        <div className="xy-index__filters" role="group" aria-label={copy.home.techniques.filterLabel}>
          {["all", ...GROUP_ORDER].map((id) => {
            const label =
              id === "all"
                ? copy.home.techniques.filterAll
                : (copy.groups[id]?.name ?? id);
            const count =
              id === "all"
                ? FEATURES.items.length
                : FEATURES.items.filter((item) => item.group === id).length;
            return (
              <button
                key={id}
                type="button"
                className={`xy-index__filter${group === id ? " is-active" : ""}`}
                aria-pressed={group === id}
                onClick={() => setGroup(id)}
              >
                <SiteGroupGlyph group={id} size={14} />
                <span>{label}</span>
                <span className="xy-index__filter-count">{count}</span>
              </button>
            );
          })}
        </div>

        <span className="xy-index__counts">
          {copy.home.techniques.countsTemplate
            .replace("{menus}", String(counts.menus))
            .replace("{subtabs}", String(counts.subtabs))}
        </span>
      </div>

      <div className={compact ? "grid xy-index__body" : undefined}>
        <ul className={`xy-index__list ${densityClass}${compact ? " span-5" : ""}`}>
          {items.map((item) => (
            <li key={item.id} className={`xy-index__row ${STATUS_MARK[item.status]}`}>
              <span className="xy-index__head">
                <span className="xy-index__name">{isZh ? item.name : item.nameEn}</span>
                <span className="xy-index__status">{copy.status[item.status]}</span>
              </span>
              <span className="xy-index__summary">{isZh ? item.summary : item.summaryEn}</span>
            </li>
          ))}
        </ul>

        {compact ? (
          <aside className="xy-tech-panel span-7" data-ui="stat" aria-label={copy.features.statusLegendTitle}>
            <div className="xy-tech-panel__head">
              <div>
                <span className="t-label">{isZh ? "实测可用分布" : "Verified coverage"}</span>
                <h3>{isZh ? "全部 29 门技法均由本地天文历算引擎直接驱动" : "All 29 arts backed by local calculation engines"}</h3>
              </div>
              <strong className="xy-tech-panel__ratio">{readyPct}%</strong>
            </div>

            <svg
              className="xy-tech-panel__chart"
              viewBox="0 0 540 184"
              role="img"
              aria-label={isZh ? "命 10 门、卜 9 门、工具 10 门技法实测分布图" : "Coverage across Natal (10), Divination (9), and Tools (10)"}
            >
              <defs>
                <linearGradient id={readyGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" className="xy-chart-stop-jade-a" />
                  <stop offset="100%" className="xy-chart-stop-jade-b" />
                </linearGradient>
                <linearGradient id={partialGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" className="xy-chart-stop-gold-a" />
                  <stop offset="100%" className="xy-chart-stop-gold-b" />
                </linearGradient>
              </defs>
              {groupBars.map((bar) => (
                <g key={bar.id}>
                  <text x="0" y={bar.y} className="xy-chart-label">
                    {bar.name} · {bar.menuCount} {isZh ? "门" : "arts"} / {bar.subtabCount} {isZh ? "视角" : "views"}
                  </text>
                  <text x="540" y={bar.y} textAnchor="end" className="xy-chart-sub">
                    {isZh ? `已可用 ${bar.readyCount} · 部分可用 ${bar.partialCount}` : `${bar.readyCount} ready · ${bar.partialCount} partial`}
                  </text>
                  <rect x="0.5" y={bar.y + 12} width="539" height="8" rx="4" className="xy-chart-track" />
                  <rect
                    x="0"
                    y={bar.y + 12}
                    width={bar.readyWidth}
                    height="8"
                    rx="4"
                    fill={`url(#${readyGradId})`}
                  />
                  {bar.partialCount > 0 ? (
                    <rect
                      x={bar.readyWidth + 4}
                      y={bar.y + 12}
                      width={Math.max(10, bar.partialWidth - 4)}
                      height="8"
                      rx="4"
                      fill={`url(#${partialGradId})`}
                    />
                  ) : null}
                </g>
              ))}
            </svg>

            <div className="xy-tech-panel__groups">
              <div className="xy-tech-panel__row">
                <span>{isZh ? "完整接入可排盘" : "Full charting ready"}</span>
                <strong>{counts.byStatus.ready} / {counts.menus}</strong>
              </div>
              <div className="xy-tech-panel__row">
                <span>{isZh ? "主入口就绪 · 细节持续打磨" : "Primary live · details refining"}</span>
                <strong>{counts.byStatus.partial} / {counts.menus}</strong>
              </div>
              <div className="xy-tech-panel__row">
                <span>{isZh ? "缺字段处理原则" : "Missing-field policy"}</span>
                <strong>{isZh ? "如实留白 · 零伪造" : "Transparent · zero mock"}</strong>
              </div>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
