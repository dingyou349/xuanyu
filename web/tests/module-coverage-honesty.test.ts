import { describe, expect, it } from "vitest";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";

/**
 * 模块目录标称 = 真实能力。
 * 七个传统卜术已由 Rust 契约层逐字移植（服务/Tauri 均可实算），
 * 因此必须标 complete-core；仍未移植的技法继续保持 partial-core。
 */
describe("模块目录标称必须与真实能力一致（严禁虚标）", () => {
  it("七个传统卜术已接 Rust 契约：标 complete-core 且说明实算来源", () => {
    for (const kind of [
      "jinkou",
      "wangji",
      "wuzhao",
      "taixuan",
      "jingjue",
      "shenyishu",
      "geomancy",
    ]) {
      const m = COMPLETE_MODULE_DIRECTORY.find((x) => x.kind === kind);
      expect(m, kind).toBeTruthy();
      expect(m!.coverage, `${kind} 已实算却标 ${m!.coverage}`).toBe("complete-core");
      expect(m!.coverageNote || "", `${kind} 缺少实算来源说明`).toMatch(/真实结果呈现|实算/);
    }
  });

  it("演禽（xianqin）已移植本地纯历法引擎：标称须写明本地实算与剩余边界", () => {
    const m = COMPLETE_MODULE_DIRECTORY.find((x) => x.kind === "xianqin");
    expect(m).toBeTruthy();
    expect(m!.coverage).toBe("partial-core");
    // 已实算部分必须如实说明来源（引擎逐字移植），剩余边界也必须写明
    expect(m!.coverageNote || "").toMatch(/本地历法实算|本地实算/);
    expect(m!.coverageNote || "").toMatch(/公元前与万年后的超范围农历月暂不提供/);
    // 事盘存档已由 renderers/xianqin/XianQinCaseArchive.tsx 接入，不得再声称缺失
    expect(m!.coverageNote || "").not.toMatch(/事盘存档回写/);
  });
});
