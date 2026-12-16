import React from "react";
import type { WuxingStrengthResult } from "../baziWuxing";
import { BaZiFlowGodsSection } from "../BaZiFlowGodsSection";
import type { FlowSelection } from "../BaZiLuckFlowPanel";
import type { BaZiShenShaGroups } from "../baziShenShaGroupsSource";
import {
  getPillarGanziText,
  type BaZiFourColumns,
  type BaZiMing12Node,
  type BaZiNongLi,
  type BaZiPillarNode,
  type BaZiResultData,
} from "../baziTypes";
import type { BaZiRelationSummary } from "./baziInfoRelations";

const TOKEN_COLORS: Record<string, string> = {
  木: "var(--horosa-bazi-wood)",
  火: "var(--horosa-bazi-fire)",
  土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)",
  水: "var(--horosa-bazi-water)",
};

export interface BaZiBirthHeroCardProps {
  name: string;
  genderLabel: string;
  solarDateStr: string;
  lunarStr: string;
  shengXiao: string;
  nongli: BaZiNongLi;
  timeAlgLabel: string;
  directInfo?: string;
  directAge: number;
  directTime?: string;
}

export function BaZiBirthHeroCard({
  name,
  genderLabel,
  solarDateStr,
  lunarStr,
  shengXiao,
  nongli,
  timeAlgLabel,
  directInfo,
  directAge,
  directTime,
}: BaZiBirthHeroCardProps) {
  return (
    <section id="bazi-card-hero" className="xuanyu-bazi-info-card xuanyu-bazi-info-card-hero">
      <div className="xuanyu-bazi-info-name">{name}（{genderLabel}）</div>

      <div className="xuanyu-bazi-info-grid">
        <div className="xuanyu-bazi-info-pair full-row">
          <span>出生公历</span>
          <strong className="xy-telemetry-num">{solarDateStr}</strong>
        </div>
        {lunarStr && (
          <div className="xuanyu-bazi-info-pair">
            <span>阴历</span>
            <strong>{lunarStr}</strong>
          </div>
        )}
        {shengXiao && (
          <div className="xuanyu-bazi-info-pair">
            <span>生肖</span>
            <strong>{shengXiao}</strong>
          </div>
        )}
        {nongli.clockTime && nongli.clockTime !== solarDateStr && (
          <div className="xuanyu-bazi-info-pair">
            <span>钟表时间</span>
            <strong className="xy-telemetry-num">{nongli.clockTime}</strong>
          </div>
        )}
        {nongli.solarTime && (
          <div className="xuanyu-bazi-info-pair">
            <span>真太阳时</span>
            <strong className="xy-telemetry-num">{nongli.solarTime}</strong>
          </div>
        )}
        <div className="xuanyu-bazi-info-pair">
          <span>计算基准</span>
          <strong>{timeAlgLabel}</strong>
        </div>
        {nongli.jiedelta && (
          <div className="xuanyu-bazi-info-pair">
            <span>节气</span>
            <strong className="xy-telemetry-num">{nongli.jiedelta}</strong>
          </div>
        )}
        {(directInfo || Number.isFinite(directAge)) && (
          <div className="xuanyu-bazi-info-pair full-row">
            <span>起运</span>
            <strong className="xy-telemetry-num">
              {directInfo || `出生后 ${directAge.toFixed(2)} 年起运`}
            </strong>
          </div>
        )}
        {directTime && (
          <div className="xuanyu-bazi-info-pair full-row">
            <span>交运</span>
            <strong className="xy-telemetry-num">{directTime}</strong>
          </div>
        )}
      </div>
    </section>
  );
}

export function BaZiWuxingCard({
  wuxingStat,
  tiaohou,
}: {
  wuxingStat: WuxingStrengthResult;
  tiaohou?: string[];
}) {
  const dm = wuxingStat.dayMaster;
  return (
    <section id="bazi-card-wuxing" className="xuanyu-bazi-info-card xuanyu-bazi-wuxing-card">
      <div className="card-header-line">
        <h3>五行力量</h3>
        {Array.isArray(tiaohou) && tiaohou.length > 0 && (
          <span className="bazi-simple-tag">调候：{tiaohou.join(" · ")}</span>
        )}
      </div>

      <div className="xuanyu-bazi-wuxing-bars">
        {wuxingStat.scores.map((s) => {
          const col = TOKEN_COLORS[s.label] || "var(--xy-text)";
          return (
            <div className="xuanyu-bazi-wuxing-row" key={s.key}>
              <span className="xuanyu-bazi-wuxing-label" style={{ color: col }}>
                {s.label}
              </span>
              <span className="xuanyu-bazi-wuxing-track">
                <span
                  className="xuanyu-bazi-wuxing-fill"
                  style={{
                    width: `${Math.max(3, s.percent)}%`,
                    background: col,
                  }}
                />
              </span>
              <span className="xuanyu-bazi-wuxing-pct">{s.percent}%</span>
              <small className="xuanyu-bazi-wuxing-score">({s.score}分)</small>
            </div>
          );
        })}
      </div>

      {dm && (
        <div className="xuanyu-bazi-wuxing-verdict">
          <div className="verdict-main-row">
            <span className="verdict-el">日主五行 · {dm.element}</span>
            <span className={`verdict-pill is-${dm.verdict === "身强" ? "strong" : dm.verdict === "身弱" ? "weak" : "neutral"}`}>
              {dm.verdict}
            </span>
          </div>
          <div className="verdict-sub-ratios">
            <em>同党(印比) {dm.samePercent}% ({dm.same}分)</em>
            <em> · </em>
            <em>异党(食财官) {Math.round((100 - dm.samePercent) * 10) / 10}% ({dm.other}分)</em>
          </div>
        </div>
      )}

      {wuxingStat.dimensions && (
        <div className="xuanyu-bazi-wuxing-dims">
          {wuxingStat.dimensions.summary.split("·").map((seg, i) => {
            const isMiss = seg.includes("失") || seg.includes("不");
            return (
              <span key={i} className={`xuanyu-bazi-dim-pill ${isMiss ? "is-miss" : "is-got"}`}>
                {seg}
              </span>
            );
          })}
        </div>
      )}

      <div className="xuanyu-bazi-wuxing-formula">
        {wuxingStat.cangVersion === "fenye"
          ? "分野加权：天干100 · 地支本气100/中气60/余气30 · 月柱仅当令司令×1.5（余月支藏干不加月乘）"
          : "通行示例权重：天干100 · 地支本气100/中气60/余气30 · 月令×1.5（可调）"}
      </div>
    </section>
  );
}

export function BaZiFenYeAndShenShaCards({
  baziResult,
  four,
  showShenSha,
  flowSelection,
  shenshaGroups,
  tianyiSchool,
}: {
  baziResult: BaZiResultData;
  four: BaZiFourColumns;
  showShenSha: boolean;
  flowSelection?: FlowSelection | null;
  shenshaGroups?: BaZiShenShaGroups;
  tianyiSchool?: "xieji" | "ziping";
}) {
  const fenYe = baziResult.fenYe;
  const ruler = fenYe?.ruler;
  return (
    <>
      {fenYe && ruler && Array.isArray(fenYe.segments) && (
        <section id="bazi-card-fenye" className="xuanyu-bazi-info-card xuanyu-bazi-fenye-card" aria-label="八字月令分野">
          <h3>月令司令（分野·{fenYe.versionLabel}）</h3>
          <div className="xuanyu-bazi-fenye-ruler">
            <span>节后 {fenYe.daysAfterJie} 日</span>
            <strong>{ruler.gan} 司令</strong>
            <em>{ruler.pos}</em>
          </div>
          <div className="xuanyu-bazi-fenye-segs">
            {fenYe.segments.map((seg, i) => {
              const active =
                seg.gan === ruler.gan &&
                seg.pos === ruler.pos &&
                seg.start === ruler.start;
              return (
                <span key={i} className={"xuanyu-bazi-fenye-seg " + (active ? "is-active" : "")}>
                  <b>{seg.gan}</b><i>{seg.pos}·{seg.days}日</i>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {showShenSha !== false && (
        <div id="bazi-card-shensha">
          <BaZiFlowGodsSection
            four={four}
            flowSelection={flowSelection}
            groups={shenshaGroups}
            tianyiSchool={tianyiSchool}
          />
        </div>
      )}
    </>
  );
}

export function BaZiRelationsCard({ relationSummary }: { relationSummary: BaZiRelationSummary }) {
  return (
    <section className="xuanyu-bazi-info-card" aria-label="干支合冲刑害总览">
      <h3>全盘合冲刑害</h3>
      <div className="bazi-pro-rel-group">
        <div className="bazi-pro-rel-subhead">本命原局作用</div>
        {relationSummary.natalList.length > 0 ? (
          <div className="bazi-pro-rel-list">
            {relationSummary.natalList.map((r, i) => (
              <span key={i} className={`bazi-pro-rel-pill is-${r.kind}`}>{r.text}</span>
            ))}
          </div>
        ) : (
          <p className="bazi-simple-subnote">本命四柱干支平和，无明显直接合冲刑害。</p>
        )}
      </div>
      {relationSummary.flowList.length > 0 && (
        <div className="bazi-pro-rel-group">
          <div className="bazi-pro-rel-subhead">当前岁运引动</div>
          <div className="bazi-pro-rel-list">
            {relationSummary.flowList.map((r, i) => (
              <span key={i} className={`bazi-pro-rel-pill is-${r.kind}`}>{r.text}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function BaZiSanYuanCard({ four }: { four: BaZiFourColumns }) {
  const entries: ReadonlyArray<readonly [string, BaZiPillarNode | BaZiMing12Node | undefined]> = [
    ["胎元", four.tai],
    ["命宫", four.ming],
    ["身宫", four.shen],
    ["串宫", four.ming12],
  ];
  return (
    <section id="bazi-card-sanyuan" className="xuanyu-bazi-info-card" aria-label="八字三元宫位">
      <h3>三元宫位</h3>
      <div className="xuanyu-bazi-info-mini-grid">
        {entries.map(([label, item]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>
              {label === "串宫"
                ? (item && "zhi" in item ? item.zhi || "" : "")
                : getPillarGanziText(item)}
            </strong>
          </div>
        ))}
      </div>
    </section>
  );
}
