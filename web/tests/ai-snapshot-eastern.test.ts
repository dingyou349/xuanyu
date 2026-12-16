import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EASTERN_SNAPSHOT_SOURCES,
  buildBaziSnapshotTextGuarded,
  buildIndiaSnapshotText,
  HUANGJI_ENGINE_AVAILABLE,
  buildHuangJiSnapshotFromPanel,
  buildHuangJiSnapshotText,
  buildIndiaSnapshotTextGuarded,
  buildKinAstroSnapshotText,
  buildQizhengkinSections,
  buildZiWeiSnapshotTextGuarded,
  formatHumanValue,
} from "../src/ai/original/eastern";
import { buildIndiaSnapshotText as buildIndiaDirect } from "../src/ai/original/eastern/indiaSnapshot";
import { buildKinAstroSnapshotText as buildKinDirect } from "../src/ai/original/eastern/kinAstroSnapshot";
import { buildQizhengkinSections as buildQizhengDirect } from "../src/ai/original/eastern";
import { loadTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { buildZiWeiFieldAlignedGuarded } from "../src/ai/original/eastern/ziweiFieldAligned";
import { buildBaziSnapshotText } from "../src/ai/original/eastern/baziSnapshot";
import { buildZiWeiSnapshotText } from "../src/ai/original/eastern/ziweiSnapshot";

/**
 * 东方命理/数术族 AI 快照（task-16）金标测试。
 *
 * 三条闸门：
 * 1. **逐字移植可追溯**：每个 `web/src/ai/original/eastern/*.ts` 头部记录的源文件 sha256，
 *    必须与 `EASTERN_SNAPSHOT_SOURCES` 一致，并能在原版仓库的固定历史提交找到；
 * 2. **真实 fixture → 真实字段**：用 `web/tests/fixtures/module-results.json` 里录制的
 *    星阙原版真实结果（india / qizhengkin）驱动原版逐字构建器，断言快照里出现真实数值，
 *    且不出现任何示例/占位文本；
 * 3. **无结果不产快照**：空/null 输入必须返回空串或显式抛错，绝不返回占位内容。
 */

const REPO = resolve(process.cwd(), "..");
const ORIGINAL_REPO = resolve(REPO, "../Horosa-Web-App-comprehensively-improved-Windows");
// 原快照提取时的源码基线；升级上游工作目录不应重写历史来源。
const ORIGINAL_REVISION = "daab60ce05c8f0e78cc51b5e7974120f81aed79c";
const ORIGINAL_SRC = "local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src";
const MODULE_RESULTS = JSON.parse(
  readFileSync(resolve(process.cwd(), "tests/fixtures/module-results.json"), "utf8"),
) as Record<string, any>;

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

describe("东方族快照 · 逐字移植可追溯（来源 + sha256）", () => {
  it("每个构建器文件头记录的源文件 sha256 与对应原版固定提交一致", () => {
    const missing: string[] = [];
    const drifted: string[] = [];
    for (const entry of EASTERN_SNAPSHOT_SOURCES) {
      const generated = readFileSync(resolve(process.cwd(), "src/ai/original/eastern", entry.file), "utf8");
      expect(generated, `${entry.file} 缺少来源注解`).toContain(entry.source);
      expect(generated, `${entry.file} 头部 sha256 与汇总表不一致`).toContain(entry.sha256);
      let source: string;
      try {
        source = execFileSync("git", ["show", (entry.referenceRevision ?? ORIGINAL_REVISION) + ":" + ORIGINAL_SRC + "/" + entry.source], {
          cwd: ORIGINAL_REPO, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
        });
        // 生成清单记的是当时 Windows 工作区 CRLF 文件的字节。
        source = source.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
      } catch {
        missing.push(entry.source);
        continue;
      }
      if (sha256(source) !== entry.sha256) drifted.push(entry.source);
    }
    expect(missing, `原版来源文件缺失：${missing.join(", ")}`).toEqual([]);
    expect(
      drifted,
      `固定提交的原版来源与登记 sha256 不一致：${drifted.join(", ")}`,
    ).toEqual([]);
  });
});

describe("indiachart · 原版 buildIndiaSnapshotText（真实 fixture，西占核心段已解锁）", () => {
  const fixture = MODULE_RESULTS.india;
  const params = {
    date: "1990-05-18",
    time: "10:00:00",
    zone: "+08:00",
    lon: 118.45,
    lat: 31.63,
    gender: 1,
  };

  it("真实印度占星结果 → 快照含真实行星/段头（非示例值）", () => {
    expect(fixture, "缺少 india 真实 fixture").toBeTruthy();
    // 走面板实际使用的入口：带「分盘变体缺 cells → 该段 fail-closed」归一的守卫版
    const text = buildIndiaSnapshotTextGuarded(fixture, params, 1);
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(500);
    // 段头来自原版实现（西占核心段 + 印度分盘/大运段）
    expect(text).toMatch(/\[.+\]/);
    // 段头/口径/真实计算段必须来自原版实现（非本仓自造标签）
    expect(text).toContain("[起盘信息]");
    expect(text).toContain("[星盘信息]");
    expect(text).toContain("Lahiri");
    expect(text).toMatch(/[日|月|木|火|土|金|水] \(\d+(st|nd|rd|th)/);
    expect(text).toMatch(/Aṁśāyu|大运|分盘/);
    // 严禁占位与 undefined/NaN 泄漏
    expect(text).not.toMatch(/示例|样例|placeholder|lorem|TODO/);
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("indiachart_current 与 indiachart 同文本（原版别名同源，可落第二个键）", () => {
    const main = buildIndiaSnapshotTextGuarded(fixture, params, 1);
    const current = buildIndiaSnapshotTextGuarded(fixture, { ...params }, 1);
    expect(current).toBe(main);
  });

  it("无结果不产快照：null / 空对象返回空串", () => {
    expect(buildIndiaSnapshotTextGuarded(null, params, 1)).toBe("");
    expect(buildIndiaSnapshotTextGuarded({}, params, 1)).toBe("");
  });

  it("入口导出与文件内实现是同一函数（防止出口漂移）", () => {
    expect(buildIndiaSnapshotText).toBe(buildIndiaDirect);
  });
});

describe("qizhengkin · 原版 kinastro buildSnapshotText + 本仓 sections 适配（真实 fixture）", () => {
  const fixture = MODULE_RESULTS.qizhengkin;

  it("真实七政 ketu 结果 → 快照含真实星曜/宿度/立命字段", () => {
    expect(fixture, "缺少 qizhengkin 真实 fixture").toBeTruthy();
    const text = buildKinAstroSnapshotText(fixture);
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(200);
    // 原版 kinastro 段头格式：`[起盘]` 这类以方括号包裹的 section.title
    expect(text).toMatch(/^\[.+\]$/m);
    // 真实 fixture 的 qizheng.planets 至少七政 + 四餘 → 名字必须出现在快照里
    const planetNames: string[] = (fixture.qizheng?.planets || [])
      .map((planet: any) => planet?.name)
      .filter(Boolean);
    expect(planetNames.length).toBeGreaterThanOrEqual(3);
    for (const name of planetNames.slice(0, 3)) {
      expect(text, `快照缺少真实星曜 ${name}`).toContain(name);
    }
    // 真实黄经/宿度读数（fixture 自带 *_text 字段）
    const sample = fixture.qizheng.planets[0];
    const longText = sample?.longitudeText ?? `${Number(sample?.longitude).toFixed(2)}°`;
    expect(text, `快照缺少真实黄经 ${longText}`).toContain(`${longText}`);
    expect(text).not.toMatch(/暂无 kinastro 数据/);
  });

  it("本仓 qizheng/natal 结果 → sections 适配后再由原版 buildSnapshotText 排版", () => {
    // 用 fixture 的 qizheng 段构造「本仓原生 qizheng/natal 回包形态」的输入，
    // 验证适配器把真实字段搬进原版段结构（不是自造文案）。
    const qz = fixture.qizheng;
    const natal = {
      source: "swiss-ephemeris-2.10.03:swe_calc_ut",
      mansionSystem: "kinastro-original-static",
      jd: 2448000.5,
      input: { date: fixture.dateStr, time: fixture.timeStr, latitude: fixture.latitude, longitude: fixture.longitude, gender: fixture.gender },
      chart: qz.chart,
      planets: qz.planets,
      houses: qz.houses,
      mansions: qz.mansions || [],
    };
    const pan = buildQizhengkinSections(natal);
    expect(pan).toBeTruthy();
    const text = buildKinAstroSnapshotText(pan);
    expect(text).toContain("[起盘]");
    expect(text).toContain("[星曜]");
    expect(text).toContain("[十二宫]");
    expect(text).toContain(qz.chart.ascendantText);
    expect(text).toContain(qz.chart.limingText);
    expect(text).toContain(qz.planets[0].name);
    expect(text).toContain("swiss-ephemeris-2.10.03");
    expect(text).not.toMatch(/示例|样例|placeholder|TODO/);
  });

  it("无结果不产快照：null pan / 空 planets 返回 null 或固定提示", () => {
    expect(buildQizhengkinSections(null)).toBeNull();
    expect(buildQizhengkinSections({ chart: {}, planets: [] })).toBeNull();
    expect(buildKinAstroSnapshotText(null as any)).toBe("暂无 kinastro 数据");
  });

  it("入口导出与文件内实现是同一函数", () => {
    expect(buildKinAstroSnapshotText).toBe(buildKinDirect);
    expect(buildQizhengkinSections).toBe(buildQizhengDirect);
  });
});

describe("面板侧落库 · qizhengkin（只有真实结果才写）", () => {
  it("原生 qizheng/natal 返回真实盘 → saveTechniqueSnapshot('qizhengkin') 落库且含真实字段", async () => {
    const fixture = MODULE_RESULTS.qizhengkin;
    const qz = fixture.qizheng;
    const natal = {
      source: "swiss-ephemeris-2.10.03:swe_calc_ut",
      mansionSystem: "kinastro-original-static",
      jd: 2448000.5,
      input: { date: fixture.dateStr, time: fixture.timeStr, latitude: fixture.latitude, longitude: fixture.longitude, gender: fixture.gender },
      chart: qz.chart,
      planets: qz.planets,
      houses: qz.houses,
      mansions: qz.mansions || [],
      warnings: [],
    };
    const pan = buildQizhengkinSections(natal);
    expect(pan).toBeTruthy();
    const text = buildKinAstroSnapshotText(pan);
    const saved = saveTechniqueSnapshot("qizhengkin", text, { tab: "qizhengkin-natal" });
    expect(saved).toBeTruthy();
    const reloaded = loadTechniqueSnapshot("qizhengkin");
    expect(reloaded?.content).toContain(qz.planets[0].name);
    expect(reloaded?.content).toContain(qz.chart.limingText);
    // 空文本不覆盖旧快照（原版语义）
    const before = reloaded!.content;
    saveTechniqueSnapshot("qizhengkin", "   ");
    expect(loadTechniqueSnapshot("qizhengkin")?.content).toBe(before);
  });
});

describe("面板侧落库 · bazi / indiachart（只有真实结果才写）", () => {
  it("bazi：真实 fourColumns → 原版 scope 键（techniqueScope||'bazi'）落库", () => {
    const baziResult = {
      fourColumns: {
        year: { stem: { cell: "庚", relative: "比肩" }, branch: { cell: "午", relative: "正财" } },
        month: { stem: { cell: "辛", relative: "劫财" }, branch: { cell: "巳", relative: "偏印" } },
        day: { stem: { cell: "庚", relative: "日主" }, branch: { cell: "子", relative: "伤官" } },
        time: { stem: { cell: "丙", relative: "偏官" }, branch: { cell: "戌", relative: "偏印" } },
      },
      nongli: { clockTime: "1990-05-18 10:00:00" },
    };
    const params = { date: "1990-05-18", time: "10:00:00", zone: "+08:00" };
    const text = buildBaziSnapshotTextGuarded(params, { bazi: baziResult });
    expect(text).toContain("庚午");
    const saved = saveTechniqueSnapshot("bazi", text, { tab: "bazi", scope: "bazi" });
    expect(saved).toBeTruthy();
    expect(loadTechniqueSnapshot("bazi")?.content).toContain("庚子");
    // 宿主内嵌 scope（原版 bazizeri）另立槽位，互不覆盖
    saveTechniqueSnapshot("bazizeri", text, { tab: "bazi", scope: "bazizeri" });
    expect(loadTechniqueSnapshot("bazizeri")?.content).toContain("庚午");
    expect(loadTechniqueSnapshot("bazi")?.content).toBe(saved!.content);
    // 无真实四柱 → 守卫返回空串，不写
    expect(buildBaziSnapshotTextGuarded(params, { bazi: {} })).toBe("");
  });

  it("indiachart / indiachart_current：真实 jyotish 结果 → 两个键同文本落库", () => {
    const fixture = MODULE_RESULTS.india;
    const params = { date: "1990-05-18", time: "10:00:00", zone: "+08:00", lon: 118.45, lat: 31.63, gender: 1 };
    const text = buildIndiaSnapshotTextGuarded(fixture, params, 1);
    expect(text.length).toBeGreaterThan(500);
    saveTechniqueSnapshot("indiachart", text, { tab: "indiachart" });
    saveTechniqueSnapshot("indiachart_current", text, { tab: "indiachart", alias: "indiachart" });
    expect(loadTechniqueSnapshot("indiachart")?.content).toBe(loadTechniqueSnapshot("indiachart_current")?.content);
    expect(loadTechniqueSnapshot("indiachart")?.content).toContain("Lahiri");
    expect(buildIndiaSnapshotTextGuarded({}, params, 1)).toBe("");
  });
});

describe("ziwei · 字段对齐版快照（非原版逐字，真实 core result）", () => {
  // 真实来源：本仓核心引擎 calculateZiweiFull()（与紫微面板同源），不是手写夹具。
  const realResult: any = calculateZiweiFull({
    date: "1990-05-18",
    time: "10:00:00",
    zone: "+08:00",
    gender: "male",
  });

  it("真实结果 → 四柱/五行局/十二宫/主星/四化/格局全部进文", () => {
    expect(realResult?.houses?.length, "核心引擎应产出 12 宫").toBe(12);
    const text = buildZiWeiFieldAlignedGuarded(realResult, { targetYear: 2026 });
    expect(text.length).toBeGreaterThan(300);
    expect(text).toContain("[起盘信息]");
    expect(text).toContain("[十二宫]");
    expect(text).toContain("[四化]");
    // 真实四柱（来自 chart.fourPillars）
    const pillars = realResult.chart.fourPillars;
    expect(text).toContain(`四柱：${pillars.year} ${pillars.month} ${pillars.day} ${pillars.time}`);
    // 真实五行局
    expect(text).toContain(`五行局：${realResult.chart.wuxingJuText}`);
    // 真实主星（取命宫第一颗主星，来自 starsMain）
    const anyMainStar = realResult.houses.flatMap((house: any) => house.starsMain || []).map((star: any) => star.name).filter(Boolean);
    expect(anyMainStar.length).toBeGreaterThan(0);
    for (const name of anyMainStar.slice(0, 3)) {
      expect(text, `快照缺少真实主星 ${name}`).toContain(name);
    }
    // 真实四化（stars 里的 sihua 字段）
    const anySihua = realResult.houses
      .flatMap((house: any) => [].concat(house.starsMain || [], house.starsAssist || []))
      .map((star: any) => star.sihua)
      .filter(Boolean);
    expect(anySihua.length).toBeGreaterThan(0);
    expect(text).toMatch(new RegExp(`化(${[...new Set(anySihua)].join("|")})`));
    // 真实格局
    const patternName = realResult.patterns?.[0]?.name;
    if (patternName) expect(text).toContain(patternName);
    // 严禁占位/未定义泄漏
    expect(text).not.toMatch(/示例|样例|placeholder|TODO|undefined|NaN/);
  });

  it("只输出 result 里真实存在的星曜（不新造任何星名）", () => {
    const text = buildZiWeiFieldAlignedGuarded(realResult);
    const realStarNames = new Set(
      realResult.houses
        .flatMap((house: any) => [
          ...(house.starsMain || []),
          ...(house.starsAssist || []),
          ...(house.starsEvil || []),
          ...(house.starsOthersGood || []),
          ...(house.starsOthersBad || []),
          ...(house.starsSmall || []),
        ])
        .map((star: any) => `${star?.name || ""}`.trim())
        .filter(Boolean),
    );
    // 已知紫微星曜名（14 主星 + 常用辅/煞/杂曜）：凡在快照里出现，必须来自 result
    const KNOWN_STARS = [
      "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴", "贪狼", "巨门",
      "天相", "天梁", "七杀", "破军",
      "左辅", "右弼", "文昌", "文曲", "天魁", "天钺", "禄存", "天马",
      "擎羊", "陀罗", "火星", "铃星", "地空", "地劫",
      "红鸾", "天喜", "天姚", "咸池", "天刑", "天巫", "解神",
    ];
    const fabricated = KNOWN_STARS.filter((name) => text.includes(name) && !realStarNames.has(name));
    expect(fabricated, `快照出现 result 里没有的星名：${fabricated.join(",")}`).toEqual([]);
  });

  it("正文里的宫位/干支/星曜/四化值全部能在真实 result 里找到（防拼错字段名造假值）", () => {
    const text = buildZiWeiFieldAlignedGuarded(realResult, { targetYear: 2026 });
    const realHouses = realResult.houses;
    const realHouseNames = new Set<string>(realHouses.map((house: any) => `${house?.name ?? ""}`.trim()).filter(Boolean));
    const realGanzi = new Set<string>(realHouses.map((house: any) => `${house?.ganzi ?? ""}`.trim()).filter(Boolean));
    const realStarNames = new Set<string>(
      realHouses
        .flatMap((house: any) => [
          ...(house.starsMain || []),
          ...(house.starsAssist || []),
          ...(house.starsEvil || []),
          ...(house.starsOthersGood || []),
          ...(house.starsOthersBad || []),
          ...(house.starsSmall || []),
        ])
        .map((star: any) => `${star?.name ?? ""}`.trim())
        .filter(Boolean),
    );
    const realSihua = new Set<string>(
      realHouses
        .flatMap((house: any) => [
          ...(house.starsMain || []),
          ...(house.starsAssist || []),
          ...(house.starsEvil || []),
          ...(house.starsOthersGood || []),
          ...(house.starsOthersBad || []),
          ...(house.starsSmall || []),
        ])
        .map((star: any) => `${star?.sihua ?? ""}`.trim())
        .filter(Boolean),
    );

    const lines = text.split("\n");
    const houseStart = lines.findIndex((line) => line === "[宫位总览]" || line === "[十二宫]");
    const nextSection = houseStart >= 0 ? lines.findIndex((line, i) => i > houseStart && /^\[.+\]$/.test(line.trim())) : -1;
    const houseScope = houseStart >= 0 ? lines.slice(houseStart, nextSection > houseStart ? nextSection : undefined) : lines;
    // 十二宫表行：`| 宫位（命） | 干支 | 主星 | … |`
    const houseRows = houseScope.filter(
      (line) =>
        line.startsWith("| ") &&
        line.includes("宫") &&
        !line.includes("---") &&
        !line.includes("宫位") &&
        !line.startsWith("| 化") &&
        !line.startsWith("| 四化") &&
        !line.includes("落宫"),
    );
    expect(houseRows.length, "应产出十二宫表").toBeGreaterThan(0);
    for (const line of houseRows) {
      // 按位置切分并**保留空单元格**，否则「大限」列会左移进星曜列造成误判
      const cells = line.slice(1, -1).split("|").map((cell) => cell.trim());
      const houseName = cells[0].replace(/（命）|（身）/g, "").trim();
      expect(realHouseNames.has(houseName), `宫位「${houseName}」不在真实 result 中`).toBe(true);
      if (cells[1]) {
        expect(realGanzi.has(cells[1]), `宫干支「${cells[1]}」不在真实 result 中`).toBe(true);
      }
      for (const cell of cells.slice(2, 7)) {
        if (!cell) continue;
        for (const match of cell.matchAll(/([\u4e00-\u9fa5]{1,3})(?:\(([^)]*)\))?/g)) {
          const starName = match[1];
          if (!starName) continue;
          expect(realStarNames.has(starName), `星曜「${starName}」不在真实 result 中（疑似拼错字段/造假）`).toBe(true);
          const extra = match[2] || "";
          const sihua = /化([禄权科忌])/.exec(extra);
          if (sihua) {
            expect(realSihua.has(sihua[1]), `四化「${sihua[1]}」不在真实 result 中`).toBe(true);
          }
        }
      }
    }

    // 四化表行：`| 化禄 | 太阳 | 午宫（甲午） | 旺 |`
    const sihuaRows = lines.filter((line) => line.startsWith("| 化") && !line.includes("---"));
    expect(sihuaRows.length, "应产出四化表").toBeGreaterThan(0);
    for (const line of sihuaRows) {
      const cells = line.slice(1, -1).split("|").map((cell) => cell.trim());
      const hua = cells[0].replace(/^化/, "");
      expect(realSihua.has(hua), `四化「${hua}」不在真实 result 中`).toBe(true);
      expect(realStarNames.has(cells[1]), `四化星曜「${cells[1]}」不在真实 result 中`).toBe(true);
    }

    // 起盘信息里的四柱/农历也必须与 result 完全一致（逐字比对，不容拼错）
    expect(text).toContain(realResult.chart.fourPillars.year);
    expect(text).toContain(realResult.chart.fourPillars.day);
    expect(text).toContain(`${realResult.chart.nongli.year}`);
  });

  it("无 houses → 守卫返回空串（面板不写该键）", () => {
    expect(buildZiWeiFieldAlignedGuarded(null)).toBe("");
    expect(buildZiWeiFieldAlignedGuarded({})).toBe("");
    expect(buildZiWeiFieldAlignedGuarded({ chart: {}, houses: [] })).toBe("");
  });

  it("面板落库：saveTechniqueSnapshot('ziwei') 后可按别名读回，且含真实字段", () => {
    const text = buildZiWeiFieldAlignedGuarded(realResult);
    const saved = saveTechniqueSnapshot("ziwei", text, { tab: "ziwei", verbatim: false });
    expect(saved).toBeTruthy();
    const reloaded = loadTechniqueSnapshot("ziwei");
    expect(reloaded?.content).toContain(realResult.chart.wuxingJuText);
    expect(reloaded?.meta?.verbatim).toBe(false); // 明确标注非逐字
  });
});

describe("huangji · 原版快照与结果守卫", () => {
  it("已提取真实符号（不再是空壳），import 住原版 formatHumanValue", () => {
    const source = readFileSync(resolve(process.cwd(), "src/ai/original/eastern/huangjiSnapshot.ts"), "utf8");
    // 原版真实符号（HuangJiMain.js:188）——不是 buildHuangJiSnapshotText
    expect(source).toContain("function buildSnapshotText(pan, xinyi, opts)");
    expect(source).toContain("export { buildSnapshotText as buildHuangJiSnapshotText }");
    expect(source).toContain('from "./humanValueFormat"');
    // 空壳判定：必须真的带着函数体（block > 30 行）
    expect(source.split("\n").length).toBeGreaterThan(30);
  });

  it("共享契约可提供结果，缺少真实盘面时不产快照", () => {
    expect(HUANGJI_ENGINE_AVAILABLE).toBe(true);
    expect(buildHuangJiSnapshotFromPanel(null, null)).toBe("");
    expect(buildHuangJiSnapshotFromPanel({}, null)).toBe("");
    // 无任何真实字段的对象同样不产（不能靠 {foo:1} 之类空壳凑出快照）
    expect(buildHuangJiSnapshotFromPanel({ foo: 1 }, null)).toBe("");
    // 原版无数据提示也不落库
    expect(buildHuangJiSnapshotFromPanel({ sections: [], snapshot: "" }, null)).toBe("");
  });

  it("缺真实入参时原版构建器返回空值或固定提示", () => {
    expect(typeof buildHuangJiSnapshotText).toBe("function");
    const text = buildHuangJiSnapshotText(null, null, {});
    expect(`${text ?? ""}`.trim() === "" || /暂无|无/.test(`${text}`)).toBe(true);
  });
});

describe("bazi / ziwei · 原版构建器已逐字移植（fail-closed + 真实字段）", () => {
  it("无结果不产快照：调用方守卫返回空串（buildBaziSnapshotTextGuarded / buildZiWeiSnapshotTextGuarded）", () => {
    expect(buildBaziSnapshotTextGuarded({}, null as any)).toBe("");
    expect(buildBaziSnapshotTextGuarded(null as any, {} as any)).toBe("");
    expect(buildZiWeiSnapshotTextGuarded({}, {} as any)).toBe("");
    expect(buildZiWeiSnapshotTextGuarded(null as any, null as any)).toBe("");
  });

  it("原版四柱段头与真实四柱：result.bazi.fourColumns 的真实干支进入 GFM 表", () => {
    // 真实字段来自 result（原版 /bazi/birth 的 Result.bazi.fourColumns 形状）：
    // 每柱 { stem:{cell,relative}, branch:{cell,relative}, naying, xunEmpty, ... }
    const minimal = {
      bazi: {
        fourColumns: {
          year: { stem: { cell: "庚", relative: "比肩" }, branch: { cell: "午", relative: "正财" }, naying: "路旁土" },
          month: { stem: { cell: "辛", relative: "劫财" }, branch: { cell: "巳", relative: "偏印" }, naying: "白蜡金" },
          day: { stem: { cell: "庚", relative: "日主" }, branch: { cell: "子", relative: "伤官" }, naying: "壁上土" },
          time: { stem: { cell: "丙", relative: "偏官" }, branch: { cell: "戌", relative: "偏印" }, naying: "屋上土" },
        },
        nongli: { clockTime: "1990-05-18 10:00:00", solarTime: "1990-05-18 09:52:00" },
      },
    };
    const text = buildBaziSnapshotText({ date: "1990-05-18", time: "10:00:00", zone: "+08:00" }, minimal);
    expect(text).toContain("[四柱与三元]");
    expect(text).toContain("| 柱 | 干支 |");
    expect(text).toContain("庚午");
    expect(text).toContain("庚子");
    expect(text).toContain("路旁土");
    expect(text).not.toMatch(/示例|样例|TODO/);
  });

  it("ziwei：依赖链未移植 → 显式失败（不得返回半截紫微快照）", () => {
    const dizhi = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    const houses = dizhi.map((zhi, index) => ({
      id: `h${index}`,
      name: "命宫",
      ganzi: `${"甲乙丙丁戊己庚辛壬癸"[index % 10]}${zhi}`,
      direction: [6 + index * 6, 6 + index * 6 + 5],
      starsMain: index === 2 ? ["紫微", "贪狼"] : [],
      starsAssist: [], starsEvil: [], starsOthersGood: [], starsOthersBad: [], starsSmall: [], stars: [],
    }));
    const result = {
      chart: { birth: "1990-05-18 10:00:00", gender: "Male", zidou: "子", yearZi: "午", yearGan: "庚", lifeHouseIndex: 2, houses },
      patterns: [],
    };
    // task-23 起：14 个跨模块 helper（ZWConst / ziweiOverlays / ZWLuckPanel …）已逐字搬运到
    // ai/original/eastern/ziweiVerbatim/**，原版 builder 不再抛错，而是产出原版排版文本。
    // 逐字版闸门见 ai-snapshot-ziwei-verbatim.test.ts（真实引擎结果 + 字段逐项核对）；
    // 这里只确认「依赖已齐、能跑通、且无 undefined 泄漏」。
    const text = buildZiWeiSnapshotText(
      { date: "1990-05-18", time: "10:00:00", zone: "+08:00", lon: "118e27", lat: "31n38", gender: 1, timeAlg: 0 },
      result,
    );
    expect(typeof text).toBe("string");
    expect(text).toContain("[起盘信息]");
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("formatHumanValue 逐字移植：空值口径与原版一致（undefined → '—'）", () => {
    expect(formatHumanValue(undefined)).toBe("—");
    expect(formatHumanValue("直读文本")).toBe("直读文本");
    expect(formatHumanValue({ 甲: "木", 乙: "木" })).toContain("甲");
    expect(formatHumanValue(["子", "丑"])).toContain("子");
  });
});



