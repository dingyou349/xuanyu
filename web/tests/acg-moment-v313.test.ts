import { describe, expect, it } from "vitest";
import moment from "../src/platform/acg/moment.js";

describe("占星地图时间轴日期", () => {
  it("按月播放时在月底保留目标月的最后一天", () => {
    expect(moment("2025-01-31").add(1, "month").format("YYYY/MM/DD")).toBe("2025/02/28");
    expect(moment("2024-01-31").add(1, "month").format("YYYY/MM/DD")).toBe("2024/02/29");
    expect(moment("2025-03-31").add(-1, "month").format("YYYY/MM/DD")).toBe("2025/02/28");
  });
  it("闰日按年步进时留在二月", () => {
    expect(moment("2024-02-29").add(1, "year").format("YYYY/MM/DD")).toBe("2025/02/28");
  });
});
