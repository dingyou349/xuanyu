import {readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";
import {describe, expect, it} from "vitest";
import {kindCapability} from "../src/platform/nativeCapabilities";

/**
 * E4a 第四批（写域外 22 处）防回潮：docs/parity/2026-10-23-renderer-unconnected-cleanup-2.md
 * 三类口径固定为——(a) 真接线（tauriBridge 既有通道）/ (b) 未取数（degradeCopy.notFetched）/
 * (c) 本版未提供（degradeCopy.notProvided）。任何地方不得再把「未接线」当最终文案。
 */
const src = resolve(process.cwd(), "src");
const source = (relative: string): string => readFileSync(join(src, relative), "utf8");

function allSourceFiles(relativeDir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(join(src, relativeDir), {withFileTypes: true})) {
    const rel = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) allSourceFiles(rel, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

describe("写域外降级文案（E4a 第四批防回潮）", () => {
  it("web/src 全库不再出现「未接线」字样", () => {
    const offenders = allSourceFiles("").filter((rel) => /未接线/.test(source(rel)));
    expect(offenders).toEqual([]);
  });

  it("zeri 扫描 shim 走 tauriBridge 同一通道（含印度择日），不再自设 isTauri 闸门", () => {
    const shim = source("platform/zeri/shims/electionScan.js");
    expect(shim).not.toMatch(/isTauri\s*\(/);
    expect(shim).not.toContain("failClosed");
    expect(shim).toContain("invokeUniversalBackendRpc");
    expect(shim).toContain("indiaelectionscan/scan");
    expect(shim).toContain("indiaelectionscan/explain");
    // 无对应端点的奇门选举扫描导出已删除
    expect(shim).not.toContain("fetchQizhengElectionScan");
    expect(shim).not.toContain("需后端");
  });

  it("巴比伦 shim 的 /astroextra/ephemeris 网页端也真取数，未知路径改「本版未提供」", () => {
    const shim = source("platform/babylon/shims/requestUnavailable.js");
    expect(shim).not.toMatch(/isTauri\s*\(/);
    expect(shim).toContain("invokeUniversalBackendRpc");
    expect(shim).toContain("该功能本版未提供：巴比伦链路");
  });

  it("未随包的参考工程模块一律报「该功能本版未提供」并指回原版路径", () => {
    const shims = [
      "platform/zeri/shims/kentangCache.js",
      "platform/zeri/shims/kentangServiceRoot.js",
      "platform/zeri/shims/request.js",
    ];
    for (const rel of shims) expect(source(rel), rel).toContain("该功能本版未提供");
    expect(source("platform/zeri/shims/kentangCache.js")).toContain("原版 utils/kentangCache.js");
    expect(source("platform/zeri/shims/request.js")).toContain("原版 utils/request.js");
  });

  it("择日 AI 快照复用已接通的占星正文构建器", async () => {
    const shim = await import("../src/platform/zeri/shims/astroAiSnapshot.js");
    const original = await import("../src/ai/original/astro/astroAiSnapshot");
    expect(typeof shim.buildAstroSnapshotContent).toBe("function");
    expect(shim.buildAstroSnapshotContent).toBe(original.buildAstroSnapshotContent);
  });

  it("能力表按真实实现登记：北斗/存档/AI 快照的旧假声明清零", () => {
    const caps = source("platform/nativeCapabilities.ts");
    expect(caps).not.toContain("北斗七星尚无本地生产者");
    expect(caps).not.toContain("事盘存档回写");
    expect(caps).not.toContain("AI 快照文本与设置持久化");
    // chart3d 已产北斗（planetariumState.ts:375-385），如实写来源
    expect(caps).toContain("北斗七星均使用真实星历");
    expect(kindCapability("xianqin")).toMatchObject({
      nativeEntry: "client", endpoint: "mingother/xianqin/main",
      reason: expect.stringContaining("事盘存档由前端实算"),
    });
  });

  it("技法目录/常量同口径：xianqin 只剩域外农历月桥缺口，不再声称事盘存档缺失", () => {
    const dir = source("components/module-form/completeModuleDirectory.ts");
    const consts = source("components/module-form/moduleConstants.ts");
    expect(dir).not.toContain("事盘存档回写");
    expect(dir).toContain("公元前与万年后的超范围农历月暂不提供");
    // 常量表侧复用目录条目（P1-3 单一源），故只剩引用、无独立覆盖说明
    expect(consts).not.toContain("事盘存档回写");
    expect(consts).toContain('sharedEntry("xianqin")');
  });

  it("AI 进阶面板已移除内部未提供能力说明卡，且不包含「未接线」或假开关", () => {
    const panel = source("ai/AiAdvancedPanel.tsx");
    expect(panel).not.toContain("未接线");
    expect(panel).not.toContain("UNWIRED_CAPABILITIES");
    expect(panel).not.toContain("UNSUPPORTED_CAPABILITIES");
    expect(panel).not.toContain("本版未提供的能力（需原生 / 后端）");
    expect(panel).not.toContain("需原生/后端");
  });

  it("天文馆来源文案与巴比伦入口注释不再沿用旧口径", () => {
    expect(source("planetarium/planetariumService.ts")).not.toContain("未接线");
    expect(source("platform/babylon/index.ts")).not.toContain("未接线");
    expect(source("platform/babylon/index.ts")).toContain("universal_backend_rpc");
  });
});
