import { describe, expect, it } from "vitest";
import { parseSmartProfileText } from "../src/profile/profileSmartParse";

describe("parseSmartProfileText", () => {
  it("parses Chinese date, time, city, gender, and name in one line", () => {
    const parsed = parseSmartProfileText("张三 1990年5月18日 10:30 杭州 男");
    expect(parsed.name).toBe("张三");
    expect(parsed.date).toBe("1990-05-18");
    expect(parsed.time).toBe("10:30:00");
    expect(parsed.gender).toBe("male");
    expect(parsed.cityName).toContain("杭州");
    expect(parsed.zone).toBe("+08:00");
    expect(parsed.isDst).toBe(true);
    expect(parsed.matchedFields).toContain("出生日期");
    expect(parsed.matchedFields).toContain("出生地点");
  });

  it("parses ISO date, shichen time, category hint, and female gender", () => {
    const parsed = parseSmartProfileText("林清 1998-08-18 辰时 上海 坤造 好友");
    expect(parsed.name).toBe("林清");
    expect(parsed.date).toBe("1998-08-18");
    expect(parsed.time).toBe("08:00:00");
    expect(parsed.shichenNote).toContain("辰时");
    expect(parsed.gender).toBe("female");
    expect(parsed.category).toBe("朋友");
    expect(parsed.cityName).toContain("上海");
  });

  it("handles empty or unparseable input safely", () => {
    expect(parseSmartProfileText("   ").matchedFields).toHaveLength(0);
  });
});
