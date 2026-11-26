import { renderWorkspace } from "./helpers/render-workspace";
import { chooseSelectOption } from "./helpers/select";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import {
  AstroSettingsSidebar,
  DEFAULT_ASTRO_SETTINGS,
} from "../src/renderers/AstroSettingsSidebar";
import { AstroInfoDeck, formatHouseSystemName } from "../src/renderers/AstroInfoDeck";
import { ResultPanel } from "../src/ResultPanel";
import { __resetClassicalGlobalsCacheForTest, CLASSICAL_GLOBALS_STORAGE_KEY } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { CHART_DISPLAY_KEY } from "../src/renderers/astroSettings/chartDisplayStore";

const mockAstroChart: any = {
  coreVersion: "1.0.0",
  calculatedAt: "2024-06-15T12:00:00Z",
  kind: "astrology",
  name: "测试星盘-阿尔卡比特制",
  params: {
    date: "2024-06-15",
    time: "12:00:00",
    cityName: "北京",
    latitude: 39.9,
    longitude: 116.4,
    zone: "+08:00",
    hsys: 1, // Alcabitius
  },
  result: {
    aspects: { normalAsp: { Sun: { Exact: [{ id: "Moon", asp: 90 }] } } },
    chart: {
      isDiurnal: true,
      houses: Array.from({ length: 12 }, (_, i) => ({
        id: `House${i + 1}`,
        house: i + 1,
        lon: i * 30 + 15,
        sign: "Aries",
      })),
      objects: [
        { id: "Sun", name: "Sun", lon: 84.5, signlon: 24.5, house: 3 },
        { id: "Moon", name: "Moon", lon: 175.2, signlon: 25.2, house: 6 },
        { id: "Asc", name: "Asc", lon: 15.0, signlon: 15.0, house: 1 },
        { id: "MC", name: "MC", lon: 105.0, signlon: 15.0, house: 10 },
      ],
    },
  },
};

afterEach(() => {
  for (const key of [CHART_DISPLAY_KEY, "aspects", CLASSICAL_GLOBALS_STORAGE_KEY]) localStorage.removeItem(key);
  __resetClassicalGlobalsCacheForTest();
});

describe("星盘默认分宫制 (Alcabitius) 与命盘设置独立滚动 & 移动端抽屉弹窗测试套件", () => {
  describe("1. 默认分宫制规范为 Alcabitius (hsys: 1)", () => {
    it("DEFAULT_ASTRO_SETTINGS 中 hsys 默认为 1 (Alcabitius)", () => {
      expect(DEFAULT_ASTRO_SETTINGS.hsys).toBe(1);
    });

    it("AstroInfoDeck formatHouseSystemName 将 1 映射为 Alcabitus", () => {
      expect(formatHouseSystemName(1)).toBe("Alcabitus");
      // 未知或缺省也回退到 Alcabitus
      expect(formatHouseSystemName(undefined)).toBe("Alcabitus");
    });

    it("AstroSettingsSidebar 渲染时分宫制下拉框默认选中 Alcabitius", () => {
      render(
        <AstroSettingsSidebar
          chartData={mockAstroChart}
          settings={DEFAULT_ASTRO_SETTINGS}
        />
      );

      expect(screen.getByRole("combobox", { name: "分宫制 (House System)" })).toHaveTextContent(/Alcabitius/i);
    });
  });

  describe("2. PC 端命盘设置侧边栏结构与防挤压配置", () => {
    it("侧边栏完整渲染四大功能折叠区与重算触发器", () => {
      const handleRecalc = vi.fn();
      render(
        <AstroSettingsSidebar
          chartData={mockAstroChart}
          settings={DEFAULT_ASTRO_SETTINGS}
          onRecalculate={handleRecalc}
        />
      );

      // 折叠区标题
      expect(screen.getByText("分制与界道")).toBeTruthy();
      expect(screen.getByText("星盘样式")).toBeTruthy();
      expect(screen.getByText("显示")).toBeTruthy();
      expect(screen.getByText(/星曜勾选/)).toBeTruthy();
      expect(screen.getByText("时间")).toBeTruthy();
      expect(screen.getByText("地点")).toBeTruthy();

      // 重算按钮
      const recalcBtn = screen.getByRole("button", { name: /重算盘面/i });
      expect(recalcBtn).toBeTruthy();

      fireEvent.click(recalcBtn);
      expect(handleRecalc).toHaveBeenCalledTimes(1);
    });

    it("支持实时切换参数并触发 updateSetting 回调", () => {
      const handleUpdateSettings = vi.fn();
      render(
        <AstroSettingsSidebar
          chartData={mockAstroChart}
          settings={DEFAULT_ASTRO_SETTINGS}
          onUpdateSettings={handleUpdateSettings}
        />
      );

      // 切换为整宫制 (0)
      chooseSelectOption("分宫制 (House System)", "Whole Sign");
      expect(handleUpdateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ hsys: 0 })
      );
    });
  });

  describe("3. 移动端抽屉弹窗 (Bottom Sheet Modal Drawer) 交互模式", () => {
    it("当 isDrawerMode=true 时侧边栏包含专属类名及完成/应用按钮", () => {
      const handleCloseDrawer = vi.fn();
      const handleRecalc = vi.fn();

      const { container } = render(
        <AstroSettingsSidebar
          chartData={mockAstroChart}
          settings={DEFAULT_ASTRO_SETTINGS}
          isDrawerMode={true}
          onCloseDrawer={handleCloseDrawer}
          onRecalculate={handleRecalc}
        />
      );

      const sidebarEl = container.querySelector(".pc-astro-settings-sidebar");
      expect(sidebarEl?.classList.contains("is-drawer-mode")).toBe(true);

      // 抽屉模式下的专用按钮
      const drawerApplyBtn = screen.getByRole("button", { name: /重算盘面并应用/i });
      expect(drawerApplyBtn).toBeTruthy();

      const doneBtn = screen.getByRole("button", { name: "完成" });
      expect(doneBtn).toBeTruthy();

      // 点击完成按钮调用 onCloseDrawer
      fireEvent.click(doneBtn);
      expect(handleCloseDrawer).toHaveBeenCalledTimes(1);

      // 点击重算盘面并应用调用 triggerRecalc + onCloseDrawer
      fireEvent.click(drawerApplyBtn);
      expect(handleRecalc).toHaveBeenCalled();
      expect(handleCloseDrawer).toHaveBeenCalledTimes(2);
    });

    it("ResultPanel 在星盘模式下展示移动端设置入口并可通过抽屉控制命盘参数", async () => {
      const handleRecalc = vi.fn();

      await renderWorkspace(
        <ResultPanel
          chart={mockAstroChart}
          onRecalculate={handleRecalc}
          onSave={vi.fn()}
        />
      );

      // 顶部信息条的“⚙️ 命盘设置”移动端入口
      const drawerTriggerBtns = screen.getAllByRole("button", { name: /命盘设置/i });
      expect(drawerTriggerBtns.length).toBeGreaterThanOrEqual(1);

      // 初始抽屉弹窗未展开
      expect(screen.queryByRole("dialog", { name: "命盘参数设置抽屉" })).toBeNull();

      // 点击展开抽屉
      fireEvent.click(drawerTriggerBtns[0]);

      // 抽屉弹窗成功唤起
      const drawerDialog = screen.getByRole("dialog", { name: "命盘参数设置抽屉" });
      expect(drawerDialog).toBeTruthy();
      expect(within(drawerDialog).getByRole("heading", { name: "命盘参数设置" })).toBeTruthy();

      // 点击右上角关闭按钮
      const closeBtn = screen.getByRole("button", { name: "关闭抽屉" });
      fireEvent.click(closeBtn);

      // 抽屉弹窗关闭
      expect(screen.queryByRole("dialog", { name: "命盘参数设置抽屉" })).toBeNull();
    });

    it("单盘设置显示与实际排盘一致的黄道、岁差制和宫制", async () => {
      await renderWorkspace(<ResultPanel chart={{ ...mockAstroChart, params: { ...mockAstroChart.params, hsys: 0,
        zodiacal: 1, siderealAyanamsa: "fagan_bradley" } }} onSave={vi.fn()} />);
      expect(screen.getByRole("combobox", { name: "黄道系统" })).toHaveTextContent(/恒星/);
      expect(screen.getByRole("combobox", { name: "恒星岁差制 (Ayanamsa)" })).toHaveTextContent("fagan bradley");
      expect(screen.getByRole("combobox", { name: "分宫制 (House System)" })).toHaveTextContent("Whole Sign");
    });

    it("盘面入口和侧栏共用星盘设置，显示选项立即改变盘面", async () => {
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      const trigger = screen.getByRole("button", { name: "星盘设置" });
      fireEvent.click(trigger);
      const dialog = () => screen.getByRole("dialog", { name: "星盘设置" });
      const navigation = within(dialog()).getByRole("navigation", { name: "星盘设置分组" });
      expect(within(navigation).getByRole("button", { name: "盘面显示" })).toHaveAttribute("aria-current", "location");
      const orbGroup = within(navigation).getByRole("button", { name: "相位与容许度" });
      fireEvent.click(orbGroup);
      expect(orbGroup).toHaveAttribute("aria-current", "location");
      expect(within(dialog()).getByRole("heading", { name: "相位与容许度" })).toHaveFocus();
      expect(container.querySelector('[data-degree-tick="outer"]')).toBeNull();
      fireEvent.click(within(dialog()).getByRole("checkbox", { name: "外刻度线" }));
      expect(container.querySelector('[data-degree-tick="outer"]')).toBeInTheDocument();
      fireEvent.click(within(dialog()).getByRole("button", { name: "关闭抽屉" }));
      fireEvent.click(screen.getByRole("button", { name: "显示与样式" }));
      expect(within(dialog()).getByRole("checkbox", { name: "外刻度线" })).toBeChecked();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("允许清空相位选择，只过滤实际盘面的相位线", async () => {
      localStorage.setItem("aspects", JSON.stringify(["Asp90"]));
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      const aspect = () => container.querySelector('[data-single-aspect="Sun:Moon:90"]');
      expect(aspect()).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "相位设置" }));
      const dialog = screen.getByRole("dialog", { name: "相位设置" });
      const square = within(dialog).getByRole("checkbox", { name: /90/ });
      const aspectSwitch = within(dialog).getByRole("switch", { name: "相位线" });
      fireEvent.click(aspectSwitch);
      expect(aspect()).toBeNull();
      expect(square).toBeChecked();
      expect(within(dialog).getByText("1 / 6 已选")).toBeInTheDocument();
      fireEvent.click(aspectSwitch);
      expect(aspect()).toBeInTheDocument();
      fireEvent.click(square);
      expect(square).not.toBeChecked();
      expect(within(dialog).getByText("0 / 6 已选")).toBeInTheDocument();
      expect(localStorage.getItem("aspects")).toBe("[]");
      expect(aspect()).toBeNull();
      fireEvent.click(square);
      expect(aspect()).toBeInTheDocument();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("侧栏将相位类型和容许度放在盘面显示开关下，类型选择与盘面共用", async () => {
      localStorage.setItem("aspects", JSON.stringify(["Asp90"]));
      const onRecalculate = vi.fn();
      const { container } = await renderWorkspace(<ResultPanel chart={mockAstroChart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      const sidebar = within(screen.getByRole("region", { name: "命盘参数设置" }));
      const display = within(sidebar.getByRole("group", { name: "盘面显示设置" }));
      const trigger = display.getByRole("button", { name: "相位类型" });
      expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
      expect(display.getByRole("button", { name: "容许度设置" })).toBeEnabled();
      expect(display.getByRole("checkbox", { name: "相位线" })).toBeChecked();
      fireEvent.click(trigger);

      const dialog = within(screen.getByRole("dialog", { name: "相位设置" }));
      const square = dialog.getByRole("checkbox", { name: /90/ });
      expect(square).toBeChecked();
      fireEvent.click(square);
      expect(container.querySelector('[data-single-aspect="Sun:Moon:90"]')).toBeNull();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("古典计算保留原出生资料与并行修改，并能恢复平交点默认档", async () => {
      const onRecalculate = vi.fn();
      const chart = { ...mockAstroChart, params: { ...mockAstroChart.params, options: { westNodeType: "mean", sectBuffer: "ptolemy5" } } };
      await renderWorkspace(<ResultPanel chart={chart} onSave={vi.fn()} onRecalculate={onRecalculate} />);
      fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
      const dialog = screen.getByRole("dialog", { name: "星盘设置" });
      const options = within(dialog);
      fireEvent.click(options.getByRole("radio", { name: "真交点" }));
      expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
        date: chart.params.date, time: chart.params.time, latitude: chart.params.latitude,
        westNodeType: "true", options: expect.objectContaining({ westNodeType: "true", sectBuffer: "ptolemy5" }),
      }));
      fireEvent.click(options.getByRole("checkbox", { name: /月亮站心视差修正/ }));
      fireEvent.click(options.getByRole("radio", { name: "平交点" }));
      expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
        westNodeType: "mean", topocentricMoon: 1, options: expect.objectContaining({ westNodeType: "mean", topocentricMoon: 1 }),
      }));
      expect(onRecalculate).toHaveBeenCalledTimes(3);
    });
  });
});
