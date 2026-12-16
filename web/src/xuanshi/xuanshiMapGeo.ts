/**
 * China GeoJSON registration, SVG fallback projection, and ancient city name utilities for XuanShiMap.
 */

import echarts from "./echartsCore";
import chinaGeo from "../assets/china.geo.json";
import type { MapPointItem } from "./dataService";

export const MAP_MACROS = [
  "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉",
  "三国", "西晋", "东晋", "十六国", "南朝", "北朝", "隋",
  "唐", "五代", "北宋", "南宋", "辽", "金", "西夏", "元", "明",
];

interface GeoGeometryPolygon {
  type: "Polygon";
  coordinates: number[][][];
}
interface GeoGeometryMultiPolygon {
  type: "MultiPolygon";
  coordinates: number[][][][];
}
interface GeoGeometryMultiLineString {
  type: "MultiLineString";
  coordinates: number[][][];
}
interface GeoGeometryOther {
  type: string;
  coordinates?: unknown;
}
type GeoGeometry =
  | GeoGeometryPolygon
  | GeoGeometryMultiPolygon
  | GeoGeometryMultiLineString
  | GeoGeometryOther;

interface GeoFeature {
  properties?: { name?: string };
  geometry?: GeoGeometry | null;
}

interface GeoFeatureCollection {
  type?: string;
  features?: GeoFeature[];
  default?: GeoFeatureCollection;
}

function resolveChinaGeo(): GeoFeatureCollection | null {
  const raw = chinaGeo as unknown as GeoFeatureCollection | null | undefined;
  if (!raw) return null;
  if (Array.isArray(raw.features)) return raw;
  if (raw.default && Array.isArray(raw.default.features)) return raw.default;
  return raw;
}

let _mapRegistered = false;
export function ensureChinaRegistered(): boolean {
  if (_mapRegistered) return true;
  try {
    const CHINA = resolveChinaGeo();
    if (!CHINA || !CHINA.features) return false;
    echarts.registerMap("china", CHINA as unknown as Parameters<typeof echarts.registerMap>[1]);
    _mapRegistered = true;
    return true;
  } catch {
    return false;
  }
}

// 投影中国地理经纬度到 SVG 平面坐标 (viewBox 0 0 900 600)
export function projectLonLat(lon: number, lat: number, w = 900, h = 600): [number, number] {
  const x = 35 + ((lon - 73.0) / 62.5) * (w - 70);
  const y = 30 + ((54.0 - lat) / 36.5) * (h - 60);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

export interface GeoPathFeature {
  name: string;
  paths: string[];
  closed: boolean;
}

export function buildSvgPathsFromGeoJson(): GeoPathFeature[] {
  try {
    const CHINA = resolveChinaGeo();
    if (!CHINA || !Array.isArray(CHINA.features)) return [];

    return CHINA.features.map((f) => {
      const name = f.properties?.name || "";
      const geom = f.geometry;
      if (!geom) return { name, paths: [], closed: false };

      const ringList: number[][][] = [];
      const closed = geom.type === "Polygon" || geom.type === "MultiPolygon";
      if (geom.type === "Polygon") {
        ringList.push(...(geom as GeoGeometryPolygon).coordinates);
      } else if (geom.type === "MultiPolygon") {
        for (const poly of (geom as GeoGeometryMultiPolygon).coordinates) {
          ringList.push(...poly);
        }
      } else if (geom.type === "MultiLineString") {
        ringList.push(...(geom as GeoGeometryMultiLineString).coordinates);
      }

      const paths = ringList
        .map((ring) => {
          let d = "";
          for (let i = 0; i < ring.length; i++) {
            const pt = ring[i];
            const [px, py] = projectLonLat(pt[0], pt[1]);
            d += (i === 0 ? "M" : "L") + `${px},${py}`;
          }
          return d && closed ? d + "Z" : d;
        })
        .filter(Boolean);

      return { name, paths, closed };
    });
  } catch {
    return [];
  }
}

export function getRepresentativeAncientNames(names?: string[], maxCount = 5): string[] {
  if (!names || !names.length) return [];
  const shortNames = names
    .filter(
      (n) =>
        n.length >= 2 &&
        n.length <= 4 &&
        !/宅|井|寺|观|道场|局|殿|池|坊|门|院|市|狱|中|等|系|道|路|山|县|桥|庵|堂/.test(n),
    )
    .sort((a, b) => a.length - b.length);
  const secondary = names.filter((n) => n.length >= 2 && n.length <= 4).sort((a, b) => a.length - b.length);
  const combined = Array.from(new Set([...shortNames, ...secondary, ...names]));
  return combined.slice(0, maxCount);
}

export const cityCount = (city: MapPointItem) => city.count ?? city.events_count ?? 0;

export function cityCoordinates(city: MapPointItem): [number, number] | null {
  const lon = city.lng ?? city.lon;
  return Number.isFinite(lon) && Number.isFinite(city.lat) ? [lon, city.lat] : null;
}
