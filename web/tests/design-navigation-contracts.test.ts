/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { readRouteFromWindow, routeToRouterPath, bottomTabForPage } from "../src/routes/appRoute";
import { TECHNIQUE_MENU, menuGroups } from "../src/design/techniqueMenu";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { CLIENT_STANDALONE_MODULES } from "../src/components/module-form/moduleConstants";
import * as registry from "../src/domainRegistry";
import { METAPHYSICAL_REALMS, TECHNIQUE_METADATA, getClusterForModule, getRealmForModule } from "../src/domainRegistry";
const MENU_UNREACHABLE_KIND_SET: ReadonlySet<string> = new Set([
  "secondary", "profection", "solararc", "solarreturn", "lunarreturn", "planetaryarc", "zodiacalrelease",
  "analysis", "harmonic", "draconic", "relocation", "composite", "nongli",
]);
import { contractKinds, menuReachableKinds } from "./helpers/contractCatalog";

describe("design-routes", () => {
describe("routes", () => {
  const goto = (url: string) => window.history.replaceState(null, "", url);

  it("defaults to home", () => {
    goto("/");
    expect(readRouteFromWindow().page).toBe("home");
  });

  it("keeps chart deep links", () => {
    goto("/chart/result");
    expect(readRouteFromWindow()).toMatchObject({ page: "chart", step: "result" });
  });

  it("round-trips the exact quantified chart view and ignores views outside that tool", () => {
    goto("/chart/result/auxchart/germanytech/dial90");
    expect(readRouteFromWindow()).toEqual({ page: "chart", step: "result", menu: "auxchart", subtab: "germanytech", view: "dial90" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/chart/result/auxchart/germanytech/dial90");
    goto("/chart/result/auxchart/babylon/dial90");
    expect(readRouteFromWindow().view).toBeUndefined();
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/chart/result/auxchart/babylon");
  });

  it("keeps local chart deep links", () => {
    goto("/chart/local/abc-123");
    expect(readRouteFromWindow()).toMatchObject({ page: "chart", step: "result", localId: "abc-123" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/chart/local/abc-123");
  });

  it("resolves /chart/direction and drops legacy /direction alias", () => {
    goto("/direction");
    expect(readRouteFromWindow()).toEqual({ page: "home", step: "input" });
    goto("/chart/direction");
    expect(readRouteFromWindow()).toMatchObject({ page: "chart", mode: "direction" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/chart/direction");
  });

  it("maps /profile?tab=charts under the profile tab", () => {
    goto("/profile?tab=charts");
    expect(readRouteFromWindow()).toMatchObject({ page: "profile", step: "input", tab: "charts" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/profile?tab=charts");
    expect(bottomTabForPage("profile")).toBe("profile");
  });

  it("maps bottom tabs", () => {
    expect(bottomTabForPage("chart")).toBe("technique");
    expect(bottomTabForPage("profile")).toBe("profile");
    expect(bottomTabForPage("lidian")).toBe("lidian");
    expect(bottomTabForPage("dianji")).toBe("lidian");
    expect(bottomTabForPage("xuanshi")).toBe("lidian");
    expect(bottomTabForPage("home")).toBe("home");
    expect(bottomTabForPage("ai")).toBe("ai");
  });

  it("round-trips home and nested knowledge routes", () => {
    expect(routeToRouterPath({ page: "home", step: "input" })).toBe("/home");
    for (const sub of ["astrodata", "planetarium", "verify"] as const) {
      goto(`/lidian/${sub}`);
      expect(readRouteFromWindow()).toMatchObject({ page: "lidian", subtab: sub });
      expect(routeToRouterPath(readRouteFromWindow())).toBe(`/lidian/${sub}`);
    }
    goto("/dianji");
    expect(readRouteFromWindow()).toMatchObject({ page: "dianji" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/dianji");
    goto("/xuanshi");
    expect(readRouteFromWindow()).toMatchObject({ page: "xuanshi" });
    expect(routeToRouterPath(readRouteFromWindow())).toBe("/xuanshi");
    for (const sub of ["events", "figures", "celestial"] as const) {
      goto(`/xuanshi/${sub}`);
      expect(readRouteFromWindow()).toMatchObject({ page: "xuanshi", subtab: sub });
      expect(routeToRouterPath(readRouteFromWindow())).toBe(`/xuanshi/${sub}`);
    }
  });

  it("resolves legacy top-level auxiliary aliases back to /home", () => {
    for (const legacy of ["horary", "election", "mundane", "babylon"]) {
      goto(`/${legacy}`);
      expect(readRouteFromWindow()).toEqual({ page: "home", step: "input" });
    }
  });
});
});

describe("design-technique-menu", () => {
describe("technique menu", () => {
  it("covers the 29 main menus (including dianji & verify)", () => {
    expect(TECHNIQUE_MENU).toHaveLength(29);
    expect(menuGroups()).toEqual(["命", "卜", "工具"]);
  });

  it("maps every item to a kind or a page", () => {
    for (const item of TECHNIQUE_MENU) {
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.kind || item.page).toBeTruthy();
    }
  });

  it("每条菜单/subtab 的 kind 都能在模块目录中找到（防止点击静默无反应）", () => {
    const known = new Set(
      [...COMPLETE_MODULE_DIRECTORY, ...CLIENT_STANDALONE_MODULES].map((m) => m.kind),
    );
    const missing: string[] = [];
    for (const item of TECHNIQUE_MENU) {
      const kinds = [item.kind, ...(item.subtabs ?? []).map((tab) => tab.kind)]
        .filter((kind): kind is string => Boolean(kind));
      for (const kind of kinds) {
        if (!known.has(kind)) missing.push(`${item.id}:${kind}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("27 条菜单全部配了搜索关键词（全表零赋值会让别名词搜不到）", () => {    const missing = TECHNIQUE_MENU.filter((item) => !item.keywords?.trim()).map((item) => item.id);
    expect(missing).toEqual([]);
    // 关键词要能覆盖用户常用别名，而不是把 label 再抄一遍。
    const searchText = (id: string) => {
      const item = TECHNIQUE_MENU.find((entry) => entry.id === id)!;
      return [item.label, item.keywords, ...(item.subtabs ?? []).map((tab) => tab.label)].join(" ");
    };
    expect(searchText("bazi")).toContain("子平");
    expect(searchText("indiachart")).toContain("吠陀");
    expect(searchText("dunjia")).toContain("遁甲");
    expect(searchText("cnyibu")).toContain("飞宫小奇门");
    expect(searchText("zeri")).toContain("择吉");
  });

  it("子页签结构锁：8 组子页签菜单 + 21 条单技法入口", () => {
    const withSubtabs = TECHNIQUE_MENU.filter((item) => item.subtabs?.length);
    expect(withSubtabs.map((item) => item.id)).toEqual([
      "auxchart",
      "relativechart",
      "shusuan",
      "mingother",
      "cnyibu",
      "calendar",
      "cntradition",
      "zeri",
    ]);
    const counts = Object.fromEntries(
      withSubtabs.map((item) => [item.id, item.subtabs!.length]),
    );
    expect(counts).toEqual({
      auxchart: 14,
      relativechart: 7,
      shusuan: 9,
      mingother: 5,
      cnyibu: 14,
      calendar: 4,
      cntradition: 3,
      zeri: 10,
    });
    expect(TECHNIQUE_MENU.filter((item) => !item.subtabs?.length)).toHaveLength(21);
  });

  it("keeps ids unique and subtabs routable", () => {
    const ids = TECHNIQUE_MENU.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of TECHNIQUE_MENU) {
      for (const subtab of item.subtabs ?? []) {
        expect(subtab.label.length).toBeGreaterThan(0);
        expect(Boolean(subtab.kind || subtab.page)).toBe(true);
      }
    }
  });
});
});

describe("ia-convergence", () => {
/**
 * IA 收敛（E5 ③）：导航只有一套（27 条菜单 → 子页签 → kind），
 * domainRegistry 的 cluster 只是展示层分组。两件事必须被测试钉住：
 *   1. 「契约 kind − 菜单可达 kind」必须精确等于登记的白名单（不静默丢 kind）；
 *   2. cluster.kinds 只能是 metadata 派生的视图子集，漂移必须落在登记白名单里。
 */
const CLUSTER_VIEW_DRIFT = ["auxiliary-gong12", "auxiliary-pithy", "auxiliary-guasym"];

describe("IA 单入口：菜单是唯一导航真值", () => {
  const contract = contractKinds();
  const menuKinds = menuReachableKinds(TECHNIQUE_MENU);

  it("契约 40 kind 与 27 条菜单的差集精确等于登记白名单", () => {
    const unreachable = contract.filter((kind) => !menuKinds.includes(kind)).sort();
    expect(unreachable).toEqual([...MENU_UNREACHABLE_KIND_SET].sort());
    expect(unreachable).toHaveLength(13);
  });

  it("白名单里每个 kind 都能从 kind 直选目录进入（不是死 kind）", () => {
    const directoryKinds = new Set(COMPLETE_MODULE_DIRECTORY.map((module) => module.kind));
    for (const kind of MENU_UNREACHABLE_KIND_SET) {
      expect(directoryKinds.has(kind), `kind ${kind} 既无菜单主页也不在模块目录`).toBe(true);
    }
  });

  it("菜单可达 kind 与白名单不重叠（一个 kind 不该有两个入口登记）", () => {
    for (const kind of menuKinds) expect(MENU_UNREACHABLE_KIND_SET.has(kind)).toBe(false);
  });

  it("29 条菜单的 kind/子页 kind 都能解析到具体计算 kind", () => {
    expect(TECHNIQUE_MENU).toHaveLength(29);
    for (const kind of menuKinds) expect(kind.length).toBeGreaterThan(0);
  });
});

describe("domainRegistry 是展示层，不是第二套入口", () => {
  const metadataKinds = Object.keys(TECHNIQUE_METADATA);

  it("不导出任何导航/启动函数（入口只在 techniqueMenu + App.autoStartTechnique）", () => {
    const entryLike = Object.keys(registry).filter((key) => /navigate|open|start|goto|launch/i.test(key));
    expect(entryLike).toEqual([]);
  });

  it("cluster.kinds 只允许 metadata 派生值 + 登记漂移（auxiliary 三件）", () => {
    for (const realm of METAPHYSICAL_REALMS) {
      for (const cluster of realm.clusters) {
        const derived = new Set(
          metadataKinds.filter((kind) => TECHNIQUE_METADATA[kind].clusterId === cluster.id),
        );
        const drift = CLUSTER_VIEW_DRIFT.filter((kind) => derived.has(kind));
        for (const kind of cluster.kinds) {
          const allowed = derived.has(kind) || drift.includes(kind);
          expect(allowed, `${realm.id}/${cluster.id} 的 kind ${kind} 不在 metadata 派生子集内`).toBe(true);
        }
        for (const kind of derived) {
          const declared = cluster.kinds.includes(kind);
          expect(declared || drift.includes(kind), `${cluster.id} 漏列 metadata kind ${kind}`).toBe(true);
        }
      }
    }
  });

  it("cluster 里出现的 kind 都是可排盘的真实 kind（metadata 或 auxiliary 伪 kind）", () => {
    const known = new Set([...metadataKinds, ...CLUSTER_VIEW_DRIFT]);
    for (const realm of METAPHYSICAL_REALMS) {
      for (const cluster of realm.clusters) {
        for (const kind of cluster.kinds) {
          expect(known.has(kind), `${cluster.id} 的 kind ${kind} 未登记`).toBe(true);
        }
      }
    }
  });
});
});

describe("technique-metadata-coverage", () => {
/**
 * 辅助三技法元数据（报告 Top6）。
 *
 * 缺陷：`auxiliary-gong12 / auxiliary-pithy / auxiliary-guasym` 未登记进 TECHNIQUE_METADATA，
 * 于是 `getRealmForModule` 兜底 `fate`（domainRegistry.ts 的 `?? "fate"`）→「八卦类象」被错排进
 * 「命」境界，技法卡也没有副标题/标签/关键词，帮助弹窗标题退化成 kind 原文。
 *
 * 本文件锁定三件事：①三条元数据齐备且字段非空；②realm 与 cluster 互相自洽（cluster 确实
 * 挂在所声明的境界下）；③它们取到的是**显式声明值**而不是兜底值。
 */

const AUXILIARY_KINDS = ["auxiliary-gong12", "auxiliary-pithy", "auxiliary-guasym"] as const;

/** 每条元数据都应该落在一个真实存在的境界 + 该境界下真实存在的簇 */
const clusterOf = (realmId: string, clusterId: string) =>
  METAPHYSICAL_REALMS.find((r) => r.id === realmId)?.clusters.find((c) => c.id === clusterId);

describe("辅助三技法元数据登记（原版 CnTraditionMain 的 3 个 TabPane）", () => {
  it.each(AUXILIARY_KINDS)("%s 已在 TECHNIQUE_METADATA 完整登记", (kind) => {
    const meta = TECHNIQUE_METADATA[kind];
    expect(meta, `${kind} 缺失 TECHNIQUE_METADATA`).toBeDefined();
    expect(meta.name.trim().length).toBeGreaterThan(0);
    expect(meta.subTitle.trim().length).toBeGreaterThan(0);
    expect(meta.tag.trim().length).toBeGreaterThan(0);
    expect(meta.icon.trim().length).toBeGreaterThan(0);
    expect(meta.keywords.trim().length).toBeGreaterThan(0);
    // 关键词要包含中文技法名，便于技法页搜索命中
    expect(meta.keywords).toContain(meta.name);
    // 图标不得是彩色 emoji（与 technique-icons-theme.test.tsx 同一判据）
    expect(/[\u{1F300}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1F1E0}-\u{1F1FF}]/u.test(meta.icon)).toBe(false);
  });

  it.each(AUXILIARY_KINDS)("%s 的 realm / clusterId 互相自洽（不是硬塞进别的境界的簇）", (kind) => {
    const meta = TECHNIQUE_METADATA[kind];
    expect(["fate", "shusuan", "oracle", "cosmos"]).toContain(meta.realm);
    const cluster = clusterOf(meta.realm, meta.clusterId);
    expect(cluster, `${kind}: cluster ${meta.clusterId} 不在境界 ${meta.realm} 下`).toBeDefined();
    expect(getClusterForModule(kind)).toBe(meta.clusterId);
  });

  it("不再落到 fate/natal 兜底：取到的是显式声明值", () => {
    // 兜底本身仍在（未知 kind 才用），故先锁定兜底存在
    expect(getRealmForModule("no-such-kind-at-all")).toBe("fate");
    expect(getClusterForModule("no-such-kind-at-all")).toBe("natal");

    AUXILIARY_KINDS.forEach((kind) => {
      const meta = TECHNIQUE_METADATA[kind];
      expect(getRealmForModule(kind)).toBe(meta.realm);
      // 关键回归：「八卦类象」曾被兜底进「命」境界，现按内容归入「卜」（周易六爻与古筮）
      if (kind === "auxiliary-guasym") {
        expect(getRealmForModule(kind)).toBe("oracle");
        expect(getRealmForModule(kind)).not.toBe("fate");
        expect(getClusterForModule(kind)).toBe("iching");
      }
    });
  });

  it("三件的境界与簇落位与内容一致（不把易象塞进命理、不把八字塞进卜）", () => {
    expect(getRealmForModule("auxiliary-guasym")).toBe("oracle"); // 卦象取象
    expect(getRealmForModule("auxiliary-gong12")).toBe("fate"); // 神煞串宫（本命/流年）
    expect(getRealmForModule("auxiliary-pithy")).toBe("fate"); // 八字断语
    // 三者名字与技法目录里的 label 一致（completeModuleDirectory 的 label）
    expect(TECHNIQUE_METADATA["auxiliary-guasym"].name).toBe("八卦类象");
    expect(TECHNIQUE_METADATA["auxiliary-gong12"].name).toBe("十二串宫");
    expect(TECHNIQUE_METADATA["auxiliary-pithy"].name).toBe("八字规则");
  });

  // 显式放宽超时：本用例要动态 import helpRegistry（连带加载全部帮助文档，冷启动约 3s），
  // 全量套件并发时曾因超出默认 5s 判超时（vitest 报 STACK_TRACE_ERROR），非断言失败。
  it("帮助弹窗标题不再是 kind 原文（getHelpTitle 走 TECHNIQUE_METADATA）", { timeout: 20000 }, async () => {
    const { getHelpTitle } = await import("../src/renderers/help/helpRegistry");
    expect(getHelpTitle("auxiliary-guasym")).toBe("八卦类象");
    expect(getHelpTitle("auxiliary-gong12")).toBe("十二串宫");
    expect(getHelpTitle("auxiliary-pithy")).toBe("八字规则");
  });
});
});
