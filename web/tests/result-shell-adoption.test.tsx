import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ADOPTED_KINDS,
  ADOPTED_MIN,
  CATEGORIES,
  CATEGORY_MIN,
  EXEMPT_KINDS,
  EXEMPT_MAX,
  verifyAdoption,
} from "../src/renderers/result-shell/adoption";
import { contractKinds } from "./helpers/contractCatalog";

/**
 * E12/E13 迁移下限 + 豁免天花板 + 契约覆盖（docs/parity/2026-10-23-result-shell-parity.md）。
 * 只读源码扫描：28 个已迁移 kind 的 ResultShell 调用点必须还在；删任何一处即红。
 */

const src = resolve(process.cwd(), "src");
const repoRoot = resolve(process.cwd(), "..");
const read = (relative: string): string => readFileSync(join(src, relative), "utf8");

const evidenceFiles = Array.from(
  new Set(ADOPTED_KINDS.flatMap((item) => (item.shell ? [item.panel, item.shell.file] : [item.panel])))
);
const files: Record<string, string> = {};
for (const file of evidenceFiles) files[file] = read(file);

const KINDS = contractKinds();

describe("E13 ResultShell 迁移下限 + 豁免天花板", () => {
  it("真实源码里 28 个 kind 全部命中，A/B/C/D 覆盖达标，40 契约 kind 全覆盖", () => {
    expect(verifyAdoption(files, { contractKinds: KINDS })).toEqual([]);
    expect(ADOPTED_KINDS.length).toBeGreaterThanOrEqual(ADOPTED_MIN);
    expect(ADOPTED_MIN).toBeGreaterThanOrEqual(28);
    expect(KINDS.length).toBeGreaterThanOrEqual(40);
    for (const category of CATEGORIES) {
      const count = ADOPTED_KINDS.filter((item) => item.category === category).length;
      expect(count).toBeGreaterThanOrEqual(CATEGORY_MIN);
    }
  });

  it("豁免清单受天花板约束：每条都有 owner + 理由，且 owner 文件真实存在", () => {
    expect(EXEMPT_KINDS.length).toBeLessThanOrEqual(EXEMPT_MAX);
    expect(EXEMPT_MAX).toBeLessThanOrEqual(12);
    const adopted = new Set(ADOPTED_KINDS.map((item) => item.kind));
    for (const item of EXEMPT_KINDS) {
      expect(item.kind.length).toBeGreaterThan(0);
      expect(adopted.has(item.kind)).toBe(false);
      expect(item.reason.length).toBeGreaterThanOrEqual(12);
      expect(item.owner.startsWith("web/src/")).toBe(true);
      expect(() => readFileSync(resolve(repoRoot, item.owner), "utf8")).not.toThrow();
    }
    const covered = new Set([...ADOPTED_KINDS.map((item) => item.kind), ...EXEMPT_KINDS.map((item) => item.kind)]);
    expect(covered.size).toBe(ADOPTED_KINDS.length + EXEMPT_KINDS.length);
    for (const kind of KINDS) expect(covered.has(kind)).toBe(true);
  });

  it("迁移清单本身可读：kind 不重复、变体取值合法、面板都在 src 下", () => {
    const keys = ADOPTED_KINDS.map((item) => item.kind + "|" + item.panel);
    expect(new Set(keys).size).toBe(keys.length);
    for (const item of ADOPTED_KINDS) {
      expect(["fullscreen", "deck", "board"]).toContain(item.variant);
      expect(item.panel.endsWith(".tsx")).toBe(true);
    }
  });

  it("负例：删掉太乙面板的 ResultShell 调用 → 必须报 taiyi 未迁移", () => {
    const panel = "renderers/taiyi/TaiYiNativeBoard.tsx";
    const mutated = { ...files, [panel]: files[panel].split("<ResultShell").join("") };
    const issues = verifyAdoption(mutated);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.join("\n")).toContain("taiyi");
  });

  it("负例：ResultPanel 去掉 variant=fullscreen → A 类全屏特判报错", () => {
    const mutated = {
      ...files,
      "ResultPanel.tsx": files["ResultPanel.tsx"].split('variant="fullscreen"').join(""),
    };
    const issues = verifyAdoption(mutated);
    const text = issues.join("\n");
    for (const kind of ["qizhengkin", "india"]) {
      expect(text).toContain(kind);
    }
  });

  it("负例：ResultPanel 删掉 B 类渲染出口 → 占星/八字/紫微报错", () => {
    // deck 顶舱移除后，B 类的证据是渲染出口本身（<AstroResultStudio / <BaZiResultSection / <ZiWeiStudio）。
    const mutated = {
      ...files,
      "ResultPanel.tsx": files["ResultPanel.tsx"]
        .split("<AstroResultStudio").join("")
        .split("<BaZiResultSection").join("")
        .split("<ZiWeiStudio").join(""),
    };
    const issues = verifyAdoption(mutated);
    const text = issues.join("\n");
    for (const kind of ["astrology", "bazi", "ziwei"]) {
      expect(text).toContain(kind);
    }
  });

  it("负例：证据文件缺失（漏迁移）→ 报文件不存在而不是静默通过", () => {
    const mutated = { ...files };
    delete mutated["renderers/mantic/GeoMancyBoard.tsx"];
    expect(verifyAdoption(mutated).join("\n")).toContain("geomancy");
  });

  it("负例：豁免一条迁移 kind / 漏登记一个契约 kind → 必须报错", () => {
    const mutated = { ...files };
    const withConflict = verifyAdoption(mutated, { contractKinds: [...KINDS, "not-a-kind"] });
    expect(withConflict.join("\n")).toContain("not-a-kind");
  });
});
