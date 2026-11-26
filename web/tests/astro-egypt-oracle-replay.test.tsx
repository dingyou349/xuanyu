import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/astro-egypt-original-source-oracle.json";
import * as Data from "../src/renderers/astroEgypt/egyptianData.js";
import * as Schools from "../src/renderers/astroEgypt/egyptianSchools.js";
import * as DecanImages from "../src/renderers/astroEgypt/egyptianDecanImages.js";
import * as Parans from "../src/renderers/astroEgypt/egyptianParans.js";
import * as Gods from "../src/platform/zeri/egyptianGods.js";
import * as FixedStars from "../src/platform/election/fixedStars.js";

/**
 * 埃及页行为金标回放：fixture 由 scripts/generate-egypt-astro-oracle.cjs 用 esbuild 直执行
 * **未改动的原版模块**冻结（含 36 旬两制两锚定三名录全表、36 旬像/护符、民用历结构、
 * 星钟两法全网格、数字占、众神两版全年、共升星斜升法实算、流派七轴与派生视图）。
 * 本测试用移动端逐字随包的同一批模块在**相同入参**上重算，逐条比对冻结结果。
 */

const CASES = (oracle.cases as any[]).filter((c) => !/^sha/.test(c.fn));

function compute(c: any): any {
  const A = c.args || [];
  const key = `${c.module}:${c.fn}`;
  if (c.module === "data") {
    switch (c.fn) {
      case "decanRulerAt": return A[0].map((d: any) => ({ g: d.greek, chaldean: Data.decanRulerAt(d, "chaldean"), triplicity: Data.decanRulerAt(d, "triplicity") }));
      case "decanNumberAt": return A[0].map((d: any) => ({ g: d.greek, greek: Data.decanNumberAt(d, "greek"), ancient: Data.decanNumberAt(d, "ancient") }));
      case "faceRulerAt": return A[0].map((i: number) => Data.faceRulerAt(i));
      case "triplicityDecanRuler": {
        const out: string[] = [];
        for (let si = 0; si <= A[0][0][1]; si += 1) for (let di = 1; di <= A[0][1][1]; di += 1) out.push(Data.triplicityDecanRuler(si, di));
        return out;
      }
      case "talismanByDecan": return A[0].map((g: number) => Data.talismanByDecan(g));
      case "decanBodyPart": return A[0].map(([sign, n]: [string, number]) => Data.decanBodyPart(sign, n));
      case "egyptCivilMonths": return Data.egyptCivilMonths();
      case "civilDayOfYear": return A[0].map(([s, m, d]: number[]) => Data.civilDayOfYear(s, m, d));
      case "civilEpagomenalDayOfYear": return A[0].map((x: number) => Data.civilEpagomenalDayOfYear(x));
      case "starClockStar": {
        const out: number[] = [];
        for (let col = 1; col <= 36; col += 1) for (let h = 1; h <= 12; h += 1) out.push(Data.starClockStar(A[0], col, h));
        return out;
      }
      case "isopsephy/pythmen": {
        const n = Data.isopsephy(A[0]);
        return { n, root: Data.pythmen(n + A[1]) };
      }
      case "petosiris": {
        const r = Data.petosirisRemainder(A[0], 5, A[2]);
        return { r, v: Data.petosirisVerdict(r, A[2]) };
      }
      case "const": {
        switch (A[0]) {
          case "EGYPT_DECAN_RULER_SYSTEMS": return Data.EGYPT_DECAN_RULER_SYSTEMS;
          case "EGYPT_DECAN_ANCHORS": return Data.EGYPT_DECAN_ANCHORS;
          case "TAROT_SUIT_CN/ELEMENT": {
            const keys = ["wands", "cups", "swords", "coins"];
            return { cn: keys.map((k) => Data.TAROT_SUIT_CN[k]), element: keys.map((k) => Data.TAROT_SUIT_ELEMENT[k]) };
          }
          case "ZODIAC_MELOTHESIA": return Data.ZODIAC_MELOTHESIA;
          case "HERMES_TALISMAN": return Data.HERMES_TALISMAN;
          case "EGYPT_PLANET_NAMES": return Data.EGYPT_PLANET_NAMES;
          case "EGYPT_STAR_NAMES": return Data.EGYPT_STAR_NAMES;
          case "HEMEROLOGY_PARTS": return Data.HEMEROLOGY_PARTS;
          case "HEMEROLOGY_MARKS": return Data.HEMEROLOGY_MARKS;
          case "HEMEROLOGY_NOTE": return Data.HEMEROLOGY_NOTE;
          case "EGYPT_EPAGOMENAL": return Data.EGYPT_EPAGOMENAL;
          case "CHOROGRAPHY_QUARTERS": return Data.CHOROGRAPHY_QUARTERS;
          case "CHOROGRAPHY_REGIONS": return Data.CHOROGRAPHY_REGIONS;
          case "EGYPT_CIVIL_SEASONS": return Data.EGYPT_CIVIL_SEASONS;
          case "EGYPT_CALENDAR_ANCHORS.labels": return Object.fromEntries(
            Object.entries(Data.EGYPT_CALENDAR_ANCHORS).map(([k, v]: [string, any]) => [k, { label: v.label, note: v.note, jd: v.jd }]));
          case "EGYPT_STAR_CLOCKS.labels": return Object.fromEntries(
            Object.entries(Data.EGYPT_STAR_CLOCKS).map(([k, v]: [string, any]) => [k, { label: v.label, column: v.column, note: v.note }]));
          case "GREEK_ISOPSEPHY": return Data.GREEK_ISOPSEPHY;
          default: throw new Error(`未回放的数据常量 ${A[0]}`);
        }
      }
      default: throw new Error(`未回放的 data 函数 ${c.fn}`);
    }
  }
  if (c.module === "schools") {
    if (c.fn.startsWith("deriveEgyptView.decans")) {
      const v = Schools.deriveEgyptView({ chart: {} }, { decanRuler: A[0], decanAnchor: A[1], decanNaming: A[2] });
      return v.decans.map((d: any) => ({
        greek: d.greek, ancient: d.ancient, number: d.number, signId: d.signId, decanInSign: d.decanInSign,
        range: d.range, ruler: d.ruler, primaryName: d.primaryName, altNames: d.altNames,
        tarotSuit: d.tarotSuit, tarotPip: d.tarotPip, tarotTitle: d.tarotTitle, tarotMeaning: d.tarotMeaning,
        star: d.star,
      }));
    }
    if (c.fn.startsWith("deriveEgyptView#")) {
      const project = (v: any) => ({
        isDefault: v.isDefault, diff: v.diff, namingField: v.namingField,
        points: v.points.map((p: any) => ({ id: p.id, lon: p.lon, decan: p.decan && p.decan.greek })),
        ascDecan: v.ascDecan && { greek: v.ascDecan.greek, number: v.ascDecan.number, ancient: v.ascDecan.ancient, star: v.ascDecan.star, primaryName: v.ascDecan.primaryName, ruler: v.ascDecan.ruler },
        ascTalisman: v.ascTalisman,
        anchor: v.anchor, birth: v.birth,
        civil: v.civil, sothic: v.sothic,
        sirius: v.sirius, god: v.god, godKey: v.godKey,
        starClockKey: v.starClock && v.starClock.key, petosirisMod: v.petosirisMod,
      });
      return project(Schools.deriveEgyptView(A[0], A[1]));
    }
    if (c.fn.startsWith("normalizeEgyptSchool")) return Schools.normalizeEgyptSchool(A[0]);
    if (c.fn.startsWith("isDefault")) return Schools.isDefaultEgyptSchool(A[0]);
    if (c.fn.startsWith("diff")) return Schools.egyptSchoolDiff(A[0]);
    if (c.fn.startsWith("recordValues")) return Schools.egyptSchoolToRecordValues(A[0]);
    if (c.fn.startsWith("schoolFromFields")) return Schools.egyptSchoolFromFields(A[0]);
    if (c.fn === "const") {
      switch (A[0]) {
        case "EGYPT_SCHOOL_AXES": return Schools.EGYPT_SCHOOL_AXES;
        case "EGYPT_SCHOOL_DEFAULT": return Schools.EGYPT_SCHOOL_DEFAULT;
        case "EGYPT_DECAN_NAMINGS": return Schools.EGYPT_DECAN_NAMINGS;
        case "EGYPT_PETOSIRIS_MODS": return Schools.EGYPT_PETOSIRIS_MODS;
        default: throw new Error(`未回放的 schools 常量 ${A[0]}`);
      }
    }
    throw new Error(`未回放的 schools 函数 ${c.fn}`);
  }
  if (c.module === "gods") {
    switch (c.fn) {
      case "ranges": return Gods.egyptianGodRanges(A[0]);
      case "year": {
        const out: string[] = [];
        for (let m = 1; m <= 12; m += 1) {
          const last = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
          for (let d = 1; d <= last; d += 1) out.push(Gods.egyptianGodSign(m, d, A[0]));
        }
        return out;
      }
      case "segmentText": return Gods.EGYPT_GODS.map((g: any) => ({ key: g.key, text: Gods.egyptianGodSegmentText(g.key, A[0]) }));
      case "invalid": return A[0].map(([m, d]: any[]) => Gods.egyptianGodSign(m, d, "seamless"));
      case "const": {
        if (A[0] === "EGYPT_GODS") return Gods.EGYPT_GODS;
        if (A[0] === "EGYPT_GODS_DISCLAIMER") return Gods.EGYPT_GODS_DISCLAIMER;
        throw new Error(`未回放的 gods 常量 ${A[0]}`);
      }
      default: throw new Error(`未回放的 gods 函数 ${c.fn}`);
    }
  }
  if (c.module === "decanImages") {
    if (c.fn !== "const") throw new Error(`未回放的 decanImages 函数 ${c.fn}`);
    switch (A[0]) {
      case "DECAN_IMAGES": return DecanImages.DECAN_IMAGES;
      case "DECAN_IMAGE_NOTE": return DecanImages.DECAN_IMAGE_NOTE;
      case "EXTRA_ZODIAC_FIGURES": return DecanImages.EXTRA_ZODIAC_FIGURES;
      case "EXTRA_ZODIAC_NOTE": return DecanImages.EXTRA_ZODIAC_NOTE;
      default: throw new Error(`未回放的 decanImages 常量 ${A[0]}`);
    }
  }
  if (c.module === "parans") {
    if (c.fn.startsWith("starFrames")) {
      const f = Parans.starFrames(A[0], A[1], A[2]);
      return { name_en: f.name_en, lon: f.lon, beta: f.beta, betaClamped: f.betaClamped, ra: f.ra, dec: f.dec, ad: f.ad, oa: f.oa, od: f.od, circumpolar: f.circumpolar, neverRises: f.neverRises };
    }
    switch (c.fn) {
      case "obliquity": return A[0].map((y: number) => Parans.obliquity(y));
      case "angDiff": return A[0].map(([a, b]: number[]) => Parans.angDiff(a, b));
      case "eclLatFrom": return A[0].map(([lon, dec, eps]: number[]) => Parans.eclLatFrom(lon, dec, eps));
      case "eclToEq": return A[0].map(([lon, lat, eps]: number[]) => Parans.eclToEq(lon, lat, eps));
      case "obliqueAscension": return A[0].map(([ra, dec, lat]: number[]) => Parans.obliqueAscension(ra, dec, lat));
      case "paransForDegree": return Parans.paransForDegree(A[0], A[1], A[2], A[3]).map((h: any) => ({ star: h.star.name_en, kind: h.kind, delta: h.delta }));
      case "paransForDegree#nan": return Parans.paransForDegree(NaN, 31.2, 2000, 1.5);
      case "paransForDegree#nanlat": return Parans.paransForDegree(10, NaN, 2000, 1.5);
      case "circumpolarSplit": {
        const s = Parans.circumpolarSplit(A[0], A[1]);
        return { always: s.always.map((x: any) => x.name_en), never: s.never.map((x: any) => x.name_en) };
      }
      case "const": {
        switch (A[0]) {
          case "STAR_CATALOG_EPOCH": return Parans.STAR_CATALOG_EPOCH;
          case "PARAN_KINDS": return Parans.PARAN_KINDS;
          case "PARAN_ORB_DEFAULT": return Parans.PARAN_ORB_DEFAULT;
          case "PARAN_NOTE": return Parans.PARAN_NOTE;
          default: throw new Error(`未回放的 parans 常量 ${A[0]}`);
        }
      }
      default: throw new Error(`未回放的 parans 函数 ${c.fn}`);
    }
  }
  if (c.module === "fixedStars") {
    if (c.fn === "const") {
      if (A[0] === "PRECESSION_ARCSEC_PER_YEAR") return FixedStars.PRECESSION_ARCSEC_PER_YEAR;
      throw new Error(`未回放的 fixedStars 常量 ${A[0]}`);
    }
    if (c.fn === "catalog") return FixedStars.FIXED_STARS.map((s: any) => ({
      name_cn: s.name_cn, name_en: s.name_en, magnitude: s.magnitude, isRoyal: !!s.isRoyal,
      lon_1995: s.lon_1995, declination: s.declination,
    }));
    throw new Error(`未回放的 fixedStars 函数 ${c.fn}`);
  }
  throw new Error(`未知模块 ${c.module}`);
}

describe("埃及页行为金标回放（原版模块冻结 → 移动端逐字副本重算）", () => {
  it("fixture 由真实原版模块执行冻结（caseCount 自证）", () => {
    expect((oracle.meta as any).realOriginalModules).toBe(true);
    expect((oracle.meta as any).caseCount).toBe(oracle.cases.length);
    expect(oracle.cases.length).toBeGreaterThanOrEqual(170);
  });

  it("全部冻结用例在移动端副本上逐条复现", () => {
    const failures: string[] = [];
    CASES.forEach((c, index) => {
      let got: any;
      try {
        got = compute(c);
      } catch (error) {
        failures.push(`#${index} ${c.module}:${c.fn} 回放失败：${(error as Error).message}`);
        return;
      }
      const expected = c.expected && typeof c.expected === "object" && c.expected.__error
        ? null : c.expected;
      if (expected === null) return; // 原版抛错的用例（如 NaN 容忍度）另行断言。
      try {
        expect(got).toEqual(expected);
      } catch {
        failures.push(`#${index} ${c.module}:${c.fn}(${JSON.stringify(c.args).slice(0, 120)}) 与冻结金标不一致`);
      }
    });
    expect(failures).toEqual([]);
  });

  it("原版随包件（众神/恒星表）声明的原版 sha256 与 fixture 冻结一致", async () => {
    const gods = await readFile(path.resolve(process.cwd(), "src/platform/zeri/egyptianGods.js"), "utf8");
    const fixedStars = await readFile(path.resolve(process.cwd(), "src/platform/election/fixedStars.js"), "utf8");
    const fixtGods = (oracle.cases as any[]).find((c) => c.fn === "shaZeriGods");
    const fixtFs = (oracle.cases as any[]).find((c) => c.fn === "sha");
    expect(gods).toContain(fixtGods.expected);
    expect(fixedStars).toContain(fixtFs.expected);
  });
});
