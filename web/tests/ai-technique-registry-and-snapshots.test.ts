import { afterEach, describe, expect, it } from "vitest";
import {
  __resetTechniqueSnapshots,
  TECHNIQUE_SNAPSHOT_STORAGE_PREFIX,
  invalidateTechniqueSnapshot,
  listTechniqueSnapshots,
  loadTechniqueSnapshot,
  removeTechniqueSnapshot,
  resolveTechniqueSnapshot,
  resolveTechniqueSnapshotForChart,
  saveTechniqueSnapshot,
  saveTechniqueSnapshotLazy,
  techniqueSnapshotAvailability,
} from "../src/ai/techniqueSnapshots";
import {
  ANALYSIS_CASE_TECHNIQUES,
  ANALYSIS_CHART_TECHNIQUES,
  ANALYSIS_TECHNIQUE_LABELS,
  ORIGINAL_MOUNTABLE_TECHNIQUES,
  TIME_CASTABLE_DIVINATION,
  getTechniqueAliasList,
  originalTechniqueLabel,
} from "../src/ai/originalTechniqueRegistry";
import {
  DEFAULT_TECHNIQUE_KEYS,
  ORIGINAL_COVERED_BY_CORE,
  ORIGINAL_SNAPSHOT_TECHNIQUES,
  SUPPORTED_TECHNIQUES,
  extractChartTechniqueContext,
} from "../src/aiTechniqueContext";
import { buildPairTechniqueContext, buildSingleTechniqueContext, sourceSignature } from "../src/ai/pairContext";
import { buildAiSendContext } from "../src/ai/aiSendContext";
import { DEFAULT_ADVANCED_SETTINGS } from "../src/ai/aiWorkspaceStore";
import reference from "./fixtures/ai-technique-catalog-v314.json";

afterEach(() => __resetTechniqueSnapshots());

describe("技法模块快照仓库（对齐原版 moduleAiSnapshot 语义）", () => {
  it("保存后可按模块名读回，并写入 localStorage（刷新后仍可挂载）", () => {
    const record = saveTechniqueSnapshot("solararc", "太阳弧：本命太阳推进 12°31′");
    expect(record?.module).toBe("solararc");
    expect(loadTechniqueSnapshot("solararc")?.content).toContain("推进 12°31′");
    const raw = window.localStorage.getItem(`${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}solararc`);
    expect(raw).toBeTruthy();
    expect(JSON.parse(String(raw)).content).toContain("推进 12°31′");
  });

  it("空内容不覆盖旧快照（原版同语义）", () => {
    saveTechniqueSnapshot("firdaria", "法达：日间盘，太阳大运 0-9 岁");
    expect(saveTechniqueSnapshot("firdaria", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("firdaria")?.content).toContain("太阳大运");
  });

  it("latest-wins：同一模块连续保存只保留最后一次", () => {
    saveTechniqueSnapshot("profection", "小限：第 1 宫");
    saveTechniqueSnapshot("profection", "小限：第 2 宫");
    expect(loadTechniqueSnapshot("profection")?.content).toBe("小限：第 2 宫");
    expect(listTechniqueSnapshots().filter(item => item.module === "profection")).toHaveLength(1);
  });

  it("另一个标签页更改或撤销快照时，已热缓存的内容随之更新", () => {
    const record = saveTechniqueSnapshot("solararc", "旧快照");
    const key = `${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}solararc`;
    expect(loadTechniqueSnapshot("solararc")?.content).toBe("旧快照");
    localStorage.setItem(key, JSON.stringify({ ...record, content: "新快照" }));
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    expect(loadTechniqueSnapshot("solararc")?.content).toBe("新快照");
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    expect(loadTechniqueSnapshot("solararc")).toBeNull();
  });

  it("按原版别名解析：liuyao/guazhan → sixyao、dunjia → qimen、germanytech → germany", () => {
    saveTechniqueSnapshot("sixyao", "六爻：地天泰");
    saveTechniqueSnapshot("qimen", "奇门：阳遁二局");
    saveTechniqueSnapshot("germany", "量化盘：90° 中点");
    expect(resolveTechniqueSnapshot("liuyao")?.module).toBe("sixyao");
    expect(resolveTechniqueSnapshot("guazhan")?.module).toBe("sixyao");
    expect(resolveTechniqueSnapshot("dunjia")?.module).toBe("qimen");
    expect(resolveTechniqueSnapshot("germanytech")?.module).toBe("germany");
    expect(techniqueSnapshotAvailability("guazhan")).toBe("ready");
  });

  it("未成盘的技法如实返回 missing，不产生替代文本", () => {
    expect(resolveTechniqueSnapshot("solararc")).toBeNull();
    expect(techniqueSnapshotAvailability("solararc")).toBe("missing");
  });

  it("lazy 构建器抛错时保留旧快照，不污染仓库", () => {
    saveTechniqueSnapshot("extrareturns", "多重回归：两次太阳返照");
    expect(saveTechniqueSnapshotLazy("extrareturns", () => { throw new Error("builder failed"); })).toBeNull();
    expect(loadTechniqueSnapshot("extrareturns")?.content).toContain("多重回归");
  });

  it("支持删除与清空（测试/用户清理）", () => {
    saveTechniqueSnapshot("keypoints", "数字相位：45°");
    removeTechniqueSnapshot("keypoints");
    expect(loadTechniqueSnapshot("keypoints")).toBeNull();
    saveTechniqueSnapshot("keypoints", "数字相位：90°");
    __resetTechniqueSnapshots();
    expect(listTechniqueSnapshots()).toHaveLength(0);
    expect(Object.keys(window.localStorage).filter(key => key.startsWith(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX))).toHaveLength(0);
  });
});

describe("AI 上下文按原版技法键挂载模块快照", () => {
  const chart = {
    name: "对齐样例",
    kind: "astrology",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: {
      objects: { Sun: { sign: "Capricorn", signLon: 10.5, house: 10 }, Moon: { sign: "Aquarius", signLon: 28.8, house: 11 } },
      houses: [{ sign: "Aries", cusp: 15.2 }],
      aspects: [],
    },
  };
  const otherChart = { ...chart, params: { ...chart.params, longitude: 121 } };

  it("请求附带的西洋宫制使用盘面相同的代码和极区回退名称", () => {
    const alcabitus = { ...chart, params: { ...chart.params, hsys: "1" } };
    const placidus = { ...chart, params: { ...chart.params, hsys: 3 }, result: { ...chart.result, houses: [{ ...chart.result.houses[0], hsysFallback: "Porphyry" }] } };
    expect(buildSingleTechniqueContext(alcabitus, []).sourceText).toContain("分宫制：Alcabitus");
    expect(buildSingleTechniqueContext(placidus, []).sourceText).toContain("分宫制：Placidus→回退Porphyry");
  });

  it("同源快照在问策、工作台 AI 和双盘中挂入相同的参考正文", () => {
    const body = "[推运正文]\n星位与运限";
    const signature = sourceSignature(chart);
    const record = saveTechniqueSnapshot("solararc", body, { sourceSignature: signature })!;
    const snapshots = [record];
    for (const context of [
      buildSingleTechniqueContext(chart, ["solararc"], { snapshots }),
      buildPairTechniqueContext(chart, null, ["solararc"], { snapshots, requiredSourceSignature: signature }),
      buildPairTechniqueContext(chart, { ...chart, name: "合成对方", params: { ...chart.params, longitude: 121 } }, ["solararc"], { snapshots }),
    ]) {
      expect(context.layers.find(layer => ["solararc", "technique:solararc"].includes(layer.key))?.content).toBe(body);
      const request = buildAiSendContext({
        userPrompt: "合成问题", techniqueText: context.fullText, techniqueSource: context.budgetSource,
        materials: [], conversationMessages: [], template: null, settings: DEFAULT_ADVANCED_SETTINGS,
      });
      expect(request.messages[0]?.content.split(body)).toHaveLength(2);
      expect(request.messages[0]?.content).not.toContain("原版技法模块快照");
      expect(request.messages[0]?.content).not.toContain(record.createdAt);
    }
  });

  it("已保存快照 → 注入上下文并以原版中文名作标题", () => {
    saveTechniqueSnapshot("solararc", "太阳弧：本命太阳顺行推进至摩羯 12°31′，触发第 10 宫。", { source: "astro/direction", sourceSignature: sourceSignature(chart) });
    const ctx = extractChartTechniqueContext(chart, ["natal", "solararc"]);
    expect(ctx.fullText).toContain("【星运-太阳弧】");
    expect(ctx.fullText).toContain("摩羯 12°31′");
    expect(ctx.techniquesUsed).toContain("星运-太阳弧");
    expect(ctx.missingTechniques ?? []).not.toContain("星运-太阳弧");
    expect(extractChartTechniqueContext(otherChart, ["solararc"]).fullText).not.toContain("摩羯 12°31′");
    saveTechniqueSnapshot("solararc", "来源不明的太阳弧快照");
    expect(extractChartTechniqueContext(chart, ["solararc"]).fullText).not.toContain("来源不明的太阳弧快照");
  });

  it("别名键同样命中：guazhan 读 sixyao 快照、dunjia 读 qimen 快照", () => {
    saveTechniqueSnapshot("sixyao", "六爻：地天泰，世应三合。", { sourceSignature: sourceSignature(chart) });
    saveTechniqueSnapshot("qimen", "奇门：阳遁二局，值符天禽。");
    const ctx = extractChartTechniqueContext(chart, ["sixyao", "qimen", "triplicityrulers"]);
    expect(ctx.fullText).toContain("六爻");
    expect(ctx.fullText).toContain("地天泰");
    expect(ctx.summary).toContain("尚未成盘");
    expect(ctx.summary).toContain("星运-三分主星");
  });

  it("主限别名优先排除其他命盘，再寻找属于当前命盘的快照", () => {
    const wrong = saveTechniqueSnapshot("primarydirect", "其他命盘的主限表", { sourceSignature: sourceSignature(otherChart) })!;
    const right = saveTechniqueSnapshot("primarydirchart", "当前命盘的主限法盘", { sourceSignature: sourceSignature(chart) })!;
    expect(resolveTechniqueSnapshotForChart("primarydirect", chart)?.content).toBe(right.content);
    for (const options of [{ includeMountedSnapshots: false }, { snapshots: [wrong, right], includeMountedSnapshots: false }]) {
      const context = extractChartTechniqueContext(chart, ["primarydirect"], options);
      expect(context.fullText).toContain(right.content);
      expect(context.fullText).not.toContain(wrong.content);
    }
  });

  it.each([
    ["primarydirect", "direction"],
    ["zodialrelease", "zodiacrelease"],
    ["decennials", "decennial"],
  ])("%s 的旧别名 %s 同样必须属于当前命盘", (key, alias) => {
    saveTechniqueSnapshot(alias, "未标记来源的旧记录");
    expect(resolveTechniqueSnapshotForChart(key, chart)).toBeNull();
    saveTechniqueSnapshot(alias, "其他命盘的旧记录", { sourceSignature: sourceSignature(otherChart) });
    expect(resolveTechniqueSnapshotForChart(key, chart)).toBeNull();
    saveTechniqueSnapshot(alias, "当前命盘的别名记录", { sourceSignature: sourceSignature(chart) });
    expect(resolveTechniqueSnapshotForChart(key, chart)?.content).toBe("当前命盘的别名记录");
  });

  it("未成盘技法进入 missingTechniques，摘要点名且不编造内容", () => {
    const ctx = extractChartTechniqueContext(chart, ["natal", "firdaria", "triplicityrulers"]);
    expect(ctx.missingTechniques).toEqual(expect.arrayContaining(["星运-三分主星"]));
    expect(ctx.summary).toContain("尚未成盘");
    expect(ctx.summary).toContain("星运-三分主星");
    expect(ctx.fullText).not.toContain("【星运-三分主星】");
  });

  it("核心结构化技法不重复挂载（natal 不读 astrochart 模块快照）", () => {
    saveTechniqueSnapshot("astrochart", "星盘模块快照：太阳摩羯 10°28′。");
    const ctx = extractChartTechniqueContext(chart, ["natal"]);
    expect(ctx.fullText).not.toContain("星盘模块快照");
    expect(ctx.fullText).toContain("太阳 ☉");
  });

  it("黄道星释入口只挂载属于当前盘的真实快照，缺失时明确报告", () => {
    const missing = extractChartTechniqueContext(chart, ["zodiacalrelease"]);
    expect(missing.missingTechniques).toContain("黄道释放 (Zodiacal Release)");
    saveTechniqueSnapshot("zodialrelease", "基于牡羊推运：L1 1990-01-01", { sourceSignature: sourceSignature(chart) });
    const ready = extractChartTechniqueContext(chart, ["zodiacalrelease", "zodialrelease"]);
    expect(ready.fullText.match(/基于牡羊推运/g)).toHaveLength(1);
    expect(ready.techniquesUsed).toContain("黄道释放 (Zodiacal Release)");
    expect(ready.missingTechniques).toEqual([]);
    const stale = extractChartTechniqueContext(otherChart, ["zodiacalrelease"]);
    expect(stale.fullText).not.toContain("基于牡羊推运");
    expect(stale.missingTechniques).toContain("黄道释放 (Zodiacal Release)");
    saveTechniqueSnapshot("zodialrelease", "无法确认归属的旧快照");
    expect(extractChartTechniqueContext(chart, ["zodiacalrelease"]).fullText).not.toContain("无法确认归属的旧快照");
  });

  it("失效快照保留原文但不向消费者提供，新结果恢复可用并持久化状态", () => {
    saveTechniqueSnapshot("zodialrelease", "上一份真实结果");
    invalidateTechniqueSnapshot("zodialrelease");
    expect(loadTechniqueSnapshot("zodialrelease")?.content).toBe("上一份真实结果");
    expect(resolveTechniqueSnapshot("zodialrelease")).toBeNull();
    expect(listTechniqueSnapshots().some(record => record.module === "zodialrelease")).toBe(false);
    expect(JSON.parse(localStorage.getItem(`${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}zodialrelease`)!).invalidated).toBe(true);
    saveTechniqueSnapshot("zodialrelease", "新真实结果");
    expect(resolveTechniqueSnapshot("zodialrelease")?.content).toBe("新真实结果");
    expect(listTechniqueSnapshots().some(record => record.module === "zodialrelease")).toBe(true);
    expect(JSON.parse(localStorage.getItem(`${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}zodialrelease`)!).invalidated).toBeUndefined();
  });

  it("法达星限使用当前命盘的实算周期，缺少快照时不把原理介绍当作计算结果", () => {
    const missing = extractChartTechniqueContext(chart, ["firdaria"]);
    expect(missing.missingTechniques).toContain("法达星限推运 (Firdaria)");
    expect(missing.fullText).not.toContain("依据太阳地平线上/下判定昼夜盘");
    saveTechniqueSnapshot("firdaria", "真实法达主限：太阳 1990-01-01", { sourceSignature: sourceSignature(chart) });
    const ready = extractChartTechniqueContext(chart, ["firdaria"]);
    expect(ready.fullText).toContain("真实法达主限：太阳 1990-01-01");
    expect(ready.missingTechniques).toEqual([]);
    expect(extractChartTechniqueContext(otherChart, ["firdaria"]).fullText).not.toContain("真实法达主限");
  });

  it("小限法只挂载当前命盘的实际计算，缺失或来源不符时明确报告", () => {
    const missing = extractChartTechniqueContext(chart, ["profection"]);
    expect(missing.missingTechniques).toContain("年限法 (Profection)");
    expect(missing.fullText).not.toContain("以上升点为起岁");
    saveTechniqueSnapshot("profection", "月小限（自月亮）：双子 · 第 3 宫", { sourceSignature: sourceSignature(chart) });
    const ready = extractChartTechniqueContext(chart, ["profection"]);
    expect(ready.fullText).toContain("月小限（自月亮）：双子 · 第 3 宫");
    expect(ready.techniquesUsed).toContain("年限法 (Profection)");
    expect(ready.missingTechniques).toEqual([]);
    expect(extractChartTechniqueContext(otherChart, ["profection"]).missingTechniques).toContain("年限法 (Profection)");
    saveTechniqueSnapshot("profection", "无法确认来源的旧小限");
    expect(extractChartTechniqueContext(chart, ["profection"]).fullText).not.toContain("无法确认来源的旧小限");
  });

  it.each([
    ["solarreturn", "太阳回归日返照 (Solar Return)"],
    ["lunarreturn", "星运-月亮返照"],
  ])("%s 仅挂载当前命盘的返照快照", (key, label) => {
    expect(extractChartTechniqueContext(chart, [key]).missingTechniques).toContain(label);
    saveTechniqueSnapshot(key, "真实返照：2027-01-01 11:37:37", { sourceSignature: sourceSignature(chart) });
    const ready = extractChartTechniqueContext(chart, [key]);
    expect(ready.fullText).toContain("真实返照：2027-01-01 11:37:37");
    expect(ready.techniquesUsed).toContain(label);
    expect(extractChartTechniqueContext(otherChart, [key]).missingTechniques).toContain(label);
    saveTechniqueSnapshot(key, "来源未知的旧返照");
    expect(extractChartTechniqueContext(chart, [key]).fullText).not.toContain("来源未知的旧返照");
  });
});

describe("AI 技法上下文缺省与空容器判定", () => {
  const options = { snapshots: [], includeMountedSnapshots: false };

  it("缺少技法结果时明确标记缺失，不把输入参数或其他盘的数据当成实算", () => {
    const chart = { name: "合成盘", kind: "astrology", params: { date: "2000-01-01", options: { ganzhi: "甲子" } }, result: { objects: { Sun: { sign: "Aries", signLon: 1 } } } };
    const context = extractChartTechniqueContext(chart, ["natal", "aspects", "bazi", "qimen", "vedic"], options);
    expect(context.fullText).toContain("太阳");
    expect(context.fullText).toContain("时间未提供");
    expect(context.fullText).not.toContain("12:00:00");
    expect(context.fullText).not.toContain("四柱干支：甲子");
    expect(context.fullText).not.toContain("Lahiri Ayanamsa ≈ 24°00");
    expect(context.missingTechniques).toEqual(expect.arrayContaining(["相位格局与出入相", "八字四柱与十神", "奇门遁甲九宫格局", "印度吠陀占星"]));
  });

  it("空的相位列表与没有取得列表可区分", () => {
    const base = { name: "合成盘", kind: "astrology", params: {}, result: {} };
    const empty = extractChartTechniqueContext({ ...base, result: { aspects: [] } }, ["aspects"], options);
    const missing = extractChartTechniqueContext(base, ["aspects"], options);
    expect(empty.fullText).toContain("当前列表为空");
    expect(empty.missingTechniques).not.toContain("相位格局与出入相");
    expect(missing.missingTechniques).toContain("相位格局与出入相");
  });

  it("空的排盘容器不被当作已取得的技法结果", () => {
    const qimen = extractChartTechniqueContext({ kind: "qimen", result: { palaces: [] } }, ["qimen"], options);
    const qizheng = extractChartTechniqueContext({ kind: "qizheng", result: { objects: {} } }, ["qizheng"], options);
    expect(qimen.missingTechniques).toContain("奇门遁甲九宫格局");
    expect(qizheng.missingTechniques).toContain("七政四余");
    expect(qimen.techniquesUsed).not.toContain("奇门遁甲九宫格局");
    expect(qizheng.techniquesUsed).not.toContain("七政四余");
    const actual = extractChartTechniqueContext({ kind: "qimen", result: { palaces: [{ name: "合成宫" }] } }, ["qimen"], options);
    expect(actual.techniquesUsed).toContain("奇门遁甲九宫格局");
    expect(actual.fullText).toContain("合成宫");
  });
});

describe("pinned v3.14 AI technique catalogue", () => {
  it("matches every reference label and all chart, case and time-castable entries in reference order", () => {
    expect(ANALYSIS_TECHNIQUE_LABELS).toEqual(reference.labels);
    expect(ANALYSIS_CHART_TECHNIQUES).toEqual(reference.chart);
    expect(ANALYSIS_CASE_TECHNIQUES).toEqual(reference.case);
    expect(TIME_CASTABLE_DIVINATION).toEqual(reference.timeCastable);
    expect(ORIGINAL_MOUNTABLE_TECHNIQUES).toEqual([...new Set([...reference.chart, ...reference.case])]);
  });

  it("exposes every reference entry through the AI picker and preserves export-only exclusions", () => {
    const available = new Set(SUPPORTED_TECHNIQUES.flatMap(item => [item.key, item.originalKey]).filter(Boolean));
    for (const key of new Set([...reference.chart, ...reference.case])) {
      expect(available.has(key) || Object.hasOwn(ORIGINAL_COVERED_BY_CORE, key), key).toBe(true);
    }
    for (const key of ["locastro", "otherbu", "fengshui", "jieqi"]) expect(ORIGINAL_MOUNTABLE_TECHNIQUES).not.toContain(key);
  });
});

describe("星阙 AI 技法注册表（3.14）", () => {
  it("标签表覆盖原版 100+ 技法键，关键条目与原文一致", () => {
    expect(Object.keys(ANALYSIS_TECHNIQUE_LABELS).length).toBeGreaterThanOrEqual(100);
    expect(ANALYSIS_TECHNIQUE_LABELS.astrochart).toBe("星盘");
    expect(ANALYSIS_TECHNIQUE_LABELS.firdaria).toBe("星运-法达星限");
    expect(ANALYSIS_TECHNIQUE_LABELS.timelords).toBe("星运-时主轮转");
    expect(ANALYSIS_TECHNIQUE_LABELS.qizhengkin).toBe("七政四余（七政）");
    expect(ANALYSIS_TECHNIQUE_LABELS.sixyao).toBe("六爻");
    expect(ANALYSIS_TECHNIQUE_LABELS.guice).toBe("皇极轨策");
    expect(originalTechniqueLabel("dunjia")).toBe("奇门遁甲");
  });

  it("命盘类 / 事盘类 / 时间确定式列表保持原版规模与内容", () => {
    expect(ANALYSIS_CHART_TECHNIQUES.length).toBe(65);
    expect(ANALYSIS_CASE_TECHNIQUES.length).toBe(25);
    expect(ANALYSIS_CHART_TECHNIQUES).toContain("astrochart");
    expect(ANALYSIS_CHART_TECHNIQUES).toContain("relative");
    expect(ANALYSIS_CHART_TECHNIQUES).toEqual(expect.arrayContaining(["neroman", "bezzafigure", "jayprofection", "michon", "timelords", "transformchart", "zodiacsystems"]));
    expect(ANALYSIS_CASE_TECHNIQUES).toContain("liureng");
    expect(ANALYSIS_CASE_TECHNIQUES).toContain("tarot");
    expect(TIME_CASTABLE_DIVINATION).toEqual(["liureng", "jinkou", "qimen", "taiyi", "sanshiunited", "horary", "election"]);
    expect(ORIGINAL_MOUNTABLE_TECHNIQUES.length).toBe(88);
  });

  it("原版别名解析：liuyao/guazhan→sixyao、dunjia→qimen、locastro/chart13→astrochart_like、jieqichart→jieqi", () => {
    expect(getTechniqueAliasList("guazhan")[0]).toBe("sixyao");
    expect(getTechniqueAliasList("dunjia")[0]).toBe("qimen");
    expect(getTechniqueAliasList("germanytech")[0]).toBe("germany");
    expect(getTechniqueAliasList("relativechart")[0]).toBe("relative");
    expect(getTechniqueAliasList("locastro")).toContain("astrochart_like");
    expect(getTechniqueAliasList("chart13")).toContain("astrochart_like");
    expect(getTechniqueAliasList("jieqichart")[0]).toBe("jieqi");
    expect(getTechniqueAliasList("calendar")).toEqual(expect.arrayContaining(["calendar-huangli", "calendar-tongshu", "calendar-rizi"]));
  });

  it("原版每个可挂载技法键都能在 AI 挂载目录里找到（核心构建器或模块快照入口）", () => {
    const keys = new Set(SUPPORTED_TECHNIQUES.map(item => item.key));
    const coveredByCore = new Set(Object.keys(ORIGINAL_COVERED_BY_CORE));
    const coveredBySnapshot = new Set(ORIGINAL_SNAPSHOT_TECHNIQUES.map(item => item.originalKey).filter(Boolean) as string[]);
    const unexplained = ORIGINAL_MOUNTABLE_TECHNIQUES.filter(key => !keys.has(key) && !coveredByCore.has(key) && !coveredBySnapshot.has(key));
    expect(unexplained, `原版技法键未出现在 AI 挂载目录：${unexplained.join(", ")}`).toEqual([]);
  });

  it("挂载目录无重复 key，默认四技法仍然存在", () => {
    const keys = SUPPORTED_TECHNIQUES.map(item => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of DEFAULT_TECHNIQUE_KEYS) expect(keys).toContain(key);
    for (const item of ORIGINAL_SNAPSHOT_TECHNIQUES) {
      expect(item.originalKey).toBeTruthy();
      expect(item.name).toBe(originalTechniqueLabel(String(item.originalKey)));
    }
  });
});
