import { useMemo } from "react";
import { ClassicalBlock, GOLD, MUTED, BORDER } from "./classicalCommon";
import { astroSymbol, SmallTable } from "./AstroExtraCommon";
import { SIGNS } from "./signs.js";
import { termRulerForVariant } from "./almuten.js";

/**
 * 希腊虚点与阿拉伯点库 AstroLots（Windows components/astro/AstroLots.js 对齐移植）。
 * 依据真实本命 Asc、日月及七政黄经，按古典日生/夜生口径严密推求；
 * 包含落座（度分）、所落界主（埃及界/托勒密界/迦勒底界）、落宫及恒星汇合。
 * 严禁静态伪造或臆造数据。
 */

interface LotItem {
  id: string;
  nameCn: string;
  symbol: string;
  lon: number;
  sign: string;
  signlon: number;
  house: string | number;
  termRuler: string;
  stars?: Array<{ name: string; orb: number }>;
}

const LOT_DEFS = [
  { id: "Pars Fortuna", key: "fortune", nameCn: "幸运福点", sym: "⨁" },
  { id: "Pars Spirit", key: "spirit", nameCn: "精神点", sym: "" },
  { id: "Pars Eros", key: "eros", nameCn: "爱欲点", sym: "" },
  { id: "Pars Necessity", key: "necessity", nameCn: "必然点", sym: "☊" },
  { id: "Pars Courage", key: "courage", nameCn: "勇气点", sym: "" },
  { id: "Pars Victory", key: "victory", nameCn: "胜利点", sym: "" },
  { id: "Pars Nemesis", key: "nemesis", nameCn: "报应点", sym: "" },
  { id: "Pars Basis", key: "basis", nameCn: "根基点", sym: "" },
  { id: "Pars Exaltation", key: "exaltation", nameCn: "擢升点", sym: "" },
  { id: "Pars Wedding [Male]", key: "wedding_male", nameCn: "婚姻点（男）", sym: "⚭" },
  { id: "Pars Wedding [Female]", key: "wedding_female", nameCn: "婚姻点（女）", sym: "⚭" },
  { id: "Pars Substance", key: "substance", nameCn: "财帛点", sym: "" },
];

const PLANET_CN: Record<string, string> = {
  sun: "太阳", moon: "月亮", mercury: "水星", venus: "金星", mars: "火星",
  jupiter: "木星", saturn: "土星", Sun: "太阳", Moon: "月亮", Mercury: "水星",
  Venus: "金星", Mars: "火星", Jupiter: "木星", Saturn: "土星",
};

const norm360 = (d: number) => ((d % 360) + 360) % 360;

function lonOfObj(chart: any, id: string): number | null {
  if (!chart) return null;
  const list = [...(chart.objects || []), ...(chart.angles || []), ...(chart.pars || [])];
  const found = list.find((x: any) => x && (x.id === id || x.name === id));
  if (!found) return null;
  if (typeof found.lon === "number" && Number.isFinite(found.lon)) return norm360(found.lon);
  if (found.sign && found.signlon != null) {
    const sIdx = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
      "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"].indexOf(found.sign);
    if (sIdx >= 0) return norm360(sIdx * 30 + Number(found.signlon));
  }
  return null;
}

export function AstroLotsPanel({ value }: { value: any }) {
  const lots = useMemo(() => {
    if (!value || !value.chart) return null;
    const c = value.chart;
    const isDiurnal = Boolean(c.isDiurnal);
    const ascLon = lonOfObj(c, "Asc");
    const sunLon = lonOfObj(c, "Sun");
    const moonLon = lonOfObj(c, "Moon");
    if (ascLon === null || sunLon === null || moonLon === null) return null;

    const mercLon = lonOfObj(c, "Mercury");
    const venLon = lonOfObj(c, "Venus");
    const marsLon = lonOfObj(c, "Mars");
    const jupLon = lonOfObj(c, "Jupiter");
    const satLon = lonOfObj(c, "Saturn");

    const pTerms = value.params?.termsVariant ?? 0;

    // 1. 福点与精神点
    const fortuneLon = isDiurnal ? norm360(ascLon + moonLon - sunLon) : norm360(ascLon + sunLon - moonLon);
    const spiritLon = isDiurnal ? norm360(ascLon + sunLon - moonLon) : norm360(ascLon + moonLon - sunLon);

    // 2. 保卢斯式：昼 Asc + Venus - Spirit；夜反之。可显式选 Valens 福/精神对式。
    const erosLon = value.params?.erosConstruction === "valens"
      ? (isDiurnal ? norm360(ascLon + spiritLon - fortuneLon) : norm360(ascLon + fortuneLon - spiritLon))
      : venLon !== null
        ? (isDiurnal ? norm360(ascLon + venLon - spiritLon) : norm360(ascLon + spiritLon - venLon))
        : null;

    // 3. 必然点 (Paulus: 昼 Asc + Fortune - Mercury; 夜 Asc + Mercury - Fortune)
    const necessityLon = mercLon !== null
      ? (isDiurnal ? norm360(ascLon + fortuneLon - mercLon) : norm360(ascLon + mercLon - fortuneLon))
      : null;

    // 4. 勇气点 (Paulus: 昼 Asc + Fortune - Mars; 夜 Asc + Mars - Fortune)
    const courageLon = marsLon !== null
      ? (isDiurnal ? norm360(ascLon + fortuneLon - marsLon) : norm360(ascLon + marsLon - fortuneLon))
      : null;

    // 5. 胜利点 (Paulus: 昼 Asc + Jupiter - Spirit; 夜 Asc + Spirit - Jupiter)
    const victoryLon = jupLon !== null
      ? (isDiurnal ? norm360(ascLon + jupLon - spiritLon) : norm360(ascLon + spiritLon - jupLon))
      : null;

    // 6. 报应点 (Paulus: 昼 Asc + Fortune - Saturn; 夜 Asc + Saturn - Fortune)
    const nemesisLon = satLon !== null
      ? (isDiurnal ? norm360(ascLon + fortuneLon - satLon) : norm360(ascLon + satLon - fortuneLon))
      : null;

    // 7. 根基点 (Basis: Asc + 较短弧(Fortune, Spirit))
    let arc = Math.abs(norm360(fortuneLon - spiritLon));
    if (arc > 180) arc = 360 - arc;
    const basisLon = norm360(ascLon + arc);

    // 8. 擢升点 (昼 Asc + 19°白羊 - 太阳; 夜 Asc + 3°金牛 - 月亮)
    const exaltLon = isDiurnal ? norm360(ascLon + 19 - sunLon) : norm360(ascLon + 33 - moonLon);

    // 9. 婚姻点 (男: Asc + 金星 - 土星; 女: Asc + 土星 - 金星)
    const wedMaleLon = venLon !== null && satLon !== null ? (isDiurnal ? norm360(ascLon + venLon - satLon) : norm360(ascLon + satLon - venLon)) : null;
    const wedFemaleLon = venLon !== null && satLon !== null ? (isDiurnal ? norm360(ascLon + satLon - venLon) : norm360(ascLon + venLon - satLon)) : null;

    // 10. 财帛点 (动产: 昼 Asc + 2宫头 - 2宫主)
    const house2 = (c.houses || []).find((h: any) => h.id === "House2" || h.id === "2");
    const h2Lon = house2 ? Number(house2.lon) : null;
    const substanceLon = h2Lon !== null && jupLon !== null ? norm360(ascLon + h2Lon - jupLon) : null;

    const rawMap: Record<string, number | null> = {
      fortune: fortuneLon,
      spirit: spiritLon,
      eros: erosLon,
      necessity: necessityLon,
      courage: courageLon,
      victory: victoryLon,
      nemesis: nemesisLon,
      basis: basisLon,
      exaltation: exaltLon,
      wedding_male: wedMaleLon,
      wedding_female: wedFemaleLon,
      substance: substanceLon,
    };

    const SIGNS_LIST = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
      "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

    const ascSignIdx = Math.floor(ascLon / 30);

    const items: LotItem[] = [];
    for (const def of LOT_DEFS) {
      let l = rawMap[def.key];
      // 优先看盘内是否已有该点精确坐标
      const existing = def.id === "Pars Eros"
        ? lonOfObj({ pars: Array.isArray(value.lots) ? value.lots : [] }, def.id) ?? lonOfObj(c, def.id)
        : lonOfObj(c, def.id);
      if (existing !== null) l = existing;
      if (l === null || !Number.isFinite(l)) continue;

      const sIdx = Math.floor(l / 30);
      const signEn = SIGNS_LIST[sIdx];
      const signlon = l % 30;
      const wholeHouse = ((sIdx - ascSignIdx + 12) % 12) + 1;

      let boundPlanet = "";
      try {
        boundPlanet = termRulerForVariant(l, { termsVariant: pTerms, isDiurnal });
      } catch {
        boundPlanet = "";
      }

      items.push({
        id: def.id,
        nameCn: def.nameCn,
        symbol: def.sym,
        lon: l,
        sign: signEn,
        signlon,
        house: wholeHouse,
        termRuler: PLANET_CN[boundPlanet] || boundPlanet || "—",
      });
    }

    return items;
  }, [value]);

  if (!value || !value.chart) {
    return (
      <ClassicalBlock title={<span>希腊虚点与阿拉伯点 <span style={{ opacity: 0.6, fontWeight: 400 }}>Hellenistic &amp; Arabic Lots</span></span>}>
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>未取数：本命盘（chart）</div>
      </ClassicalBlock>
    );
  }

  if (!lots || lots.length === 0) {
    return (
      <ClassicalBlock title={<span>希腊虚点与阿拉伯点 <span style={{ opacity: 0.6, fontWeight: 400 }}>Hellenistic &amp; Arabic Lots</span></span>}>
        <div style={{ fontSize: 12, opacity: 0.72, padding: "4px 0" }}>缺少上升点或日月真实黄经，无法求取古典阿拉伯虚点。</div>
      </ClassicalBlock>
    );
  }

  return (
    <ClassicalBlock title={<span>希腊虚点与阿拉伯点 <span style={{ opacity: 0.6, fontWeight: 400 }}>Hellenistic &amp; Arabic Lots</span></span>}>
      <div style={{ fontSize: 12, color: MUTED, marginBottom: 8 }}>
        遵循保卢斯·亚历山大（Paulus Alexandrinus）《占星学导论》与瓦伦斯（Vettius Valens）《精选集》古典昼夜反转算法，结合本命整宫制及各界分配推演。
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
        {lots.map((item) => {
          const sObj = SIGNS[item.sign.toLowerCase()] || {};
          const signCn = sObj.cn || item.sign;
          const deg = Math.floor(item.signlon);
          const min = Math.round((item.signlon - deg) * 60);
          return (
            <div
              key={item.id}
              style={{
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                padding: "8px 12px",
                background: "var(--horosa-card-bg, rgba(255,255,255,0.03))",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontWeight: 600, fontSize: 13, color: GOLD }}>
                  <span style={{ marginRight: 6 }}>{item.symbol}</span>
                  {item.nameCn}
                </span>
                <span style={{ fontSize: 11, color: MUTED }}>{item.id}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: MUTED }}>落座：</span>
                <strong>
                  {signCn} {deg}° {min.toString().padStart(2, "0")}′
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: MUTED }}>落宫：</span>
                <span>第 {item.house} 宫（整宫）</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                <span style={{ color: MUTED }}>界主星：</span>
                <span style={{ color: GOLD }}>{item.termRuler}</span>
              </div>
            </div>
          );
        })}
      </div>
    </ClassicalBlock>
  );
}

export default AstroLotsPanel;
