import { describe, expect, it } from "vitest";
import {
  formatCompactDm,
  formatDms,
  formatOrbDeg,
  formatSignDms,
  formatSignedDms,
  formatSignLonDms,
  normalizeDeg,
  splitLongitudeDm,
  splitLongitudeDms,
} from "../src/renderers/shared/angleFormat";

describe("angleFormat · 全站零截断角度格式化", () => {
  it("基准黄经精确到角秒，无 floor 截断偏差（2026-12-15 05:29:12 月亮与上升）", () => {
    // 月亮 326.431° = 水瓶座 26°25′51.6″ -> 四舍五入到秒 = 26°25′52″（旧 floor 误截为 26°25′）
    expect(formatSignDms(326.431)).toBe("水瓶座 26°25′52″");
    expect(formatCompactDm(326.431)).toBe("26°26′");

    // 上升 246.06° = 射手座 6°03′36″（旧 floor 误截为 6°03′）
    expect(formatSignDms(246.06)).toBe("射手座 6°03′36″");
    expect(formatCompactDm(246.06)).toBe("6°04′");

    // 太阳 262.904° = 射手座 22°54′14.4″ -> 22°54′14″
    expect(formatSignDms(262.904)).toBe("射手座 22°54′14″");
    expect(formatCompactDm(262.904)).toBe("22°54′");
  });

  it("跨 60 秒 / 60 分 / 30 度星座界 / 360 度周角严密进位，绝不出 60″ 或 30°", () => {
    // 29°59′59.9″ -> 进位为金牛座 0°00′00″
    expect(formatSignDms(29.99999)).toBe("金牛座 0°00′00″");
    expect(splitLongitudeDms(29.99999)).toMatchObject({ signZh: "金牛座", deg: 0, min: 0, sec: 0 });
    expect(splitLongitudeDm(29.99999)).toMatchObject({ signZh: "金牛座", deg: 0, min: 0 });

    // 359°59′59.9″ -> 进位为白羊座 0°00′00″
    expect(formatSignDms(359.99999)).toBe("白羊座 0°00′00″");
    expect(splitLongitudeDm(359.99999)).toMatchObject({ signZh: "白羊座", deg: 0, min: 0 });

    // 1°59′59.6″ -> 进位为 2°00′00″
    expect(formatDms(1 + 59 / 60 + 59.6 / 3600)).toBe("2°00′00″");
  });

  it("支持中文度分秒、短星座名、负赤纬、宫内度与容许度", () => {
    expect(formatSignDms(57.106901, { shortSign: true })).toBe("金牛 27°06′25″");
    expect(formatSignDms(57.106901, { unitStyle: "zh", separator: "" })).toBe("金牛座27度06分25秒");
    expect(formatSignLonDms(26.431)).toBe("26°25′52″");
    expect(formatSignedDms(-23.4372)).toBe("-23°26′14″");
    expect(formatSignedDms(12.5)).toBe("+12°30′00″");
    expect(formatOrbDeg(0.854)).toBe("0.85°");
    expect(normalizeDeg(-30)).toBe(330);
    expect(normalizeDeg(720)).toBe(0);
  });
});
