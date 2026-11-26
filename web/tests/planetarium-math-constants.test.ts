import { describe, it, expect } from "vitest";
import { northBasedAzimuth, skyPositionText } from "../src/planetarium/planetariumFormatters";
import {
  degToRad,
  radToDeg,
  normalizeDegrees,
  normalizeAzimuth,
  clamp,
  shortestArcDeg,
  calibBlendFactor,
  starTemperatureColor,
  inverseRefractionDeg,
  skyDirectionFromVector,
  horizontalToEquatorial,
  equatorialToEcliptic,
  angularSeparationDeg,
  parseGeoDegree,
  observerFromFields,
  observerFromData,
  easeInOutCubic,
  lerpNumber,
  formatDeg,
  formatNumber,
  su28SequenceIndex,
} from "../src/planetarium/planetariumMath";
import {
  SKY_RADIUS,
  BODY_RADIUS,
  STAR_RADIUS,
  LINE_RADIUS,
  BODY_LABELS,
  BODY_ENGLISH_LABELS,
  BODY_COLOR_RGB,
  SU28_SEQUENCE,
  STAR_MAG_LIMIT_MIN,
  STAR_MAG_LIMIT_MAX,
  DEFAULT_LAYERS,
  LAYER_GROUPS,
} from "../src/planetarium/planetariumConstants";

describe("planetariumConstants", () => {
  it("按 v3.15 统一显示北起方位，并保留后端南起坐标", () => {
    expect([180, 270, 0, 90].map(northBasedAzimuth)).toEqual([0, 90, 180, 270]);
    expect(northBasedAzimuth(null)).toBeNull();
    expect(northBasedAzimuth("")).toBeNull();
    const item = { altitudeAppa: 12, azimuth: 303.09 };
    expect(skyPositionText(item)).toBe("高度 12° · 方位 123.09°");
    expect(item.azimuth).toBe(303.09);
  });
  it("defines standard celestial sphere radii hierarchy", () => {
    expect(SKY_RADIUS).toBeGreaterThan(BODY_RADIUS);
    expect(BODY_RADIUS).toBeGreaterThan(STAR_RADIUS);
    expect(STAR_RADIUS).toBeGreaterThan(LINE_RADIUS);
  });

  it("contains bilingual labels and RGB color vectors for all primary bodies", () => {
    const bodies = ["Sun", "Moon", "Mars", "Jupiter", "Saturn", "Venus", "Mercury"];
    for (const b of bodies) {
      expect(BODY_LABELS[b as keyof typeof BODY_LABELS]).toBeDefined();
      expect(BODY_ENGLISH_LABELS[b as keyof typeof BODY_ENGLISH_LABELS]).toBeDefined();
      const rgb = BODY_COLOR_RGB[b as keyof typeof BODY_COLOR_RGB];
      expect(rgb).toHaveLength(3);
      expect(rgb[0]).toBeGreaterThanOrEqual(0);
      expect(rgb[0]).toBeLessThanOrEqual(1);
    }
  });

  it("defines 28 lunar mansions in canonical order starting with Jiao", () => {
    expect(SU28_SEQUENCE).toHaveLength(28);
    expect(SU28_SEQUENCE[0]).toBe("角");
    expect(SU28_SEQUENCE[27]).toBe("轸");
  });

  it("has valid star magnitude bounds and default layers", () => {
    expect(STAR_MAG_LIMIT_MIN).toBe(1.0);
    expect(STAR_MAG_LIMIT_MAX).toBe(6.5);
    expect(DEFAULT_LAYERS.bodies).toBe(true);
    expect(DEFAULT_LAYERS.atmosphere).toBe(true);
    expect(DEFAULT_LAYERS.ground).toBe(true);
    expect(LAYER_GROUPS.length).toBeGreaterThanOrEqual(5);
  });
});

describe("planetariumMath", () => {
  it("converts between degrees and radians accurately", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 8);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90, 8);
  });

  it("normalizes degrees to [0, 360)", () => {
    expect(normalizeDegrees(370)).toBeCloseTo(10);
    expect(normalizeDegrees(-30)).toBeCloseTo(330);
    expect(normalizeDegrees(720)).toBeCloseTo(0);
  });

  it("normalizes azimuth correctly", () => {
    expect(normalizeAzimuth(0)).toBe(180);
    expect(normalizeAzimuth(180)).toBe(0);
    expect(normalizeAzimuth(-90)).toBe(90);
  });

  it("clamps values within [min, max]", () => {
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("calculates shortest arc difference across 0/360 boundary", () => {
    expect(shortestArcDeg(10 - 350)).toBeCloseTo(20);
    expect(shortestArcDeg(350 - 10)).toBeCloseTo(-20);
    expect(shortestArcDeg(0)).toBe(0);
  });

  it("evaluates calibration blend factor smoothly", () => {
    const src = { _blendAt: 1000 };
    expect(calibBlendFactor(src, 1000)).toBeCloseTo(1);
    expect(calibBlendFactor(src, 1350)).toBeCloseTo(0.5);
    expect(calibBlendFactor(src, 1700)).toBe(0);
    expect(calibBlendFactor(src, 2000)).toBe(0);
  });

  it("computes star temperature RGB color according to Kelvin value", () => {
    const cool = starTemperatureColor({ colorTemperature: 3000 }, 1);
    expect(cool.r).toBeGreaterThan(cool.b); // Red star

    const hot = starTemperatureColor({ colorTemperature: 12000 }, 1);
    expect(hot.b).toBeGreaterThan(hot.r); // Blue star
  });

  it("computes Bennett atmospheric refraction inverse mapping", () => {
    const rAtHorizon = inverseRefractionDeg(0);
    expect(rAtHorizon).toBeGreaterThan(0.4); // ~34 arcminutes (~0.5 deg) at horizon
    const rAtZenith = inverseRefractionDeg(90);
    expect(rAtZenith).toBeCloseTo(0, 3);
  });

  it("converts sky vector back to altitude and azimuth", () => {
    // Up vector [0, 1, 0] -> altitude 90
    const dir = skyDirectionFromVector({ x: 0, y: 1, z: 0 });
    expect(dir?.altitudeAppa).toBeCloseTo(90, 4);

    // South horizontal vector [0, 0, -1] -> altitude 0
    const dirSouth = skyDirectionFromVector({ x: 0, y: 0, z: -1 });
    expect(dirSouth?.altitudeAppa).toBeCloseTo(0, 4);
  });

  it("computes angular separation between unit vectors", () => {
    const a = { x: 1, y: 0, z: 0 };
    const b = { x: 0, y: 1, z: 0 };
    expect(angularSeparationDeg(a, b)).toBeCloseTo(90, 4);

    const same = angularSeparationDeg(a, a);
    expect(same).toBeCloseTo(0, 4);
  });

  it("parses diverse geographic coordinate string formats", () => {
    expect(parseGeoDegree(116.4)).toBe(116.4);
    expect(parseGeoDegree("39.9042")).toBeCloseTo(39.9042);
    expect(parseGeoDegree("116° 24' 00\" E")).toBeCloseTo(116.4, 2);
    expect(parseGeoDegree("73° 59' 00\" W")).toBeCloseTo(-73.9833, 2);
  });

  it("resolves observer geographic coordinates from form fields or data object", () => {
    const obs = observerFromFields({ gpsLat: { value: 30.5 }, gpsLon: { value: 120.5 } }, null);
    expect(obs.lat).toBe(30.5);
    expect(obs.lon).toBe(120.5);

    const obsData = observerFromData({ lat: "22.5", lon: "114.0", jd: 2451545.0 });
    expect(obsData.lat).toBe(22.5);
    expect(obsData.lon).toBe(114.0);
    expect(obsData.jd).toBe(2451545.0);
  });

  it("indexes 28 lunar mansions in su28SequenceIndex", () => {
    expect(su28SequenceIndex({ name: "角宿" })).toBe(0);
    expect(su28SequenceIndex({ id: "角" })).toBe(0);
    expect(su28SequenceIndex({ displayName: "斗宿" })).toBe(7);
    expect(su28SequenceIndex({ name: "轸" })).toBe(27);
    expect(su28SequenceIndex({ name: "未知" })).toBe(-1);
  });

  it("formats degrees and numbers cleanly", () => {
    expect(formatDeg(12.3456)).toBe("12.346°");
    expect(formatDeg(null)).toBe("--");
    expect(formatNumber(12.3456, 2, "m")).toBe("12.35m");
    expect(formatNumber(undefined)).toBe("--");
  });

  it("performs cubic ease and number interpolation", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(lerpNumber(10, 20, 0.5)).toBe(15);
  });
});
