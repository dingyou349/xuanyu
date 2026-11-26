import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  postXuanShi,
  postXuanShiCached,
  clearXuanShiCache,
  getBackendDriver,
  setBackendDriver,
  probePythonDaemon,
  getBackendEngineStatus,
  fetchSummary,
  fetchEvents,
  fetchEvent,
  fetchCelestial,
  fetchCelestialEvent,
  fetchDecadeOmens,
  fetchMicrochronology,
  fetchFigures,
  fetchFigure,
  fetchTechniques,
  fetchTechnique,
  fetchCelestialTerms,
  fetchCelestialTerm,
  fetchDynasties,
  fetchDynasty,
  fetchStories,
  fetchStory,
  fetchChannels,
  fetchMap,
  fetchPersonsGraph,
  fetchTimeline,
  fetchSearch,
  fetchFacets,
  fetchEventsMeta,
  fetchDaily,
} from "../src/xuanshi/xuanshiBackendEngine";

describe("XuanShi Virtual Python Backend & WASM Multi-Driver Engine", () => {
  beforeEach(() => {
    clearXuanShiCache();
    setBackendDriver("local-fast");
  });

  describe("1. Backend Driver Management & Engine Diagnostics", () => {
    it("initializes with local-fast driver as default for 0ms zero-latency performance", () => {
      expect(getBackendDriver()).toBe("local-fast");
    });

    it("allows switching drivers between local-fast, wasm-sqlite, and python-remote", () => {
      setBackendDriver("wasm-sqlite");
      expect(getBackendDriver()).toBe("wasm-sqlite");

      setBackendDriver("python-remote");
      expect(getBackendDriver()).toBe("python-remote");

      setBackendDriver("local-fast");
      expect(getBackendDriver()).toBe("local-fast");
    });

    it("probes python daemon safely and handles offline state gracefully", async () => {
      const isAlive = await probePythonDaemon(200);
      expect(typeof isAlive).toBe("boolean");
    });

    it("reports comprehensive backend engine runtime metrics", async () => {
      const status = await getBackendEngineStatus();
      expect(status.driver).toBe("local-fast");
      expect(status.wasmAvailable).toBe(true);
      expect(status.totalRecordsLoaded.events).toBeGreaterThan(0);
      expect(status.totalRecordsLoaded.celestial).toBeGreaterThan(0);
      expect(status.totalRecordsLoaded.figures).toBeGreaterThan(0);
    });
  });

  describe("2. Core RPC Endpoints (1:1 webxuanshisrv.py Protocol Parity)", () => {
    it("postXuanShi('summary') matches global_summary() schema", async () => {
      const summary = await postXuanShi("summary");
      expect(summary).toBeDefined();
      expect(summary.counts).toBeDefined();
      expect(summary.counts.xuanxue_events).toBeGreaterThanOrEqual(7920);
      expect(summary.counts.celestial_events).toBeGreaterThanOrEqual(27000);
      expect(summary.counts.figures_total).toBeGreaterThanOrEqual(3400);
      expect(summary.events_by_tradition).toBeDefined();
      expect(Array.isArray(summary.histories)).toBe(true);
    });

    it("postXuanShi('events') supports pagination and multi-facet filtering", async () => {
      const res = await postXuanShi("events", { page: 1, page_size: 10, tradition: "正史" });
      expect(res.items).toBeDefined();
      expect(Array.isArray(res.items)).toBe(true);
      expect(res.items.length).toBeLessThanOrEqual(10);
      expect(res.total).toBeGreaterThan(0);
      expect(res.page).toBe(1);
      expect(res.page_size).toBe(10);
    });

    it("postXuanShi('events') sorts events 1:1 matching upstream XingQue PC queries.py", async () => {
      // 1. 正史传统前10条事件ID顺序与星阙端 100% 对齐 (三國志 13/2/25/28/29...)
      const zsRes = await postXuanShi("events", { page: 1, page_size: 10, tradition: "正史" });
      expect(zsRes.total).toBe(1666);
      const expectedZsTop10 = [
        "SANGUO-002",
        "SANGUO-001",
        "SANGUO-LIJIAO-001",
        "SANGUO-NET-003",
        "SANGUO-NET-004",
        "SANGUO-003",
        "SANGUO-004",
        "SANGUO-005",
        "SANGUO-006",
        "SANGUO-007",
      ];
      expect(zsRes.items.map((e: any) => e.event_id)).toEqual(expectedZsTop10);

      // 2. 野载传统前10条事件ID顺序与星阙端 100% 对齐 (世説新語...)
      const yzRes = await postXuanShi("events", { page: 1, page_size: 10, tradition: "野载" });
      expect(yzRes.total).toBe(6255);
      const expectedYzTop10 = [
        "SHISHUO-001",
        "SHISHUO-002",
        "SHISHUO-003",
        "SHISHUO-004",
        "SHISHUO-005",
        "SHISHUO-006",
        "SHISHUO-007",
        "SHISHUO-008",
        "SHISHUO-009",
        "SHISHUO-010",
      ];
      expect(yzRes.items.map((e: any) => e.event_id)).toEqual(expectedYzTop10);

      // 3. 唐代正史事件前5条排序与星阙端 100% 对齐 (新唐書 107...)
      const tangRes = await postXuanShi("events", {
        tradition: "正史",
        dynasties: ["唐"],
        page: 1,
        page_size: 5,
      });
      expect(tangRes.total).toBe(159);
      const expectedTangTop5 = [
        "XTS-065",
        "XTS-066",
        "XTS-067",
        "XTS-068",
        "XTS-P0-002",
      ];
      expect(tangRes.items.map((e: any) => e.event_id)).toEqual(expectedTangTop5);
    });

    it("postXuanShi('event') fetches specific event record by event_id with dianjing, reading, and relations", async () => {
      const list = await postXuanShi("events", { page: 1, page_size: 1 });
      const firstId = list.items[0]?.event_id;
      expect(firstId).toBeDefined();

      const detail = await postXuanShi("event", { event_id: firstId });
      expect(detail.event_id).toBe(firstId);
      expect(detail.title).toBeDefined();
      expect(detail.dianjing).toBeDefined();
      expect(detail.reading).toBeDefined();
      expect(Array.isArray(detail.same_dyn)).toBe(true);
      expect(Array.isArray(detail.same_hist)).toBe(true);
    });

    it("postXuanShi('celestial') returns astronomical observations with filtering", async () => {
      const res = await postXuanShi("celestial", { page: 1, page_size: 15, omen: "日食" });
      expect(Array.isArray(res.items)).toBe(true);
      expect(res.items.length).toBeLessThanOrEqual(15);
      expect(res.total).toBeGreaterThan(0);
    });

    it("postXuanShi('microchronology') returns decadal chronological slice with events and summary", async () => {
      const res = await postXuanShi("microchronology", { limit: 20 });
      expect(Array.isArray(res.events)).toBe(true);
      expect(res.events.length).toBeLessThanOrEqual(20);
      expect(res.summary).toBeDefined();
      expect(Array.isArray(res.summary.by_decade)).toBe(true);
      expect(Array.isArray(res.summary.by_history)).toBe(true);
      expect(Array.isArray(res.summary.by_omen)).toBe(true);
      expect(res.summary.total).toBeGreaterThan(0);
    });

    it("postXuanShi('microchronology') sorts events chronologically 1:1 matching upstream XingQue", async () => {
      const res = await postXuanShi("microchronology", { limit: 10 });
      expect(res.events.length).toBe(10);

      // 验证第1条天象为公元前139年西汉汉书天象 TWCHRON-00359，与星阙端完全一致
      expect(res.events[0].event_id).toBe("TWCHRON-00359");
      expect(res.events[0].year).toBe(-139);
      expect(res.events[0].modern_date_disp).toBe("前139年3月");

      // 验证前10条事件ID顺序与星阙端 upstream 完全一致
      const expectedTop10 = [
        "TWCHRON-00359",
        "TWCHRON-00405",
        "TWCHRON-00362",
        "TWCHRON-00126",
        "TWCHRON-00239",
        "TWCHRON-00252",
        "TWCHRON-00198",
        "TWCHRON-00364",
        "TWCHRON-00199",
        "TWCHRON-00366",
      ];
      const actualTop10 = res.events.map((e: any) => e.event_id);
      expect(actualTop10).toEqual(expectedTop10);

      // 验证年份单调递增性
      for (let i = 0; i < res.events.length - 1; i++) {
        const y1 = res.events[i].year;
        const y2 = res.events[i + 1].year;
        if (y1 !== null && y2 !== null) {
          expect(y1).toBeLessThanOrEqual(y2);
        }
      }
    });

    it("postXuanShi('decade_omens') returns decadal stacked area dataset", async () => {
      const res = await postXuanShi("decade_omens");
      expect(Array.isArray(res.decades)).toBe(true);
      expect(Array.isArray(res.series)).toBe(true);
    });

    it("postXuanShi('figures') returns historical masters with pagination and counts", async () => {
      const res = await postXuanShi("figures", { limit: 20, offset: 0 });
      expect(Array.isArray(res.items)).toBe(true);
      expect(res.items.length).toBeLessThanOrEqual(20);
      expect(res.total).toBeGreaterThanOrEqual(10);
      expect(Array.isArray(res.dynasties)).toBe(true);

      // 验证人物排序对齐星阙：(birth_year IS NULL), birth_year, name
      // 前排宗师应包含最早纪年生年（如老子 -571，孔子 -551等）
      const firstWithBirth = res.items.filter((x: any) => x.birth_year != null);
      expect(firstWithBirth.length).toBeGreaterThan(0);
      expect(firstWithBirth[0].birth_year).toBeLessThan(0); // 公元前老子/孔子/战国宗师

      // 验证出生年份严格升序
      for (let i = 0; i < firstWithBirth.length - 1; i++) {
        expect(firstWithBirth[i].birth_year).toBeLessThanOrEqual(firstWithBirth[i + 1].birth_year);
      }

      // 验证朝代排列对齐宏历史时间轴（西周、春秋、战国...在唐、宋、明之前）
      const dynNames = res.dynasties.map((d: any) => (Array.isArray(d) ? d[0] : d.name));
      const idxXiZhou = dynNames.indexOf("西周");
      const idxTang = dynNames.indexOf("唐");
      const idxSong = dynNames.indexOf("北宋");
      const idxMing = dynNames.indexOf("明");
      if (idxXiZhou !== -1 && idxTang !== -1) {
        expect(idxXiZhou).toBeLessThan(idxTang);
      }
      if (idxTang !== -1 && idxSong !== -1) {
        expect(idxTang).toBeLessThan(idxSong);
      }
      if (idxSong !== -1 && idxMing !== -1) {
        expect(idxSong).toBeLessThan(idxMing);
      }
    });

    it("postXuanShi('figure') retrieves detailed master biography", async () => {
      const list = await postXuanShi("figures", { limit: 1 });
      const slug = list.items[0]?.slug;
      expect(slug).toBeDefined();

      const detail = await postXuanShi("figure", { slug });
      expect(detail.slug).toBe(slug);
      expect(detail.name).toBeDefined();
    });

    it("postXuanShi('techniques') and ('technique') return divination techniques", async () => {
      const techs = await postXuanShi("techniques");
      expect(Array.isArray(techs)).toBe(true);
      expect(techs.length).toBeGreaterThan(0);

      const firstSlug = techs[0].slug;
      const single = await postXuanShi("technique", { slug: firstSlug });
      expect(single.slug).toBe(firstSlug);
    });

    it("postXuanShi('stories') and ('story') return esoteric stories", async () => {
      const stories = await postXuanShi("stories", { limit: 5 });
      expect(Array.isArray(stories.items)).toBe(true);
      expect(stories.items.length).toBeGreaterThan(0);

      const slug = stories.items[0].slug;
      const single = await postXuanShi("story", { slug });
      expect(single.slug).toBe(slug);
    });

    it("postXuanShi('map') returns geospatial capital coordinates and points", async () => {
      const mapRes = await postXuanShi("map");
      expect(Array.isArray(mapRes.points)).toBe(true);
      expect(mapRes.total).toBeGreaterThan(0);
    });

    it("postXuanShi('persons_graph') returns cooccurrence network nodes and edges", async () => {
      const graph = await postXuanShi("persons_graph", { top_n: 50 });
      expect(Array.isArray(graph.nodes)).toBe(true);
      expect(Array.isArray(graph.edges)).toBe(true);
    });

    it("postXuanShi('timeline') returns dynasty macro timelines", async () => {
      const timeline = await postXuanShi("timeline");
      expect(Array.isArray(timeline.series)).toBe(true);
      expect(timeline.total).toBeGreaterThan(0);
    });

    it("postXuanShi('facets') and ('events_meta') return navigation metadata", async () => {
      const facets = await postXuanShi("facets");
      expect(Array.isArray(facets.traditions)).toBe(true);
      expect(facets.options.dynasty.length).toBeGreaterThan(0);

      const meta = await postXuanShi("events_meta");
      expect(meta.counts).toBeDefined();
      expect(Array.isArray(meta.traditions)).toBe(true);
    });

    it("postXuanShi('search') performs cross-entity full text retrieval", async () => {
      const searchRes = await postXuanShi("search", { q: "汉" });
      expect(Array.isArray(searchRes.items)).toBe(true);
      expect(searchRes.total).toBeGreaterThan(0);
    });

    it("postXuanShi('daily') returns daily featured recommendations", async () => {
      const daily = await postXuanShi("daily");
      expect(daily).toBeDefined();
      expect(daily.figure || daily.story || daily.event).toBeDefined();
    });
  });

  describe("3. Caching & Performance (postXuanShiCached & clearXuanShiCache)", () => {
    it("caches idempotent read results and reuses cached response on subsequent calls", async () => {
      const res1 = await postXuanShiCached("summary", {});
      const res2 = await postXuanShiCached("summary", {});
      expect(res1).toBe(res2); // Same object reference from memory LRU cache
    });

    it("clears cache completely when clearXuanShiCache is called", async () => {
      await postXuanShiCached("summary", {});
      let status = await getBackendEngineStatus();
      expect(status.cacheSize).toBeGreaterThan(0);

      clearXuanShiCache();
      status = await getBackendEngineStatus();
      expect(status.cacheSize).toBe(0);
    });
  });

  describe("4. High-Level Convenience Endpoints (services/xuanshi.js 1:1 Parity)", () => {
    it("fetches summary, events, figures, and timeline via convenience shortcuts", async () => {
      const [summary, events, figures, timeline] = await Promise.all([
        fetchSummary(),
        fetchEvents({ page: 1, page_size: 5 }),
        fetchFigures({ limit: 5 }),
        fetchTimeline(),
      ]);

      expect(summary.counts).toBeDefined();
      expect(events.items.length).toBeLessThanOrEqual(5);
      expect(figures.items.length).toBeLessThanOrEqual(5);
      expect(timeline.series.length).toBeGreaterThan(0);
    });
  });

  describe("5. Python Remote Driver Fallback Resilience", () => {
    it("gracefully falls back to local/wasm engine when python-remote is set but daemon is offline", async () => {
      setBackendDriver("python-remote");
      // Even if 127.0.0.1:8899 is not running, it must not throw and should safely return data
      const summary = await postXuanShi("summary");
      expect(summary.counts).toBeDefined();
      expect(summary.counts.xuanxue_events).toBeGreaterThan(0);
    });
  });

  describe("6. Phase 2: SQLite-WASM Native Database Engine", () => {
    it("initializes SQLite WASM engine and executes native SQL queries", async () => {
      const { initSqliteWasm, executeSql, getWasmSqliteState } = await import("../src/xuanshi/xuanshiSqliteWasm");
      const inited = await initSqliteWasm();
      expect(typeof inited).toBe("boolean");

      // Execute SQL SELECT query against public database
      const qRes = await executeSql("SELECT * FROM xuanxue_event LIMIT 5", [], "public");
      expect(Array.isArray(qRes.rows)).toBe(true);
      expect(qRes.executionTimeMs).toBeGreaterThanOrEqual(0);

      // Check state
      const state = getWasmSqliteState();
      expect(state.totalQueriesExecuted).toBeGreaterThan(0);
    });

    it("postXuanShi routes through SQLite-WASM engine when driver is set to wasm-sqlite", async () => {
      setBackendDriver("wasm-sqlite");
      const eventRes = await postXuanShi("event", { event_id: "SHIJI-CQ-001" });
      expect(eventRes).toBeDefined();
      expect(eventRes.event_id).toBe("SHIJI-CQ-001");
      expect(eventRes.title).toContain("周西伯");
    });
  });

  describe("7. 后端能力登记中心（死扇出删除后的唯一入口）", () => {
    it("驱动状态直接读真实驱动；能力表只能显式取，且不含虚假原生能力", async () => {
      const { getAllowedChartKinds, inspectUniversalHub } = await import(
        "../src/platform/pythonBackendHub"
      );
      // 2026-10-18 T12：universalPost/setGlobalBackendMode/serviceHandlers 是零调用的死扇出，已删除。
      // 驱动切换的唯一真值是 xuanshiBackendEngine.setBackendDriver。
      setBackendDriver("wasm-sqlite");
      expect(getBackendDriver()).toBe("wasm-sqlite");
      setBackendDriver("local-fast");
      expect(getBackendDriver()).toBe("local-fast");

      // allowedcharts 的唯一活路径：网页端返回离线真值表（只承认本地 TS 引擎真实能算的技法）
      const allowed = await getAllowedChartKinds();
      expect(allowed.bazi).toBe(true);
      expect(allowed.natal, "网页端不得声称能算 natal（原生建盘能力）").not.toBe(true);

      const hubStatus = await inspectUniversalHub();
      expect(hubStatus.driver).toBe("local-fast");
      expect(hubStatus.services.length).toBeGreaterThanOrEqual(3);
      // 能力清单派生自单一真值表（不是第二份手写清单）
      expect(hubStatus.nativeBuildKinds).toContain("bazi");
      expect(hubStatus.offlineKinds.sort()).toEqual(["bazi", "guazhan", "liureng-gods", "qimen", "taiyi", "ziwei"].sort());
      expect(hubStatus.registeredEndpoints).toContain("allowedcharts");
    });
  });
});

