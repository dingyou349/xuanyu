// Port of Horosa v3.17.0 calcBoundaryRegressions.test.js plus v3.17.0 boundary regressions:
// Lichun year switch (Qimen/Fengshui/Huangli), Uruk leap-year solstice, Predominator 0-deg wrap,
// profectionMD 29-31 birthday, Claude dot-notation model lookup, Horary Sibly timing table, and India panelBasis.
import { describe, expect, it } from "vitest";
import { calcDunJia } from "../src/platform/qimen/dunjiaCalc.js";
import { buildLocalBaziResult } from "../src/platform/zeri/baziLunarLocal.js";
import { zaoMing } from "../src/platform/fengshui/zeri.js";
import { computeLiqi } from "../src/platform/fengshui/liqiWorkspaceState.js";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { urukSchemeOf, solsticeEquinoxJd, jdnToBabylonian } from "../src/platform/babylon/calendar.js";
import { computePredominator } from "../src/renderers/astroClassical/astroClassicalDerived.js";
import { profectionMD } from "../src/platform/election/timeLords.js";
import { mountBudgetForModel } from "../src/ai/mountBudget";
import { HORARY_PARAM_SPEC } from "../src/platform/horary/horarySchools.js";
import {
  INDIA_PANEL_BASIS_DEFAULT,
  INDIA_PANEL_BASIS_OPTIONS,
  normalizeIndiaPanelBasis,
} from "../src/renderers/astroClassical/astroConst.js";

const gzOf = (p: any) => (p && (p.ganzhi || p.ganZhi)) || "";

function makeNongli(date: string, time: string) {
  const local: any = buildLocalBaziResult({
    date, time, zone: "+08:00", lon: "120e00", lat: "0n00",
    gpsLon: 120, gpsLat: 0, ad: 1, gender: 1, timeAlg: 1, after23NewDay: 0,
  });
  const f = local.bazi.fourColumns;
  return {
    ...local.bazi.nongli,
    bazi: local.bazi,
    yearGanZi: gzOf(f.year),
    monthGanZi: gzOf(f.month),
    dayGanZi: gzOf(f.day),
    time: gzOf(f.time),
    timeGanZi: gzOf(f.time),
  };
}

const makeFields = (d: string, t: string) => ({
  date: { value: { format: () => d } },
  time: { value: { format: () => t } },
  zone: { value: "+08:00" },
});

const yearJia = (d: string, v: string) => {
  const p: any = calcDunJia(
    makeFields(d, "10:00:00"),
    makeNongli(d, "10:00:00"),
    { school: "转盘", qijuMethod: "zhirun", paiPanType: 0, yearJiaJu: v },
    {},
  );
  return `${p.sanYuan}${p.juShu || p.juText}`;
};

describe("v3.17.0 立春换年边界回归", () => {
  it("奇门年家：立春前（1月）仍按上一年定局", () => {
    expect(yearJia("2026-01-20", "yinian")).toBe(yearJia("2025-06-01", "yinian"));
    expect(yearJia("2026-03-01", "yinian")).not.toBe(yearJia("2025-06-01", "yinian"));
    expect(yearJia("1984-01-20", "sanyuan")).toBe(yearJia("1983-08-01", "sanyuan"));
    expect(yearJia("1984-03-01", "sanyuan")).not.toBe(yearJia("1983-08-01", "sanyuan"));
  });

  it("择日造命：年柱与年神都按立春年", () => {
    const jan: any = zaoMing({ zuoShan: "午", y: 2026, m: 1, d: 26 });
    expect(jan.pillars[0]).toBe("乙巳");
    expect(jan.items.filter((i: any) => /岁破/.test(i.effect))).toEqual([]);
    const feb: any = zaoMing({ zuoShan: "午", y: 2026, m: 2, d: 10 });
    expect(feb.pillars[0]).toBe("丙午");
  });

  it("理气工作台择日卡：年神与同卡造命同一立春年", () => {
    const r: any = computeLiqi("zeri", { zr: { zuoShan: "午", year: 2026, m: "1", d: "26" } }, {});
    expect(r.zaoming.pillars[0]).toBe("乙巳");
    expect(r.yg.yearGanZhi).toBe("乙巳");
    const r2: any = computeLiqi("zeri", { zr: { zuoShan: "午", year: 2026, m: "2", d: "10" } }, {});
    expect(r2.yg.yearGanZhi).toBe("丙午");
    const blank: any = computeLiqi("zeri", { zr: { zuoShan: "午", year: 2026, m: "", d: "" } }, {});
    expect(blank.yg.yearGanZhi).toBe("丙午");
  });

  it("黄历：年神与卡上年柱同一年", () => {
    const r: any = buildHuangliDay(2026, 1, 26);
    expect(r.lunar.yearGZ).toBe("乙巳");
    expect(r.yearGods.yearGanZhi).toBe("乙巳");
  });
});

describe("v3.17.0 西占、巴比伦、印占与模型窗口回归", () => {
  it("乌鲁克图式夏至：19年周期内与历上实际夏至同月且相差不过1.5日", () => {
    for (let se = 77; se <= 95; se++) {
      const u: any = urukSchemeOf(se).summerSolstice;
      const bd: any = jdnToBabylonian(Math.round(solsticeEquinoxJd(se - 311, 90)));
      const scheme = u.m * 30 + u.t;
      const actual = Math.floor(bd.month.n) * 30 + bd.day;
      expect(`SE${se}:${Math.abs(scheme - actual) <= 1.5}`).toBe(`SE${se}:true`);
    }
  });

  it("主宰星判「近轴角」：跨0°的7°与不跨0°的7°同判", () => {
    const mk = (sunLon: number, ascLon: number) => ({
      chart: {
        isDiurnal: true,
        objects: [
          { id: "Sun", lon: sunLon, sign: "Aries", house: 12 },
          { id: "Moon", lon: 200, sign: "Libra", house: 6 },
        ],
        angles: [
          { id: "Asc", lon: ascLon },
          { id: "MC", lon: (ascLon + 270) % 360 },
          { id: "Desc", lon: (ascLon + 180) % 360 },
          { id: "IC", lon: (ascLon + 90) % 360 },
        ],
      },
    });
    expect((computePredominator(mk(2, 355), {}) as any).sunFactors).toContain("近轴角");
    expect((computePredominator(mk(12, 5), {}) as any).sunFactors).toContain("近轴角");
  });

  it("月限 / 日限：31日生人从当年生日起算，不截到28日", () => {
    expect(profectionMD("2000-03-31", "2024-03-31")).toMatchObject({ monthly: 1, daily: 1, monthsSinceBirthday: 0 });
    expect(profectionMD("2000-03-31", "2024-04-29")).toMatchObject({ monthly: 1, monthsSinceBirthday: 0 });
    expect(profectionMD("2000-03-15", "2024-04-15")).toMatchObject({ monthsSinceBirthday: 1 });
    expect(profectionMD("2000-02-29", "2025-03-01")).toMatchObject({ monthsSinceBirthday: 0 });
  });

  it("Claude 点号型号与连字符型号查到同一上下文窗口", () => {
    for (const [dot, dash] of [
      ["anthropic/claude-opus-4.6", "claude-opus-4-6"],
      ["anthropic/claude-sonnet-4.6", "claude-sonnet-4-6"],
      ["claude-3.5-sonnet", "claude-3-5-sonnet"],
    ]) {
      expect(mountBudgetForModel(dot)).toBe(mountBudgetForModel(dash));
    }
  });

  it("卜卦应期速查表支持经典分级(graded)与西布利(sibly)", () => {
    const def: any = (HORARY_PARAM_SPEC as any[]).find((d) => d.key === "timingUnitTable");
    expect(def).toBeDefined();
    expect(def.default).toBe("graded");
    expect(def.options.map((o: any) => o.value)).toEqual(["graded", "sibly"]);
  });

  it("印占右栏取盘口径标准化覆盖 display / time_d1 / d1", () => {
    expect(INDIA_PANEL_BASIS_DEFAULT).toBe("display");
    expect((INDIA_PANEL_BASIS_OPTIONS as any[]).map((o) => o.value)).toEqual(["display", "time_d1", "d1"]);
    expect(normalizeIndiaPanelBasis(undefined)).toBe("display");
    expect(normalizeIndiaPanelBasis("time_d1")).toBe("time_d1");
    expect(normalizeIndiaPanelBasis("d1")).toBe("d1");
    expect(normalizeIndiaPanelBasis("invalid")).toBe("display");
  });
});
