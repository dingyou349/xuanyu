/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "fs/promises";
import path from "path";
import { fetchCelestial, fetchFigures, mapPeriodKeys, getTimelineDrilldown, classifyPeriodToMacro, type XuanxueEventItem } from "../src/xuanshi/dataService";
import { clearXuanShiCache, fetchMap, postXuanShi } from "../src/xuanshi/xuanshiBackendEngine";

describe("xuanshi-celestial-keyword-parity", () => {
/**
 * 星象大典关键词检索与后端 celestial.filter_events 同一火石（haystack 逐字段一致）。
 *
 * 原版依据：astropy/astrostudy/xuanshi/celestial.py filter_events（L237-243）：
 *   hay = original / interpretation / date_phrase / subject / action / target / omen_raw。
 * 此前端上把 modern（白话）与 history（史书）也并进 haystack → 命中面明显变宽：
 *   实测 q=「漢書」后端 8 条 / 端上 608 条；q=「流星」后端 12,071 / 端上 12,350。
 * 金标由 all_celestial.json（原版 celestial_event 逐字导出）按下端 haystack 重算。
 */
describe("星象大典关键词检索（filter_events haystack 同构）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });

  it("q=「漢書」只按后端 haystack 命中（金标 8 条，而非把史书列算进去的 608）", async () => {
    const res = await fetchCelestial({ q: "漢書", page_size: 5 });
    expect(res.total).toBe(8);
  });

  it("任意关键词的命中集合与「按 celestial.filter_events 重算」逐条一致", async () => {
    const cel: any[] = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/all_celestial.json"), "utf-8"),
    );
    const FIELDS = ["original", "interpretation", "date_phrase", "subject", "action", "target", "omen_raw"];
    const expected = (kw: string) =>
      cel.filter((e) =>
        FIELDS.map((f) => e[f] || "")
          .join(" ")
          .toLowerCase()
          .includes(kw.toLowerCase()),
      ).length;
    for (const kw of ["流星", "奎十四度", "漢書"]) {
      const res = await fetchCelestial({ q: kw, page_size: 1 });
      expect(res.total, kw).toBe(expected(kw));
    }
  });
});
});

describe("xuanshi-figures-search-parity", () => {
/**
 * 人物列传检索与后端 editorial.list_figures 同一火石。
 *
 * 原版依据：astropy/astrostudy/xuanshi/editorial.py list_figures/count_figures（L86-88）：
 *   q → `(name LIKE ? OR alt_names LIKE ? OR pinyin LIKE ?)`（占位文案「搜索人物姓名 / 别名 / 拼音…」同口径）。
 * 此前端上把 one_liner 也并进 haystack → 命中面变宽：实测 q=「相术」后端 0 / 端上 9；
 * 「风水」3 / 7；「李淳风」1 / 2（另一位人物仅一句话里含「李淳风」）。金标按 all_figures.json 重算。
 */
describe("人物列传检索（list_figures q 口径同构）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });

  it("q 只按 name / alt_names / pinyin 命中（金标：相术 0 · 风水 3 · 李淳风 1）", async () => {
    expect((await fetchFigures({ status: "all", q: "相术" })).total).toBe(0);
    expect((await fetchFigures({ status: "all", q: "风水" })).total).toBe(3);
    expect((await fetchFigures({ status: "all", q: "李淳风" })).total).toBe(1);
  });

  it("任意关键词的命中集合与「按 list_figures 重算」逐条一致", async () => {
    const figs: any[] = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/all_figures.json"), "utf-8"),
    );
    const expected = (kw: string) => {
      const k = kw.toLowerCase();
      return figs.filter((f) =>
        [f.name, f.alt_names, f.pinyin]
          .map((x) => x || "")
          .join("\u0000")
          .toLowerCase()
          .includes(k),
      ).length;
    };
    for (const kw of ["郭璞", "guopu", "字景纯", "相术"]) {
      const r = await fetchFigures({ status: "all", q: kw });
      expect(r.total, kw).toBe(expected(kw));
    }
  });
});
});

describe("xuanshi-map-period", () => {
/**
 * 玄学史地图 · 朝代筛选口径（原版 queries.map_points 的 Q-483/T-445 修复）：
 * - 细朝代含其粗桶：chip「北宋」→ 命中 by_period 的 {北宋, 宋}（桶名原样）；
 * - 选中朝代后 count = 该期计数（多命中键取最大值，桶与细名是同一批事件的两种计数，相加会重复）；
 * - count_all 另带全时期总数供对照（原版：西安 610 全期 / 唐 19）。
 * 此前移动端只做 by_period[period] 精确匹配：北宋/南宋/十六国等细朝代**整盘为空**。
 */
beforeEach(() => {
  clearXuanShiCache();
});

describe("玄学史地图 · 朝代口径", () => {
  it("mapPeriodKeys：细朝代带粗桶，桶名原样", () => {
    expect(mapPeriodKeys("唐")).toEqual(["唐"]);
    expect(mapPeriodKeys("北宋")).toEqual(["北宋", "宋"]);
    expect(mapPeriodKeys("东晋")).toEqual(["东晋", "两晋"]);
    expect(mapPeriodKeys("西汉")).toEqual(["西汉", "先秦两汉"]);
    expect(mapPeriodKeys("")).toEqual([]);
    expect(mapPeriodKeys(undefined)).toEqual([]);
  });

  it("选中唐：count=该期（西安 19）、count_all=全期（610），按该期排序", async () => {
    const res = await fetchMap("唐");
    const xian = res.points.find(p => p.modern === "西安");
    expect(xian).toMatchObject({ count: 19, count_all: 610 });
    // 排序按该期计数降序
    const counts = res.points.map(p => p.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it("选中北宋（细朝代）：不再空盘，按「宋」桶命中并给出该期计数", async () => {
    const res = await fetchMap("北宋");
    expect(res.points.length).toBeGreaterThan(0);
    const xian = res.points.find(p => p.modern === "西安");
    expect(xian).toMatchObject({ count: 13, count_all: 610 }); // by_period['宋']
  });

  it("省略或传入空白朝代时返回全期标准点位，未知朝代得到空结果", async () => {
    const res = await fetchMap();
    const xian = res.points.find(p => p.modern === "西安");
    expect(xian).toMatchObject({ count: 610, count_all: 610 });
    expect(Object.keys(xian ?? {}).sort()).toEqual(
      ["modern", "lng", "lat", "count", "count_all", "ancient_names", "by_period", "by_history"].sort(),
    );
    await expect(fetchMap("   ")).resolves.toEqual(res);
    await expect(postXuanShi("map", { period: null })).resolves.toEqual(res);
    for (const period of ["全部", "不存在", ["唐"], true]) {
      await expect(postXuanShi("map", { period })).resolves.toMatchObject({ points: [], total: 0 });
    }
  });

  it("离线地图的字段、完整名单和排序与 Rust 复用同一份星阙回包", async () => {
    const fixture = JSON.parse(await fs.readFile(path.resolve(process.cwd(),
      "../rust/xuanyu-core/tests/fixtures/xuanshi-events-original.json"), "utf8"));
    const mapCases = fixture.cases.filter((item: { action: string }) => item.action === "map");
    expect(mapCases).toHaveLength(5);
    for (const { name, payload, expected } of mapCases) {
      const { points, total } = await fetchMap(payload.period);
      expect({ points, total }, name).toEqual(expected);
    }
  });
});
});

describe("xuanshi-timeline-drilldown-parity", () => {
/**
 * 时间轴钻取样本与后端 queries.timeline_drilldown 对齐。
 *
 * 原版依据：astropy/astrostudy/xuanshi/queries.py timeline_drilldown(macro, limit=80)：
 *   `SELECT … FROM xuanxue_event ORDER BY event_id` → 逐行 _period_spec(period, dynasty) 归类，
 *   命中 macro 即收（前 limit 条），period 字段回退链 `period or dynasty or macro`。
 * 此前端上按随包顺序（正史/野载→史书→卷→id）取前 80，与下端 ORDER BY event_id 的样本不同。
 * 金标（参考树 public_data.sqlite + period.py 实算）：唐=2203 条、前 3 = BEIMENGSUOYAN-001/002/003；
 * 春秋=52 条（不足 limit 即全给）。
 */
describe("时间轴钻取（timeline_drilldown 同构）", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      const cleanUrl = new URL(url, "http://localhost").pathname.replace(/^\/+/, "");
      const filePath = path.resolve(process.cwd(), "public", cleanUrl);
      try {
        const text = await fs.readFile(filePath, "utf-8");
        return { ok: true, status: 200, json: async () => JSON.parse(text) } as unknown as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
    });
  });

  it("唐钻取：ORDER BY event_id 前 80（金标首条 BEIMENGSUOYAN-001）", async () => {
    const drill = await getTimelineDrilldown("唐", 80);
    expect(drill.length).toBe(80);
    expect(drill.slice(0, 3).map((e) => e.event_id)).toEqual([
      "BEIMENGSUOYAN-001",
      "BEIMENGSUOYAN-002",
      "BEIMENGSUOYAN-003",
    ]);
    // event_id 升序（恰为取样的选择顺序）
    for (let i = 1; i < drill.length; i++) {
      expect(drill[i - 1].event_id < drill[i].event_id).toBe(true);
    }
  });

  it("不足 limit 时全给（春秋 52 条），且逐条与「按下端规则重算」一致", async () => {
    const all: XuanxueEventItem[] = JSON.parse(
      await fs.readFile(path.resolve(process.cwd(), "public/data/xuanshi/all_events.json"), "utf-8"),
    );
    const ordered = [...all].sort((a, b) =>
      a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0,
    );
    const expected = ordered
      .filter((e) => classifyPeriodToMacro(e.period, e.dynasty) === "春秋")
      .map((e) => ({ ...e, period: e.period || e.dynasty || "春秋" }));
    const drill = await getTimelineDrilldown("春秋", 200);
    expect(drill.length).toBe(52);
    expect(drill.length).toBe(expected.length);
    expect(drill).toEqual(expected);
  });

  it("period 回退链 period → dynasty → macro（后端 `r['period'] or r['dynasty'] or macro`）", async () => {
    const drill = await getTimelineDrilldown("明", 80);
    expect(drill.length).toBe(80);
    for (const e of drill) {
      expect(e.period).toBe(e.period || e.dynasty || "明");
      expect(Boolean(e.period)).toBe(true);
    }
    // 金标首条（ORDER BY event_id）
    expect(drill[0].event_id).toBe("BEISHI-RELREB-001");
  });
});
});
