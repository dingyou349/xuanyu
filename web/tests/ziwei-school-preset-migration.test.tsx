import { describe, test, expect } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";
import type { Chart } from "../src/types";
import {
  ZIWEI_SCHOOL_PRESETS,
  ZIWEI_PRESET_OPTIONS,
  ZIWEI_PRESET_OPT_KEYS,
  presetMatches,
  presetOf,
} from "../src/platform/zeri/ziweiPresets.js";
import {
  readZiWeiExtraOptions,
  ziweiExtraNeedsLocalEngine,
  DEFAULT_ZIWEI_EXTRAS,
} from "../src/platform/ziwei/ziweiExtraOptions";
import { ZWEngineOptions } from "../src/platform/zeri/ziweiOptions.js";

/**
 * 紫微「流派预设」完整移植回归
 *
 * 原版 `ziweiPresets.js` 的每档预设 = 「四化 school + 全部 28 个 `ZWEngineOptions` 字段」的组合。
 * 本端此前只支持三合/飞星/全书三档（其余七档需要的开关在本端模型里无处存放）。
 * 现在十档全部接通，故这里逐档钉死：
 *   1. 预设表逐字随包，值域必须落在原版选项表内（否则 `readZiWeiExtraOptions` 会 fail-closed 抛错）；
 *   2. 选档后 UI 上对应开关必须真的被点亮（不是「显示某流派、实际没套该流派开关」的假状态）；
 *   3. 需要安星级开关的档必须切到逐字引擎并真的改盘。
 */

const PRESET_KEYS = Object.keys(ZIWEI_SCHOOL_PRESETS);

const mockHouses = [
  { name: "命宫", ganzi: "庚子", isLife: true, starsMain: [{ name: "太阳", starlight: "庙" }] },
  { name: "父母宫", ganzi: "辛丑", starsMain: [{ name: "太阴", starlight: "陷" }] },
  { name: "福德宫", ganzi: "壬寅", starsMain: [{ name: "贪狼", starlight: "平" }] },
  { name: "田宅宫", ganzi: "癸卯", starsMain: [{ name: "天同", starlight: "旺" }] },
  { name: "官禄宫", ganzi: "庚辰", starsMain: [{ name: "武曲", starlight: "庙" }], starsEvil: [{ name: "擎羊" }] },
  { name: "交友宫", ganzi: "乙巳", starsMain: [{ name: "天梁", starlight: "庙" }] },
  { name: "迁移宫", ganzi: "甲午", starsMain: [{ name: "七杀", starlight: "旺" }] },
  { name: "疾厄宫", ganzi: "乙未", starsMain: [{ name: "天相", starlight: "得" }] },
  { name: "财帛宫", ganzi: "丙申", starsMain: [{ name: "廉贞", starlight: "平" }] },
  { name: "子女宫", ganzi: "丁酉", starsMain: [{ name: "巨门", starlight: "庙" }] },
  { name: "夫妻宫", ganzi: "戊戌", starsMain: [{ name: "天机", starlight: "平" }] },
  { name: "兄弟宫", ganzi: "己亥", isBody: true, starsMain: [{ name: "破军", starlight: "旺" }] },
];

const mockChart: Chart = {
  id: "test-ziwei-preset",
  name: "流派预设测试盘",
  kind: "ziwei",
  coreVersion: "1.0",
  calculatedAt: "2026-10-15T00:00:00Z",
  params: {
    date: "1990-05-15",
    time: "14:30:00",
    zone: "+08:00",
    latitude: 39.9042,
    longitude: 116.4074,
    gender: "male",
  },
  result: {
    chart: {
      birth: "1990-05-15 14:30:00",
      yearGan: "庚",
      yearZi: "午",
      gender: "male",
      yearPolar: "阳",
      wuxingJu: 4,
      wuxingJuText: "金四局",
      lifeHouseIndex: 0,
      lifeMaster: "太阳",
      bodyMaster: "火星",
      zidou: "寅",
      doujun: "申",
      nongli: { year: "庚午", month: "四月", day: "廿一", time: "未" },
      fourPillars: { year: "庚午", month: "辛巳", day: "己未", time: "辛未" },
      houses: mockHouses,
    },
  },
} as Chart;

/** 与原版 `ziweiPresets.js` 的 preset 形状一致：把 `sihua` 映射到本端 `sihuaSchool`。 */
function presetToOptions(key: string): Record<string, unknown> {
  const preset = ZIWEI_SCHOOL_PRESETS[key] as Record<string, unknown>;
  const { label: _label, sihua, ...rest } = preset;
  return { ...rest, sihuaSchool: sihua };
}

const openAllProSettings = () => {
  const trigger = screen.queryByRole("button", { name: "紫微参数设置" });
  if (trigger && !screen.queryByTestId("ziwei-settings-sidebar")) {
    fireEvent.click(trigger);
  }
  const expandPro = screen.queryByRole("button", { name: /展开专业流派与传本算法/ });
  if (expandPro) {
    fireEvent.click(expandPro);
  }
  const allTab = screen.queryByRole("tab", { name: "全部" });
  if (allTab && allTab.getAttribute("aria-selected") !== "true") {
    fireEvent.click(allTab);
  }
};

const pickPreset = (key: string) => {
  openAllProSettings();
  chooseSelectValue("流派预设", key);
};

describe("流派预设表：十档全部可选中且值域合法", () => {
  test("十档 + 自定义，无置灰项", () => {
    expect(PRESET_KEYS).toHaveLength(10);
    expect(ZIWEI_PRESET_OPTIONS).toHaveLength(11);
    expect(ZIWEI_PRESET_OPTIONS.some((o: any) => o.disabled)).toBe(false);
  });

  test("每档预设的全部开关值都落在原版选项表值域内（否则 fail-closed 会抛错）", () => {
    for (const key of PRESET_KEYS) {
      const options = presetToOptions(key);
      // readZiWeiExtraOptions 对不在值域内的值会抛错 —— 不抛即证明该档可落地。
      expect(() => readZiWeiExtraOptions({ options }), `预设「${key}」有非法值`).not.toThrow();
    }
  });

  test("每档预设都能被 presetOf 原样读回（不回落成自定义）", () => {
    for (const key of PRESET_KEYS) {
      const options = presetToOptions(key);
      const school = String(options.sihuaSchool);
      const extras = readZiWeiExtraOptions({ options });
      const merged = { ...(ZWEngineOptions as Record<string, unknown>), ...extras };
      expect(presetMatches(key, school, merged), `预设「${key}」自比对失败`).toBe(true);
      // 三合/飞星在排盘口径上完全同源，靠 lastPicked 消歧
      expect(presetOf(school, merged, key)).toBe(key);
    }
  });

  test("安星级开关只在中州/钦天/河洛/占验四档触发逐字引擎，三合等档不触发", () => {
    const needs = (key: string) =>
      ziweiExtraNeedsLocalEngine(readZiWeiExtraOptions({ options: presetToOptions(key) }));
    expect(needs("sanhe")).toBe(false);
    expect(needs("feixing")).toBe(false);
    expect(needs("zhongzhou")).toBe(true); // shangShi: yinyang
    expect(needs("qintian")).toBe(true); // daxianSpan: ju
    expect(needs("heluo")).toBe(true); // starSet: north18
    expect(needs("zhanyan")).toBe(true); // starSet: north18
    expect(needs("ziyun")).toBe(false); // 太岁入卦是显示层
    expect(needs("shenshi")).toBe(false); // 中限是显示层
    expect(needs("toupai")).toBe(false); // 活盘是显示层
  });
});

describe("流派预设下拉：选档必须真的点亮该流派的开关", () => {
  const checked = (label: string) =>
    screen.getByRole("checkbox", { name: label }).getAttribute("aria-checked") === "true";

  test("中州派 → 借宫开；河洛派 → 气数位开；紫云派 → 太岁入卦开", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const borrow = "中州借宫";
    const qishu = "河洛气数位";
    const taisui = "紫云太岁入卦";

    pickPreset("sanhe");
    expect(checked(borrow)).toBe(false);
    expect(checked(qishu)).toBe(false);
    expect(checked(taisui)).toBe(false);

    pickPreset("zhongzhou");
    expect(checked(borrow)).toBe(true);
    expect(checked(qishu)).toBe(false);

    pickPreset("heluo");
    expect(checked(borrow)).toBe(false);
    expect(checked(qishu)).toBe(true);

    pickPreset("ziyun");
    expect(checked(qishu)).toBe(false);
    expect(checked(taisui)).toBe(true);
  });

  test("沈氏派 → 三限开；透派/占验派 → 活盘开", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const zhongxian = "沈氏三限";
    const huopan = "活盘";

    pickPreset("shenshi");
    expect(checked(zhongxian)).toBe(true);
    expect(checked(huopan)).toBe(false);

    pickPreset("toupai");
    expect(checked(zhongxian)).toBe(false);
    expect(checked(huopan)).toBe(true);

    pickPreset("zhanyan");
    expect(checked(huopan)).toBe(true);
  });

  test("选档后下拉回显所选档，不回落成「自定义」", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    openAllProSettings();
    const select = screen.getByRole("combobox", { name: "流派预设" });
    for (const key of ["zhongzhou", "heluo", "ziyun", "shenshi", "toupai", "zhanyan", "quanshu"]) {
      pickPreset(key);
      expect(select, `选「${key}」后回显错误`).toHaveAttribute("data-value", key);
    }
  });

  test("中州派（安星级开关）切到逐字引擎，且盘面与三合派确有差异；非法值不得静默出盘", () => {
    const { container } = render(<ZiWeiStudio chart={mockChart} />);

    pickPreset("sanhe");
    const sanheHtml = container.querySelector("[data-capture-chart-only]")!.innerHTML;

    pickPreset("zhongzhou");
    // 天伤/天使阴阳互换属安星级 → 必须由本地逐字引擎重排
    expect(container.querySelector('[data-ziwei-engine="local-ts"]')).not.toBeNull();
    expect(container.querySelector("[data-capture-chart-only]")!.innerHTML).not.toBe(sanheHtml);
    // 有经度且选项合法 → 不得出现回退/非法参数提示
    expect(container.textContent || "").not.toContain("存档传本参数非法");
  });
});
