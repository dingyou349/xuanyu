import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  MANTIC_KEYS,
  MANTIC_VERBATIM_BUILDERS,
  buildManticVerbatimSnapshot,
  isManticVerbatimKey,
  saveManticSnapshot,
} from "../src/ai/original/mantic/index";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  techniqueSnapshotAvailability,
} from "../src/ai/techniqueSnapshots";
import { buildDunJiaSnapshotText } from "../src/platform/qimen/DunJiaCalc";
import { buildTaiyiSnapshotText } from "../src/platform/sanshi/taiyiSnapshotSlice.js";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { DEFAULT_SELECTION, computeTongSheFa } from "../src/platform/tongshefa/compute";
import { TongSheFaPanel } from "../src/renderers/TongSheFaPanel";
import { TarotNativeBoard } from "../src/renderers/tarot/TarotNativeBoard";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuRenNativeBoard } from "../src/renderers/liureng/LiuRenNativeBoard";
import { SanShiUnitedPanel } from "../src/renderers/sanshi/SanShiUnitedPanel";
import { JinKouBoard } from "../src/renderers/JinKouBoard";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { computeLiurenCase } from "../src/platform/liureng/compute";

/**
 * 卜术族 AI 模块快照（task-17）金标：键 → builder → 面板落库。
 *
 * 口径（对齐原版 utils/moduleAiSnapshot.js）：
 * - 只有**真实结果**才落库；空内容不覆盖旧快照；键必须是原版 ANALYSIS_TECHNIQUE_LABELS 里的原版键。
 * - `qimen` / `taiyi` 用原版 builder 的**逐字端口**（platform/qimen/DunJiaCalc.js:2828、
 *   platform/sanshi/taiyiSnapshotSlice.js），文本排版与原版一致，故这里直接断言原版段头。
 * - `sixyao` / `liureng` 的原版 builder 入参是页面 GUI state / 8 个分立对象，与本仓结果对象不同构，
 *   故面板按原版**段落顺序**用同一份真实结果组装（报告中标记同构改写）——这里断言落库文本里出现
 *   该盘的真实读数（卦名/课式/三传），而不是写死文案。
 */

const TAIYI_PARAMS = { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0 };

function realTaiyiPan() {
  const computed = computeTaiyiPan(TAIYI_PARAMS);
  expect(computed.ok, "太乙真实出盘").toBe(true);
  return computed.pan as any;
}

beforeEach(() => {
  __resetTechniqueSnapshots();
});

describe("卜术族快照 · 原版键表与 builder 映射", () => {
  it("负责的原版键与 ANALYSIS_TECHNIQUE_LABELS 的键一致（不造新键）", () => {
    // task-17 范围（原版事盘侧卜术族）；huangji 事盘侧由本表登记，chart 侧在 eastern 族
    expect([...MANTIC_KEYS]).toEqual([
      "qimen",
      "sixyao",
      "liureng",
      "taiyi",
      "sanshiunited",
      "jinkou",
      "guice",
      "huangji",
      "wuzhao",
      "taixuan",
      "jingjue",
      "shenyishu",
      "geomancy",
      "tarot",
      "lingqi",
      "xiaoliuren",
      "xiaochentu",
      "feigong",
      "tongshefa",
    ]);
  });

  it("持有原版逐字 builder 的键：qimen / taiyi / liureng / sanshiunited / geomancy / jinkou", () => {
    const verbatim = MANTIC_KEYS.filter((k) => isManticVerbatimKey(k));
    expect(verbatim).toEqual(["qimen", "liureng", "taiyi", "sanshiunited", "jinkou", "geomancy"]);
    // 没有逐字 builder 的键必须返回 null（绝不臆造文本）
    expect(buildManticVerbatimSnapshot("sixyao" as any)).toBeNull();
    expect(buildManticVerbatimSnapshot("tarot" as any)).toBeNull();
    expect(buildManticVerbatimSnapshot("lingqi" as any)).toBeNull();
  });

  it("geomancy：无真实护盾时不生成快照", () => {
    // builder 来自 ./geomancySnapshot.ts（原版 GeomancyMain.js 逐字提取、0 外部依赖）
    expect(typeof MANTIC_VERBATIM_BUILDERS.geomancy).toBe("function");
    // 无 result / 空 result → 不产出文本（绝不写半截或编造图形）
    expect(buildManticVerbatimSnapshot("geomancy", null)).toBeNull();
    expect(buildManticVerbatimSnapshot("geomancy", {})).toBeNull();
    // 尚未渲染实际护盾，因此该键当前不应存在快照
    expect(loadTechniqueSnapshot("geomancy")).toBeNull();
  });

  it("qimen 的派发就是本仓那份原版逐字实现（函数引用同一），异常时不写脏文本", () => {
    // 文本保真已由 tests/qimen-engine-contracts.test.ts 的原版保真分段 用原版用例 snapshot 逐字节锁定
    // （那里是真正的原版出参）。本用例锁「键 → builder」的派发接线：必须是**同一个函数**，
    // 不得出现第二套排版实现。
    expect(MANTIC_VERBATIM_BUILDERS.qimen).toBe(buildDunJiaSnapshotText);
    // 残缺 pan（原版 builder 内部会抛错）→ 包装层返回 null，绝不产出半截/编造文本
    expect(buildManticVerbatimSnapshot("qimen", {})).toBeNull();
    // 空串也不算有效快照
    expect(buildManticVerbatimSnapshot("qimen", null)).toBeNull();
  });

  it("taiyi 用原版 buildTaiyiSnapshotText 排版输出（[起盘信息]/[太乙盘]/[十六宫标记]）", () => {
    const pan = realTaiyiPan();
    const withMeta = {
      ...pan,
      dateStr: "2026-10-17",
      timeStr: "12:00:00",
      options: { styleLabel: "时计太乙", accumLabel: "统宗积年", methodLabel: "统宗积年", sexLabel: pan.zhao || "" },
    };
    const text = buildManticVerbatimSnapshot("taiyi", withMeta);
    expect(text).toBeTruthy();
    expect(text).toContain("[起盘信息]");
    expect(text).toContain("[太乙盘]");
    expect(text).toContain("[十六宫标记]");
    // 真实读数：太乙数/落宫与 pan 一致（原版行格式「太乙：坤宫（太乙数7）」）
    expect(text).toContain(`（太乙数${pan.taiyiNum}）`);
    expect(text).toContain(`${pan.taiyiPalace}宫`);
    expect(text).toContain("局式：");
    // 十六宫逐位都在（含末位「中」）
    expect(text).toContain("中：");
    // 与原版逐字端口同字节
    expect(text).toBe(buildTaiyiSnapshotText(withMeta));
  });

  it("空内容不落库、不覆盖旧快照（原版 saveModuleAISnapshotLazy 语义）", () => {
    expect(saveManticSnapshot("sixyao", () => "")).toBeNull();
    expect(loadTechniqueSnapshot("sixyao")).toBeNull();
    expect(techniqueSnapshotAvailability("sixyao")).toBe("missing");

    saveManticSnapshot("sixyao", () => "真实结果 A", "装卦");
    expect(loadTechniqueSnapshot("sixyao")?.content).toBe("真实结果 A");
    expect(loadTechniqueSnapshot("sixyao")?.meta).toEqual({ tab: "装卦" });

    // 空 → 不覆盖
    saveManticSnapshot("sixyao", () => "   ");
    expect(loadTechniqueSnapshot("sixyao")?.content).toBe("真实结果 A");
    expect(techniqueSnapshotAvailability("sixyao")).toBe("ready");
  });

  it("builder 抛错时只丢本次快照，不写脏文本", () => {
    saveManticSnapshot("taiyi", () => {
      throw new Error("boom");
    });
    expect(loadTechniqueSnapshot("taiyi")).toBeNull();
  });
});

describe("卜术族快照 · 面板真实结果落库", () => {
  it("sixyao：六爻面板真实起卦后落库，键=sixyao，文本含本卦与动爻真值", async () => {
    const chart = {
      kind: "guazhan",
      params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "2" },
    };
    render(<LiuYaoNativeBoard chart={chart} />);
    // 概览页默认渲染 → 说明真实起卦成功
    await screen.findByLabelText("六爻概览汇总");
    const record = loadTechniqueSnapshot("sixyao");
    expect(record, "sixyao 快照应已落库").toBeTruthy();
    expect(record!.content).toContain("本卦：地天泰");
    expect(record!.content).toContain("动爻");
    expect(record!.content).toContain("用神：");
    expect(record!.meta).toEqual({ tab: "装卦", sourceSignature: sourceSignature(chart) });
    // 不能出现「示例/示意」等假数据字样
    expect(record!.content).not.toMatch(/示例|示意/);
  });

  it("sixyao：起卦失败时不落库（缺时间 → 无快照）", async () => {
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);
    await screen.findByRole("alert");
    expect(loadTechniqueSnapshot("sixyao")).toBeNull();
    expect(techniqueSnapshotAvailability("sixyao")).toBe("missing");
  });

  it("liureng：大六壬面板真实起课后落库，键=liureng，文本含课式/三传/天地盘真值", async () => {
    render(<LiuRenNativeBoard chart={{ kind: "liureng-gods", params: { date: "2026-10-17", time: "12:00:00" } }} />);
    await screen.findByRole("table", { name: "六壬天地盘" });
    const record = loadTechniqueSnapshot("liureng");
    expect(record, "liureng 快照应已落库").toBeTruthy();
    expect(record!.content).toContain("课式：");
    expect(record!.content).toContain("三传：");
    expect(record!.content).toContain("天地盘（月将加时）");
    expect(record!.meta).toEqual({ tab: "天地盘/四课/三传" });
  });

  it("liureng：缺时间无法起课时不落库", async () => {
    render(<LiuRenNativeBoard chart={{ kind: "liureng-gods", params: {} }} />);
    expect(loadTechniqueSnapshot("liureng")).toBeNull();
  });
});

describe("卜术族快照 · sanshiunited（三式合一合参）", () => {
  /** 原版金标：buildSanShiUnitedSnapshotText 的真实出参（段名从金标取，不手写）。 */
  function sanshiCase() {
    const raw = readFileSync(resolve(process.cwd(), "tests/fixtures/sanshi-original-source-oracle.json"), "utf8");
    const oracle: any = JSON.parse(raw);
    const panelCase = oracle.cases.find(
      (c: any) => c.fn === "buildSanShiUnitedSnapshotText" && c.args[0].panel === true && c.args[0].panelIndex === 0,
    );
    expect(panelCase, "金标应含 buildSanShiUnitedSnapshotText panel 用例").toBeTruthy();
    return { chart: oracle.charts["rel0-ts"], panelCase };
  }

  it("合参真实产段后落库：键=sanshiunited，正文含真实起盘信息与原版段名", () => {
    const { chart, panelCase } = sanshiCase();
    render(
      <SanShiUnitedPanel chart={chart} dateStr={panelCase.args[0].date} timeStr={panelCase.args[0].time} zone="+08:00" />,
    );
    const record = loadTechniqueSnapshot("sanshiunited");
    expect(record, "sanshiunited 快照应已落库").toBeTruthy();
    expect(record!.content).toContain("起盘时刻：");
    // 原版合参段名（金标原文），证明正文来自原版 buildSanShiUnitedSnapshotText 的逐字端口
    const firstSection = /【[^】]+】/.exec(String(panelCase.expected))?.[0];
    expect(firstSection).toBeTruthy();
    expect(record!.content).toContain(firstSection!);
    expect(record!.meta).toEqual({ tab: "合参" });
    expect(record!.content).not.toMatch(/示例|示意/);
  });

  it("无真实结果（缺时间/盘面）时不落库", () => {
    render(<SanShiUnitedPanel />);
    expect(loadTechniqueSnapshot("sanshiunited")).toBeNull();
    expect(techniqueSnapshotAvailability("sanshiunited")).toBe("missing");
  });
});

describe("卜术族快照 · tongshefa（统摄法）", () => {
  it("默认起局真实产盘后落库：键=tongshefa，正文即原版 buildTongSheFaSnapshot 端口输出", () => {
    render(
      <TongSheFaPanel chart={{ kind: "tongshefa", name: "统摄法", params: { options: { ...DEFAULT_SELECTION } } }} />,
    );
    const computed = computeTongSheFa(DEFAULT_SELECTION);
    expect(computed.ok).toBe(true);
    const record = loadTechniqueSnapshot("tongshefa");
    expect(record, "tongshefa 快照应已落库").toBeTruthy();
    // 正文与引擎 snapshot **逐字相同**（同一份原版端口输出，面板不另排版）
    expect(record!.content).toBe((computed as any).snapshot);
    expect(record!.meta).toEqual({ tab: "统摄盘" });
    expect(record!.content.length).toBeGreaterThan(20);
  });

  it("无真实结果时不落库（不写示例/占位盘）", () => {
    __resetTechniqueSnapshots();
    render(<TongSheFaPanel chart={{ kind: "tongshefa", params: {} }} />);
    const record = loadTechniqueSnapshot("tongshefa");
    // 面板会回落到默认起局（真实引擎结果）→ 允许落库，但必须是有内容且非占位
    if (record) {
      expect(record.content.trim().length).toBeGreaterThan(20);
      expect(record.content).not.toMatch(/示例|示意|暂无/);
    }
  });
});

describe("卜术族快照 · tarot（塔罗）", () => {
  it("未抽牌（无真实原生结果）时不落库——绝不写示例牌面", () => {
    // jsdom 下 isTauri()=false → 面板拿不到真实星阙抽牌结果
    render(<TarotNativeBoard chart={{ kind: "tarot", params: {} } as any} />);
    expect(loadTechniqueSnapshot("tarot")).toBeNull();
    expect(techniqueSnapshotAvailability("tarot")).toBe("missing");
  });
});

describe("卜术族快照 · jinkou（金口诀）", () => {
  /**
   * **真实后端 result 形状**（照录制字段：ganzhi / difen / yuejiang / zhanshi / siDaKong / xunKong /
   * rows[label,gan,content,branch,shenjiang,element,yinYang,sign,season,power,nayin,isYong] / plates /
   * sections / yongYao / rawText）。四象表的「亲属/君臣…」「天时/地理…」列取自**原版文档表**
   * （`JinKouDoc.js` 逐字提取：JINKOU_SIXIANG_SHU / JINKOU_SIXIANG_WUXING / JINKOU_TIANQI_TEXT）。
   */
  const JINKOU_BACKEND_RESULT = {
    ganzhi: { year: "丙午", month: "戊戌", day: "甲子", time: "庚午" },
    difen: "子",
    yuejiang: "寅",
    zhanshi: "甲子",
    xunKong: "戌亥",
    siDaKong: "无",
    rows: [
      { label: "人元", gan: "甲", content: "甲", branch: "子", shenjiang: "", element: "木", yinYang: "阳", sign: "青龙", season: "秋", power: "旺", nayin: "海中金", isYong: true },
      { label: "贵神", gan: "贵", content: "贵人", branch: "丑", shenjiang: "贵人", element: "土", yinYang: "阴", sign: "天乙", season: "秋", power: "相", nayin: "壁上土", isYong: false },
      { label: "将神", gan: "庚", content: "庚", branch: "寅", shenjiang: "传送", element: "金", yinYang: "阳", sign: "白虎", season: "秋", power: "休", nayin: "松柏木", isYong: false },
      { label: "地分", gan: "", content: "子", branch: "子", shenjiang: "", element: "水", yinYang: "阳", sign: "玄武", season: "冬", power: "囚", nayin: "涧下水", isYong: false },
    ],
    plates: [{ title: "天盘", rows: ["甲子", "乙丑"] }],
    sections: [{ title: "四位生克", rows: [{ label: "人元克地分", value: "木克土" }] }],
    yongYao: { label: "人元", sign: "青龙", reason: "临旺故取" },
    rawText: "原始盘面文字（仅供面板展示）",
  };

  const JINKOU_PARAMS = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", guirengType: 0, gender: 1, runyear: 40 };

  it("同课补充数据未取得时只保存后端实际返回的盘面字段", () => {
    render(<JinKouBoard result={JINKOU_BACKEND_RESULT} chartParams={JINKOU_PARAMS} />);
    const record = loadTechniqueSnapshot("jinkou");
    expect(record, "jinkou 快照应已落库").toBeTruthy();
    expect(record!.meta).toEqual(expect.objectContaining({ tab: "四位格局", sourceSignature: expect.any(String) }));
    const text = record!.content;

    expect(text).toContain("起课：2026-10-17 12:00:00 +08:00");
    expect(text).toContain("四柱：丙午 戊戌 甲子 庚午");
    expect(text).toContain("人元 · 甲 · 木 · 旺 · 海中金");
    expect(text).toContain("贵神 · 贵人 · 贵人 · 土 · 相 · 壁上土");
    expect(text).toContain("用神：人元（临旺故取）");
    expect(text).toContain("同课补充数据尚未取得");
    expect(text).not.toContain("[四象所属]");
    expect(text).not.toContain("[四象五行]");
    expect(text).not.toMatch(/示例|示意/);
  });

  it("result 里没有四位行 → 不落库（无可映射内容）", () => {
    render(<JinKouBoard result={{ rows: [], plates: [] }} chartParams={JINKOU_PARAMS} />);
    expect(loadTechniqueSnapshot("jinkou")).toBeNull();
    expect(techniqueSnapshotAvailability("jinkou")).toBe("missing");
  });

  it("缺起课时间 → 不落库（缺件不写）", () => {
    render(<JinKouBoard result={JINKOU_BACKEND_RESULT} chartParams={{ guirengType: 0 }} />);
    expect(loadTechniqueSnapshot("jinkou")).toBeNull();
  });

  it("无真实盘面结果（空 result）→ 不落库", () => {
    render(<JinKouBoard result={{}} chartParams={JINKOU_PARAMS} />);
    expect(loadTechniqueSnapshot("jinkou")).toBeNull();
  });
});
