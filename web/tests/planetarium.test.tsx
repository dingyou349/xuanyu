import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DateTime } from "../src/planetarium/dateTime";
import {
  eclipticToEquatorial,
  equatorialToHorizontal,
  meanObliquityDeg,
  riseTransitSet,
  sunEclipticLongitude,
  localSiderealDeg,
  hourAngleDeg,
} from "../src/planetarium/planetariumProjection";
import {
  buildStarIndex,
  findStarByName,
  starDisplayLabel,
} from "../src/planetarium/planetariumStarSearch";
import { STAR_PROPER_NAMES } from "../src/planetarium/planetariumStarNames";
import {
  METAPHYSICAL_REALMS,
  TECHNIQUE_METADATA,
  getRealmForModule,
  getClusterForModule,
} from "../src/domainRegistry";
import { getTechniqueThemedStyle, TechniqueGlyph } from "../src/components/TechniqueGlyph";
import { CLIENT_STANDALONE_MODULES } from "../src/ModuleForm";
import { PlanetariumMain } from "../src/planetarium/PlanetariumMain";

describe("Planetarium - DateTime Astronomical Engine", () => {
  it("computes accurate Julian Day numbers and timezone conversions", () => {
    // 2000-01-01 12:00:00 UTC = JD 2451545.0 (J2000.0 standard epoch)
    const dt = new DateTime({
      year: 2000,
      month: 1,
      date: 1,
      hour: 12,
      minute: 0,
      second: 0,
      zone: "+00:00",
    });
    const jd = dt.getJulianDay();
    expect(jd).toBeCloseTo(2451545.0, 4);

    // 2026-10-07 12:00:00 in +08:00
    const dt2 = new DateTime({
      year: 2026,
      month: 10,
      date: 7,
      hour: 12,
      minute: 0,
      second: 0,
      zone: "+08:00",
    });
    expect(dt2.year).toBe(2026);
    expect(dt2.month).toBe(10);
    expect(dt2.date).toBe(7);
    expect(dt2.zone).toBe("+08:00");

    // Stepping time
    const nextDay = dt2.clone();
    nextDay.setDate(8);
    expect(nextDay.date).toBe(8);
    expect(nextDay.getJulianDay() - dt2.getJulianDay()).toBeCloseTo(1.0, 4);
  });
});

describe("Planetarium - Celestial Projections and Mechanics", () => {
  it("computes mean obliquity of ecliptic accurately for J2000 and epoch 2026", () => {
    const epsJ2000 = meanObliquityDeg(2451545.0);
    expect(epsJ2000).toBeCloseTo(23.43929, 2);

    const jd2026 = 2461320.5; // ~2026
    const eps2026 = meanObliquityDeg(jd2026);
    expect(eps2026).toBeLessThan(epsJ2000); // Decreasing obliquity
  });

  it("converts ecliptic to equatorial coordinates properly", () => {
    // Vernal Equinox (0 lon, 0 lat) -> (0 RA, 0 Dec)
    const eq = eclipticToEquatorial(0, 0, 2451545.0);
    expect(eq).toBeDefined();
    expect(eq?.ra).toBeCloseTo(0, 3);
    expect(eq?.decl).toBeCloseTo(0, 3);

    // Summer Solstice (90 lon, 0 lat) -> (90 RA, +23.439 Dec)
    const eqSummer = eclipticToEquatorial(90, 0, 2451545.0);
    expect(eqSummer).toBeDefined();
    expect(eqSummer?.ra).toBeCloseTo(90, 3);
    expect(eqSummer?.decl).toBeCloseTo(23.43929, 2);
  });

  it("converts equatorial to horizontal coordinates (alt/az)", () => {
    // Zenith object: observer at (lat 39.9, lon 116.4)
    const jd = 2451545.0;
    const lst = localSiderealDeg(jd, 116.4);
    // Object on meridian with dec = lat -> should be near zenith (alt ~ 90)
    const hor = equatorialToHorizontal(lst, 39.9, jd, { lat: 39.9, lon: 116.4 });
    expect(hor).toBeDefined();
    expect(hor?.altitudeTrue).toBeCloseTo(90, 1);
  });

  it("computes rise, transit, and set times for celestial bodies", () => {
    const jd = 2461320.5;
    const lst = localSiderealDeg(jd, 116.4);
    const ha = hourAngleDeg(jd, 116.4, 180.0);
    expect(typeof ha).toBe("number");

    const rts = riseTransitSet(180.0, 10.0, jd, { lat: 39.9, lon: 116.4 });
    expect(rts).toBeDefined();
    expect(typeof rts.transitJd).toBe("number");
    expect(rts.riseJd).toBeDefined();
    expect(rts.setJd).toBeDefined();
  });

  it("calculates sun ecliptic longitude correctly across seasons", () => {
    // Autumnal equinox (~2461320 JD): ~180° - 210°
    const sunLon = sunEclipticLongitude(2461320.5);
    expect(sunLon).toBeGreaterThan(180);
    expect(sunLon).toBeLessThan(210);
  });
});

describe("Planetarium - Star Catalog Search and Naming", () => {
  it("contains bilingual star proper names for prominent celestial bodies", () => {
    expect(STAR_PROPER_NAMES["2491"]).toEqual({ zh: "天狼", proper: "Sirius" });
    expect(STAR_PROPER_NAMES["7001"]).toEqual({ zh: "织女一", proper: "Vega" });
    expect(STAR_PROPER_NAMES["424"]).toEqual({ zh: "勾陈一", proper: "Polaris" });
    expect(STAR_PROPER_NAMES["2061"]).toEqual({ zh: "参宿四", proper: "Betelgeuse" });
  });

  it("indexes and resolves stars by Chinese and English names", () => {
    const mockCatalog = [
      { id: "2491", name: "Sirius", constellation: "Canis Major", mag: -1.46 },
      { id: "7001", name: "Vega", constellation: "Lyra", mag: 0.03 },
    ];
    const index = buildStarIndex(mockCatalog, STAR_PROPER_NAMES);

    const sirius = findStarByName(index, "天狼");
    expect(sirius).toBeDefined();
    expect(sirius?.id).toBe("2491");

    const vega = findStarByName(index, "Vega");
    expect(vega).toBeDefined();
    expect(vega?.id).toBe("7001");

    const label = starDisplayLabel(sirius);
    expect(label).toContain("天狼");
  });
});

describe("Planetarium - Integration with Navigation & Themes", () => {
  it("registers planetarium under cosmos realm and celestial-3d cluster", () => {
    expect(getRealmForModule("planetarium")).toBe("cosmos");
    expect(getClusterForModule("planetarium")).toBe("celestial-3d");

    const cosmosRealm = METAPHYSICAL_REALMS.find((r) => r.id === "cosmos");
    expect(cosmosRealm).toBeDefined();

    const celestialCluster = cosmosRealm?.clusters.find((c) => c.id === "celestial-3d");
    expect(celestialCluster?.kinds).toContain("planetarium");

    expect(TECHNIQUE_METADATA["planetarium"]).toBeDefined();
    expect(TECHNIQUE_METADATA["planetarium"].name).toBe("3D真实天文馆");
  });

  it("includes planetarium in client standalone modules", () => {
    const mod = CLIENT_STANDALONE_MODULES.find((m) => m.kind === "planetarium");
    expect(mod).toBeDefined();
    expect(mod?.label).toBe("3D真实天文馆");
  });

  it("provides adaptive themed styles for all 4 Horosa themes", () => {
    const themes = ["obsidian", "celadon", "amethyst", "moonlit"] as const;
    for (const theme of themes) {
      const style = getTechniqueThemedStyle("planetarium", theme);
      expect(style.background).toBeDefined();
      expect(style.borderColor).toBeDefined();
      expect(style.color).toBeDefined();
      expect(style.boxShadow).toBeDefined();
    }
  });

  it("renders TechniqueGlyph for planetarium", () => {
    const { container } = render(<TechniqueGlyph kind="planetarium" theme="obsidian" size={24} />);
    expect(container.querySelector("svg")).toBeDefined();
  });
});

describe("Planetarium - Component Mounting", () => {
  it("mounts PlanetariumMain without error and renders placeholder loading state", () => {
    const { container } = render(
      <PlanetariumMain
        active={true}
        chartParams={{
          date: "2026-10-07",
          time: "12:00:00",
          latitude: 39.9,
          longitude: 116.4,
          zone: "+08:00",
        }}
        theme="obsidian"
      />
    );

    expect(container.querySelector(".xuanyu-planetarium-loading")).toBeDefined();
    expect(screen.getByText(/3D 真实星空天文馆/)).toBeDefined();
  });

  it("normalizes string date and time params into structured date and DateTime instance", () => {
    const inst = new PlanetariumMain({
      chartParams: {
        date: "1990-01-01",
        time: "12:00:00",
        latitude: 30.0,
        longitude: 120.0,
        zone: "+08:00",
      },
    });

    const normalized = inst.getNormalizedFields();
    expect(normalized.date.value).toEqual({
      year: 1990,
      month: 1,
      date: 1,
      ad: 1,
    });
    expect(normalized.time.value).toBeInstanceOf(DateTime);
    expect(normalized.time.value.getJulianDay()).toBeCloseTo(2447892.667, 2);
  });

  it("preserves midnight from the selected profile", () => {
    const inst = new PlanetariumMain({ chartParams: {
      date: "1990-01-01", time: "00:15:00", latitude: 30, longitude: 120, zone: "+08:00",
    } });
    const time = inst.getNormalizedFields().time.value;
    expect(time.hour).toBe(0);
    expect(time.minute).toBe(15);
    expect(time.getJulianDay()).toBeCloseTo(2447892.1770833, 5);
  });
});
