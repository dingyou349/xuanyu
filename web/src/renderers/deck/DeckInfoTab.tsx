import React from "react";
import { Card } from "@/components/ui/card";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { AspectIcon } from "@/components/shared/AspectIcon";
import { ZodiacIcon } from "@/components/shared/ZodiacIcon";
import { ZH_NAMES, ZH_SYMBOLS, ZODIAC_NAMES } from "./astroDeckConstants";
import {
  buildPatternOverview,
  toOverviewRows,
} from "../../ai/original/astro/astroPatternOverview";
import { AstroMsgCN } from "../astro/astroClassicalBridge";
import {
  asNullableRecord,
  asRecord,
  type AstroHouseLike,
  type AstroRawObjectLike,
  type AstroRecord,
} from "../astro/astroTypes";

const KIND_COL: Record<string, string> = {
  围攻: "var(--xy-danger)",
  围荣: "var(--xy-gold)",
  围耀: "var(--xy-accent)",
};

function onlyRulExaltEnabled(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const raw = window.localStorage.getItem("globalSetup");
    if (!raw) return false;
    const setup = asNullableRecord(JSON.parse(raw));
    return !!(setup && (setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true));
  } catch {
    return false;
  }
}

interface OverviewPart {
  g?: string;
  t?: string;
}

interface OverviewItem {
  parts?: OverviewPart[];
  note?: string;
  tone?: string;
}

interface OverviewRow {
  key: string;
  label: string;
  items?: OverviewItem[];
  empty?: string;
}

interface BesiegementItem {
  kind: string;
  target: string;
  severe?: boolean;
}

export interface DeckInfoTabProps {
  chartData: unknown;
  referenceLayout?: boolean;
  natalLayout?: boolean;
  params: AstroRecord;
  zodiacal: string;
  hsys: string;
  dayerStar: string;
  timerStar: string;
  ascLord: string;
  houses: AstroHouseLike[];
  planets: AstroRawObjectLike[];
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
  surroundItems: Array<{ tag: string; desc: string }>;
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
}: DeckInfoTabProps) {
  const ascPlanet = planets.find((p) => (p.id || p.name) === ascLord);
  const house = ascPlanet?.house;
  const houseKey = typeof house === "number" ? `House${house}` : String(house ?? "");
  const ascHouseName = house == null || house === "" ? "?" : AstroMsgCN[houseKey] || String(house);
  const ascSignName = ascPlanet?.sign ? ZODIAC_NAMES[ascPlanet.sign] || ascPlanet.sign : "--";

  const chartEnvelope = asRecord(chartData);
  const result = asRecord(chartEnvelope.result);
  const resultParams = asRecord(result.params);
  const hasResultParams = Boolean(asNullableRecord(result.params));
  const chartName = resultParams.name || (referenceLayout ? "本命盘" : chartEnvelope.name || "本命盘");
  const birthText = resultParams.birth || (referenceLayout ? "" :
    (params.date && params.time ? `${params.date} ${params.time}` : ""));
  const placeText = resultParams.pos || params.cityName || params.place || (referenceLayout ? "未命名地点" : "");
  const zoneText = referenceLayout && hasResultParams ? resultParams.zone : params.zone || resultParams.zone || "";
  const hsysFallback = (houses && houses[0] && houses[0].hsysFallback) || null;
  const dash = (v: unknown) => (v === undefined || v === null || v === "" ? "--" : String(v));
  const basicInfo = [
    { label: "名称", value: chartName, wide: true },
    { label: "出生时间", value: birthText, wide: true },
    { label: "地点", value: placeText || "未命名地点" },
    { label: "时区", value: zoneText },
    { label: "黄道", value: zodiacal },
    { label: "宫位制", value: hsys },
  ];

  const perchart = asRecord(result.chart);
  let ovRows: OverviewRow[] = [];
  try {
    ovRows = toOverviewRows(
      buildPatternOverview(perchart, result, { onlyRulExalt: onlyRulExaltEnabled() }),
    ) as OverviewRow[];
  } catch {
    ovRows = [];
  }
  const surround = asRecord(result.surround);
  const besg: BesiegementItem[] = Array.isArray(surround.besiegement) ? (surround.besiegement as BesiegementItem[]) : [];

  return (
    <div className="deck-tab-content deck-info-pane">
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

      <InfoSection title="主星" asCard={natalLayout} className="mt-3">
        <div className="pc-lords-kv-row">
          <div className="lord-kv-pill">
            <span className="k">日主星</span>
            <strong className="v">{dayerStar ? (ZH_NAMES[dayerStar] || dayerStar) : "--"}</strong>
          </div>
          <div className="lord-kv-pill">
            <span className="k">时主星</span>
            <strong className="v">{timerStar ? (ZH_NAMES[timerStar] || timerStar) : "--"}</strong>
          </div>
        </div>
      </InfoSection>

      <InfoSection title="格局速览" asCard={natalLayout} className="mt-3">
        <div className="pc-pattern-deck-box">
          <div className="pattern-deck-row astro-deck-asc-lord">
            <span className="p-label">命主星 1R</span>
            <div className="p-val">
              <strong className="inline-flex items-center gap-1">
                {ascPlanet ? (
                  <>
                    <PlanetIcon planet={ascLord} size="1.05em" fallback={ZH_SYMBOLS[ascLord] || ""} />
                    <span> · 落{ascHouseName} · </span>
                    <ZodiacIcon sign={ascSignName} size="1em" />
                    <span>{String(ascSignName).replace(/座$/, "")}座</span>
                  </>
                ) : ascLord ? (
                  <PlanetIcon planet={ascLord} size="1.05em" fallback={ZH_SYMBOLS[ascLord] || ""} />
                ) : (
                  "--"
                )}
              </strong>
            </div>
          </div>

          <div className="pattern-deck-row">
            <span className="p-label">三围</span>
            <div className="p-val wrap">
              {besg.length ? besg.map((b, i) => (
                <span
                  key={`sg-${i}`}
                  className="badge-pill neutral inline-flex items-center gap-1"
                  style={{ whiteSpace: "nowrap", color: KIND_COL[b.kind] || "inherit", fontWeight: 600 }}
                >
                  <span>{b.kind}</span>
                  <PlanetIcon planet={b.target} size="1em" fallback={ZH_SYMBOLS[b.target] || b.target} />
                  {b.kind === "围攻" && b.severe ? <span>·凶剧</span> : null}
                </span>
              )) : <span className="text-chip">无围攻 / 围荣 / 围耀</span>}
            </div>
          </div>

          {ovRows.map((row) => (
            <div className="pattern-deck-row" key={`ov-${row.key}`}>
              <span className="p-label">{row.label}</span>
              <div className="p-val wrap">
                {row.items && row.items.length ? row.items.map((it, i) => (
                  <span key={`ovi-${i}`} className="ov-item">
                    <span className="ov-glyphs">
                      {(it.parts || []).map((p, j) => (
                        p && p.g
                          ? <span key={j} className="ov-glyph">
                              <PlanetIcon
                                planet={p.g}
                                size="1.05em"
                                fallback={<AspectIcon aspect={p.g} size="1em" fallback={ZH_SYMBOLS[p.g] || p.g} />}
                              />
                            </span>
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
