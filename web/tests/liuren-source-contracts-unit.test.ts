/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { computeLiurenCase, computeLiurenQiXY, LIUREN_QI_METHODS, liurenChouBranch } from "../src/platform/liureng/compute";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/liureng-original-source-oracle.json";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { restoreV3161Source } from "./helpers/restoreV3161Source";
import { getChartYue, buildLiuRengLayout, buildKeData, buildSanChuan } from "../src/platform/liureng/liurenCore.js";
import { readFileSync } from "node:fs";

describe("liureng-25-methods", () => {
const base = {
  yueEff: "亥",
  timeBranch: "午",
  dayBranch: "辰",
  monthBranch: "丑",
  yearBranch: "巳",
  yearGan: "己",
  dayGan: "甲",
  benmingZhi: "子",
  xingnianZhi: "寅",
  xuanShiZhi: "酉",
  yanShuNum: 14,
};

describe("六壬 25 起课法", () => {
  it("exposes the original method list (26 entries; docs call it 25 起课法)", () => {
    expect(LIUREN_QI_METHODS).toHaveLength(26);
    expect(LIUREN_QI_METHODS[0]).toEqual({ key: "zheng", name: "正时正将" });
    expect(LIUREN_QI_METHODS.at(-1)?.key).toBe("baoshu");
    expect(new Set(LIUREN_QI_METHODS.map((method) => method.key)).size).toBe(26);
  });

  it("maps each known method to its original X/Y pair", () => {
    expect(computeLiurenQiXY("zheng", base)).toEqual({ X: "亥", Y: "午" });
    expect(computeLiurenQiXY("bake2", base)).toEqual({ X: "丑", Y: "巳" });
    expect(computeLiurenQiXY("bake3", base)).toEqual({ X: "巳", Y: "丑" });
    // 甲寄寅
    expect(computeLiurenQiXY("bake4", base)).toEqual({ X: "丑", Y: "寅" });
    expect(computeLiurenQiXY("bake6", base)).toEqual({ X: "亥", Y: "寅" });
    expect(computeLiurenQiXY("bake8", base)).toEqual({ X: "巳", Y: "亥" });
    expect(computeLiurenQiXY("bake9", base)).toEqual({ X: "亥", Y: "子" });
    expect(computeLiurenQiXY("bake10", base)).toEqual({ X: "亥", Y: "寅" });
    expect(computeLiurenQiXY("bake11", base)).toEqual({ X: "巳", Y: "子" });
    expect(computeLiurenQiXY("bake12", base)).toEqual({ X: "巳", Y: "寅" });
    expect(computeLiurenQiXY("tsjs", base)).toEqual({ X: "巳", Y: "午" });
    expect(computeLiurenQiXY("yjjs", base)).toEqual({ X: "丑", Y: "午" });
    expect(computeLiurenQiXY("xnjs", base)).toEqual({ X: "寅", Y: "午" });
    expect(computeLiurenQiXY("bmjs", base)).toEqual({ X: "子", Y: "午" });
    expect(computeLiurenQiXY("alnr", base)).toEqual({ X: "巳", Y: "辰" });
    expect(computeLiurenQiXY("alns", base)).toEqual({ X: "巳", Y: "午" });
    expect(computeLiurenQiXY("alyr", base)).toEqual({ X: "丑", Y: "辰" });
    expect(computeLiurenQiXY("alys", base)).toEqual({ X: "丑", Y: "午" });
    expect(computeLiurenQiXY("xuanshi", base)).toEqual({ X: "亥", Y: "酉" });
  });

  it("implements 次客 一筹/二筹/三筹 (阳后三前五，阴前三后五)", () => {
    expect(liurenChouBranch("申", 1)).toBe("申");
    expect(liurenChouBranch("申", 2)).toBe("巳");
    expect(liurenChouBranch("申", 3)).toBe("戌");
    expect(liurenChouBranch("亥", 1)).toBe("亥");
    expect(liurenChouBranch("亥", 2)).toBe("寅");
    expect(liurenChouBranch("亥", 3)).toBe("酉");
    expect(computeLiurenQiXY("cike2", base)).toEqual({ X: "寅", Y: "午" });
  });

  it("implements 演数 (阳日顺行/阴日逆行) and 报数 (÷12定支)", () => {
    // 甲为阳干，午 + 14%12=2 → 申
    expect(computeLiurenQiXY("yanshu", base)).toEqual({ X: "亥", Y: "申" });
    // 14 % 12 = 2 → 丑
    expect(computeLiurenQiXY("baoshu", base)).toEqual({ X: "亥", Y: "丑" });
    // 12 的余数为 0 → 亥
    expect(computeLiurenQiXY("baoshu", { ...base, yanShuNum: 12 })).toEqual({ X: "亥", Y: "亥" });
  });
});

describe("六壬起课法接线", () => {
  const params = {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    castMethod: "bake2",
    options: { castMethod: "bake2" },
  } as any;

  it("uses the cast override and reports the chosen method", () => {
    const result = computeLiurenCase(params);
    expect(result.ok).toBe(true);
    expect(result.meta?.castMethod).toBe("bake2");
    expect(result.meta?.castName).toContain("月建加太岁");
    expect(result.meta?.castYue).toBeTruthy();
    expect(result.meta?.castTimeZhi).toBeTruthy();
  });

  it("fails closed when 行年法 has no 行年支 instead of falling back to 正时", () => {
    const result = computeLiurenCase({
      ...params,
      castMethod: "bake10",
      options: { castMethod: "bake10" },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("暂无数据：请先手动指定行年支");
  });

  it("fails closed when 演数法 has no number", () => {
    const result = computeLiurenCase({
      ...params,
      castMethod: "yanshu",
      options: { castMethod: "yanshu" },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("随感之数");
  });

  it.each(["jieqi", "richan"] as const)("cannot substitute the default month guide for %s without ephemeris", yuejiangMethod => {
    const result = computeLiurenCase({ ...params, options: { yuejiangMethod } });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("同课太阳星历");
  });
});
});

describe("liureng-original-source-parity", () => {
/**
 * 六壬核心逐字移植验收：
 * - 天地盘/月将/贵人/四课/三传函数体由 `SanShiUnitedMain.js` 按行号**逐字提取**（生成产物 liurenCore.js）；
 * - 三传由原版 `liureng/ChuangChart.js` 原文计算；
 * - 金标由原版函数体 + 原版 ChuangChart 独立执行生成（3600 组、60 甲子 × 12 时 × 5 贵人法）。
 */
const canonical = (value: unknown): string => {
  const seen = new WeakSet<object>();
  const walk = (v: any): any => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};
const sha = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex");

function buildChart(input: any) {
  return {
    objects: [{ id: "Sun", sign: input.sign, lon: 15 }],
    isDiurnal: input.isDiurnal,
    nongli: { dayGanZi: input.dayGanZi, time: "甲" + input.hourZhi, monthGanZi: "丙寅" },
  };
}

describe("六壬 · 原版核心逐字移植", () => {
  it("vendored 文件与原版一致，且 liurenCore.js 是生成产物", async () => {
    const root = path.resolve(process.cwd(), "src/platform/liureng");
    const normalized = oracle.meta.normalizedFiles as Record<string, string>;
    for (const [name, expected] of Object.entries(normalized)) {
      const bytes = restoreProjectDisplaySource(await readFile(path.join(root, name)), path.join(root, name));
      expect(createHash("sha256").update(bytes).digest("hex"), `${name} 必须与原版一致`).toBe(expected);
    }
    const core = await readFile(path.join(root, "liurenCore.js"));
    expect(createHash("sha256").update(core).digest("hex")).toBe(oracle.meta.mobileCoreSha256);
  });

  it("3600 组原版天地盘/四课/三传结果全部一致", () => {
    const cases = oracle.cases as Array<any>;
    expect(cases.length).toBe(3600);
    let fullChecked = 0;
    for (const item of cases) {
      const chart = buildChart(item.input);
      const layout = buildLiuRengLayout(chart, item.input.guirengType);
      const ke = buildKeData(layout, chart);
      const san = buildSanChuan(layout, ke.raw, chart, null);
      expect(layout?.yue).toBe(item.yue);
      expect(layout?.timezi).toBe(item.timezi);
      expect(layout?.guizi).toBe(item.guizi);
      expect(sha(layout), `${item.input.dayGanZi} ${item.input.hourZhi} gui${item.input.guirengType} layout`).toBe(item.layoutSha);
      expect(sha(ke), `${item.input.dayGanZi} ${item.input.hourZhi} ke`).toBe(item.keSha);
      expect(sha(san), `${item.input.dayGanZi} ${item.input.hourZhi} sanchuan`).toBe(item.sanChuanSha);
      if (item.full) {
        expect(layout).toEqual(item.full.layout);
        expect(ke).toEqual(item.full.ke);
        expect(san).toEqual(item.full.sanChuan);
        fullChecked += 1;
      }
    }
    expect(fullChecked).toBe(oracle.meta.fullCaseCount);
  });

  it("月将取太阳所在星座，四课按日干寄宫与日支起课", () => {
    const chart = buildChart({ dayGanZi: "甲子", hourZhi: "午", guirengType: 2, sign: "Cancer", isDiurnal: true });
    const layout: any = buildLiuRengLayout(chart, 2);
    expect(layout).toBeTruthy();
    expect(layout.upZi).toHaveLength(12);
    expect(layout.downZi).toHaveLength(12);
    const ke: any = buildKeData(layout, chart);
    expect(ke.raw).toHaveLength(4);
    expect(ke.lines[0]).toMatch(/^一课 甲/);
    // 甲寄寅：一课以上神加寅取
    expect(layout.downZi.indexOf("寅")).toBeGreaterThanOrEqual(0);
  });

  it("无本命对象/无农历时明确返回空，不伪造盘面", () => {
    expect(getChartYue({})).toBe("");
    expect(buildLiuRengLayout({}, 2)).toBeNull();
    expect(buildKeData(null as any, null as any)).toEqual({ raw: [], lines: [] });
    expect(buildSanChuan(null as any, [] as any, null as any, null)).toBeNull();
  });
});
});

describe("liureng-panels-vendor", () => {
// 金标夹具按运行时读取（1.9MB）；避免 resolveJsonModule 为整份 JSON 推断巨型字面量类型拖垮 tsc。
const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/liureng-panels-oracle.json"), "utf8"));

/**
 * 六壬右栏 · vendored 文档模块验收：
 * - 每个 vendored 文件为原版文件的逐字节复制（导入与显示适配按独立记录还原；LRSanChuanRelationMini 因含 JSX 改扩展名 .jsx，属模块格式改动）；
 * - 文件头注明来源与原文件 sha256；正文 sha256 必须等于原版（归一化后）；
 * - `liurenReference.js` 为生成产物：函数/常量段按行号从 `lrzhan/LiuRengMain.js` 逐字提取。
 */
const BODY_MARKER = "// @vendored-body-below";
const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

function vendoredBody(text: string): string {
  const idx = text.indexOf(BODY_MARKER);
  if (idx < 0) {
    throw new Error("缺少 // @vendored-body-below 头标记（vendored 文件头必须注明来源与 sha256）");
  }
  const lineEnd = text.indexOf("\n", idx);
  return text.slice(lineEnd + 1);
}

describe("六壬右栏 · vendored 文档模块与原版逐字节一致", () => {
  it("每个 vendored 文件：头注明来源+原文件 sha256，正文 sha256 与原版一致", async () => {
    const root = path.resolve(process.cwd(), "src/platform/liureng");
    const files = oracle.meta.vendoredFiles as Record<
      string,
      { source: string; original: string; body: string; imports: string }
    >;
    const names = Object.keys(files).filter((name) => name !== "liurenReference.js");
    expect(names.length, "vendored 模块数量").toBeGreaterThanOrEqual(10);
    for (const name of names) {
      const info = files[name];
      if (name === "QimenXiangDoc.js") {
        const shim = (await readFile(path.join(root, name), "utf8")).replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe('export * from "../qimen/QimenXiangDoc.js";\n');
        const canonical = path.resolve(root, "../qimen/QimenXiangDoc.js");
        const canonicalBytes = restoreProjectDisplaySource(await readFile(canonical), canonical);
        expect(sha(canonicalBytes), `${name} 规范正文必须与原版一致`).toBe(info.body);
        expect(sha(canonicalBytes), `${name} 规范原文必须与原版 sha256 一致`).toBe(info.original);
        continue;
      }
      const text = restoreProjectDisplaySource(restoreV3161Source(await readFile(path.join(root, name)), path.join(root, name)), path.join(root, name)).toString("utf8");
      expect(text, `${name} 头须注明来源`).toContain(info.source);
      expect(text, `${name} 头须注明原文件 sha256`).toContain(info.original);
      expect(text, `${name} 头须注明正文 sha256`).toContain(info.body);
      expect(sha(vendoredBody(text)), `${name} 正文必须与原版一致（仅 import 归一化）`).toBe(info.body);
    }
  });

  it("liurenReference.js 为生成产物：整文件与各提取段 sha256 可复核", async () => {
    const root = path.resolve(process.cwd(), "src/platform/liureng");
    const ref = (oracle.meta.vendoredFiles as any)["liurenReference.js"] as {
      source: string;
      original: string;
      body: string;
      slices: Array<{ name: string; start: number; end: number; sha: string }>;
    };
    expect(ref, "liurenReference.js 必须登记在 vendoredFiles").toBeTruthy();
    const text = restoreProjectDisplaySource(await readFile(path.join(root, "liurenReference.js")), path.join(root, "liurenReference.js")).toString("utf8");
    expect(sha(text), "liurenReference.js 整文件 sha256").toBe(ref.body);
    expect(text, "头部须注明原文件 sha256").toContain(ref.original);
    expect(text, "头部须注明来源").toContain(ref.source);
    expect(ref.slices.length).toBeGreaterThanOrEqual(4);
    for (const slice of ref.slices) {
      const lines = text.split("\n");
      const chunk = lines.slice(slice.start - 1, slice.end).join("\n");
      expect(sha(chunk), `段 ${slice.name}（原版行 ${slice.start}-${slice.end}）sha256`).toBe(slice.sha);
    }
  });

  it("vendored 文件正文只含归一化后的 import（无其他改动痕迹）", async () => {
    const root = path.resolve(process.cwd(), "src/platform/liureng");
    const files = oracle.meta.vendoredFiles as Record<string, { imports: string }>;
    for (const [name, info] of Object.entries(files)) {
      if (name === "liurenReference.js" || name === "QimenXiangDoc.js") continue;
      expect(typeof info.imports, `${name} 须声明 import 归一化情况`).toBe("string");
      const body = vendoredBody(await readFile(path.join(root, name), "utf8"));
      // 未归一化前的相对 import（无 .js 后缀）不得残留——否则 tsc/vite 解析不到。
      for (const line of body.split(/\r?\n/)) {
        if (!/^\s*import .* from ['"]\./.test(line)) continue;
        expect(line, `${name} 的 import 必须带 .js/.jsx 后缀`).toMatch(/from ['"][^'"]+\.(js|jsx)['"]/);
      }
    }
  });

  it("astroConst shim 的七政常量与原版 AstroConst 一致（右栏七政/取象依赖）", async () => {
    const shim = await readFile(
      path.resolve(process.cwd(), "src/platform/liureng/shims/astroConst.js"),
      "utf8",
    );
    const planets = oracle.meta.astroConstPlanets as Record<string, string>;
    for (const [key, value] of Object.entries(planets)) {
      expect(shim, `shim 须导出 ${key}='${value}'`).toContain(`export const ${key} = "${value}"`);
    }
  });
});
});
