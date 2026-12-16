import { describe, expect, it } from "vitest";
import { buildTaiyiPlainModel, buildTaiyiProSummary } from "../src/renderers/taiyi/taiyiPlainInsights";
import { buildSanshiPlainModel } from "../src/renderers/sanshi/sanshiPlainInsights";
import { buildLuopanPlainModel } from "../src/renderers/luopan/luopanPlainInsights";

describe("Batch 2 dual-persona insights (Taiyi · SanShi · LuoPan)", () => {
  it("builds authentic Taiyi plain deck with three calculations, geju warning, and palace focus id", () => {
    const pan = {
      homeCal: 18,
      awayCal: 11,
      setCal: 9,
      taiyiPalace: "乾",
      skyeyes: "文昌·巽",
      sf: "始击·坤",
      se: "定目·坎",
      kook: { text: "阳遁三局" },
    };
    const palace16 = [{ palace: "乾", items: ["太乙"] }, { palace: "坤", items: ["始击"] }];
    const model = buildTaiyiPlainModel({
      pan,
      isLifeStyle: false,
      juText: "阳遁三局",
      dun: "阳",
      victory: { side: "利主", verdict: "主算盛于客算" },
      shuli: { home: ["长和"], away: ["单阳"] },
      geju: [{ name: "客掩太乙", text: "宜守不宜动" }],
      palace16,
    });
    expect(model.headline).toContain("利主");
    expect(model.highlights.some((h) => h.id === "taiyi-geju-客掩太乙" && h.tone === "warn")).toBe(true);
    expect(model.highlights[0]?.focusId).toBe("6");

    const summary = buildTaiyiProSummary({ pan, juText: "阳遁三局", victory: { side: "利主", verdict: "主算盛" }, geju: [{ name: "客掩太乙" }] });
    expect(summary).toContain("主算 18 / 客算 11 / 定算 9");
    expect(summary).toContain("客掩太乙");
  });

  it("builds honest SanShi plain deck reporting ready count and unavailable modules", () => {
    const model = buildSanshiPlainModel({
      computed: {
        ok: true,
        engine: "sanshi-original-source",
        snapshot: "【概览】\n局数：阳遁一局\n值符：天蓬\n值使：休门\n月将：亥",
        unavailable: ["紫微四化需要出生时刻"],
        yuejiangSource: "zhongqi",
        dunjia: {} as any,
        liureng: {} as any,
        sanChuan: { chu: "子", zhong: "寅", mo: "辰" },
      },
      sections: [
        { name: "概览", body: "局数：阳遁一局\n值符：天蓬\n值使：休门\n月将：亥" },
        { name: "太乙", body: "阳遁一局 · 利主" },
      ],
      questionText: "新项目推进",
    });
    expect(model.headline).toContain("天地人三式已合参");
    expect(model.headline).toContain("新项目推进");
    expect(model.highlights.some((h) => h.id === "sanshi-unavailable" && h.tone === "caution")).toBe(true);
    expect(model.metrics.find((m) => m.label === "六壬三传")?.value).toBe("子 → 寅 → 辰");
  });

  it("builds honest Fengshui LuoPan plain deck without prefilled angles", () => {
    const geom = buildLuopanPlainModel({
      workspaceTab: "geometry",
      hasFloorPlan: false,
      markerCount: 0,
      entryDoorAngle: "",
      unitDoorNorth: "",
    });
    expect(geom.actionHint?.buttonLabel).toBe("打开纳气主盘");
    expect(geom.highlights.some((h) => h.id === "fs-geometry-status" && h.label.includes("尚未上传"))).toBe(true);
  });
});
