import { describe, expect, it } from "vitest";
import { buildShuSuanPlainModel } from "../src/renderers/shusuan/shusuanPlainInsights";
import {
  buildCetianPlainModel,
  buildEastAsiaPlainModel,
  buildXianqinPlainModel,
  buildYizhangjingPlainModel,
  buildZhufangPlainModel,
} from "../src/renderers/mingother/mingOtherPlainInsights";

describe("Batch 3 dual-persona insights (ShuSuan 9 schools + MingOther 5 schools)", () => {
  it("generates distinct authentic plain decks across ShuSuan schools", () => {
    const heluo = buildShuSuanPlainModel({
      activeSchool: "heluo",
      pillars: { year: "庚午", month: "辛巳", day: "甲子", hour: "己巳" },
      gender: "male",
      dateStr: "1990-05-18",
      timeStr: "10:00:00",
      hasNativeData: true,
    });
    expect(heluo.eyebrow).toContain("河洛理数");
    expect(heluo.lead).toContain("先天卦");
    expect(heluo.metrics.find((m) => m.label === "四柱干支")?.value).toBe("庚午 辛巳 甲子 己巳");

    const zc = buildShuSuanPlainModel({
      activeSchool: "zhengchuan",
      zhengchuanSchool: "dading",
      gender: "female",
      dateStr: "1990-05-18",
      timeStr: "10:00:00",
      hasNativeData: false,
    });
    expect(zc.eyebrow).toContain("大定正传");
    expect(zc.metrics.find((m) => m.label === "取数状态")?.value).toBe("待起盘");

    const fendjing = buildShuSuanPlainModel({
      activeSchool: "fendjing",
      pillars: { year: "癸未", month: "甲子", day: "乙丑", hour: "丙申" },
      gender: "male",
      dateStr: "2003-11-28",
      timeStr: "16:30:25",
      hasNativeData: true,
      result: {
        fendjing: {
          twoGanKey: "癸丙",
          minggeName: "月照幽轩格",
          minggeText: "青灯古佛照幽轩，早岁劳心晚岁安",
          judgment: "此命生来心性巧，早年奔波中年发",
          sections: { foundation: "祖业难靠自成家" },
        },
      },
    });
    expect(fendjing.lead).not.toContain("六十四卦");
    expect(fendjing.lead).toContain("年干 × 时干");
    expect(fendjing.headline).toContain("月照幽轩格");
    expect(fendjing.metrics.find((m) => m.label === "两头钳")?.value).toContain("癸 × 丙");
    expect(fendjing.highlights.some((h) => h.detail.includes("此命生来心性巧"))).toBe(true);

    const heluoLive = buildShuSuanPlainModel({
      activeSchool: "heluo",
      pillars: { year: "庚午", month: "辛巳", day: "甲子", hour: "己巳" },
      gender: "male",
      dateStr: "1990-05-18",
      timeStr: "10:00:00",
      hasNativeData: true,
      liveSummary: {
        school: "heluo",
        headline: "水山蹇 → 泽山咸",
        metrics: [
          { label: "先天卦", value: "水山蹇（六二）", tone: "accent" },
          { label: "后天卦", value: "泽山咸（九五）" },
        ],
        highlights: [
          { id: "h1", label: "先天「水山蹇」→ 后天「泽山咸」", badge: "主卦流转", tone: "accent", detail: "先难后易，晚境咸亨。" },
        ],
        aiFocus: "先天水山蹇，后天泽山咸",
      },
    });
    expect(heluoLive.headline).toBe("水山蹇 → 泽山咸");
    expect(heluoLive.metrics[0]?.value).toBe("水山蹇（六二）");
    expect(heluoLive.aiPrompts[0]?.prompt).toContain("先天水山蹇");
  });

  it("generates accurate MingOther plain decks for Cetian, XianQin, YiZhangJing, EastAsia, and Zhufang", () => {
    const cetian = buildCetianPlainModel({
      core: {
        ming_gong_branch: 2,
        shen_gong_branch: 8,
        ziwei_branch: 0,
        yin_yang: "陽",
        gender: "男",
        palaces: [{ branch: 2, stars: ["紫微", "天虚"] }],
      },
      method: "book",
      liunianYear: 2026,
      branchFn: (i) => "子丑寅卯辰巳午未申酉戌亥"[i ?? 0] ?? "—",
    });
    expect(cetian.headline).toContain("命宫在寅");
    expect(cetian.headline).toContain("紫微坐子");

    const xianqin = buildXianqinPlainModel({
      result: {
        lunar: { year: 1990, month: 4, day: 24 },
        xianqin: {
          stars: { ming_xing: "角木蛟", shen_xing: "亢金龙", tai_xing: "星日馬" },
          basic_info: { san_yuan: "下元" },
        },
      },
    });
    expect(xianqin.headline).toContain("角木蛟");
    expect(xianqin.headline).toContain("星日马");

    const yzj = buildYizhangjingPlainModel({
      model: {
        yearStar: "天贵",
        monthStar: "天权",
        dayStar: "天驿",
        hourStar: "天寿",
        daoCounts: { 佛道: 2, 人道: 2 },
      },
      presetLabel: "通行古本",
    });
    expect(yzj.headline).toContain("天寿");
    expect(yzj.highlights.some((h) => h.label.includes("佛道×2"))).toBe(true);

    const ea = buildEastAsiaPlainModel({ tabLabel: "日本算命学", year: 2026, hasModel: true });
    expect(ea.headline).toContain("日本算命学");

    const zf = buildZhufangPlainModel({
      tabLabel: "人类图",
      hasLocal: true,
      hasRemote: true,
      mayanCorrelation: 584283,
      hdTrueNode: true,
    });
    expect(zf.headline).toContain("人类图");
    expect(zf.metrics.find((m) => m.label === "人类图交点")?.value).toBe("真交点");
  });
});
