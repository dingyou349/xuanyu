import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { AstroResultStudio, type AstroResultStudioProps } from "../src/components/result/AstroResultStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";
import type { Chart } from "../src/types";

/**
 * Reference AstroChartMain.renderBottomQuickDock defines these nine actions.
 * Shortcuts open the existing workspaces; predictive panels stay in direction.
 */

const mockChart: Chart = {
  kind: "astrology",
  name: "技法轨测试案主",
  coreVersion: "astrology-v1",
  calculatedAt: "2026-10-18T00:00:00.000Z",
  params: {
    date: "2000-01-01",
    time: "12:00:00",
    zone: "+08:00",
    longitude: 116.4,
    latitude: 39.9,
    gender: "male",
    hsys: 1,
    zodiacal: 0,
  },
  result: {
    chart: {
      isDiurnal: true,
      houses: [
        { house: 1, lon: 29.5 },
        { house: 2, lon: 58.0 },
        { house: 3, lon: 86.0 },
        { house: 4, lon: 114.0 },
        { house: 5, lon: 142.0 },
        { house: 6, lon: 170.0 },
        { house: 7, lon: 209.5 },
        { house: 8, lon: 238.0 },
        { house: 9, lon: 266.0 },
        { house: 10, lon: 294.0 },
        { house: 11, lon: 322.0 },
        { house: 12, lon: 350.0 },
      ],
      objects: [
        { id: "Sun", lon: 280.5, house: 10, movedir: "Direct" },
        { id: "Moon", lon: 210.2, house: 7, movedir: "Direct" },
        { id: "Mercury", lon: 295.1, house: 10, movedir: "Retrograde" },
        { id: "Venus", lon: 245.8, house: 9, movedir: "Direct" },
        { id: "Mars", lon: 330.4, house: 11, movedir: "Direct" },
        { id: "Jupiter", lon: 25.6, house: 1, movedir: "Direct" },
        { id: "Saturn", lon: 40.1, house: 1, movedir: "Retrograde" },
        { id: "Asc", lon: 29.5, house: 1 },
        { id: "MC", lon: 294.0, house: 10 },
      ],
    },
  },
};

const mockShown = [
  { name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" },
  { name: "Moon", longitude: 210.2, house: 7, movedir: "Direct" },
];

function mount(overrides: Partial<AstroResultStudioProps> = {}) {
  const callbacks = { onRecalculate: vi.fn(), onOpenDirection: vi.fn(), onOpenMulti: vi.fn(), onOpenAi: vi.fn() };
  const view = render(
    <AstroResultStudio
      chart={mockChart} theme="ink"
      astroSettings={DEFAULT_ASTRO_SETTINGS} setAstroSettings={vi.fn()}
      showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
      astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
      shown={mockShown} planetSymbols={{ Sun: "☉", Moon: "☽" }} names={{ Sun: "太阳", Moon: "月亮" }}
      {...callbacks} {...overrides}
    />,
  );
  return { ...view, ...callbacks };
}

function quickFunctions() {
  return screen.getByRole("group", { name: "占星快捷功能" });
}

beforeEach(() => sessionStorage.clear());

describe("占星快捷功能 · 对齐参考端九项操作", () => {
  it("用同顺序的九项按钮替换旧技法轨，不重复保留底部快捷坞", () => {
    const { container } = mount();
    expect(within(quickFunctions()).getAllByRole("button").map(button => button.textContent)).toEqual([
      "主限", "法达", "小限", "产前朔望", "返照", "合盘", "星运", "笔记", "AI助手",
    ]);
    expect(container.querySelector(".astro-technique-rail")).toBeNull();
    expect(container.querySelector(".pc-astro-dock")).toBeNull();
    expect(container.querySelector(".pc-astro-workspace-grid")).toBeInTheDocument();
  });

  it.each([
    ["主限", "primarydirect"], ["法达", "firdaria"], ["小限", "profection"],
    ["产前朔望", "prenatalsyzygy"], ["返照", "solarreturn"],
  ])("%s 打开星运中对应的原生技法", (label, key) => {
    const { container, onOpenDirection, onRecalculate } = mount();
    fireEvent.click(within(quickFunctions()).getByRole("button", { name: label }));
    expect(onOpenDirection).toHaveBeenCalledExactlyOnceWith(key);
    expect(onRecalculate).not.toHaveBeenCalled();
    expect(container.querySelector("[data-astro-technique]")).toBeNull();
  });

  it("星运进入完整工作台，不指定或覆盖此前子技法", () => {
    const { onOpenDirection } = mount();
    fireEvent.click(within(quickFunctions()).getByRole("button", { name: "星运" }));
    expect(onOpenDirection).toHaveBeenCalledExactlyOnceWith();
  });

  it("合盘通过现有多盘入口传递当前显示设置", () => {
    const { onOpenMulti } = mount();
    fireEvent.click(within(quickFunctions()).getByRole("button", { name: "合盘" }));
    expect(onOpenMulti).toHaveBeenCalledExactlyOnceWith(DEFAULT_ASTRO_SETTINGS);
  });

  it("AI助手沿用父级带当前盘的 AI 入口", () => {
    const { onOpenAi } = mount();
    fireEvent.click(within(quickFunctions()).getByRole("button", { name: "AI助手" }));
    expect(onOpenAi).toHaveBeenCalledExactlyOnceWith();
  });

  it("笔记原位打开批注抽屉，关闭后保留本命盘及键盘返回位置", async () => {
    const { container, onRecalculate, onOpenDirection } = mount();
    const note = within(quickFunctions()).getByRole("button", { name: "笔记" });
    note.focus();
    fireEvent.click(note);
    const dialog = await screen.findByRole("dialog", { name: "命盘批注" });
    expect(await within(dialog).findByRole("textbox", { name: "命盘批注" })).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "命盘批注区块" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox", { name: "命盘笔记" })).toBeNull();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "命盘批注" })).toBeNull());
    await waitFor(() => expect(note).toHaveFocus());
    expect(container.querySelector(".pc-astro-workspace-grid")).toBeInTheDocument();
    expect(onRecalculate).not.toHaveBeenCalled();
    expect(onOpenDirection).not.toHaveBeenCalled();
  });

  it("旧技法轨会话不能使替换后的快捷功能落到不可见旧舞台", () => {
    sessionStorage.setItem("horosa.astro.technique", "classical");
    const { container } = mount();
    expect(container.querySelector(".pc-astro-workspace-grid")).toBeInTheDocument();
    expect(container.querySelector("[data-astro-technique]")).toBeNull();
  });

  it("桌面点选星曜时仅在右栏打开判读，盘面下方无速览条", () => {
    const { container, onRecalculate } = mount();
    const original = screen.getByRole("region", { name: "命盘资料" });
    const tabs = within(original).getByRole("tablist", { name: "命盘资料分类" });
    expect(within(tabs).getAllByRole("tab")).toHaveLength(11);
    fireEvent.click(within(tabs).getByRole("tab", { name: "相位" }));
    const moon = container.querySelector<SVGElement>('[data-natal-point="Moon"]')!;
    moon.focus();
    fireEvent.keyDown(moon, { key: "Enter" });
    const reading = screen.getByRole("region", { name: "星曜判读" });
    expect(screen.queryByRole("status", { name: "当前聚焦星曜详情" })).not.toBeInTheDocument();
    expect(moon).toHaveAttribute("aria-pressed", "true");
    const detail = within(reading).getByRole("region", { name: "月亮详情" });
    expect(detail).toBeVisible();
    expect(within(detail).getByRole("heading", { name: "月亮" })).toHaveFocus();
    expect(within(detail).getByText("第7宫", { exact: true })).toBeVisible();
    expect(within(detail).getByRole("region", { name: "月亮释义" })).toBeVisible();
    expect(within(detail).getByRole("heading", { name: "相关相位" })).toBeVisible();
    expect(within(reading).queryByRole("button", { name: /查看相位与释义/ })).toBeNull();
    expect(within(reading).queryByRole("region", { name: "太阳详情" })).toBeNull();
    fireEvent.click(within(reading).getByRole("button", { name: "关闭星曜判读" }));
    expect(moon).toHaveFocus();
    expect(moon).toHaveAttribute("aria-pressed", "false");
    expect(within(original).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  it("保留原有移动视图的会话选择", () => {
    const first = mount();
    fireEvent.click(screen.getByRole("radio", { name: "深度数据表" }));
    first.unmount();
    const second = mount();
    expect(second.container.querySelector(".pc-astro-workspace-grid")).toHaveClass("astro-mobile-mode-data_focus");
    expect(screen.getByRole("radio", { name: "深度数据表" })).toBeChecked();
  });
});
