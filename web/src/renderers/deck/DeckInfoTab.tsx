import React from "react";
import { Card } from "@/components/ui/card";
import {
  ZH_NAMES,
  ZH_SYMBOLS,
  ZODIAC_NAMES,
} from "./astroDeckConstants";
import {
  buildPatternOverview,
  toOverviewRows,
} from "../../ai/original/astro/astroPatternOverview";
import { AstroMsgCN } from "../astroClassical/astroText.js";

// 原版 AstroInfo.js「格局速览」三围配色（KIND_COL，逐字一致）。
const KIND_COL: Record<string, string> = {
  围攻: "var(--horosa-danger)",
  围荣: "var(--horosa-gold)",
  围耀: "var(--horosa-accent)",
};

/**
 * 读「仅按本垣擢升计算互容接纳」设置（原版 getOnlyRulerExaltReceptionEnabled 同口径：
 * 直读 localStorage.globalSetup.showOnlyRulExaltReception；缺省 false）。
 */
function onlyRulExaltEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = JSON.parse(raw);
    return !!(setup && (setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true));
  } catch {
    return false;
  }
}

export interface DeckInfoTabProps {
  chartData: any;
  referenceLayout?: boolean;
  natalLayout?: boolean;
  params: any;
  zodiacal: string;
  hsys: string;
  dayerStar: string;
  timerStar: string;
  ascLord: string;
  houses: any[];
  planets: any[];
  mutualList: Array<{
    kind: "正互容" | "邪互容";
    badgeClass: string;
    pA: string;
    symA: string;
    ruleA: string;
    pB: string;
    symB: string;
    ruleB: string;
  }>;
  receptionList: Array<{
    kind: "正接纳" | "邪接纳";
    badgeClass: string;
    bene: string;
    symBene: string;
    beneDignity: string;
    supp: string;
    symSupp: string;
    suppRules: string;
    isRefused: boolean;
  }>;
  surroundItems: Array<{tag:string;desc:string}>;
}

function InfoSection({ title, asCard, className, children }: {
  title: string;
  asCard: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const content = <><h5 className="pc-subheading" data-inspector-heading={asCard || undefined}>{title}</h5>{children}</>;
  const classes = `deck-pc-section${className ? ` ${className}` : ""}`;
  return asCard
    ? <Card as="section" variant="default" size="sm" aria-label={title} data-inspector-section className={classes}>{content}</Card>
    : <div className={classes}>{content}</div>;
}

export function DeckInfoTab({
  chartData,
  referenceLayout = false,
  natalLayout = false,
  params,
  zodiacal,
  hsys,
  dayerStar,
  timerStar,
  ascLord,
  houses,
  planets,
  mutualList,
  receptionList,
  surroundItems,
}: DeckInfoTabProps) {
  const ascPlanet = planets.find((p) => (p.id || p.name) === ascLord);
  const house = ascPlanet?.house;
  const houseKey = typeof house === "number" ? `House${house}` : house;
  const ascHouseName = house == null || house === "" ? "?" :
    (AstroMsgCN as Record<string, string>)[houseKey] || String(house);
  const ascSignName = ascPlanet?.sign ? ZODIAC_NAMES[ascPlanet.sign] || ascPlanet.sign : "--";

  // 嵌入的派生盘按参考端使用结果自身的资料，避免继承另一张盘的名称与地点；
  // 本命盘保留输入资料的回退，以兼容不返回这些字段的旧结果。
  const resultParams: any = (chartData?.result && chartData.result.params) || {};
  const chartName = resultParams.name || (referenceLayout ? "本命盘" : chartData?.name || "本命盘");
  const birthText = resultParams.birth || (referenceLayout ? "" :
    (params.date && params.time ? `${params.date} ${params.time}` : ""));
  const placeText = resultParams.pos || (referenceLayout ? "未命名地点" : params.cityName || params.place || "");
  const zoneText = referenceLayout && chartData?.result?.params ? resultParams.zone : params.zone || resultParams.zone || "";
  // 极区宫制回退徽记（原版 [0j]）：后端在象限制无解时兜底 Porphyry，houses[0] 带 hsysFallback。
  const hsysFallback = (houses && houses[0] && houses[0].hsysFallback) || null;
  const dash = (v: any) => (v === undefined || v === null || v === "" ? "--" : String(v));
  const basicInfo = [
    { label: "名称", value: chartName, wide: true },
    { label: "出生时间", value: birthText, wide: true },
    { label: "地点", value: placeText || "未命名地点" },
    { label: "时区", value: zoneText },
    { label: "黄道", value: zodiacal },
    { label: "宫位制", value: hsys },
  ];

  // 格局速览 —— 复用本仓逐字移植的 buildPatternOverview + toOverviewRows（单一真值）。
  // 与原版 AstroInfo.js summary 分支同参：perchart = chart.chart，chart = chart 本体（含
  // mutuals / receptions / aspects / surround）。（失败的盘如实留空，不抛错打断其余区块。）
  const result: any = chartData?.result || {};
  const perchart: any = result.chart || {};
  let ovRows: any[] = [];
  try {
    ovRows = toOverviewRows(
      buildPatternOverview(perchart, result, { onlyRulExalt: onlyRulExaltEnabled() }),
    );
  } catch {
    ovRows = [];
  }
  // 三围（围攻 / 围荣 / 围耀）取自 chart.surround.besiegement（同原版）。
  const besg: any[] = Array.isArray(result?.surround?.besiegement) ? result.surround.besiegement : [];

  return (
    <div className="deck-tab-content deck-info-pane">
      {/* 基本信息 */}
      <InfoSection title="基本信息" asCard={natalLayout} className="astro-deck-identity">
        <dl className="pc-info-kv-grid m-0">
          {basicInfo.map(({ label, value, wide }) => (
            <div className={wide ? "kv-item kv-item-wide" : "kv-item"} key={label}>
              <dt className="k">{label}</dt>
              <dd className="v m-0 font-semibold tabular-nums">{dash(value)}</dd>
            </div>
          ))}
          {hsysFallback ? (
            <div className="kv-item kv-item-wide">
              <dt className="k">宫制回退</dt>
              <dd className="v m-0 font-semibold" style={{ color: "var(--xy-warning)" }}>
                极区该制无解 · 已回退 {String(hsysFallback)}
              </dd>
            </div>
          ) : null}
        </dl>
      </InfoSection>

      {/* 主星（原版 AstroInfo.js:1129-1139：只出中文名，缺值 '--'，不带符号） */}
      <InfoSection title="主星" asCard={natalLayout} className="mt-3">
        <div className="pc-lords-kv-row">
          <div className="lord-kv-pill">
            <span className="k">日主星</span>
            <strong className="v">{dayerStar ? (ZH_NAMES[dayerStar]||dayerStar) : '--'}</strong>
          </div>
          <div className="lord-kv-pill">
            <span className="k">时主星</span>
            <strong className="v">{timerStar ? (ZH_NAMES[timerStar]||timerStar) : '--'}</strong>
          </div>
        </div>
      </InfoSection>

      {/* 格局速览 */}
      <InfoSection title="格局速览" asCard={natalLayout} className="mt-3">
        <div className="pc-pattern-deck-box">
          {/* 命主星 1R：使用原版宫位名称，缺失字段保留占位。 */}
          <div className="pattern-deck-row astro-deck-asc-lord">
            <span className="p-label">命主星 1R</span>
            <div className="p-val">
              <strong>{ascPlanet
                ? `${ZH_SYMBOLS[ascLord]||''} · 落${ascHouseName} · ${String(ascSignName).replace(/座$/,'')}座`:
                (ascLord ? `${ZH_SYMBOLS[ascLord]||''}` : '--')}</strong>
            </div>
          </div>

          {/* 三围（围攻 / 围荣 / 围耀）：原版 KIND_COL 配色 + ·凶剧 后缀规则 */}
          <div className="pattern-deck-row">
            <span className="p-label">三围</span>
            <div className="p-val wrap">
              {besg.length ? besg.map((b, i) => (
                <span
                  key={`sg-${i}`}
                  className="badge-pill neutral"
                  style={{ whiteSpace: "nowrap", color: KIND_COL[b.kind] || "inherit", fontWeight: 600 }}
                >
                  {b.kind}{ZH_SYMBOLS[b.target] || b.target}{b.kind === "围攻" && b.severe ? "·凶剧" : ""}
                </span>
              )) : <span className="text-chip">无围攻 / 围荣 / 围耀</span>}
            </div>
          </div>

          {/* 互容 / 接纳 / 先验权力 / 龙脉 / 孤月独明 / 心性·智识 / 职业·主业 /
              强吉木星 / 主宰循环 / 后天凶星 —— 全部来自 buildPatternOverview + toOverviewRows，
              逐行按原版标签与顺序渲染（glyph 用本仓 ZH_SYMBOLS，note 按 good/bad 染色）。 */}
          {ovRows.map((row) => (
            <div className="pattern-deck-row" key={`ov-${row.key}`}>
              <span className="p-label">{row.label}</span>
              <div className="p-val wrap">
                {row.items && row.items.length ? row.items.map((it: any, i: number) => (
                  <span key={`ovi-${i}`} className="ov-item">
                    <span className="ov-glyphs">
                      {(it.parts || []).map((p: any, j: number) => (
                        p && p.g
                          ? <span key={j} className="ov-glyph">{ZH_SYMBOLS[p.g] || p.g}</span>
                          : <span key={j} className="ov-text">{p && p.t}</span>
                      ))}
                    </span>
                    {it.note ? <span className={`ov-note ov-tone-${it.tone || "muted"}`}>{it.note}</span> : null}
                  </span>
                )) : <span className="text-chip">{row.empty || "无"}</span>}
              </div>
            </div>
          ))}
        </div>
      </InfoSection>
    </div>
  );
}
