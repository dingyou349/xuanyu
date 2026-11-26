import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/tieban-framework-oracle.json";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import {
  buildTiebanFramework,
  buildTiebanFrameworkSnapshot,
  TIEBAN_SCHOOLS,
  TIEBAN_KE_SYSTEMS,
} from "../src/platform/shusuan/tiebanFramework.js";

/**
 * 铁板神数「可复原框架层」（原版 utils/tiebanFrameworkLocal.js，零依赖纯前端）：
 * 太玄配数 / 八刻天干 / 四柱六亲 / 八卦滚（有完整算例）/ 九十六局 / 南北派 / 借用子系统 / 大定数。
 * 原版注释明确：秘传层（乾坤甲流度全表/斗宫12刻/太玄起数调整数）与存疑秘数一律不实现，
 * 精确条文号由后端 knastro 引擎提供 —— 本端同样只呈现公开结构与可复原卦象。
 */
const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

describe("数算 · 铁板框架层（原版逐字随包）", () => {
  it("引擎文件还原登记的显示适配后与原版逐字节一致", async () => {
    const file = path.resolve(process.cwd(), "src/platform/shusuan/tiebanFramework.js");
    const bytes = restoreProjectDisplaySource(await readFile(file), file);
    expect(sha(bytes)).toBe((oracle.meta.originalFiles as Record<string, string>)["utils/tiebanFrameworkLocal.js"]);
    expect(Object.keys(TIEBAN_SCHOOLS).length).toBe(2);
    expect(Object.keys(TIEBAN_KE_SYSTEMS).length).toBeGreaterThanOrEqual(2);
  });

  it("框架全字段与原版金标一致（≥150 例）", () => {
    let passed = 0;
    const failures: string[] = [];
    for (const item of oracle.cases as any[]) {
      const got = buildTiebanFramework(item.fourPillars, item.opts);
      const expected = item.expected;
      if (JSON.stringify(got) !== JSON.stringify(expected)) {
        failures.push(`${item.fourPillars?.join?.("-") ?? JSON.stringify(item.fourPillars)}|${JSON.stringify(item.opts)}`);
      } else {
        passed += 1;
      }
    }
    expect(failures.slice(0, 4)).toEqual([]);
    expect(passed).toBe((oracle.cases as any[]).length);
    expect(passed).toBeGreaterThanOrEqual(150);
  });

  it("框架快照文本逐字一致（段名与报告层契约相同）", () => {
    for (const item of oracle.snapshots as any[]) {
      const fw = buildTiebanFramework(item.fourPillars, item.opts);
      expect(buildTiebanFrameworkSnapshot(fw), JSON.stringify(item.opts)).toBe(item.expected);
    }
    expect((oracle.snapshots as any[]).length).toBeGreaterThanOrEqual(10);
  });

  it("边界：四柱不全返回 null（不补造框架）", () => {
    expect(buildTiebanFramework(null)).toBeNull();
    expect(buildTiebanFramework({ year: "甲子" })).toBeNull();
    expect(buildTiebanFramework({})).toBeNull();
    // 刻位越界按原版行为回落初刻（非夹取到上限：原版 `opts.ke>=1 && ke<=keMax ? ke : 1`）
    const fw: any = buildTiebanFramework(
      { year: "甲子", month: "乙丑", day: "丙寅", hour: "丁卯" },
      { keSystem: "qing8", ke: 99 },
    );
    expect(fw.ke).toBe(1);
  });
});
