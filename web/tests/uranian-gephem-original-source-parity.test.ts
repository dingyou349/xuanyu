import { describe, expect, it } from "vitest";
import { graphicEphemerisCrossings } from '../src/platform/germany/graphicEphemeris';
import { createHash } from "node:crypto";
import oracle from "./fixtures/uranian-gephem-original-source-oracle.json";
import {
  DEFAULT_PLANETS,
  GEPHEM_PLANET_TONE,
  GEPHEM_SOFT,
  computeLifeView,
  computeTransitView,
  fieldsToBase,
  fold,
  natalLines,
  paramsReady,
  planetName,
  toneOf,
} from "../src/renderers/germany/UranianGraphicEphemeris";
import { SA_RATE } from "../src/platform/relative/uranianDial.js";

/**
 * 图形星历（Graphic Ephemeris）逐字移植验收 —— 金标对拍。
 *
 * 金标来源（node scripts/generate-uranian-gephem-oracle.cjs）：
 *   原版 components/germany/UranianGraphicEphemeris.js **未改动文本**逐字提取纯函数段
 *   （fold / fieldsToBase / paramsReady / natalLines / planetName / toneOf）与
 *   render()/renderLife() 数据派生块（行运 series 断段 / 月份轴 / vspread 避让 /
 *   生命图 0..90 步长 0.5 采样 / 聚焦 hits），以 new Function 注入原版 AstroConst/AstroText
 *   与 utils/uranianDial.SA_RATE 后直执行冻结。
 *   行运输入 rows 为原版 Python /astroextra/ephemeris 的实算 dailyPositions（realGap 仅在真实行上删键）。
 *
 * 本测试：同参调用本仓实现，逐例 JSON 全等对拍（≥60 例）。
 */

const META = (oracle as any).meta as any;
const ROWSETS = (oracle as any).rowsets as Record<string, any[]>;
const CHARTS = (oracle as any).charts as Record<string, any>;
const NATAL_SETS = (oracle as any).natalSets as Record<string, Array<{ id: string; lon: number }>>;
const GEOMS = META.geom as Record<string, { W: number; H: number; mL: number; mR: number; mT: number; mB: number }>;
const CASES = (oracle as any).cases as Array<{ module: string; fn: string; args: any; expected: any }>;

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const j = (value: any) => JSON.parse(JSON.stringify(value === undefined ? null : value));

const casesOf = (mod: string, fn?: string) =>
  CASES.filter((c) => c.module === mod && (!fn || c.fn === fn));

// 与生成期同式的字段包重建（date/time → {value:{format}}，format 恒回 plain 值；raw → 字面值）。
function rehydrateFields(pack: { raw: boolean; plain: Record<string, any> }): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(pack.plain)) {
    out[key] = pack.raw || (key !== "date" && key !== "time")
      ? { value }
      : { value: { format: () => value } };
  }
  return out;
}

describe('v3.15 图形星历折叠交点', () => {
  const rows = (lons: number[]) => lons.map((lon, index) => ({
    date: `2026-01-0${index + 1}`, positions: { Saturn: { lon } },
  }));
  const planets = ['Saturn'];
  const natal = [{ id: 'Sun', lon: 100 }];
  it('按过零日内插值并区分正行、逆行与折叠跳变', () => {
    expect(graphicEphemerisCrossings(rows([8, 9, 11, 12]), planets, natal, 90)).toEqual([
      { planet: 'Saturn', natal: 'Sun', fromDate: '2026-01-02', dayIndex: 1.5, frac: 0.5, aspect: 270, retro: false },
    ]);
    expect(graphicEphemerisCrossings(rows([12, 11, 9, 8]), planets, natal, 90)[0]).toMatchObject({ retro: true, frac: 0.5 });
    expect(graphicEphemerisCrossings(rows([88, 89.5, 1, 2]), planets, [{ id: 'Sun', lon: 145 }], 90)).toEqual([]);
  });
});

describe("图形星历 · 原版金标对拍（uranian-gephem-original-source-oracle）", () => {
  it("金标规模与指纹：≥60 例、提取段 sha256 自洽、SA_RATE 与色板字面量同源", () => {
    expect(META.realOriginalText).toBe(true);
    expect(META.caseCount).toBe(CASES.length);
    expect(CASES.length).toBeGreaterThanOrEqual(60);
    expect(casesOf("fold").length).toBeGreaterThanOrEqual(30);
    expect(casesOf("transitView").length).toBeGreaterThanOrEqual(20);
    expect(casesOf("lifeView").length).toBeGreaterThanOrEqual(12);
    // 提取段文本 sha256 自洽（冻结的就是原版逐字文本）
    for (const [name, entry] of Object.entries(META.extracted as Record<string, any>)) {
      expect(sha256(entry.text), `extracted.${name}`).toBe(entry.sha256);
    }
    expect(sha256(META.saRate.text)).toBe(META.saRate.sha256);
    // 本仓 vendored SA_RATE（platform/relative/uranianDial.js = 原版 utils/uranianDial.js 逐字副本）与原版取值全等
    expect(SA_RATE).toEqual(META.saRate.value);
    // 柔和色已随全仓令牌收敛由 --horosa-text-soft 归一至规范别名 --xy-text-secondary
    expect(META.soft).toBe("var(--horosa-text-soft)");
    expect(GEPHEM_SOFT).toBe("var(--xy-text-secondary)");
  });

  it("fold：原版折叠逐例全等", () => {
    const list = casesOf("fold");
    expect(list.length).toBeGreaterThan(0);
    list.forEach((c) => {
      expect(fold(c.args[0], c.args[1]), JSON.stringify(c.args)).toEqual(c.expected);
    });
  });

  it("paramsReady：原版就绪判定逐例全等", () => {
    casesOf("paramsReady").forEach((c) => {
      expect(paramsReady(c.args[0]), JSON.stringify(c.args)).toBe(c.expected);
    });
  });

  it("fieldsToBase：原版字段包 → 请求基座逐例全等", () => {
    const packs = (oracle as any).fieldPacks as Record<string, { raw: boolean; plain: Record<string, any> }>;
    casesOf("fieldsToBase").forEach((c) => {
      const arg = c.args[0] === null ? null : rehydrateFields(packs[c.args[0]]);
      expect(j(fieldsToBase(arg)), JSON.stringify(c.args)).toEqual(c.expected);
    });
  });

  it("natalLines：本命参考线取数（对象+角点+白羊点，去重）逐例全等", () => {
    const list = casesOf("natalLines");
    expect(list.length).toBeGreaterThanOrEqual(4);
    list.forEach((c) => {
      expect(j(natalLines(c.args[0])), JSON.stringify(c.args[1])).toEqual(c.expected);
    });
  });

  it("常量：DEFAULT_PLANETS / GEPHEM_PLANET_TONE 与原版冻结值全等", () => {
    const def = casesOf("const", "DEFAULT_PLANETS")[0];
    expect(j(DEFAULT_PLANETS)).toEqual(def.expected);
    const tone = casesOf("const", "GEPHEM_PLANET_TONE")[0];
    expect(j(GEPHEM_PLANET_TONE)).toEqual(tone.expected);
  });

  it("planetName / toneOf：星名与取色逐例全等", () => {
    casesOf("planetName").forEach((c) => {
      expect(planetName(c.args[0])).toEqual(c.expected);
    });
    casesOf("toneOf").forEach((c) => {
      expect(toneOf(c.args[0], c.args[1])).toEqual(c.expected);
    });
  });

  it("computeTransitView：行运折叠 series 断段 / 月份轴 / Y 刻度 / 字形避让逐例全等", () => {
    const list = casesOf("transitView");
    expect(list.length).toBeGreaterThanOrEqual(20);
    list.forEach((c) => {
      const a = c.args;
      const g = GEOMS[a.geom];
      const view = computeTransitView({
        rows: ROWSETS[a.rowset], planets: a.planets, base: a.base, nat: NATAL_SETS[a.natSet],
        ...g,
      });
      const restoreLegacySoftToken = (value: unknown): unknown => {
        if (value === GEPHEM_SOFT) return META.soft;
        if (Array.isArray(value)) return value.map(restoreLegacySoftToken);
        if (value && typeof value === "object") {
          return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restoreLegacySoftToken(v)]));
        }
        return value;
      };
      expect(restoreLegacySoftToken(j({
        n: view.n, series: view.series, monthMarks: view.monthMarks, yTicks: view.yTicks,
        natLabels: view.natLabels, traLabels: view.traLabels,
      })), JSON.stringify(a)).toEqual(c.expected);
    });
  });

  it("computeLifeView：太阳弧采样 0..90 步长 0.5 / 三速率 / 聚焦 hits 逐例全等", () => {
    const list = casesOf("lifeView");
    expect(list.length).toBeGreaterThanOrEqual(12);
    list.forEach((c) => {
      const a = c.args;
      const g = GEOMS[a.geom];
      const view = computeLifeView({
        nat: NATAL_SETS[a.natSet], base: a.base, lifeRate: a.lifeRate, lifeFocus: a.lifeFocus,
        ...g,
      });
      const restoreLegacySoftToken = (value: unknown): unknown => {
        if (value === GEPHEM_SOFT) return META.soft;
        if (Array.isArray(value)) return value.map(restoreLegacySoftToken);
        if (value && typeof value === "object") {
          return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restoreLegacySoftToken(v)]));
        }
        return value;
      };
      expect(restoreLegacySoftToken(j({
        rate: view.rate, series: view.series, focus: view.focus, hits: view.hits,
        yTicks: view.yTicks, ageTicks: view.ageTicks, natLabels: view.natLabels, traLabels: view.traLabels,
        natX: view.natX, traX: view.traX,
      })), JSON.stringify(a)).toEqual(c.expected);
    });
  });

  it("真值来源纪律：行运输入来自原版 Python dailyPositions（行数与行星键抽查）", () => {
    expect(ROWSETS.real2024q1.length).toBe(61);
    expect(ROWSETS.real370.length).toBe(370);
    expect(Object.keys(ROWSETS.real2024q1[0].positions).sort()).toEqual(
      ["Jupiter", "Mars", "Mercury", "Moon", "Neptune", "Pluto", "Saturn", "Sun", "Uranus", "Venus"],
    );
    // realGap 只在真实行上删键：Mars 第 10..14 天缺席、Uranus 全缺席，其余键与非空值照旧
    expect(ROWSETS.realGap.length).toBe(40);
    expect(ROWSETS.realGap[10].positions.Mars).toBeUndefined();
    expect(ROWSETS.realGap[9].positions.Mars).toBeTruthy();
    expect(ROWSETS.realGap.every((r) => r.positions.Uranus === undefined)).toBe(true);
    expect(ROWSETS.realGap[0].positions.Sun.lon).toBe(ROWSETS.real2024q1[0].positions.Sun.lon);
  });

  it("构造盘引用完整性：natalSets 与 charts 一一对应（视图用例的 nat 输入即原版 natalLines 产出）", () => {
    Object.keys(CHARTS).forEach((name) => {
      expect(j(natalLines(CHARTS[name])), name).toEqual(NATAL_SETS[name]);
    });
  });
});
