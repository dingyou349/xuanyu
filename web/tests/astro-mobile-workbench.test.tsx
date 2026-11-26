import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AstroResultStudio } from "../src/components/result/AstroResultStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";
import type { Chart } from "../src/types";

const chart: Chart = {
  kind: "astrology", name: "测试盘", coreVersion: "astrology-v1", calculatedAt: "2026-11-07T00:00:00Z",
  params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", cityName: "杭州" },
  result: { aspects: [{ p1: "Sun", p2: "Moon", aspectDeg: 45, orb: 0.2 }], chart: {
    isDiurnal: true,
    houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lon: i * 30 })),
    objects: [
      { id: "Sun", lon: 280.5, house: 10, movedir: "Direct" },
      { id: "Moon", lon: 210.2, house: 7, movedir: "Direct" },
    ],
  } },
};

function Studio({ onOpenMulti = vi.fn(), onRecalculate, compact = false }: {
  onOpenMulti?: () => void; onRecalculate?: (params: any) => void; compact?: boolean;
}) {
  const [settings, setSettings] = useState(compact ? { ...DEFAULT_ASTRO_SETTINGS, showBounds: false } : DEFAULT_ASTRO_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return <AstroResultStudio chart={chart} astroSettings={settings} setAstroSettings={setSettings}
    showMobileSettingsDrawer={settingsOpen} setShowMobileSettingsDrawer={setSettingsOpen}
    onOpenMulti={onOpenMulti} astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
    onRecalculate={onRecalculate}
    shown={[{ name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" }, { name: "Moon", longitude: 210.2, house: 7, movedir: "Direct" }]}
    planetSymbols={{ Sun: "☉", Moon: "☽" }} names={{ Sun: "太阳", Moon: "月亮" }}
    detailsHeader={<p>当前命盘摘要</p>} />;
}

it.each([true, false])("本命盘通过图标操作缩放和设置，时间地点保留在参数栏（手机=%s）", async (phone) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: phone && query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const recalculate = vi.fn();
  const view = render(<Studio onRecalculate={recalculate} />);
  try {
    const rim = view.container.querySelector("svg.pc-astro-svg circle[stroke]");
    expect(rim).toHaveAttribute("stroke", expect.stringContaining("--theme-ring-stroke"));
    expect(screen.queryByRole("button", { name: "本命档案快览" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "相位线切换" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "切换星盘美术样式" })).not.toBeInTheDocument();
    const controls = within(screen.getByRole("group", { name: "星盘视图控制" }));
    const zoom = controls.getByRole("button", { name: "放大星盘" });
    expect(zoom.textContent).toBe("");
    expect(zoom.querySelector("svg")).not.toBeNull();
    fireEvent.click(zoom);
    const reset = controls.getByRole("button", { name: "还原星盘" });
    expect(reset.textContent).toBe("");
    fireEvent.click(reset);

    const aspectButton = controls.getByRole("button", { name: "相位设置" });
    expect(controls.getByRole("button", { name: "星盘设置" })).toBeVisible();
    fireEvent.click(aspectButton);
    const aspects = within(screen.getByRole("dialog", { name: "相位设置" }));
    expect(aspects.getByRole("switch", { name: /^相位线/ })).toBeVisible();
    fireEvent.click(aspects.getByRole("button", { name: "关闭抽屉" }));
    await waitFor(() => expect(aspectButton).toHaveFocus());

    if (phone) {
      const settingsButton = screen.getByRole("button", { name: "占星参数" });
      fireEvent.click(settingsButton);
      const settings = within(screen.getByRole("dialog", { name: "占星参数" }));
      expect(settings.getByRole("button", { name: "出生日期与时间" })).toHaveTextContent("2000-01-01 12:00:00");
      expect(settings.getByRole("button", { name: "选择地点" })).toHaveTextContent("杭州");
      fireEvent.click(settings.getByRole("button", { name: "关闭" }));
      await waitFor(() => expect(settingsButton).toHaveFocus());
    } else {
      expect(screen.getByRole("button", { name: "出生日期与时间" })).toHaveTextContent("2000-01-01 12:00:00");
      expect(screen.getByRole("button", { name: "选择地点" })).toHaveTextContent("杭州");
    }
    expect(recalculate).not.toHaveBeenCalled();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("手机星曜位置与盘面联动，点选后无需盘下速览条即可判读", () => {
  sessionStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<Studio compact />);
  try {
    const positions = screen.getByRole("region", { name: "主要星曜位置" });
    const sun = within(positions).getByRole("button", { name: /太阳.*摩羯.*10°30/ });
    expect(within(positions).getByRole("button", { name: /月亮.*天蝎.*0°12/ })).toBeVisible();
    fireEvent.click(sun);
    expect(sun).toHaveAttribute("aria-pressed", "true");
    const sunPoint = view.container.querySelector('[data-mobile-point="Sun"]')!;
    expect(sunPoint).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("status", { name: "当前聚焦星曜详情" })).not.toBeInTheDocument();
    fireEvent.keyDown(sunPoint, { key: "Enter" });
    let reading = within(screen.getByRole("dialog", { name: "占星判读" }));
    expect(reading.queryByRole("tablist", { name: "占星判读分类" })).toBeNull();
    const sunDetails = within(reading.getByRole("region", { name: "太阳详情" }));
    expect(sunDetails.getByRole("heading", { name: "太阳" })).toBeVisible();
    expect(sunDetails.getByRole("region", { name: "太阳释义" })).toBeVisible();
    fireEvent.click(sunDetails.getByRole("button", { name: "摩羯座释义" }));
    expect(sunDetails.getByRole("region", { name: "摩羯座释义" })).toBeVisible();
    fireEvent.click(reading.getByRole("button", { name: "全部星曜与数据" }));
    const dataTab = reading.getByRole("tab", { name: "数据" });
    expect(dataTab).toHaveFocus();
    expect(dataTab).toHaveAttribute("aria-selected", "true");
    expect(reading.getByRole("tab", { name: /行星落点/ })).toBeVisible();
    fireEvent.click(reading.getByRole("button", { name: "关闭" }));
    fireEvent.click(within(positions).getByRole("button", { name: /月亮.*天蝎/ }));
    fireEvent.click(view.container.querySelector('[data-mobile-point="Moon"]')!);
    reading = within(screen.getByRole("dialog", { name: "占星判读" }));
    expect(reading.getByRole("region", { name: "月亮详情" })).toBeVisible();
    expect(reading.queryByRole("region", { name: "太阳详情" })).not.toBeInTheDocument();
    fireEvent.click(reading.getByRole("button", { name: "关闭" }));
    expect(screen.queryByRole("status", { name: "当前聚焦星曜详情" })).not.toBeInTheDocument();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  }
});

it("手机先显示星盘，参数与判读在抽屉中保留选择", () => {
  sessionStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const onOpenMulti = vi.fn();
  const view = render(<Studio onOpenMulti={onOpenMulti} />);
  try {
    expect(screen.getByLabelText("本命星盘")).toBeVisible();
    const actions = screen.getByRole("group", { name: "占星操作" });
    expect(screen.getByLabelText("本命星盘")).toContainElement(actions);
    expect(screen.queryByText("当前命盘摘要")).not.toBeVisible();
    expect(screen.queryByRole("radiogroup", { name: "占星移动端视图切换" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "放大星盘" }));
    expect(screen.getByRole("button", { name: "还原星盘" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "放大星盘，可上下左右滑动" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("上下左右滑动查看")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "占星判读" }));
    let details = screen.getByRole("dialog", { name: "占星判读" });
    expect(within(details).getByText("当前命盘摘要")).toBeVisible();
    fireEvent.click(within(details).getByRole("tab", { name: "数据" }));
    const aspectTab = within(details).getByRole("tab", { name: /相位网格/ });
    fireEvent.click(aspectTab);
    expect(within(details).getByText("其他相位")).toBeVisible();
    aspectTab.focus();
    fireEvent.keyDown(aspectTab, { key: "ArrowRight" });
    expect(within(details).getByRole("tab", { name: /十二宫位/ })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(aspectTab);
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "占星判读" }));
    details = screen.getByRole("dialog", { name: "占星判读" });
    expect(within(details).getByRole("tab", { name: "数据" })).toHaveAttribute("aria-selected", "true");
    expect(within(details).getByText("其他相位")).toBeVisible();
    fireEvent.click(within(details).getByRole("tab", { name: "原典" }));
    expect(within(details).getByRole("tab", { name: "信息" })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));

    fireEvent.click(screen.getByRole("button", { name: "占星参数" }));
    let settings = screen.getByRole("dialog", { name: "占星参数" });
    fireEvent.click(within(settings).getByRole("button", { name: /^显示\s*相位线/ }));
    fireEvent.click(within(settings).getByRole("checkbox", { name: "相位线" }));
    expect(within(settings).getByRole("checkbox", { name: "相位线" })).not.toBeChecked();
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "占星参数" }));
    settings = screen.getByRole("dialog", { name: "占星参数" });
    const display = within(settings).getByRole("button", { name: /^显示\s*相位线/ });
    if (display.getAttribute("aria-expanded") === "false") fireEvent.click(display);
    expect(within(settings).getByRole("checkbox", { name: "相位线" })).not.toBeChecked();
    fireEvent.click(within(settings).getByRole("radio", { name: "多盘" }));
    expect(onOpenMulti).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "占星参数" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "占星判读" }));
    details = screen.getByRole("dialog", { name: "占星判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "概览" }));
    fireEvent.click(within(details).getByRole("button", { name: /太阳.*280/ }));
    expect(screen.queryByRole("dialog", { name: "占星判读" })).toBeNull();
    const sunPoint = view.container.querySelector('[data-natal-point="Sun"]')!;
    expect(sunPoint).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("status", { name: "当前聚焦星曜详情" })).not.toBeInTheDocument();
    fireEvent.click(sunPoint);
    details = screen.getByRole("dialog", { name: "占星判读" });
    expect(within(details).getByRole("button", { name: "全部星曜与数据" })).toBeVisible();
    expect(within(details).getByRole("region", { name: "太阳详情" })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    expect(screen.getByRole("tab", { name: "盘面" })).toHaveAttribute("aria-selected", "true");
    expect(sunPoint).toHaveAttribute("aria-pressed", "true");

    const activeDetails = screen.queryByRole("dialog", { name: "占星判读" });
    if (activeDetails) fireEvent.click(within(activeDetails).getByRole("button", { name: "关闭" }));
    const quick = screen.getByRole("group", { name: "占星快捷功能" });
    expect(within(quick).getAllByRole("button")).toHaveLength(9);
    fireEvent.click(within(quick).getByRole("button", { name: "合盘" }));
    expect(onOpenMulti).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("本命星盘")).toBeVisible();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  }
});

it("即时调整时间时保留抽屉，明确应用后才关闭", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const recalculate = vi.fn();
  const view = render(<Studio onRecalculate={recalculate} />);
  try {
    fireEvent.click(screen.getByRole("button", { name: "占星参数" }));
    const dialog = screen.getByRole("dialog", { name: "占星参数" });
    fireEvent.click(within(dialog).getByRole("button", { name: "后退一个时间步长" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ time: "11:56:00" }), undefined);
    expect(screen.getByRole("dialog", { name: "占星参数" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "出生日期与时间" })).toHaveTextContent("2000-01-01 11:56:00");
    fireEvent.click(within(dialog).getByRole("button", { name: "后退一个时间步长" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ time: "11:52:00" }), undefined);
    fireEvent.click(within(dialog).getByRole("button", { name: /重算盘面并应用/ }));
    expect(screen.queryByRole("dialog", { name: "占星参数" })).toBeNull();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
