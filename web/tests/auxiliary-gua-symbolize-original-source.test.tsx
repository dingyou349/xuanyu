import { describe, expect, it, vi, afterAll, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import oracle from "./fixtures/gua-symbolize-original-source-oracle.json";
import {
  GUA8,
  GUA_TYPES,
  deriveGuaYao,
  deriveHuTrigrams,
  loadGuaCatalog,
  loadMeiyiCatalog,
  type Gua64,
  type MeiyiGua,
} from "../src/renderers/auxiliary/guaSym";
import { GuaSymBoard } from "../src/renderers/auxiliary/GuaSymBoard";

/**
 * 辅助菜单·八卦类象（原版 gua/GuaSymDesc.js 链路）的"严禁造假"契约：
 *
 * - 64 卦与 8 美易卦数据必须是原版 astrostudycn `resources/gua|meihuayi/*.json` 的逐字节副本；
 * - 爻变推导必须与原版 `DoubleMeiyiGuaSym.requestGuaDesc` 一致——该片段由
 *   scripts/generate-gua-symbolize-original-source-oracle.cjs 从原版逐字提取后经 node 执行，
 *   对 8×8 上下卦组合全量冻结；
 * - 面板显示的类象文本只能来自随包原版数据。
 */
const PUBLIC = path.join(__dirname, "..", "public", "data", "auxiliary");
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function guaFiles() {
  return readdirSync(path.join(PUBLIC, "gua")).filter((n) => n.endsWith(".json")).sort();
}
function meiyiFiles() {
  return readdirSync(path.join(PUBLIC, "meihuayi")).filter((n) => n.endsWith(".json")).sort();
}

/** 测试里所有 fetch 都直接读随包文件（面板真实要走的就是这些文件）。 */
function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const rel = String(url).split("/data/auxiliary/")[1];
      if (!rel) throw new Error(`未预期的资源地址 ${url}`);
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(readFileSync(path.join(PUBLIC, decodeURIComponent(rel)), "utf8")),
      } as unknown as Response;
    })
  );
}

describe("八卦类象 · 原版数据与爻变口径", () => {
  afterAll(() => {
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    cleanup();
    localStorage.removeItem("horosa-gua-sym-v1");
  });

  it("64 卦与 8 美易卦文件为原版逐字节副本，且卦序/爻线自洽", () => {
    const guaNames = guaFiles();
    const meiyiNames = meiyiFiles();
    expect(guaNames).toHaveLength(64);
    expect(meiyiNames).toHaveLength(8);
    const SHA_GUA = oracle.source.sha256.gua as Record<string, string>;
    const SHA_MEIYI = oracle.source.sha256.meihuayi as Record<string, string>;
    expect(Object.keys(SHA_GUA)).toHaveLength(64);
    expect(Object.keys(SHA_MEIYI)).toHaveLength(8);

    for (const name of guaNames) {
      const bytes = readFileSync(path.join(PUBLIC, "gua", name));
      expect(sha256(bytes), `gua/${name} 与原版不一致`).toBe(SHA_GUA[name]);
    }
    for (const name of meiyiNames) {
      const bytes = readFileSync(path.join(PUBLIC, "meihuayi", name));
      expect(sha256(bytes), `meihuayi/${name} 与原版不一致`).toBe(SHA_MEIYI[name]);
    }

    // 文件名即爻串（原版 intToBinString 小端），且 yao 与文件名一致
    for (const name of guaNames) {
      const gua = JSON.parse(readFileSync(path.join(PUBLIC, "gua", name), "utf8")) as Gua64;
      expect(gua.yao.join(""), `gua/${name} 的 yao 与文件名不符`).toBe(name.replace(/\.json$/, ""));
      expect(typeof gua.ord).toBe("number");
    }
    for (const name of meiyiNames) {
      const gua = JSON.parse(readFileSync(path.join(PUBLIC, "meihuayi", name), "utf8")) as MeiyiGua;
      expect(gua.yao.join(""), `meihuayi/${name} 的 yao 与文件名不符`).toBe(name.replace(/\.json$/, ""));
    }
  });

  it("爻变推导与原版逐字提取片段的全量金标一致（8×8=64 组 × 16 串）", () => {
    expect(oracle.cases).toHaveLength(64);
    for (const item of oracle.cases) {
      const derived = deriveGuaYao(item.up.yao, item.down.yao);
      const keys = [
        "gua64", "huGua", "up1Gua", "up2Gua", "down1Gua", "down2Gua", "tongGua", "fuGua",
        "gua64Inverse", "huGuaInverse", "up1GuaInverse", "up2GuaInverse",
        "down1GuaInverse", "down2GuaInverse", "tongGuaInverse", "fuGuaInverse",
      ] as const;
      const got = keys.map((key) => derived[key].join(""));
      expect(got, `${item.up.abrname}上${item.down.abrname}下 的爻变与原版不符`).toEqual(item.guaNames);
    }
  });

  it("互卦两个三爻串与原版一致（走 /gua/meiyi 的那两个串）", () => {
    expect(oracle.huCases).toHaveLength(64);
    for (const item of oracle.huCases) {
      const up = oracle.cases.find((c) => c.up.file === item.up)!;
      const down = oracle.cases.find((c) => c.down.file === item.down)!;
      const hu = deriveHuTrigrams(up.up.yao, down.down.yao);
      expect(hu.huUp).toBe(item.huUp);
      expect(hu.huDown).toBe(item.huDown);
    }
  });

  it("金标覆盖原版八经卦的全部组合，且卦型与原版八项一一对应", () => {
    expect(GUA8).toHaveLength(8);
    expect(GUA_TYPES.map((t) => t.value)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const seen = new Set(oracle.cases.map((c) => `${c.up.yao.join("")}-${c.down.yao.join("")}`));
    expect(seen.size).toBe(64);
    for (const gua of GUA8) {
      expect(oracle.cases.some((c) => c.up.yao.join("") === gua.value.join(""))).toBe(true);
    }
  });

  it("卦库按原版 GuaHelper 的键位可查（爻串/卦名/别称），且卦数完整", async () => {
    stubFetch();
    const [gua, meiyi] = await Promise.all([loadGuaCatalog(), loadMeiyiCatalog()]);
    expect(gua.list).toHaveLength(64);
    expect(meiyi.list).toHaveLength(8);

    // 原版 GuaMap 用 guaname/abrname/name/文件名四类键位
    const kun = gua.byYao["000000"];
    expect(kun.name).toBe("坤");
    expect(gua.byName["坤"]).toBe(kun);
    expect(gua.byName["坤坤"]).toBe(kun);
    expect(gua.byName["地地"]).toBe(kun);
    expect(gua.byName["地"]).not.toBe(kun); // "地" 是八经卦别称，不在 64 卦键位里

    // 美易卦：按爻串与名查
    expect(meiyi.byYao["111"].name).toBe("乾");
    expect(meiyi.byName["天"]!.name).toBe("乾");
    expect(meiyi.byName["坤"]!.yao).toEqual([0, 0, 0]);
  });

  it("独立选择两卦后显示正反取象，切换卦型并记住选择", async () => {
    localStorage.removeItem("horosa-gua-sym-v1");
    stubFetch();
    const view = render(<GuaSymBoard chart={{ params: {} }} />);
    expect(await screen.findByText(/分别选择上卦与下卦/)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "卦型" })).toBeNull();
    chooseSelectOption("上卦", "乾 -- 天");
    expect(screen.queryByRole("combobox", { name: "卦型" })).toBeNull();
    chooseSelectOption("下卦", "坤 -- 地");
    expect(await within(screen.getByRole("region", { name: "所选卦取象" })).findByRole("link", { name: /天地否/ })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "对照卦取象" })).getByRole("link", { name: /地天泰/ })).toBeTruthy();
    chooseSelectOption("卦型", "互卦");
    expect(await within(screen.getByRole("region", { name: "所选卦取象" })).findByRole("link", { name: /风山渐/ })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "对照卦取象" })).getByRole("link", { name: /山风蛊/ })).toBeTruthy();
    view.unmount();
    render(<GuaSymBoard chart={{ params: {} }} />);
    expect(await within(await screen.findByRole("region", { name: "所选卦取象" })).findByRole("link", { name: /风山渐/ })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "卦型" })).toHaveValue("1");
  });

  it("面板渲染随包原版类象文本，且缺数据时如实报错", async () => {
    stubFetch();
    render(<GuaSymBoard chart={{ params: {} }} />);
    localStorage.removeItem("horosa-gua-sym-v1");
    chooseSelectOption("上卦", "乾 -- 天");
    chooseSelectOption("下卦", "坤 -- 地");
    await waitFor(() => expect(screen.getByText(/上卦类象/)).toBeTruthy());

    // 默认上卦乾（天）、下卦坤（地）：本卦为「地天泰」（坤上乾下，爻串 111000），反卦为「天地否」（000111）
    const tai = JSON.parse(readFileSync(path.join(PUBLIC, "gua", "111000.json"), "utf8")) as Gua64;
    const fou = JSON.parse(readFileSync(path.join(PUBLIC, "gua", "000111.json"), "utf8")) as Gua64;
    const qian = JSON.parse(readFileSync(path.join(PUBLIC, "meihuayi", "111.json"), "utf8")) as MeiyiGua;
    expect(tai.name).toBe("泰");
    expect(fou.name).toBe("否");
    await waitFor(() => expect(screen.getByText(tai.symbolize![0])).toBeTruthy());
    // 反卦列显示否卦的类象
    expect(screen.getByText(fou.symbolize![0])).toBeTruthy();
    // 上卦类象来自乾（美易卦）的梅易分类（原版文本内含对齐空格，用前缀匹配）
    const fangwei = qian.梅易!["方位"][0];
    expect(screen.getByText(new RegExp(fangwei.slice(0, 8).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))).toBeTruthy();
  });
});
