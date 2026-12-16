import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as acgStorage from "../src/platform/acg/safeStorage.js";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import * as AM from "../src/renderers/astroClassical/almuten.js";
import * as CD from "../src/renderers/astroClassical/astroClassicalDerived.js";
import * as AstroConst from "../src/renderers/astroClassical/astroConst.js";
import * as CF from "../src/renderers/astroClassical/chartFacts.js";
import { CLASSICAL_PARAM_SPEC } from "../src/renderers/astroClassical/classicalParamSpec.js";
import * as DC from "../src/renderers/astroClassical/dispositorChain.js";
import * as DODECA from "../src/renderers/astroClassical/dodeca";
import * as LF from "../src/renderers/astroClassical/lifespanEngine.js";
import * as storage from "../src/renderers/astroClassical/safeStorage.js";
import { classifyStorageKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";
import * as WR from "../src/renderers/astroClassical/wholeSignRulers.js";
import layersV314 from "./fixtures/acg-layers-v314.json";
import oracle from "./fixtures/astro-classical-original-source-oracle.json";

describe("古典纯函数原版金标", () => {
  const cases = (oracle.cases as any[]).filter(Boolean);
  const jsonSafe = (value: unknown): any => (value === undefined ? null : JSON.parse(JSON.stringify(value)));
  function firstDiff(expected: any, actual: any, at = "$"): string {
    if (typeof expected !== typeof actual) return `${at}: 类型 expected=${typeof expected} actual=${typeof actual}`;
    if (expected === null || actual === null || typeof expected !== "object")
      return JSON.stringify(expected) === JSON.stringify(actual) ? "" : `${at}: expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`;
    for (const k of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
      const d = firstDiff(expected[k], actual[k], `${at}.${k}`);
      if (d) return d;
    }
    return "";
  }
  function runCase(item: any): any {
    switch (item.fn) {
      case "computeEminence": return CD.computeEminence(item.chart);
      case "computePredominator:default": return CD.computePredominator(item.chart, {});
      case "computePredominator:dynamical": return CD.computePredominator(item.chart, { busyPlaces: [1, 4, 5, 7, 10, 11], dynamicalDivisions: 1, domicileMasterMethod: "bound", termsVariant: 3, geminiBoundEmended: 0 });
      case "computePredominator:night-bound": return CD.computePredominator(item.chart, { busyPlaces: [1, 4, 7, 10], dynamicalDivisions: 0, domicileMasterMethod: "bound", termsVariant: 1 });
      case "computePredominator:night-default": return CD.computePredominator(item.chart, undefined);
      case "computeSevenRays:equal": return CD.computeSevenRays(item.chart, "equal");
      case "computeSevenRays:weighted": return CD.computeSevenRays(item.chart, "weighted");
      case "deriveDerivedHouseRows": return CD.deriveDerivedHouseRows(item.chart, item.base);
      case "buildBands": return CD.buildBands();
      case "obliqueAscensions": return CD.obliqueAscensions(item.lat);
      case "currentBandIndex": return CD.currentBandIndex(CD.buildBands(), item.lat);
      case "parseLat": return CD.parseLat(item.raw);
      case "readLatDeg:params": return CD.readLatDeg(item.chart, null);
      case "readLatDeg:fields": return CD.readLatDeg({ params: {} }, { lat: { value: item.raw } });
      case "toSiderealHour": return CD.toSiderealHour(item.asc);
      case "themaPositions": return CD.themaPositions();
      case "computeDispositors": { const res = DC.computeDispositors(item.objects); return { ...res, finals: [...res.finals] }; }
      case "buildWholeSignRulerRows": return WR.buildWholeSignRulerRows(item.chart);
      case "buildHouseSystemRulerRows": return WR.buildHouseSystemRulerRows(item.chart);
      case "resolveHouseSystem": return WR.resolveHouseSystem(item.chart, null);
      case "resolveHouseSystem:fields": return WR.resolveHouseSystem(item.chart, { hsys: { value: item.fieldsHsys } });
      case "termRulerForVariant": return AM.termRulerForVariant(item.lon, { termsVariant: item.termsVariant, isDiurnal: item.isDiurnal });
      case "buildFacts": return CF.buildFacts(item.chart, item.opts || {});
      case "buildFacts:solarOrbs": return CF.buildFacts(item.chart, item.opts);
      case "runLifespan": return LF.runLifespan(CF.buildFacts(item.chart, {}), { method: item.method });
      case "dodecaLon": return DODECA.dodecaLon(item.lon);
      case "dodecaSignOf": return DODECA.signOf(item.lon);
      default: throw new Error(`未知金标 fn: ${item.fn}`);
    }
  }

  describe("古典页纯函数 · 原版逐字金标", () => {
    it("fixture 覆盖 291 例且无生成期错误", () => {
      expect(cases.length).toBe(291);
      expect(cases.filter(c => c.expected && c.expected.__error)).toEqual([]);
    });

    it("全部金标逐例与原版输出一致", () => {
      const mismatches: string[] = [];
      for (const item of cases) {
        let actual: any;
        try { actual = jsonSafe(runCase(item)); } catch (error: any) { actual = { __error: String(error && error.message ? error.message : error) }; }
        const expected = item.fn === "buildBands" ? layersV314.bands : item.expected;
        if (JSON.stringify(actual) !== JSON.stringify(expected))
          mismatches.push(`${item.fn} ${JSON.stringify(item.label ?? item.lon ?? item.raw ?? item.base ?? item.asc ?? "")} → ${firstDiff(expected, actual)}`);
      }
      expect(mismatches.slice(0, 10)).toEqual([]);
    });

    it("关键锚点（金标样例抽查）", () => {
      const rich = cases.find(c => c.fn === "computeDispositors" && c.label === "rich")!;
      expect(rich.expected.chains.sun).toEqual(["sun"]);
      expect([...rich.expected.finals].sort()).toEqual(["jupiter", "mars", "mercury", "moon", "saturn", "sun", "venus"]);
      expect(rich.expected.loops).toEqual([]);
      expect(cases.find(c => c.fn === "computeDispositors" && c.label === "loop")!.expected.loops).toEqual([["sun", "mars"], ["moon", "venus"]]);
      expect(Object.keys(cases.find(c => c.fn === "computeDispositors" && c.label === "partial")!.expected.chains).sort()).toEqual(["mars", "moon", "sun", "venus"]);
      expect(cases.find(c => c.fn === "currentBandIndex" && c.lat === 31.2)!.expected).toBe(2);
      const asc = cases.find(c => c.fn === "obliqueAscensions" && c.lat === 51.5)!;
      expect(Math.abs((asc.expected as number[]).reduce((a, b) => a + b, 0) - 360)).toBeLessThan(1e-6);
      const em = cases.find(c => c.fn === "computeEminence" && c.label === "day")!;
      expect(em.expected.total).toBe(7);
      expect(em.expected.level).toBe("显著");
      expect(em.expected.rows.map((r: any) => [r.key, r.score])).toEqual([["lights", 1.5], ["fortune", 2], ["doryphory", 1], ["almuten", 2], ["points", 0.5]]);
      const pred = cases.find(c => c.fn === "computePredominator:dynamical")!;
      expect(pred.expected.winner).toBe("Sun");
      expect(pred.expected.boundMaster).toBe("saturn");
    });
  });
});

describe("古典信息架构骨架顺序与空态", () => {
  const HOUSES = ["Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces", "Aries", "Taurus", "Gemini", "Cancer"]
    .map((sign, i) => ({ id: `House${i + 1}`, sign, lon: 120 + i * 30, size: 30, ruler: null }));
  const CHART = {
    params: { lat: "31.2", lon: "120e10", hsys: 1 },
    result: {
      isDiurnal: true, params: { lat: "31.2", hsys: 1 },
      chart: {
        isDiurnal: true, hsys: "Alcabitus",
        objects: [
          { id: "Sun", lon: 135.5, sign: "Leo", signlon: 15.5, house: "House10", ofSect: true, phase: "free", phasisElong: 42.1, degreeQuality: "B", degreeGender: "masculine" },
          { id: "Moon", lon: 95.2, sign: "Cancer", signlon: 5.2, house: "House9", ofSect: false, joy: true, joyHouse: 3, mansion: { idx: 4, cn: "毕宿", nature: "吉", use: "雨" }, outOfBounds: true, oobDelta: 24.5, oobMode: "going" },
          { id: "Mercury", lon: 165.1, sign: "Virgo", signlon: 15.1, house: "House10", ofSect: true, feral: true },
          { id: "Venus", lon: 200.3, sign: "Libra", signlon: 20.3, house: "House3", ofSect: true },
          { id: "Mars", lon: 10.4, sign: "Aries", signlon: 10.4, house: "House8", ofSect: false, apogeeDir: "rising", numberTrend: "increasing" },
          { id: "Jupiter", lon: 255.6, sign: "Sagittarius", signlon: 15.6, house: "House2", ofSect: true, phase: "cazimi", phasisElong: 0.2, phasisEvent: "morningRising", specialDegree: { pitted: true, fortune: false } },
          { id: "Saturn", lon: 285.7, sign: "Capricorn", signlon: 15.7, house: "House4", ofSect: true, degreeQuality: "D", apogeeDir: "falling", numberTrend: "decreasing", lightTrend: "waning" },
          { id: "Asc", lon: 120, sign: "Leo", signlon: 0, house: "House1", mansion: { idx: 5, cn: "觜宿", nature: "凶", use: "旱" } },
        ],
        angles: [{ id: "Asc", lon: 120 }, { id: "MC", lon: 210 }], houses: HOUSES,
      },
      surround: {
        attacks: { Mars: { MinDelta: [{ id: "Sun", aspect: 0, delta: 1.2 }, { id: "Moon", aspect: 180, delta: 2.3 }] } },
        houses: { House3: [{ id: "Sun", delta: 1 }, { id: "Venus", delta: 2 }] },
        planets: { Mercury: [{ id: "Venus", delta: 1 }, { id: "Mars", delta: 2 }] },
        besiegement: [{ target: "Jupiter", kind: "围攻", nature: "凶", severe: true, targetRetro: false, besiegers: [{ id: "Mars", season: "春" }, { id: "Saturn", season: "夏" }], defense: [] }],
      },
    },
  };
  const EMPTY = { result: { chart: { objects: [], houses: [], angles: [] } } };
  function openClassical(chartData: any) {
    const { container } = render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "古典" }));
    const pane = container.querySelector(".deck-classical-pane") as HTMLElement;
    expect(pane).toBeTruthy();
    return { container, pane };
  }
  const sectionTitles = (pane: HTMLElement) => Array.from(pane.querySelectorAll(".deck-section-header h4")).map(el => el.textContent);
  const cardTitles = (pane: HTMLElement) => within(pane).getAllByRole("heading", { level: 4 }).filter(h => h.closest(".classical-card-title")).map(h => h.textContent);

  describe("古典页 · 分节骨架与原版同序", () => {
    it("六个分节 + 衍化，标题顺序与原版逐一对应", () => {
      expect(sectionTitles(openClassical(CHART).pane)).toEqual(["格局补充", "相位动态", "状态", "度数", "医疗", "寿命", "衍化"]);
    });

    it("命盘资料可以直达古典分组，并把焦点移到所选内容", async () => {
      render(<AstroInfoDeck chartData={CHART} natalLayout initialTab="classical" />);
      const scrollIntoView = vi.fn();
      const section = screen.getByRole("region", { name: /^度数$/ });
      section.scrollIntoView = scrollIntoView;
      fireEvent.click(screen.getByRole("button", { name: "古典分组" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: /^度数$/ }));
      await waitFor(() => expect(within(section).getByText("度数")).toHaveFocus());
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
      expect(screen.getByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
    });

    it("格局补充内卡片顺序：接纳/互容/光线围攻/围攻详断/夹宫/夹星/围绕，其后为纬照", () => {
      expect(cardTitles(openClassical(CHART).pane).slice(0, 8)).toEqual(["接纳", "互容", "光线围攻", "围攻详断", "夹宫", "夹星", "围绕", "纬照"]);
    });

    it("主宰星链与宫主两表含整宫制宫主表与当前分宫制宫神星表，且紧随格局补充之后", () => {
      const { pane } = openClassical(CHART);
      expect(within(pane).getByText(/主宰星链/)).toBeTruthy();
      expect(within(pane).getByText(/整宫制宫主表/)).toBeTruthy();
      expect(within(pane).getByText(/当前分宫制/)).toBeTruthy();
      const text = pane.textContent || "";
      expect(text.indexOf("围绕")).toBeLessThan(text.indexOf("主宰星链"));
      expect(text.indexOf("主宰星链")).toBeLessThan(text.indexOf("纬照"));
    });

    it("十二分度归入度数分节（月站之后、医疗之前）", () => {
      const text = openClassical(CHART).pane.textContent || "";
      expect(text.indexOf("月站")).toBeLessThan(text.indexOf("十二分度（Dodecatemoria）"));
      expect(text.indexOf("十二分度（Dodecatemoria）")).toBeLessThan(text.indexOf("身体部位"));
    });

    it("衍化分节四张卡（世界范式盘/派生宫·转宫/显赫程度/七气候带）依次压轴", () => {
      const text = openClassical(CHART).pane.textContent || "";
      let last = text.indexOf("衍化");
      expect(last).toBeGreaterThanOrEqual(0);
      for (const t of ["世界范式盘", "派生宫 · 转宫", "显赫程度", "七气候带"]) {
        const at = text.indexOf(t);
        expect(at, `缺衍化卡「${t}」`).toBeGreaterThan(last);
        last = at;
      }
    });

    it("关系类读原生 Result.surround 真实数据（围攻/夹宫/夹星/围攻详断）", () => {
      const text = openClassical(CHART).pane.textContent || "";
      expect(text).toContain("围攻（最近相位点）");
      expect(text).toContain("夹 第3宫");
      expect(text).toContain("夹 水星");
      expect(text).toContain("围攻（凶）");
      expect(text).toContain("凶剧·见血");
      expect(text).toContain("围绕");
      expect(text).not.toContain("无围绕");
    });
  });

  describe("古典页 · 缺数据即原版空态（不补造）", () => {
    it("无关系与状态数据时逐卡原版空态文案", () => {
      const text = openClassical(EMPTY).pane.textContent || "";
      for (const emptyTxt of [
        "暂无接纳信息", "暂无互容信息", "暂无围攻信息", "无围攻/围荣/围耀",
        "暂无夹宫信息", "暂无夹星信息", "无围绕（紧邻两侧星体跨度 ≥ 90°）",
        "暂无纬照（同/反赤纬）", "无行星出界（赤纬皆在黄赤交角内）", "无行星处其喜乐宫",
        "无野逸行星（七政皆有相）", "暂无月站（回归制，与恒星制 Nakshatra 并存）",
        "无行星落陷度/慢病/增福度",
      ]) expect(text, `缺空态「${emptyTxt}」`).toContain(emptyTxt);
      expect(text).toContain("宗派光");
    });
  });
});

describe("3.14 古典共享存储与口径契约", () => {
  const userKey = "horosa.lc.lifeEvents.v1", corrupt = '{"events":unfinished';
  const archiveKeys = () => Object.keys(localStorage).filter(key => key.startsWith("horosa.corrupt."));
  beforeEach(() => { localStorage.clear(); storage.__resetCorruptUnarchivedForTests(); });
  afterEach(() => vi.restoreAllMocks());

  describe("3.14 古典共享存储", () => {
    it("读取损坏的用户数据前先保存原串，之后的新值不会覆盖这份原串", () => {
      localStorage.setItem(userKey, corrupt);
      expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
      expect(archiveKeys()).toHaveLength(1);
      expect(localStorage.getItem(archiveKeys()[0])).toBe(corrupt);
      expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(true);
      expect(localStorage.getItem(userKey)).toBe("[]");
      expect(localStorage.getItem(archiveKeys()[0])).toBe(corrupt);
    });

    it("留档撞配额时保留原串及现有挂载，拒绝覆盖，腾出空间后可以再保存", () => {
      localStorage.setItem(userKey, corrupt);
      localStorage.setItem("horosa.ai.snapshot.astro.v1", "current mount");
      const set = Storage.prototype.setItem;
      const quota = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
        if (key.startsWith("horosa.corrupt.")) throw new DOMException("full", "QuotaExceededError");
        return set.call(this, key, value);
      });
      expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
      expect(localStorage.getItem(userKey)).toBe(corrupt);
      expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBe("current mount");
      expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(false);
      expect(localStorage.getItem(userKey)).toBe(corrupt);
      quota.mockRestore();
      expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(true);
      expect(localStorage.getItem(userKey)).toBe("[]");
      expect(archiveKeys().map(key => localStorage.getItem(key))).toEqual([corrupt]);
    });

    it("常规清理按注册表清可再生缓存，保留挂载、租约、会话身份及设置", () => {
      const values = {
        "horosa.guadesc.cache.sample": "rebuildable", ziweiSessionTables: "rebuildable tables",
        "horosa.ai.snapshot.astro.v1": "mounted", "horosa.ai.tasks.scheduler.lease": "lease",
        "horosa.ai.window.id": "session identity", "horosa.astro.details.v1": "settings",
      };
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
      expect(storage.clearRecoverableCaches()).toBe(2);
      expect(localStorage.getItem("horosa.guadesc.cache.sample")).toBeNull();
      expect(localStorage.getItem("ziweiSessionTables")).toBeNull();
      for (const key of Object.keys(values).slice(2)) expect(localStorage.getItem(key), key).toBe(values[key as keyof typeof values]);
      storage.purgeQuotaEmergency();
      expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBeNull();
      expect(localStorage.getItem("horosa.ai.tasks.scheduler.lease")).toBe("lease");
      expect(localStorage.getItem("horosa.astro.details.v1")).toBe("settings");
    });

    it("第二档配额重试能腾出挂载缓存，保留用户设置", () => {
      const key = "horosa.astro.details.v1";
      localStorage.setItem("horosa.ai.snapshot.astro.v1", "large mount");
      localStorage.setItem(key, "old settings");
      const set = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, target, value) {
        if (target === key && this.getItem("horosa.ai.snapshot.astro.v1")) throw new DOMException("full", "QuotaExceededError");
        return set.call(this, target, value);
      });
      expect(storage.safeLocalStorageSet(key, "new settings")).toBe(true);
      expect(localStorage.getItem(key)).toBe("new settings");
      expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBeNull();
    });

    it("地图入口也遵守古典入口设置的损坏原串保护", () => {
      localStorage.setItem(userKey, corrupt);
      const set = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
        if (key.startsWith("horosa.corrupt.")) throw new DOMException("full", "QuotaExceededError");
        return set.call(this, key, value);
      });
      expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
      expect(acgStorage.safeLocalStorageSet(userKey, "[]")).toBe(false);
      expect(localStorage.getItem(userKey)).toBe(corrupt);
    });

    it("迁移注册表后仍登记移动端新增的设置键", () => {
      for (const key of ["draconic.settings.v1", "suzhan.settings.v1", "astro.details.v1", "direction.timeLords.v314", "transform.settings.v1", "zodiacsystems.settings.v1", "dongya.settings.v1", "zhufang.settings.v1", "india.tables.settings.v1", "mundane.cycles.v1", "ai.technique-content.v1"])
        expect(classifyStorageKey(`horosa.${key}`), key).toMatchObject({ kind: "settings", backup: true });
    });
  });

  describe("3.14 变换盘和印度口径", () => {
    it.each([["equalFromTransform", "等宫(变换后)"], ["baseFromTransform", "基础宫制(变换后)"]])(
      "%s 按实算宫制标注，宫主表不按整宫折叠",
      (mode, label) => {
        const chart = { hsys: AstroConst.HSYS_Whole_Sign, houses: [{ hsysDerived: mode }] };
        expect(WR.derivedWholeSignLabelOf(chart)).toBe(label);
        expect(WR.resolveHouseSystem({ chart, params: {} })).toMatchObject({ label, isAscWholeSign: false });
      },
    );

    it("月亮视差提示说明印占恒用地心，28宿标签采用参考端牛宿用语", () => {
      expect(CLASSICAL_PARAM_SPEC.find((entry: any) => entry.key === "topocentricMoon")?.hint).toContain("印占各盘恒用地心月");
      expect(AstroConst.INDIA_NAKSHATRA_COUNT_OPTIONS.find((entry: any) => entry.value === 28)?.label).toBe("28 宿(含牛宿 Abhijit)");
      expect(AstroConst.ANTIVERTEX).toBe("Antivertex");
    });
  });
});
