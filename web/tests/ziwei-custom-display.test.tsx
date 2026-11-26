import { describe, test, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import { buildBrightnessTemplate, validateSihuaDraft } from "../src/renderers/ziwei/ziweiDisplayOverrides";
import type { Chart } from "../src/types";
import { chooseSelectValue } from "./helpers/select";

/**
 * 紫微显示层自定义表契约：
 * 1. 自定义十干四化：10 干 × 禄权科忌，保存后徽标立即变化，不触发重排盘；
 * 2. 保存校验：10 干齐全、每行 4 星非空且不重复；非法输入不保存并明确提示；
 * 3. localStorage 坏数据回退内置表并提示；
 * 4. 自定义庙旺：可部分覆盖，未覆盖项回退「经典通用」内置表；只改亮度文字。
 */

const mockHouses = [
  {
    name: "命宫", ganzi: "庚子", isLife: true, phase: "帝旺",
    direction: [5, 14] as [number, number], smallDirection: [1, 13, 25, 37],
    starsMain: [{ name: "太阳", starlight: "庙" }],
  },
  {
    name: "父母宫", ganzi: "辛丑", phase: "衰",
    direction: [15, 24] as [number, number],
    starsMain: [{ name: "太阴", starlight: "陷" }],
  },
  {
    name: "福德宫", ganzi: "壬寅", phase: "病",
    direction: [25, 34] as [number, number],
    starsMain: [{ name: "贪狼", starlight: "平" }],
  },
  {
    name: "田宅宫", ganzi: "癸卯", phase: "死",
    direction: [35, 44] as [number, number],
    starsMain: [{ name: "天同", starlight: "旺" }],
  },
  {
    name: "官禄宫", ganzi: "庚辰", phase: "墓",
    direction: [45, 54] as [number, number],
    starsMain: [{ name: "武曲", starlight: "庙" }],
  },
  {
    name: "交友宫", ganzi: "乙巳", phase: "绝",
    direction: [55, 64] as [number, number],
    starsMain: [{ name: "天梁", starlight: "庙" }],
  },
  {
    name: "迁移宫", ganzi: "甲午", phase: "胎",
    direction: [65, 74] as [number, number],
    starsMain: [{ name: "七杀", starlight: "旺" }],
  },
  {
    name: "疾厄宫", ganzi: "乙未", phase: "养",
    direction: [75, 84] as [number, number],
    starsMain: [{ name: "天相", starlight: "得" }],
  },
  {
    name: "财帛宫", ganzi: "丙申", phase: "长生",
    direction: [85, 94] as [number, number],
    starsMain: [{ name: "廉贞", starlight: "平" }],
  },
  {
    name: "子女宫", ganzi: "丁酉", phase: "沐浴",
    direction: [95, 104] as [number, number],
    starsMain: [{ name: "巨门", starlight: "庙" }],
  },
  {
    name: "夫妻宫", ganzi: "戊戌", phase: "冠带",
    direction: [105, 114] as [number, number],
    starsMain: [{ name: "天机", starlight: "平" }],
  },
  {
    name: "兄弟宫", ganzi: "己亥", phase: "临官", isBody: true,
    direction: [115, 124] as [number, number],
    starsMain: [{ name: "破军", starlight: "旺" }],
  },
];

const mockChart: Chart = {
  id: "test-ziwei-custom-display",
  name: "自定义显示测试盘",
  kind: "ziwei",
  coreVersion: "1.0",
  calculatedAt: "2026-10-20T00:00:00Z",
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
      wuxingJuText: "金四局",
      lifeMaster: "太阳",
      bodyMaster: "火星",
      zidou: "寅",
      doujun: "申",
      nongli: { year: "庚午", month: "四月", day: "廿一", time: "未" },
      fourPillars: { year: "庚午", month: "辛巳", day: "己未", time: "辛未" },
      houses: mockHouses,
    },
  },
};

const SIHUA_STORAGE_KEY = "ziweiSihuaCustom";
const BRIGHTNESS_STORAGE_KEY = "ziweiBrightnessCustom";

const houseCell = (name: string, branch: string) =>
  screen.getByRole("button", { name: new RegExp(`${name}，地支${branch}`) });

const bornBadgeHouses = (huaType: string) =>
  Array.from(
    document.querySelectorAll(`[data-hua-kind="born"][data-hua-type="${huaType}"]`),
  ).map((node) => node.closest('[role="button"]')?.getAttribute("aria-label") || "");

const openSihuaCustomEditor = () => {
  chooseSelectValue("十干四化流派", "custom");
  return screen.getByTestId("ziwei-custom-sihua-editor");
};

const openBrightnessCustomEditor = () => {
  chooseSelectValue("星曜庙旺体系", "custom");
  return screen.getByTestId("ziwei-custom-brightness-editor");
};

beforeEach(() => {
  localStorage.clear();
});

describe("自定义十干四化（显示层）", () => {
  test("保存后生年四化徽标立即按自定义表渲染、写入原版 localStorage 键且不重排盘", () => {
    const onRecalculate = vi.fn();
    const originalChartJson = JSON.stringify((mockChart.result as any).chart);
    const { unmount } = render(
      <ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />,
    );

    const editor = openSihuaCustomEditor();
    expect(editor).toBeInTheDocument();
    // 展开编辑器时字段块横跨两列，避免 10×4 网格被父级两列布局压窄。
    expect(editor.closest(".horosa-field-block")?.className).toContain("ziwei-field-wide");
    // 默认值取当前流派（通用飞星派）：庚 太阳/武曲/太阴/天同
    expect((screen.getByLabelText("庚-禄") as HTMLInputElement).value).toBe("太阳");
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("太阴");

    fireEvent.change(screen.getByLabelText("庚-科"), { target: { value: "天机" } });
    fireEvent.change(screen.getByLabelText("庚-忌"), { target: { value: "太阴" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));

    const stored = JSON.parse(localStorage.getItem(SIHUA_STORAGE_KEY) || "null");
    expect(stored["庚"]).toEqual(["太阳", "武曲", "天机", "太阴"]);
    expect(Object.keys(stored)).toHaveLength(10);
    expect(screen.getByText(/盘面四化徽标已即时更新/)).toBeInTheDocument();

    // 庚年化科由父母宫（太阴）改为夫妻宫（天机）；化忌落到父母宫（太阴）
    expect(bornBadgeHouses("科").some((name) => name.includes("夫妻宫"))).toBe(true);
    expect(bornBadgeHouses("科").some((name) => name.includes("父母宫"))).toBe(false);
    expect(bornBadgeHouses("忌").some((name) => name.includes("父母宫"))).toBe(true);
    expect(onRecalculate).not.toHaveBeenCalled();
    // 显示层自定义绝不改写原始 chart.result
    expect(JSON.stringify((mockChart.result as any).chart)).toBe(originalChartJson);

    // 重新挂载：默认仍是通用派；切到「自定义」后从 localStorage 读回并立即生效
    unmount();
    render(<ZiWeiStudio chart={mockChart} />);
    expect(bornBadgeHouses("科").some((name) => name.includes("父母宫"))).toBe(true);
    openSihuaCustomEditor();
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("天机");
    expect(bornBadgeHouses("科").some((name) => name.includes("夫妻宫"))).toBe(true);
  });

  test("非法表拒绝保存并明确提示（空星名 / 同行重复），徽标不受影响", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);
    openSihuaCustomEditor();

    fireEvent.change(screen.getByLabelText("甲-禄"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    expect(screen.getByRole("alert").textContent).toContain("「甲」行存在空星名");
    expect(localStorage.getItem(SIHUA_STORAGE_KEY)).toBeNull();
    expect(bornBadgeHouses("科").some((name) => name.includes("父母宫"))).toBe(true);

    fireEvent.change(screen.getByLabelText("甲-禄"), { target: { value: "廉贞" } });
    // 庚行：禄=太阳，科也改成太阳 → 同行重复
    fireEvent.change(screen.getByLabelText("庚-科"), { target: { value: "太阳" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    expect(screen.getByRole("alert").textContent).toContain("「庚」行的四化星名不可重复");
    expect(localStorage.getItem(SIHUA_STORAGE_KEY)).toBeNull();
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("坏 localStorage 回退通用表并在侧栏提示", () => {
    localStorage.setItem(SIHUA_STORAGE_KEY, "{not-json");
    render(<ZiWeiStudio chart={mockChart} />);

    expect(
      screen.getByText(/本地自定义四化表数据损坏，已回退通用飞星派表/),
    ).toBeInTheDocument();
    // 回退后仍按通用表渲染（庚年太阴科在父母宫）
    expect(bornBadgeHouses("科").some((name) => name.includes("父母宫"))).toBe(true);

    openSihuaCustomEditor();
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("太阴");
  });

  test("纯校验：缺少任一天干即拒绝（10 干齐全）", () => {
    const result = validateSihuaDraft({
      甲: ["廉贞", "破军", "武曲", "太阳"],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain("「乙」行缺失");
      expect(result.errors.length).toBe(9);
    }
  });
});

describe("自定义庙旺亮度（显示层）", () => {
  test("部分覆盖：命中格用自定义亮度，未覆盖星曜回退「经典通用」内置表，且不重排盘", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);

    const brightnessEditor = openBrightnessCustomEditor();
    expect(brightnessEditor.closest(".horosa-field-block")?.className).toContain("ziwei-field-wide");
    expect(screen.getByText(/未覆盖的星曜\/地支回退「经典通用」内置表/)).toBeInTheDocument();

    const textarea = screen.getByLabelText("自定义亮度表 JSON") as HTMLTextAreaElement;
    fireEvent.change(textarea, {
      target: { value: JSON.stringify({ 太阴: { 丑: "旺" } }) },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义亮度" }));

    expect(JSON.parse(localStorage.getItem(BRIGHTNESS_STORAGE_KEY) || "null")).toEqual({
      太阴: { 丑: "旺" },
    });
    expect(screen.getByText(/已覆盖 1 颗星、1 个星\/支格/)).toBeInTheDocument();

    // 覆盖格：父母宫（丑）太阴 陷 → 旺
    expect(houseCell("父母宫", "丑").querySelector(".star-light")?.textContent).toBe("旺");
    // 未覆盖格：命宫（子）太阳回落「经典通用」表（陷），而非本盘原值（庙）
    expect(houseCell("命宫", "子").querySelector(".star-light")?.textContent).toBe("陷");
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("非法亮度 JSON / 非法档位拒绝保存并明确提示", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    openBrightnessCustomEditor();
    const textarea = screen.getByLabelText("自定义亮度表 JSON") as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "{broken" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义亮度" }));
    expect(screen.getByRole("alert").textContent).toContain("JSON 解析失败");

    fireEvent.change(textarea, {
      target: { value: JSON.stringify({ 太阳: { 子: "超亮" } }) },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义亮度" }));
    expect(screen.getByRole("alert").textContent).toContain("亮度「超亮」不合法");
    expect(localStorage.getItem(BRIGHTNESS_STORAGE_KEY)).toBeNull();
  });

  test("模板只收录本盘真实亮度，缺失/非法亮度不补「平」", () => {
    expect(
      buildBrightnessTemplate([
        { name: "太阳", branch: "子", starlight: "庙" },
        { name: "太阴", branch: "丑", starlight: "" },
        { name: "贪狼", branch: "寅" },
        { name: "天同", branch: "卯", starlight: "超亮" },
      ]),
    ).toEqual({ 太阳: { 子: "庙" } });
  });

  test("坏 localStorage 回退内置表并在侧栏提示", () => {
    localStorage.setItem(BRIGHTNESS_STORAGE_KEY, "{not-json");
    render(<ZiWeiStudio chart={mockChart} />);

    expect(
      screen.getByText(/本地自定义亮度表数据损坏，已回退内置庙旺表/),
    ).toBeInTheDocument();

    openBrightnessCustomEditor();
    // 坏数据下自定义源回退「经典通用」内置表：太阳在子为陷
    expect(houseCell("命宫", "子").querySelector(".star-light")?.textContent).toBe("陷");
    expect(localStorage.getItem(BRIGHTNESS_STORAGE_KEY)).toBe("{not-json");
  });
});
