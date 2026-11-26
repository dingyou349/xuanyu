/**
 * 八字「节气后第 N 天」口径对齐星阙桌面端（前端口径）。
 *
 * 实测证据（2026-10-19，桌面端打包 UI + 内嵌核心）：
 *   出生 2026-10-19 04:05:48 / 119.3167E / +08:00
 *   桌面端页面：真太阳时 2026-10-19 04:18:00，节气「寒露后第12天」
 *   固定核心（旧口径）：nongli.jiedelta = 「寒露后第11天」
 * 原版前端口径 = 整日差 + 1（交节当天算第 1 天）→ 11 + 1 = 12。
 */
import { describe, expect, it } from "vitest";
import { resolveBaziJiedelta } from "../src/renderers/baziJiedelta";

describe("八字节气天数：对齐星阙桌面端前端口径", () => {
  it("核心的「寒露后第11天」按原版口径显示为「第12天」", () => {
    expect(resolveBaziJiedelta("寒露后第11天", "2026-10-19", "04:05:48", "+08:00")).toBe("寒露后第12天");
  });

  it("交节当天算第 1 天（10-08 寒露 → 10-08 当天为第1天）", () => {
    expect(resolveBaziJiedelta("寒露后第0天", "2026-10-08", "22:00:00", "+08:00")).toBe("寒露后第1天");
  });

  it("缺日期/时刻时回退核心字符串（不伪造）", () => {
    expect(resolveBaziJiedelta("寒露后第11天", undefined, "04:05:48", "+08:00")).toBe("寒露后第11天");
    expect(resolveBaziJiedelta("寒露后第11天", "2026-10-19", "", "+08:00")).toBe("寒露后第11天");
  });

  it("非东八区不做近似换算，回退核心字符串（避免给出错误日数）", () => {
    expect(resolveBaziJiedelta("核心值", "2026-10-19", "04:05:48", "+00:00")).toBe("核心值");
    expect(resolveBaziJiedelta("核心值", "2026-10-19", "04:05:48", "UTC+09:00")).toBe("核心值");
  });

  it("时区缺省按 +08:00 处理（与原版历法一致）", () => {
    expect(resolveBaziJiedelta("寒露后第11天", "2026-10-19", "04:05:48", undefined)).toBe("寒露后第12天");
    expect(resolveBaziJiedelta("寒露后第11天", "2026-10-19", "04:05:48", "UTC+08:00")).toBe("寒露后第12天");
  });
});
