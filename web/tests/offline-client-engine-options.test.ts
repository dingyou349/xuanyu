import { describe, expect, it } from "vitest";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { computeLiurenCase } from "../src/platform/liureng/compute";

/**
 * 离线/客户端自算路径的选项口径必须与表单一致：
 * 模块目录表单把用户选择写入 params.options（useTechniqueCalculation），
 * 引擎必须按 options.<key> ?? <key> 读取，否则离线链路上表单选择被静默忽略。
 */
const base = { date: "2003-11-28", time: "16:30:25", zone: "+08:00" } as any;

describe("客户端自算引擎读取 params.options（表单口径）", () => {
  it("太乙：options.style 与顶层 style 等价，且不同计类结果不同", () => {
    const viaTop = computeTaiyiPan({ ...base, style: 0 });
    const viaOptions = computeTaiyiPan({ ...base, options: { style: 0 } });
    const other = computeTaiyiPan({ ...base, options: { style: 3 } });
    expect(viaTop.ok).toBe(true);
    expect(viaOptions.ok).toBe(true);
    expect(viaOptions.pan).toEqual(viaTop.pan);
    expect(viaOptions.pan).not.toEqual(other.pan);
  });

  it("六壬：options.guirengType 与顶层等价，且不同贵人法结果不同", () => {
    const viaTop = computeLiurenCase({ ...base, guirengType: 0 });
    const viaOptions = computeLiurenCase({ ...base, options: { guirengType: 0 } });
    const other = computeLiurenCase({ ...base, options: { guirengType: 2 } });
    expect(viaTop.ok).toBe(true);
    expect(viaOptions.ok).toBe(true);
    expect(viaOptions).toEqual(viaTop);
    expect(viaOptions).not.toEqual(other);
  });
});
