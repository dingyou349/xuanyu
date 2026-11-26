import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isQimenCoreResult,
  normalizeQimenCoreResult,
  buildCoreJinhanSnapshotText,
  ZHI_TO_PALACE,
} from "../src/platform/qimen/corePan";

/**
 * 奇门固定核心结果 → 板面 pan 的归一（task-27）。
 *
 * fixture 是**真实核心回包录制**（`_provenance` 字段记录来源/时间/请求），逐字段未改动：
 * - overall / golden：`.artifacts/env/qimen-{overall,golden}-full.json`
 * - hour：本地核心未单独录制，selected 直接取同一真实综合盘的 `allRaw['時家奇門']`（见其 _provenance）
 */
const load = (name: string) =>
  JSON.parse(readFileSync(resolve(process.cwd(), "tests/fixtures", name), "utf8"));

const overall = load("qimen-core-overall.json");
const golden = load("qimen-core-golden.json");
const hour = load("qimen-core-hour.json");

describe("corePan · 形状识别", () => {
  it("核心结果（有 selected/allRaw、无 pan）判定为核心形状；带 pan 的本地结果不是", () => {
    expect(isQimenCoreResult(overall)).toBe(true);
    expect(isQimenCoreResult(golden)).toBe(true);
    expect(isQimenCoreResult({ pan: { cells: [] }, selected: {} })).toBe(false);
    expect(isQimenCoreResult(null)).toBe(false);
    expect(isQimenCoreResult({})).toBe(false);
  });
});

describe("corePan · overall（综合盘）归一", () => {
  const pan = normalizeQimenCoreResult(overall, { params: { date: overall.dateStr, time: overall.timeStr } });

  it("provenance 记录真实来源（kinqimen-core-overall），绝不写成 Rust", () => {
    expect(pan).toBeTruthy();
    expect(pan!.core).toBe(true);
    expect(pan!.provenance).toBe("kinqimen-core-overall");
    expect(pan!.provenance).not.toMatch(/rust/i);
    expect(pan!.engine).toBe("kinqimen");
    expect(pan!.mode).toBe("overall");
    expect(pan!.modeLabel).toBe("综合排盘");
  });

  it("九宫 cells 由 selected 的天盘/地盘/门/星/神真实映射（附值符值使标记与长生）", () => {
    expect(pan!.cells).toHaveLength(9);
    const kan = pan!.cells.find((c) => c.palaceNum === 1)!;
    expect(kan.palaceName).toBe("坎");
    expect(kan.tianGan).toBe("乙"); // selected.天盤.坎 = 乙
    expect(kan.diGan).toBe("乙"); // selected.地盤.坎 = 乙
    expect(kan.door).toBe("休"); // selected.門.坎 = 休
    expect(kan.star).toBe("蓬"); // selected.星.坎 = 蓬
    expect(kan.god).toBe("合"); // selected.神.坎 = 合
    expect(kan.changSheng).toBe("沐浴"); // selected.長生運.天盤.坎.乙 = 沐浴
    const sun = pan!.cells.find((c) => c.palaceNum === 4)!;
    expect(sun.tianGan).toBe("庚");
    // 值符在中宫（值符星宮 = [禽, 中]）、值使死门在中宫（值使門宮 = [死, 中]）
    const zhong = pan!.cells.find((c) => c.palaceNum === 5)!;
    expect(zhong.isCenter).toBe(true);
    expect(zhong.isZhiFu).toBe(true);
    expect(zhong.isZhiShi).toBe(true);
  });

  it("马星按地支→九宫落宫（天馬午→離九），不产生任何新数值", () => {
    expect(ZHI_TO_PALACE["午"]).toBe(9);
    const li = pan!.cells.find((c) => c.palaceNum === 9)!;
    expect(li.maXing).toBe("天馬");
  });

  it("家族表来自 allRaw（時家/刻家/年家/金函），主家族为時家；金函数据取金函家族", () => {
    const labels = pan!.families.map((f) => f.label);
    expect(labels).toEqual(expect.arrayContaining(["金函玉鏡(日家奇門)", "時家奇門", "刻家奇門", "年家奇門"]));
    expect(pan!.primaryFamily).toBe("時家奇門");
    // overall 是时家盘，不是金函盘
    expect(pan!.isJinhan).toBe(false);
    const jinhanFamily = pan!.families.find((f) => /金函/.test(f.label))!;
    const jinhanData = jinhanFamily.data as Record<string, any>;
    expect(jinhanData["局"]).toBe("陽遁丙寅日");
    expect(jinhanData["星"]["巽"]).toBe("招搖");
  });

  it("sections 逐段保留真实标题与行（起盘/值符值使/九宫/马星/长生运/金函玉镜/刻家奇门/年家）", () => {
    const titles = pan!.sections.map((s) => s.title);
    expect(titles).toEqual(["起盘", "值符值使", "九宫", "马星", "长生运", "金函玉镜", "刻家奇门", "年家"]);
    const start = pan!.sections[0];
    expect(start.rows.find((r) => r.label === "干支")!.value).toBe("己巳年丙子月丙寅日甲午時");
    const nine = pan!.sections.find((s) => s.title === "九宫")!;
    expect(nine.rows.find((r) => r.label === "巽宫")!.value).toBe("天盘庚、地盘庚、门杜、星輔、神地");
  });
});

describe("corePan · golden（金函）归一", () => {
  const pan = normalizeQimenCoreResult(golden, { params: { date: golden.dateStr, time: golden.timeStr, options: { paiPanType: 6 } } });

  it("判定为金函盘，provenance=kinqimen-core-golden", () => {
    expect(pan!.isJinhan).toBe(true);
    expect(pan!.provenance).toBe("kinqimen-core-golden");
    expect(pan!.provenance).not.toMatch(/rust/i);
  });

  it("金函真实值：局=陽遁丙寅日、巽宫星=招搖、坎宫星=太乙；門中宫空", () => {
    expect(pan!.jinhan!.ju).toBe("陽遁丙寅日");
    expect(pan!.jinhan!.stars["巽"]).toBe("招搖");
    expect(pan!.jinhan!.stars["坎"]).toBe("太乙");
    expect(pan!.jinhan!.doors["中"]).toBe("");
    const xun = pan!.cells.find((c) => c.palaceNum === 4)!;
    expect(xun.star).toBe("招搖");
    const kan = pan!.cells.find((c) => c.palaceNum === 1)!;
    expect(kan.star).toBe("太乙");
  });

  it("鶴神 16 位、十二支神、年家都来自 selected；核心没返回的天盘/地盘留空（渲染层显示未取数）", () => {
    expect(pan!.jinhan!.heShen).toHaveLength(16);
    expect(pan!.jinhan!.gods["子"]).toBe("唐符");
    expect(pan!.jinhan!.yearFamily).toBe("陰七局");
    const kan = pan!.cells.find((c) => c.palaceNum === 1)!;
    expect(kan.tianGan).toBe("");
    expect(kan.diGan).toBe("");
  });

  it("金函文字快照：真实字段照写，核心未返回的喜神/大吉方/吉时明确写未取数", () => {
    const text = buildCoreJinhanSnapshotText(pan);
    expect(text).toContain("算法来源：kinqimen-core-golden");
    expect(text).toContain("局：陽遁丙寅日");
    expect(text).toContain("巽：招搖");
    expect(text).toContain("喜神方：未取数；大吉方：未取数；吉时：未取数");
    expect(text).not.toMatch(/rust/i);
  });
});

describe("corePan · hour（时家）归一", () => {
  const pan = normalizeQimenCoreResult(hour);

  it("时家九宫与长生按 allRaw 时家全字段映射", () => {
    expect(pan!.provenance).toBe("kinqimen-core-hour");
    expect(pan!.isJinhan).toBe(false);
    const kan = pan!.cells.find((c) => c.palaceNum === 1)!;
    expect(kan.door).toBe("休");
    expect(kan.star).toBe("蓬");
    expect(kan.changSheng).toBe("沐浴");
  });

  it("缺字段不造值：selected 为空对象时 cells 全为空串", () => {
    const empty = normalizeQimenCoreResult({ engine: "kinqimen", mode: "hour", selected: {}, sections: [] });
    expect(empty).toBeTruthy();
    expect(empty!.cells).toHaveLength(9);
    for (const cell of empty!.cells) {
      expect(cell.tianGan).toBe("");
      expect(cell.door).toBe("");
      expect(cell.star).toBe("");
    }
  });

  it("根本没有 selected/allRaw 时返回 null（不产半截盘）", () => {
    expect(normalizeQimenCoreResult({ engine: "kinqimen" })).toBeNull();
    expect(normalizeQimenCoreResult({ selected: undefined, allRaw: undefined })).toBeNull();
  });
});
