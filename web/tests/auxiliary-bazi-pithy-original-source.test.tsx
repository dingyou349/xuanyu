import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import oracle from "./fixtures/bazi-pithy-original-source-oracle.json";
import {
  PITHY_GAN,
  PITHY_ZI,
  loadBaziPithy,
  pithySectionLines,
  twoTextOneLine,
} from "../src/renderers/auxiliary/baziPithy";
import { BaziPithyBoard } from "../src/renderers/auxiliary/BaziPithyBoard";

/**
 * 辅助菜单·八字规则（原版 commtools/BaziPithy.js）的"严禁造假"契约：
 *
 * - 随包断语表必须是原版 bazipithy.json 的逐字节副本（服务端 BaZiPithyHelper 就是回吐该文件）；
 * - 版式的行合并口径必须是原版 utils/helper.twoTextOneLine 的行为——该函数体由
 *   scripts/generate-bazi-pithy-original-source-oracle.cjs 从原版逐字提取后真实执行取金标；
 * - 面板只显示表里有的段落，不生成、不补写任何断语。
 */
const SHIPPED = path.join(__dirname, "..", "public", "data", "auxiliary", "bazipithy.json");

function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("八字规则 · 原版断语表与版式口径", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("随包断语表与原版 bazipithy.json 逐字节一致", () => {
    const bytes = readFileSync(SHIPPED);
    expect(sha256(bytes)).toBe(oracle.source.sha256["bazipithy.json"]);
    const table = JSON.parse(bytes.toString("utf8"));
    expect(Object.keys(table)).toContain("三字诀");
    expect(Object.keys(table).length).toBeGreaterThan(15);
    // 三字诀覆盖十天干与十二地支（原版面板两处循环各取 Gan[0..9] 与 Zi[0..11]）
    for (const key of [...PITHY_GAN, ...PITHY_ZI]) {
      expect(typeof table["三字诀"][key], `三字诀缺 ${key}`).toBe("string");
    }
  });

  it("twoTextOneLine 与原版 helper.js 的实际执行结果逐例一致（49 组金标）", () => {
    expect(oracle.cases.length).toBeGreaterThan(40);
    for (const item of oracle.cases) {
      const lines = item.howmanyLines === null ? undefined : item.howmanyLines;
      expect(
        twoTextOneLine(item.ary as string[], lines as number | undefined),
        `${JSON.stringify(item.ary)} / lines=${item.howmanyLines}`
      ).toEqual(item.out);
    }
  });

  it("段落行数口径与面板一致：仅子息/格局/顺逆/清浊按两行合排", () => {
    const four = ["甲", "乙", "丙", "丁", "戊"];
    expect(pithySectionLines("子息", four)).toEqual(["甲，乙。", "丙，丁。", "戊"]);
    expect(pithySectionLines("格局", four)).toHaveLength(3);
    expect(pithySectionLines("流年", four)).toEqual(four);
    expect(pithySectionLines("五行颠倒", four)).toEqual(four);
  });

  it("断语表缺失时如实报错，不显示任何断语", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }) as unknown as Response));
    await expect(loadBaziPithy()).rejects.toThrow(/格式不符/);
    vi.unstubAllGlobals();
  });

  it("面板按原版版式渲染随包原版断语，且不出现表中没有的段落", async () => {
    const bytes = readFileSync(SHIPPED).toString("utf8");
    const table = JSON.parse(bytes);
    const fetchMock = vi.fn(async (url: string) => {
      expect(String(url)).toContain("data/auxiliary/bazipithy.json");
      return { ok: true, status: 200, json: async () => JSON.parse(bytes) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BaziPithyBoard chart={{ params: {} }} />);
    await screen.findByRole("heading", { name: "天干三字诀" });

    function expectLines(title: string, lines: string[]) {
      const section = screen.getByRole("region", { name: title });
      expect(within(section).getAllByRole("listitem").map((item) => item.textContent), title).toEqual(lines);
    }

    expectLines("天干三字诀", PITHY_GAN.map((gan) => table["三字诀"][gan]));
    expectLines("地支三字诀", PITHY_ZI.map((zi) => table["三字诀"][zi]));
    expectLines("四字诀", PITHY_GAN.map((gan) => table["四字诀"][gan]));
    expectLines("日柱纳音见大运地支", Object.values(table["纳音断运"]));
    expectLines("五行颠倒", Object.values<string[]>(table["五行颠倒"]).map((lines) => lines.join("，")));

    // 从格项按参考端两句合排，五行颠倒不增加数据中没有的前缀
    for (const [title, lines] of Object.entries<string[]>(table["从格"])) {
      expectLines(title, twoTextOneLine(lines));
    }

    // 顶层段落：表里有的才渲染（流年/婚姻/兄弟…）
    const sections = Object.keys(table).filter(
      (key) => !["三字诀", "四字诀", "纳音断运", "五行颠倒", "从格"].includes(key)
    );
    for (const key of sections) {
      const value = table[key];
      if (!Array.isArray(value) || value.length === 0) continue;
      expectLines(key, pithySectionLines(key, value));
    }

    // 表里没有的段落名不得凭空出现
    expect(screen.queryByText("三元九运")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
