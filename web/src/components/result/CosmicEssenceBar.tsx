import "@/styles/modules/result/cosmic-essence.css";
import React, { useMemo } from "react";
import type { Chart } from "../../types";
import { ZodiacIcon } from "../shared/ZodiacIcon";
import { ZODIAC_SIGNS, PLANET_ZH } from "../../renderers/astro/astroConstants";
import { computeGejuYongShen } from "../../renderers/bazi/baziGejuYongShen";
import type { BaZiFourColumns, BaZiPillarNode } from "../../renderers/bazi/baziTypes";
import type { WuxingStrengthResult } from "../../renderers/bazi/baziWuxing";

export interface CosmicEssenceBarProps {
  chart: Chart;
}

interface CosmicBaziPillar extends BaZiPillarNode {
  gan?: string;
  shensha?: string[];
}

interface CosmicBaziFourColumns extends BaZiFourColumns {
  year?: CosmicBaziPillar;
  month?: CosmicBaziPillar;
  day?: CosmicBaziPillar;
  hour?: CosmicBaziPillar;
}

interface CosmicZiweiStar {
  name?: string;
}

interface CosmicZiweiPalace {
  name?: string;
  majorStars?: CosmicZiweiStar[];
  isBodyPalace?: boolean;
  body?: boolean;
}

interface CosmicZiweiBoard {
  palaces?: CosmicZiweiPalace[];
  fourHuas?: {
    lu?: string;
    quan?: string;
    ke?: string;
    ji?: string;
  };
}

interface CosmicResultShape {
  chart?: {
    objects?: Record<string, unknown> | unknown[];
    houses?: unknown[];
  };
  planets?: Record<string, unknown> | unknown[];
  bazi?: {
    fourColumns?: CosmicBaziFourColumns;
    wuxing?: WuxingStrengthResult;
  };
  ziwei?: CosmicZiweiBoard;
  board?: CosmicZiweiBoard;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

// Classical planetary rulership for the 12 zodiac signs
const ZODIAC_RULERS: Record<string, string> = {
  Aries: "Mars",
  Taurus: "Venus",
  Gemini: "Mercury",
  Cancer: "Moon",
  Leo: "Sun",
  Virgo: "Mercury",
  Libra: "Venus",
  Scorpio: "Pluto", // or Mars in traditional
  Sagittarius: "Jupiter",
  Capricorn: "Saturn",
  Aquarius: "Uranus", // or Saturn
  Pisces: "Neptune", // or Jupiter
};

function getZodiacFromLongitude(deg: number) {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.floor(norm / 30);
  const sign = ZODIAC_SIGNS[idx] || ZODIAC_SIGNS[0];
  const offset = norm % 30;
  const degInt = Math.floor(offset);
  const minInt = Math.floor((offset - degInt) * 60);
  return {
    ...sign,
    deg: degInt,
    min: minInt,
    degStr: `${degInt}°${String(minInt).padStart(2, "0")}'`,
  };
}

function getAngle(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const v = asRecord(value);
  if (v) {
    for (const key of ["longitude", "lon", "lng", "degree"]) {
      const candidate = v[key];
      if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    }
  }
  return null;
}

export function CosmicEssenceBar({ chart }: CosmicEssenceBarProps) {
  const r = asRecord(chart.result) as CosmicResultShape | null;

  // 1. 西洋占星模式提取
  const astroEssence = useMemo(() => {
    if (chart.kind !== "astrology") return null;
    const candidates = r?.chart?.objects || r?.planets || {};
    const houses = r?.chart?.houses;

    const findObj = (name: string): unknown => {
      if (!candidates || typeof candidates !== "object") return null;
      for (const [k, v] of Object.entries(candidates)) {
        const val = asRecord(v);
        if (k === name || val?.name === name || val?.id === name) return v;
      }
      return null;
    };

    const sun = findObj("Sun");
    const moon = findObj("Moon");
    const asc = findObj("Asc") || findObj("ASC") || (houses && houses[0]);

    if (!sun && !moon && !asc) return null;

    const sunDeg = getAngle(sun);
    const moonDeg = getAngle(moon);
    const ascDeg = getAngle(asc);

    const sunZodiac = sunDeg != null ? getZodiacFromLongitude(sunDeg) : null;
    const moonZodiac = moonDeg != null ? getZodiacFromLongitude(moonDeg) : null;
    const ascZodiac = ascDeg != null ? getZodiacFromLongitude(ascDeg) : null;

    const formatHouseCn = (rawHouse: unknown): string => {
      if (rawHouse == null || rawHouse === "") return "";
      const digits = String(rawHouse).replace(/[^0-9]/g, "");
      return digits ? `第${digits}宫` : `${rawHouse}宫`;
    };

    let rulerInfo = null;
    if (ascZodiac) {
      const rulerPlanet = ZODIAC_RULERS[ascZodiac.id] || "Mars";
      const rulerObj = findObj(rulerPlanet);
      const rulerDeg = getAngle(rulerObj);
      const rulerZodiac = rulerDeg != null ? getZodiacFromLongitude(rulerDeg) : null;
      rulerInfo = {
        planet: PLANET_ZH[rulerPlanet] || rulerPlanet,
        sign: rulerZodiac ? rulerZodiac.zh : "",
        house: formatHouseCn(asRecord(rulerObj)?.house),
      };
    }

    const sunHouseText = formatHouseCn(asRecord(sun)?.house);
    const moonHouseText = formatHouseCn(asRecord(moon)?.house);

    return {
      sun: sunZodiac ? `${sunZodiac.zh}座 ${sunZodiac.degStr}${sunHouseText ? ` · ${sunHouseText}` : ""}` : null,
      sunSignId: sunZodiac?.id ?? null,
      moon: moonZodiac ? `${moonZodiac.zh}座 ${moonZodiac.degStr}${moonHouseText ? ` · ${moonHouseText}` : ""}` : null,
      moonSignId: moonZodiac?.id ?? null,
      asc: ascZodiac ? `${ascZodiac.zh}座 ${ascZodiac.degStr}` : null,
      ascSignId: ascZodiac?.id ?? null,
      ruler: rulerInfo,
    };
  }, [chart, r]);

  // 2. 八字模式提取
  const baziEssence = useMemo(() => {
    if (chart.kind !== "bazi") return null;
    const four = r?.bazi?.fourColumns;
    if (!four) return null;

    const dayMaster = four.day?.gan || "";
    const wuxingStat = r?.bazi?.wuxing;
    const gejuData = computeGejuYongShen(four, wuxingStat);

    const ganWuxingMap: Record<string, string> = {
      甲: "阳木 · 栋梁之材",
      乙: "阴木 · 花木柔藤",
      丙: "阳火 · 太阳普照",
      丁: "阴火 · 星烛炉火",
      戊: "阳土 · 城墙厚德",
      己: "阴土 · 田园生润",
      庚: "阳金 · 刚健利器",
      辛: "阴金 · 珠玉清秀",
      壬: "阳水 · 汪洋奔流",
      癸: "阴水 · 雨露润物",
    };

    const geName = gejuData?.geju?.name || "正格推演";
    const yongXi = gejuData?.yongshen?.xi?.length
      ? `喜 ${gejuData.yongshen.xi.join("、")}`
      : "";
    const yongJi = gejuData?.yongshen?.ji?.length
      ? `忌 ${gejuData.yongshen.ji.join("、")}`
      : "";

    // Shensha highlights
    const rawShensha = [
      ...(four.year?.shensha || []),
      ...(four.month?.shensha || []),
      ...(four.day?.shensha || []),
      ...(four.hour?.shensha || []),
    ];
    const nobleStars = Array.from(new Set(rawShensha.filter((s: string) =>
      ["天乙贵人", "文昌贵人", "太极贵人", "月德贵人", "天德贵人", "国印贵人", "福星贵人", "将星", "金舆", "天医"].some(n => s.includes(n))
    ))).slice(0, 3);

    return {
      dayMaster: dayMaster ? `${dayMaster} (${ganWuxingMap[dayMaster] || "日主"})` : null,
      geju: geName,
      yongShen: [yongXi, yongJi].filter(Boolean).join(" · ") || "取五行中和平衡",
      nobles: nobleStars.length ? nobleStars.join(" · ") : null,
    };
  }, [chart, r]);

  // 3. 紫微斗数模式提取
  const ziweiEssence = useMemo(() => {
    if (chart.kind !== "ziwei") return null;
    const board = r?.ziwei || r?.board;
    if (!board) return null;

    const mingGong = board.palaces?.find((p) => p.name === "命宫");
    const stars = mingGong?.majorStars?.map((s) => s.name).join(" ") || "命无主星 (借对宫)";
    const bodyGong = board.palaces?.find((p) => p.isBodyPalace || p.body)?.name || "命宫";

    return {
      ming: stars,
      body: `身宫在${bodyGong}`,
      fourHuas: board.fourHuas ? `禄:${board.fourHuas.lu} 权:${board.fourHuas.quan} 科:${board.fourHuas.ke} 忌:${board.fourHuas.ji}` : null,
    };
  }, [chart, r]);

  if (!astroEssence && !baziEssence && !ziweiEssence) return null;

  const cards: Array<{ key: string; className: string; label: string; value: string; signId?: string | null; icon?: string }> = [
    ...(astroEssence?.sun ? [{ key: "sun", className: "sun", label: "太阳星座 · 本质自我", value: astroEssence.sun, signId: astroEssence.sunSignId }] : []),
    ...(astroEssence?.moon ? [{ key: "moon", className: "moon", label: "月亮星座 · 潜意识本能", value: astroEssence.moon, signId: astroEssence.moonSignId }] : []),
    ...(astroEssence?.asc ? [{ key: "asc", className: "asc", label: "上升星座 · 人格面具", value: astroEssence.asc, signId: astroEssence.ascSignId }] : []),
    ...(astroEssence?.ruler ? [{ key: "ruler", className: "ruler", label: "命主星 · 人生主轴", value: `${astroEssence.ruler.planet} (${astroEssence.ruler.sign} ${astroEssence.ruler.house})` }] : []),
    ...(baziEssence?.dayMaster ? [{ key: "day-master", className: "day-master", label: "日主元神 · 秉性本源", value: baziEssence.dayMaster, icon: "✦" }] : []),
    ...(baziEssence?.geju ? [{ key: "geju", className: "geju", label: "定格月令 · 气象格局", value: baziEssence.geju }] : []),
    ...(baziEssence?.yongShen ? [{ key: "yongshen", className: "yongshen", label: "五行趋向 · 喜用扶抑", value: baziEssence.yongShen }] : []),
    ...(baziEssence?.nobles ? [{ key: "nobles", className: "nobles", label: "吉曜辐辏 · 贵人格局", value: baziEssence.nobles }] : []),
    ...(ziweiEssence ? [
      { key: "ziwei-ming", className: "ziwei-ming", label: "命宫主星 · 天命秉性", value: ziweiEssence.ming },
      { key: "ziwei-body", className: "ziwei-body", label: "身宫归处 · 后天行事", value: ziweiEssence.body },
      ...(ziweiEssence.fourHuas ? [{ key: "ziwei-huas", className: "ziwei-huas", label: "生年四化 · 契机动力", value: ziweiEssence.fourHuas }] : []),
    ] : []),
  ];

  return (
    <div className="cosmic-essence-ribbon" role="region" aria-label="命盘核心格局印记速览">
      <div className="cosmic-essence-header">
        <span className="cosmic-essence-badge-eyebrow">格局速览</span>
        <h4 className="cosmic-essence-title">核心格局与天象印记</h4>
      </div>

      <div className="cosmic-essence-grid">
        {cards.map((card) => (
          <div key={card.key} className={`essence-card ${card.className}`}>
            {card.signId ? <ZodiacIcon sign={card.signId} variant="medallion" tone="element" size={28} /> : null}
            {card.icon ? <span className="essence-icon" aria-hidden="true">{card.icon}</span> : null}
            <div className="essence-meta">
              <span className="essence-label">{card.label}</span>
              <strong className="essence-val">{card.value}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

