import { object } from "../../utils/resultValue";
import { readRealPlacement, realProjectionFallsBack } from "../../platform/geomancy/projection";

export const PLANETS: Record<string, { glyph: string; label: string }> = {
  Sun: { glyph: "☉", label: "太阳" }, Moon: { glyph: "☾", label: "太阴" },
  Mercury: { glyph: "☿", label: "水星" }, Venus: { glyph: "♀", label: "金星" },
  Mars: { glyph: "♂", label: "火星" }, Jupiter: { glyph: "♃", label: "木星" },
  Saturn: { glyph: "♄", label: "土星" }, NorthNode: { glyph: "☊", label: "北交点" },
  SouthNode: { glyph: "☋", label: "南交点" },
};
export const textValue = (value: unknown) => typeof value === "string" ? value : "";
const validHouse = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 12;
export type GeoMancyHouse = Record<string, unknown> & { house: number };
export interface GeoMancyHouseData {
  houses: GeoMancyHouse[];
  rtl: boolean;
  planets: Map<number, string[]>;
  points: (house: number) => string[];
}
export const planetLabel = (name: string) => PLANETS[name]?.label || name;

/** One validated source for all twelve-house layouts; never fall back to the catalog. */
export function readGeoMancyHouseData(reading: Record<string, unknown>): GeoMancyHouseData | null {
  const raw = Array.isArray(reading.houses) ? reading.houses.map(object) : [];
  const numbers = raw.map((house) => house.house);
  if (raw.length !== 12 || numbers.some((n) => !validHouse(n)) || new Set(numbers).size !== 12) return null;
  const houses = raw.map((h) => ({ ...h, house: h.house as number })).sort((a, b) => a.house - b.house);
  const settings = object(reading.settings);
  const planets = new Map<number, string[]>();
  const appendPlanet = (house: unknown, name: string) => {
    if (!validHouse(house)) return;
    const current = planets.get(house) || [];
    if (!current.includes(name)) current.push(name);
    planets.set(house, current);
  };
  if (settings.house_projection === "astro_from_chart" || realProjectionFallsBack(reading)) {
    Object.entries(object(reading.planetPlacement)).forEach(([name, values]) => {
      if (Array.isArray(values)) values.forEach((house) => appendPlanet(house, name));
    });
  } else if (settings.house_projection === "astro_bytwelves") {
    Object.entries(object(reading.planetPlacementByTwelves)).forEach(([name, house]) => appendPlanet(house, name));
  } else if (settings.house_projection === "real_ephemeris") {
    Object.entries(readRealPlacement(reading) || {}).forEach(([name, house]) => appendPlanet(house, name));
  }
  const greek = object(object(reading.technique).greek_points);
  const points = (house: number) => [greek.fortune_house === house ? "福点" : "", greek.spirit_house === house ? "灵点" : ""].filter(Boolean);
  return { houses, rtl: settings.direction === "RTL", planets, points };
}

export function GeoMancyHouseDataTable({ data, label, displayNames = false }: { data: GeoMancyHouseData; label: string; displayNames?: boolean }) {
  return <div className="xy-geomancy-visually-hidden">
    <table aria-label={label}>
      <thead><tr><th>宫位</th><th>星座</th><th>图形</th><th>指示</th><th>落星</th><th>福灵点</th></tr></thead>
      <tbody>{data.houses.map((h) => {
        const fig = object(h.figure), roles = Array.isArray(h.roles) ? h.roles : [];
        return <tr key={h.house}><th scope="row">第 {h.house} 宫</th><td>{textValue(h.signZh) || textValue(h.sign) || "—"}</td>
          <td>{(displayNames && textValue(fig.displayName)) || textValue(fig.nameZh) || textValue(fig.nameEn) || "—"}</td>
          <td>{[roles.includes("querent") ? "问者" : "", roles.includes("quesited") ? "所问" : ""].filter(Boolean).join("、") || "—"}</td>
          <td>{(data.planets.get(h.house) || []).map(planetLabel).join("、") || "—"}</td><td>{data.points(h.house).join("、") || "—"}</td></tr>;
      })}</tbody>
    </table>
  </div>;
}
