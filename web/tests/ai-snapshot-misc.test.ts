import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildElectionSnapshot } from "../src/platform/election/electionSnapshot.js";
import { runElection } from "../src/platform/election/electionEngine.js";
import { buildHuangliSnapshotText } from "../src/platform/calendar/huangliSnapshot.js";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { buildTongshuSnapshotText } from "../src/ai/original/misc/tongshuSnapshot";
import { buildRelativeSnapshotText } from "../src/ai/original/misc/relativeSnapshot";
import { MISC_SNAPSHOT_KEYS } from "../src/ai/original/misc/keys";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { TianxingZeriPanel } from "../src/renderers/zeri/TianxingZeriPanel";
import { QimenZeriPanel } from "../src/renderers/zeri/QimenZeriPanel";
import { ZERI_MODULE_KEY_BY_TITLE } from "../src/renderers/zeri/zeriPanelBits";
import { buildJieqiBoardSnapshot } from "../src/ai/original/misc/jieqiSnapshot";
import { saveJieqiSnapshot, saveJieqiYearSnapshot } from "../src/ai/original/misc/save";

/**
 * task-18 金标：合盘/卜卦/择日/黄历族 AI 模块快照。
 *
 * 期望值来源（真实 fixture，非手写）：
 *  · `election`：tests/fixtures/election-original-source-oracle.json 里 **原版 buildElectionSnapshot**
 *    用例（args → 原版实跑 expected 文本），本仓 vendored 移植须逐字相等；
 *  · `huangli`：原版引擎 buildHuangliDay(2026,6,21,12) 真值 → 随包原版 buildHuangliSnapshotText；
 *  · `tongshu`：逐字移植件对真实黄历引擎的输出（关键字段来自引擎真值）；
 *  · `relative`：逐字移植件对固定 Score 结果（原版 [关系量化] 段口径）；
 *  · 面板侧：只有拿到真实结果才落库；空不覆盖；calendar 别名键同时写入。
 */
const electionOracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"),
);

beforeEach(() => {
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
});

describe("election · 原版 buildElectionSnapshot 逐字金标", () => {
  // oracle 里 buildElectionSnapshot 用例的 args 是「真实盘引用」(["c1"] 等)，expected 是原版 builder 实跑文本。
  // 本仓金标路径：用同一真实盘（oracle.charts[cN]）跑原版引擎 runElection → 再用 vendored builder 产文本，
  // 与原版 expected 逐字比对（证明「引擎 + builder」整链未走样）。
  const snapshotCases = () => (electionOracle.cases as any[]).filter((c) => c.fn === "buildElectionSnapshot");

  it("真实盘 c1–c3 × 婚姻用事：vendored 引擎+builder 输出与原版 expected 逐字相等", () => {
    const cases = snapshotCases().filter((c) => (c.args as any[])[1] === undefined);
    expect(cases.length).toBeGreaterThanOrEqual(3);
    let matched = 0;
    for (const item of cases.slice(0, 3)) {
      const chartKey = (item.args as any[])[0] as string;
      const chart = electionOracle.charts[chartKey];
      expect(chart, `oracle 缺真实盘 ${chartKey}`).toBeTruthy();
      const j = runElection(chart, "marriage") as any;
      const actual = buildElectionSnapshot(j, {}) as string;
      expect(actual, `盘 ${chartKey} 与原版 expected 必须逐字一致`).toBe(item.expected);
      matched += 1;
    }
    expect(matched).toBeGreaterThanOrEqual(3);
  });

  it("真实判定产物含原版段头与总评（可被 AI 挂载）", () => {
    const chart = electionOracle.charts["c1"];
    const j = runElection(chart, "marriage") as any;
    const text = buildElectionSnapshot(j, {}) as string;
    for (const head of ["[起盘信息]", "[总评]", "[分项]", "[应期]", "[建议]"]) {
      expect(text).toContain(head);
    }
    expect(text).toContain("用事类型：");
  });
});

describe("huangli · 原版 buildHuangliSnapshotText + 面板落库", () => {
  it("引擎真值 → 原版快照正文（起盘信息/宜忌/时辰吉凶段头齐全）", () => {
    const day: any = buildHuangliDay(2026, 6, 21, 12);
    const text = buildHuangliSnapshotText(day) as string;
    expect(text).toContain("[起盘信息]");
    expect(text).toContain(`公历：${day.solar.ymd}`);
    expect(text).toContain(`农历：${day.lunar.text}`);
    expect(text).toContain(`干支：${day.lunar.yearGZ}年 ${day.lunar.monthGZ}月 ${day.lunar.dayGZ}日`);
    expect(text).toContain(`宜：${day.yi.join("、")}`);
    expect(text).toContain(`忌：${day.ji.join("、")}`);
  });

  it("黄历面板真实日课落库 huangli + 原版 calendar 别名键 calendar-huangli（同文）", async () => {
    render(React.createElement(CalendarAlmanacBoard, { chart: { kind: "calendar", params: { date: "2026-06-21" } } }));
    await waitFor(() => expect(resolveTechniqueSnapshot("huangli")).toBeTruthy());
    const record = loadTechniqueSnapshot("huangli")!;
    const day: any = buildHuangliDay(2026, 6, 21, 12);
    expect(record.content).toBe(buildHuangliSnapshotText(day));
    expect(record.meta?.tab).toBe("huangli");
    const alias = loadTechniqueSnapshot("calendar-huangli")!;
    expect(alias.content).toBe(record.content);
    // AI 挂载 `calendar` 按别名列表解析到该快照
    expect(resolveTechniqueSnapshot("calendar")?.content).toBe(record.content);
  });
});

describe("tongshu · 逐字移植件 + 面板落库", () => {
  const settings = { school: "donggong", event: "嫁娶", liexiuUse: "建宅", mingYear: "甲子" };

  it("董公段正文取自真实黄历/董公引擎（用事宜忌 + 综断 + 三煞方）", () => {
    const text = buildTongshuSnapshotText(settings, "2026-06-21");
    expect(text).toContain("[通书择日]");
    expect(text).toContain("流派：董公择日");
    expect(text).toContain("用事：嫁娶");
    expect(text).toContain("用事日期：2026-06-21");
    expect(text).toMatch(/用事「嫁娶」：通书(宜|忌|宜忌相冲|无明确宜忌)/);
    expect(text).toContain("综断：");
    expect(text).toContain("[本月逐日表]");
  });

  it("空入参不产快照（无结果不写）", () => {
    expect(buildTongshuSnapshotText(null as any, "2026-06-21")).toBe("");
    expect(buildTongshuSnapshotText(settings, "")).toBe("");
  });

  it("通书视图真实结果落库 tongshu + calendar-tongshu 别名键", async () => {
    render(React.createElement(CalendarAlmanacBoard, { chart: { kind: "calendar", params: { date: "2026-06-21" } } }));
    await waitFor(() => expect(resolveTechniqueSnapshot("huangli")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    await waitFor(() => expect(resolveTechniqueSnapshot("tongshu")).toBeTruthy());
    const record = loadTechniqueSnapshot("tongshu")!;
    expect(record.content).toContain("[通书择日]");
    expect(record.meta?.school).toBe("donggong");
    expect(loadTechniqueSnapshot("calendar-tongshu")?.content).toBe(record.content);
  });
});

describe("relative · 逐字移植件（Score 段口径）", () => {
  it("契合分数与顺畅/张力连接按原版表格段渲染", () => {
    const text = buildRelativeSnapshotText({
      currentTab: "Score",
      params: { hsys: 1, zodiacal: 0 },
      result: {
        score: 63,
        highlights: [{ a: "Sun", b: "Moon", aspect: 120, impact: 4.2, orb: 1.25 }],
        challenges: [{ a: "Mars", b: "Saturn", aspect: 90, impact: -3.1, orb: 0.5 }],
      },
    });
    expect(text).toContain("[关系起盘信息]");
    expect(text).toContain("宫制：");
    expect(text).toContain("黄道：");
    expect(text).toContain("[关系量化]");
    expect(text).toContain("契合分数：63（0–100，50 为中性；越高越顺畅，越低张力越大）");
    expect(text).toContain("[顺畅连接]");
    expect(text).toContain("120˚");
    expect(text).toContain("4.2");
    expect(text).toContain("[张力连接]");
    expect(text).toContain("-3.1");
  });

  it("两盘身份（chartA/chartB record）写入起盘信息段", () => {
    const text = buildRelativeSnapshotText({
      currentTab: "Score",
      chartA: { record: { name: "甲盘", birth: "1990-01-01 12:00:00", lon: "121e28", lat: "31n14" } },
      chartB: { record: { name: "乙盘", birth: "1992-02-02 08:00:00", lon: "116e28", lat: "39n54" } },
      result: { score: 50 },
    });
    expect(text).toContain("星盘A：甲盘 1990-01-01 12:00:00");
    expect(text).toContain("星盘A经纬度：121e28 31n14");
    expect(text).toContain("星盘B：乙盘 1992-02-02 08:00:00");
  });
});

describe("键台账 · 来源与 sha256 完整（防伪）", () => {
  it("21 个键齐备；已落地键的 sha256 为 64 位十六进制；未落地键写明原因", () => {
    const keys = MISC_SNAPSHOT_KEYS.map((item) => item.key);
    for (const expected of [
      "relative", "horary", "election", "mundane", "babylon", "otherbu",
      "tianxing", "qimenzeri", "huanglizeri", "bazizeri", "taiyizeri", "ziweizeri",
      "liurengzeri", "sanshizeri", "qizhengzeri", "indiazeri",
      "fengshui", "calendar", "huangli", "tongshu", "rizi", "jieqi",
    ]) {
      expect(keys, expected).toContain(expected);
    }
    for (const item of MISC_SNAPSHOT_KEYS) {
      if (item.form === "not-in-scope") {
        expect(item.impl, item.key).toContain("未落地");
        continue;
      }
      expect(item.sourceSha256, `${item.key} 必须记录原版 sha256`).toMatch(/^[0-9a-f]{64}$/);
      expect(item.sourceRelPath, item.key).toMatch(/\.(js|jsx)$/);
    }
  });

  it("每个键都有原版中文名（与 originalTechniqueRegistry 同源）", () => {
    for (const item of MISC_SNAPSHOT_KEYS) {
      expect(item.label.length, item.key).toBeGreaterThan(0);
    }
  });
});

describe("zeri 十分册 · 面板真实文本落库（原版 saveModuleAISnapshot('<book>zeri')）", () => {
  const PROPS = { dateStr: "2026-06-21", timeStr: "12:00", zone: "+08:00" };

  it("标题→键映射覆盖原版十个分册键（唯一真值表）", () => {
    expect(Object.keys(ZERI_MODULE_KEY_BY_TITLE)).toHaveLength(10);
    expect(Object.values(ZERI_MODULE_KEY_BY_TITLE).sort()).toEqual([
      "bazizeri", "huanglizeri", "indiazeri", "liurengzeri", "qimenzeri",
      "qizhengzeri", "sanshizeri", "taiyizeri", "tianxing", "ziweizeri",
    ]);
  });

  it("天星择日面板渲染后落库 tianxing（正文含搜索起点等真实字段）", async () => {
    render(React.createElement(TianxingZeriPanel, PROPS));
    await waitFor(() => expect(loadTechniqueSnapshot("tianxing")).toBeTruthy());
    const record = loadTechniqueSnapshot("tianxing")!;
    expect(record.meta?.title).toBe("择日·天星");
    expect(record.content).toContain(`搜索起点：${PROPS.dateStr}`);
    expect(record.meta?.tab).toBe("scan");
    // 与组件挂载注册表同文（同一 buildText）
    const mounted = collectMountedAiSnapshots().find((s) => s.id === "zeri.scan");
    expect(mounted?.text).toBe(record.content);
  });

  it("奇门择日面板渲染后落库 qimenzeri（含时间/择时条件段）", async () => {
    render(React.createElement(QimenZeriPanel, PROPS));
    await waitFor(() => expect(loadTechniqueSnapshot("qimenzeri")).toBeTruthy());
    const record = loadTechniqueSnapshot("qimenzeri")!;
    expect(record.meta?.title).toBe("择日·奇门");
    expect(record.content).toContain(`时间：${PROPS.dateStr} 12:00:00（时区 +08:00）`);
    expect(record.content).toContain("择时条件");
  });

  it("各分册键互不串写（渲染天星后不产生其它分册键）", async () => {
    render(React.createElement(TianxingZeriPanel, PROPS));
    await waitFor(() => expect(loadTechniqueSnapshot("tianxing")).toBeTruthy());
    for (const other of ["qimenzeri", "ziweizeri", "indiazeri"]) {
      expect(loadTechniqueSnapshot(other), other).toBeNull();
    }
  });
});

describe("jieqi · 逐字移植件的段结构与缺依赖事实", () => {
  const rows24 = [
    { jieqi: "春分", time: "2026-03-20 17:46" },
    { jieqi: "夏至", time: "2026-06-21 11:24" },
  ];
  const chartWrap = {
    chart: {
      zodiacal: "Tropical",
      hsys: "Placidus",
      houses: [{ id: "House1", lon: 100.5 }],
      objects: [{ id: "Sun", signlon: 0.25, sign: "Aries", house: "House1" }],
    },
    params: { birth: "2026-03-20 17:46", zone: "+08:00", lon: "119.32", lat: "26.07" },
  };

  it("[节气盘参数] 与 [二十四节气] 段按原版段结构产出；四柱缺依赖时如实标注未取数", () => {
    const { yearText } = buildJieqiBoardSnapshot({
      year: 2026, zone: "+08:00", lon: "119.32", lat: "26.07",
      rows24, charts: {}, jieqis: ["春分", "夏至", "秋分", "冬至"],
    });
    expect(yearText).toContain("[节气盘参数]");
    expect(yearText).toContain("年份：2026");
    expect(yearText).toContain("时区：+08:00");
    expect(yearText).toContain("[二十四节气]");
    expect(yearText).toContain("| 节气 | 交节时刻 | 年柱 | 月柱 | 日柱 | 时柱 |");
    expect(yearText).toContain("| 春分 | 2026-03-20 17:46 |");
    // 原版 getJieqiFourColumns 本仓缺 → 如实标注，不补造四柱
    expect(yearText).toContain("四柱：未取数（原版 getJieqiFourColumns 本仓无本地实现");
    // 四个分至盘未拉取 → 原版同句提示
    expect(yearText).toContain("的星盘 / 宿盘尚未拉取");
  });

  it("分至星盘段用本仓 astro 逐字移植件出正文；宿盘段因 buildJieQiSuSection 缺依赖显式「无数据」", () => {
    const { yearText, currentText } = buildJieqiBoardSnapshot({
      year: 2026, zone: "+08:00", lon: "119.32", lat: "26.07",
      rows24, charts: { 春分: chartWrap }, jieqis: ["春分"], currentTab: "春分",
    });
    expect(yearText).toContain("[春分星盘]");
    // buildAstroSnapshotContent（原版 astroAiSnapshot 逐字移植件）产出的真实段
    expect(yearText).not.toMatch(/\[春分星盘\]\s*\n\s*无数据/);
    expect(yearText).toContain("[春分宿盘]");
    expect(yearText).toContain("无数据");
    expect(yearText).toContain("[春分3D盘]");
    expect(yearText).toContain("三维视图");
    // 当前页签快照（jieqi_current 口径）
    expect(currentText).toContain("[春分星盘]");
    expect(currentText).not.toContain("[二十四节气]");
  });

  it("无 24 节气行/无分至盘 → 不产段（不拿空数组冒充真值）", () => {
    const { yearText, currentText } = buildJieqiBoardSnapshot({
      year: 2026, zone: "+08:00", rows24: [], charts: {}, jieqis: ["春分"],
    });
    expect(yearText).not.toContain("[二十四节气]");
    expect(yearText).not.toContain("[春分星盘]");
    expect(currentText).toBe("");
  });

  it("子键落库口径：jieqi / jieqi_current / 四分至子键（save.ts 映射真值）", () => {
    const yearText = "[节气盘参数]\n年份：2026";
    const currentText = "[春分星盘]\n真实正文";
    saveJieqiYearSnapshot(yearText, { year: 2026 });
    saveJieqiSnapshot("春分", currentText, { year: 2026 });
    expect(loadTechniqueSnapshot("jieqi")?.content).toBe(yearText);
    expect(loadTechniqueSnapshot("jieqi_current")?.content).toBe(currentText);
    expect(loadTechniqueSnapshot("jieqi_chunfen")?.content).toBe(currentText);
    // 夏至等未产出的分至子键不得凭空出现
    expect(loadTechniqueSnapshot("jieqi_xiazhi")).toBeNull();
    // 空文本不覆盖（原版 saveModuleAISnapshot 同语义）
    saveJieqiYearSnapshot("", { year: 2027 });
    expect(loadTechniqueSnapshot("jieqi")?.content).toBe(yearText);
  });
});
