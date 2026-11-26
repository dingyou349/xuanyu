import React, { useMemo } from "react";
import type { Chart } from "../../types";
import { ZODIAC_SIGNS, PLANET_ZH } from "../../renderers/astro/astroConstants";
import { computeGejuYongShen } from "../../renderers/baziGejuYongShen";

export interface CosmicEssenceBarProps {
  chart: Chart;
  onExploreInsight?: (topic: string) => void;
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
  if (value && typeof value === "object") {
    const v = value as any;
    for (const key of ["longitude", "lon", "lng", "degree"])
      if (typeof v[key] === "number" && Number.isFinite(v[key])) return v[key];
  }
  return null;
}

export function CosmicEssenceBar({ chart, onExploreInsight }: CosmicEssenceBarProps) {
  const r = chart.result as any;

  // 1. 西洋占星模式提取
  const astroEssence = useMemo(() => {
    if (chart.kind !== "astrology") return null;
    const candidates = r?.chart?.objects || r?.planets || {};
    const houses = r?.chart?.houses;

    const findObj = (name: string) => {
      if (!candidates) return null;
      for (const [k, v] of Object.entries(candidates)) {
        const val: any = v;
        if (k === name || val?.name === name || val?.id === name) return val;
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

    let rulerInfo = null;
    if (ascZodiac) {
      const rulerPlanet = ZODIAC_RULERS[ascZodiac.id] || "Mars";
      const rulerObj = findObj(rulerPlanet);
      const rulerDeg = getAngle(rulerObj);
      const rulerZodiac = rulerDeg != null ? getZodiacFromLongitude(rulerDeg) : null;
      rulerInfo = {
        planet: PLANET_ZH[rulerPlanet] || rulerPlanet,
        sign: rulerZodiac ? rulerZodiac.zh : "",
        house: rulerObj?.house ? `${rulerObj.house}宫` : "",
      };
    }

    return {
      sun: sunZodiac ? `${sunZodiac.zh}座 ${sunZodiac.degStr} · ${sun.house ? `${sun.house}宫` : ""}` : null,
      moon: moonZodiac ? `${moonZodiac.zh}座 ${moonZodiac.degStr} · ${moon.house ? `${moon.house}宫` : ""}` : null,
      asc: ascZodiac ? `${ascZodiac.zh}座 ${ascZodiac.degStr}` : null,
      ruler: rulerInfo,
    };
  }, [chart]);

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
      nobles: nobleStars.length ? nobleStars.join(" · ") : "天月二德祥和",
    };
  }, [chart]);

  // 3. 紫微斗数模式提取
  const ziweiEssence = useMemo(() => {
    if (chart.kind !== "ziwei") return null;
    const board = r?.ziwei || r?.board;
    if (!board) return null;

    const mingGong = board.palaces?.find((p: any) => p.name === "命宫");
    const stars = mingGong?.majorStars?.map((s: any) => s.name).join(" ") || "命无主星 (借对宫)";
    const bodyGong = board.palaces?.find((p: any) => p.isBodyPalace || p.body)?.name || "命宫";

    return {
      ming: stars,
      body: `身宫在${bodyGong}`,
      fourHuas: board.fourHuas ? `禄:${board.fourHuas.lu} 权:${board.fourHuas.quan} 科:${board.fourHuas.ke} 忌:${board.fourHuas.ji}` : null,
    };
  }, [chart]);

  if (!astroEssence && !baziEssence && !ziweiEssence) return null;

  return (
    <div className="cosmic-essence-ribbon" role="region" aria-label="命盘核心格局印记速览">
      <div className="cosmic-essence-header">
        <span className="cosmic-essence-badge-eyebrow">COSMIC ESSENCE</span>
        <h4 className="cosmic-essence-title">核心格局与天象印记</h4>
      </div>

      <div className="cosmic-essence-grid">
        {astroEssence && (
          <>
            {astroEssence.sun && (
              <div className="essence-card sun">
                <div className="essence-meta">
                  <span className="essence-label">太阳星座 · 本质自我</span>
                  <strong className="essence-val">{astroEssence.sun}</strong>
                </div>
              </div>
            )}
            {astroEssence.moon && (
              <div className="essence-card moon">
                <div className="essence-meta">
                  <span className="essence-label">月亮星座 · 潜意识本能</span>
                  <strong className="essence-val">{astroEssence.moon}</strong>
                </div>
              </div>
            )}
            {astroEssence.asc && (
              <div className="essence-card asc">
                <div className="essence-meta">
                  <span className="essence-label">上升星座 · 人格面具</span>
                  <strong className="essence-val">{astroEssence.asc}</strong>
                </div>
              </div>
            )}
            {astroEssence.ruler && (
              <div className="essence-card ruler">
                <div className="essence-meta">
                  <span className="essence-label">命主星 · 人生主轴</span>
                  <strong className="essence-val">
                    {astroEssence.ruler.planet} ({astroEssence.ruler.sign} {astroEssence.ruler.house})
                  </strong>
                </div>
              </div>
            )}
          </>
        )}

        {baziEssence && (
          <>
            {baziEssence.dayMaster && (
              <div className="essence-card day-master">
                <span className="essence-icon" aria-hidden="true">✦</span>
                <div className="essence-meta">
                  <span className="essence-label">日主元神 · 秉性本源</span>
                  <strong className="essence-val">{baziEssence.dayMaster}</strong>
                </div>
              </div>
            )}
            {baziEssence.geju && (
              <div className="essence-card geju">
                <div className="essence-meta">
                  <span className="essence-label">定格月令 · 气象格局</span>
                  <strong className="essence-val">{baziEssence.geju}</strong>
                </div>
              </div>
            )}
            {baziEssence.yongShen && (
              <div className="essence-card yongshen">
                <div className="essence-meta">
                  <span className="essence-label">五行趋向 · 喜用扶抑</span>
                  <strong className="essence-val">{baziEssence.yongShen}</strong>
                </div>
              </div>
            )}
            {baziEssence.nobles && (
              <div className="essence-card nobles">
                <div className="essence-meta">
                  <span className="essence-label">吉曜辐辏 · 贵人格局</span>
                  <strong className="essence-val">{baziEssence.nobles}</strong>
                </div>
              </div>
            )}
          </>
        )}

        {ziweiEssence && (
          <>
            <div className="essence-card ziwei-ming">
              <div className="essence-meta">
                <span className="essence-label">命宫主星 · 天命秉性</span>
                <strong className="essence-val">{ziweiEssence.ming}</strong>
              </div>
            </div>
            <div className="essence-card ziwei-body">
              <div className="essence-meta">
                <span className="essence-label">身宫归处 · 后天行事</span>
                <strong className="essence-val">{ziweiEssence.body}</strong>
              </div>
            </div>
            {ziweiEssence.fourHuas && (
              <div className="essence-card ziwei-huas">
                <div className="essence-meta">
                  <span className="essence-label">生年四化 · 契机动力</span>
                  <strong className="essence-val">{ziweiEssence.fourHuas}</strong>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default CosmicEssenceBar;
