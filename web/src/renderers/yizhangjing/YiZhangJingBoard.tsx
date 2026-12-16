import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { CSSProperties } from "react";
import {
  BRANCHES, ZODIAC, STARS, gradeOf, daoOf, starLabel, daoLabel,
  type YiZhangJingModel,
} from "../../platform/yizhangjing";
import { yiZhangJingPalaceRelation } from "./yizhangjingPalaceDetail";
import {
  DAO_ALL, PALACE_POSITIONS, PILLAR_LABELS, stripParen, stripParens,
  type YiZhangJingDaoRow, type YiZhangJingSishiRow,
} from "./yizhangjingTypes";

/** 中栏先读十二宫盘，再对照四世、四柱和六道。 */
export function renderYiZhangJingCenterBody(
  m: YiZhangJingModel,
  presetLabel = "",
  zoomed = false,
  setZoomed?: (next: boolean) => void,
  selectedPalaceIdx: number | null = null,
  onSelectPalace?: (idx: number) => void,
) {
  const c = m.chart;
  const opts = c.opts;
  const raw = m.input.lunarMonth || c.input.month;
  const core = `${m.input.leap ? "闰" : ""}${raw}月${c.input.day}日`;
  const monthRule = String(m.input.monthNote || "").includes("节气") ? "节气" : "闰月";
  const pai = c.input.month !== raw ? `（${monthRule}排作${c.input.month}月）` : "";
  const naming = m.naming || "A";
  const gradeSet = m.gradeSet === "variant" ? "variant" : undefined;
  const roles: Record<number, string> = {};
  const addRole = (idx: number, label: string) => { roles[idx] = (roles[idx] || "") + label; };
  addRole(c.fourIdx.year, "年");
  addRole(c.fourIdx.month, "月");
  addRole(c.fourIdx.day, "日");
  addRole(c.fourIdx.time, "时");
  const palaceByIdx = new Map((m.renshi || []).map((palace) => [palace.idx, palace.palace] as const));
  const sishiRows = (m.sishi?.rows || []) as YiZhangJingSishiRow[];
  const daoRows = (m.daoRows || []) as YiZhangJingDaoRow[];

  return (
    <div className="yizhangjing-chart" data-testid="yizhangjing-center">
      <div className="yizhangjing-board">
        <div className="yizhangjing-board-header">
          <SectionHeader
            title="十二宫盘"
            titleAs="h2"
            titleClassName="yizhangjing-board-title"
            className="items-center gap-2"
            description={
              <strong className="font-medium text-xy-text">
                {c.input.gender}命 · {c.input.yearBranch}（{ZODIAC[BRANCHES.indexOf(c.input.yearBranch)]}）年 农历{core} {c.input.hourBranch}时{pai}
              </strong>
            }
            action={setZoomed && (
              <ShadcnButton className="yizhangjing-zoom" variant="outline" size="sm" type="button" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>
                {zoomed ? "适合屏幕" : "放大盘面"}
              </ShadcnButton>
            )}
          />
          <p className="mt-1 text-xy-text-secondary">
            命宫{opts.mgMethod === "shuZhiMao" ? "数至卯" : "时上起命"} · 大限{opts.N}年 · 流年{opts.flowSet}组{presetLabel ? ` · ${presetLabel}` : ""}
          </p>
        </div>
        <div
          className={`yizhangjing-chart-viewport${zoomed ? " is-zoomed" : ""}`}
          role={zoomed ? "region" : undefined}
          aria-label={zoomed ? "一掌经盘面横向滚动" : undefined}
          tabIndex={zoomed ? 0 : undefined}
        >
          <section className="yizhangjing-palace-grid" aria-label="一掌经十二宫盘">
            {BRANCHES.map((branch, i) => {
              const [column, row] = PALACE_POSITIONS[branch];
              const star = STARS[i];
              const grade = gradeOf(star, gradeSet);
              const isMing = i === c.mingIdx;
              const palace = stripParen(palaceByIdx.get(i));
              const palaceName = isMing && (!palace || palace === "命") ? "命宫" : palace;
              const relation = yiZhangJingPalaceRelation(i, selectedPalaceIdx);
              const isSelected = relation === "selected";
              return (
                <div
                  key={branch}
                  className="yizhangjing-palace"
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${branch}${ZODIAC[i]} ${starLabel(star, naming)}${palaceName ? ` ${palaceName}` : ""}`}
                  data-board-branch={branch}
                  data-grade={grade}
                  data-ming-palace={isMing ? "" : undefined}
                  data-palace-state={relation !== "none" ? relation : undefined}
                  style={{ gridColumn: column, gridRow: row }}
                  onClick={() => onSelectPalace?.(i)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectPalace?.(i);
                    }
                  }}
                >
                  <div className="yizhangjing-palace-meta">
                    <span>{branch}{ZODIAC[i]}</span>
                    {roles[i] && <span className="yizhangjing-palace-marks">{roles[i]}</span>}
                  </div>
                  <div className="grid gap-0.5">
                    <strong className="yizhangjing-palace-star">{starLabel(star, naming)}</strong>
                    {palaceName && <span className="yizhangjing-palace-name">{palaceName}</span>}
                  </div>
                  <div className="yizhangjing-palace-meta">
                    <span>{daoLabel(daoOf(i), m.daoTerm)}</span>
                    <span className="yizhangjing-palace-grade">{grade}</span>
                  </div>
                </div>
              );
            })}
            <div className="yizhangjing-chart-core">
              <div className="yizhangjing-core-star">
                <span>命宫主星</span>
                <strong>{starLabel(c.mingStar, naming)}</strong>
              </div>
              <span>{c.mingBranch}宫 · {c.yinyang}年{c.dirText}</span>
              <div className="yizhangjing-core-rank">
                <span>{stripParens(c.fourPalaceRank)}</span><span>{stripParens(c.mingGe)}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
      <div className="yizhangjing-readings">
        {m.sishi?.rows && (
          <div className="yizhangjing-reading" role="group" aria-label="四世权重">
            <h3>四世权重</h3>
            <div className="yizhangjing-weights">
              {sishiRows.map((row, i) => (
                <div
                  key={i}
                  className="yizhangjing-weight"
                  data-grade={row.grade}
                  title={`${row.shi}·${row.age}`}
                  style={{ "--yizhangjing-weight": row.weight } as CSSProperties}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-1 text-xy-text-secondary">
                    <span>{String(row.shi).split("·")[0]}</span>
                    <span className="tabular-nums">{row.weight}%</span>
                  </div>
                  <strong>{row.star}</strong>
                  <div className="yizhangjing-weight-meter" aria-hidden="true" />
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="yizhangjing-reading" role="group" aria-label="四柱">
          <h3>四柱</h3>
          <div className="yizhangjing-pillars">
            {PILLAR_LABELS.map((label, i) => {
              const p = c.pillars[i];
              return (
                <div key={label} className="yizhangjing-pillar" data-grade={p.grade} data-hour-pillar={i === 3 ? "" : undefined}>
                  <span className="text-xy-text-secondary">{label}</span>
                  <div className="yizhangjing-pillar-title">
                    <strong>{starLabel(p.star, naming)}</strong>
                    <span className="yizhangjing-pillar-grade">{p.grade}</span>
                  </div>
                  <span className="text-xy-text-secondary">{p.branch}{p.zodiac} · {daoLabel(p.dao, m.daoTerm)}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="yizhangjing-reading" role="group" aria-label="六道分布">
          <h3>六道分布</h3>
          <div className="flex flex-wrap gap-1">
            {DAO_ALL.map((dao) => {
              const count = c.pillars?.filter((pillar) => pillar.dao === dao).length ?? 0;
              const traits = daoRows.find((row) => row.dao === dao)?.traits;
              return (
                <span
                  key={dao}
                  className="yizhangjing-dao"
                  data-dao-badge={dao}
                  title={traits}
                  data-present={count > 0 ? "" : undefined}
                >
                  <span>{daoLabel(dao, m.daoTerm).replace("道", "")}</span>
                  {count > 0 && <strong className="tabular-nums">{count}</strong>}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
