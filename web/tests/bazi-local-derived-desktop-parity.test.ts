/**
 * 八字派生段补齐（对齐星阙桌面端前端引擎）。
 *
 * 证据：桌面端 v3.11.3 同参数（2026-10-19 04:05:48 / 119.3167E / +08:00 / 男 / 真太阳时）页面显示：
 *   四柱 丙午/戊戌/丙寅/庚寅；五行 木16.3% 火38% 土30.2% 金15.5% 水0%；
 *   日主火「中和」；失令(囚)·得地(4根)·得势(1透)；格局「食神格」；节气「寒露后第12天」。
 * 本仓固定核心只返回四柱/农历/大运等基础段，五行/格局/司令由前端原版引擎补齐。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeBaziLocalDerived } from "../src/platform/bazi/baziLocalDerived";

const fixturePath = path.join(__dirname, "fixtures", "bazi-core-2026-10-19.json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));

const params = {
  date: "2026-10-19",
  time: "04:05:16",
  zone: "+08:00",
  lon: 119.3167,
  lat: 26.0667,
  gender: "male",
  timeAlg: 0,
};

function pillars(chart: any): string[] {
  const fc = chart.result.bazi.fourColumns;
  return ["year", "month", "day", "time"].map((k) => `${fc[k]?.stem?.cell ?? ""}${fc[k]?.branch?.cell ?? ""}`);
}

describe("八字派生段：核心 + 原版前端引擎补齐", () => {
  it("补齐五行力量/格局·用神/月令司令，且与桌面端数值一致", () => {
    const merged = mergeBaziLocalDerived(fixture, params);
    const bazi = merged.result.bazi;

    // 四柱仍为核心值（不被覆盖）
    expect(pillars(merged)).toEqual(["丙午", "戊戌", "丙寅", "庚寅"]);

    // 五行力量（桌面端 DOM 实测：木16.3 火38 土30.2 金15.5 水0）
    const percents = (bazi.wuxingStat?.scores || []).map((s: any) => s.percent);
    expect(percents).toEqual([16.3, 38, 30.2, 15.5, 0]);
    expect(bazi.wuxingStat?.dayMaster?.verdict).toBe("中和");
    expect(bazi.wuxingStat?.dimensions?.summary).toBe("失令(囚)·得地(4根)·得势(1透)");

    // 格局（桌面端：食神格，月令食·本气透干，相神金透干(庚)得力）
    expect(bazi.gejuYongShen?.geju?.name).toBe("食神格");
    expect(bazi.gejuYongShen?.chengBai?.reason).toContain("相神金透干(庚)得力");

    // 月令司令存在
    expect(bazi.fenYe).toBeTruthy();

    // 来源标注（可审计，不冒充核心）
    expect(bazi.localDerived?.source).toBe("original-offline-engine");
    expect(bazi.localDerived?.fields).toEqual(
      expect.arrayContaining(["wuxing", "wuxingStat", "gejuYongShen", "fenYe"]),
    );
    expect(bazi.localDerived?.note).toContain("本地排盘引擎");
  });

  it("本地引擎与核心四柱不一致时拒绝合并（fail closed），并记录原因", () => {
    const tampered = JSON.parse(JSON.stringify(fixture));
    tampered.result.bazi.fourColumns.year.stem.cell = "丁";
    const merged = mergeBaziLocalDerived(tampered, params);
    const bazi = merged.result.bazi;
    expect(bazi.wuxingStat).toBeUndefined();
    expect(bazi.localDerived?.skipped).toBe("pillar-mismatch");
    expect(bazi.localDerived?.note).toContain("已保留主盘核心结果");
  });

  it("表单 options 里的口径（藏干版本等）透传给本地引擎，不被静默退回缺省", () => {
    const merged = mergeBaziLocalDerived(fixture, { ...params, options: { cangVersion: "fenye", fenyeVersion: "fajue" } });
    expect(merged.result.bazi.wuxingStat?.cangVersion).toBe("fenye");
    expect(merged.result.bazi.fenYe?.version).toBe("fajue");
  });

  it("非八字结果原样返回（不构造字段）", () => {
    const chart = { kind: "ziwei", result: { foo: 1 } };
    expect(mergeBaziLocalDerived(chart, params)).toBe(chart);
  });

  it("核心缺 bazi 时原样返回", () => {
    const chart = { kind: "bazi", result: {} };
    expect(mergeBaziLocalDerived(chart, params)).toBe(chart);
  });
});

