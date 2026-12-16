import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  AstroSettingsSidebar,
  ASTRO_STAR_CATALOG,
  ALL_STAR_IDS,
  normalizeStarId,
  isStarSelected,
  DEFAULT_ASTRO_SETTINGS,
  getInitialVisibleStars,
} from "../src/renderers/astro/AstroSettingsSidebar";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { AstroWheelArtChart } from "../src/renderers/astro/AstroWheelArtChart";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

const mockChartData = {
  name: "测试星盘",
  params: {
    date: "2024-06-15",
    time: "12:00:00",
    cityName: "北京",
    latitude: 39.9,
    longitude: 116.4,
    zone: "+08:00",
  },
  result: {
    chart: {
      isDiurnal: true,
      houses: Array.from({ length: 12 }, (_, i) => ({
        id: `House${i + 1}`,
        lon: i * 30,
        sign: "Aries",
      })),
      objects: [
        { id: "Sun", name: "Sun", lon: 84.5, signlon: 24.5, house: 3 },
        { id: "Moon", name: "Moon", lon: 175.2, signlon: 25.2, house: 6 },
        { id: "Mercury", name: "Mercury", lon: 72.1, signlon: 12.1, house: 3 },
        { id: "Pluto", name: "Pluto", lon: 301.4, signlon: 1.4, house: 11 },
        { id: "Chiron", name: "Chiron", lon: 20.8, signlon: 20.8, house: 1 },
      ],
    },
  },
};

describe("星盘用户自定义勾选星曜展示与隐藏功能套件", () => {
  it("已保存的空星曜选择在重新加载时保持为空", () => {
    localStorage.setItem("xuanyu.astro.visibleStars", "[]");
    expect(getInitialVisibleStars()).toEqual([]);
    localStorage.removeItem("xuanyu.astro.visibleStars");
  });
  it("1. 基础配置与星曜目录完整性", () => {
    expect(ASTRO_STAR_CATALOG.length).toBeGreaterThanOrEqual(16);
    expect(ALL_STAR_IDS).toContain("Sun");
    expect(ALL_STAR_IDS).toContain("Moon");
    expect(ALL_STAR_IDS).toContain("Mercury");
    expect(ALL_STAR_IDS).toContain("Pluto");
    expect(ALL_STAR_IDS).toContain("Chiron");
    expect(ALL_STAR_IDS).toContain("North Node");

    // 默认配置下所有星曜全选展示
    expect(DEFAULT_ASTRO_SETTINGS.visibleStars).toEqual(
      expect.arrayContaining(["Sun", "Moon", "Pluto", "Chiron"])
    );
  });

  it("2. 别名归一化与可见性算法判定 (isStarSelected)", () => {
    const activeStars = ["Sun", "Moon", "Dark Moon", "North Node"];

    expect(isStarSelected("Sun", activeStars)).toBe(true);
    expect(isStarSelected("Moon", activeStars)).toBe(true);
    // 别名测试
    expect(isStarSelected("Lilith", activeStars)).toBe(true);
    expect(isStarSelected("DarkMoon", activeStars)).toBe(true);
    expect(isStarSelected("TrueNode", activeStars)).toBe(true);
    expect(isStarSelected("Node", activeStars)).toBe(true);

    // 未选中星曜
    expect(isStarSelected("Pluto", activeStars)).toBe(false);
    expect(isStarSelected("Chiron", activeStars)).toBe(false);
  });

  it("3. AstroSettingsSidebar 渲染星曜勾选网格与预设切换", () => {
    let currentSettings = { ...DEFAULT_ASTRO_SETTINGS };
    const handleUpdate = (updated: any) => {
      currentSettings = updated;
    };

    const { rerender } = render(
      <AstroSettingsSidebar
        chartData={mockChartData}
        settings={currentSettings}
        onUpdateSettings={handleUpdate}
      />
    );

    const stars = screen.getByRole("button", { name: /星曜勾选/ });
    expect(stars).toHaveAttribute("aria-expanded", "false");
    expect(stars).toHaveTextContent("19/19");
    fireEvent.click(stars);
    expect(stars).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("group", { name: "行星" })).toBeVisible();
    expect(screen.getByRole("group", { name: "四轴" })).toBeVisible();

    // 点击“七曜古典”预设
    const traditionalPill = screen.getByRole("button", { name: "七曜古典" });
    fireEvent.click(traditionalPill);
    expect(currentSettings.visibleStars).toContain("Sun");
    expect(currentSettings.visibleStars).toContain("Saturn");
    expect(currentSettings.visibleStars).not.toContain("Pluto");
    expect(currentSettings.visibleStars).not.toContain("Chiron");
    rerender(<AstroSettingsSidebar chartData={mockChartData} settings={currentSettings} onUpdateSettings={handleUpdate} />);
    expect(stars).toHaveTextContent("11/19");
    expect(traditionalPill).toHaveAttribute("aria-pressed", "true");

    // 点击“清空”
    const clearPill = screen.getByRole("button", { name: "清空" });
    fireEvent.click(clearPill);
    expect(currentSettings.visibleStars).toEqual([]);

    // 点击“全选”
    const allPill = screen.getByRole("button", { name: "全选" });
    fireEvent.click(allPill);
    expect(currentSettings.visibleStars).toEqual(expect.arrayContaining(ALL_STAR_IDS));

    // 单星勾选切换测试 (点击太阳复选框取消选中)
    rerender(
      <AstroSettingsSidebar
        chartData={mockChartData}
        settings={currentSettings}
        onUpdateSettings={handleUpdate}
      />
    );
    const sunCheckbox = screen.getByRole("checkbox", { name: /太阳/ });
    expect(sunCheckbox).toBeChecked();
    fireEvent.click(sunCheckbox);
    expect(currentSettings.visibleStars).not.toContain("Sun");
  });

  it("4. AstroWheel 根据自定义勾选状态动态展示/隐藏星曜", () => {
    // 1) 仅展示 Sun，隐藏 Pluto
    const { rerender, container } = render(
      <AstroWheel
        chartData={mockChartData}
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          visibleStars: ["Sun"],
        }}
      />
    );

    // 太阳存在于星盘内
    expect(container.querySelector('[data-natal-glyph="Sun"]')).toBeTruthy();
    // 冥王星被过滤
    expect(container.querySelector('[data-natal-glyph="Pluto"]')).toBeNull();

    // 2) 动态切为仅展示 Pluto
    rerender(
      <AstroWheel
        chartData={mockChartData}
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          visibleStars: ["Pluto"],
        }}
      />
    );

    // 太阳被过滤
    expect(container.querySelector('[data-natal-glyph="Sun"]')).toBeNull();
    // 冥王星出现
    expect(container.querySelector('[data-natal-glyph="Pluto"]')).toBeTruthy();
  });

  it("5. 方形与多风格盘 (AstroWheelArtChart) 同样遵循自定义勾选星曜过滤", () => {
    // 希腊盘仅展示 Chiron
    const { container } = render(
      <AstroWheelArtChart
        chartData={mockChartData}
        wheelArt="hellenistic"
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          visibleStars: ["Chiron"],
        }}
      />
    );

    const renderedPlanets = container.querySelectorAll(".wheelart-obj-item");
    expect(renderedPlanets.length).toBe(1);
    expect(renderedPlanets[0].getAttribute("title")).toContain("凯龙星");
  });
});
