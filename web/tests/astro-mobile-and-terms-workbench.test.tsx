import React, { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";

const api = vi.hoisted(() => ({ publicApi: vi.fn(), native: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: api.publicApi }));
vi.mock("../src/platform/tauriBridge", async original => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: api.native,
}));

import { AstroStudio } from "../src/renderers/astro/AstroStudio";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS, type AstroSettings } from "../src/renderers/astro/AstroSettingsSidebar";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";
import type { Chart } from "../src/types";

const stubMatchMedia = (matchesFn: boolean | ((q: string) => boolean)) => vi.stubGlobal("matchMedia", (q: string) => ({
  media: q, matches: typeof matchesFn === "function" ? matchesFn(q) : matchesFn,
  addEventListener: vi.fn(), removeEventListener: vi.fn(),
}));

describe("astro-mobile-workbench", () => {
  const richMobileChart: Chart = {
    kind: "astrology", name: "手机端测试盘", coreVersion: "astrology-v1", calculatedAt: "2026-12-07T00:00:00Z",
    params: { date: "2000-03-01", time: "16:30:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female", cityName: "杭州", hsys: 3, zodiacal: 0 },
    result: {
      aspects: { normalAsp: { Sun: { Applicative: [{ id: "Mercury", asp: 0, orb: 0.5667 }], Separative: [{ id: "Moon", asp: 60, orb: 4.6 }] }, Moon: { Separative: [{ id: "Sun", asp: 60, orb: 4.6 }] }, Mercury: { Applicative: [{ id: "Sun", asp: 0, orb: 0.5667 }] } } },
      chart: {
        hsys: 3, isDiurnal: true, dayerStar: "Mercury", timerStar: "Jupiter",
        houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, house: i + 1, lon: (142 + i * 30) % 360 })),
        objects: [{ id: "Sun", lon: 341.07, house: 7, movedir: "Direct" }, { id: "Moon", lon: 285.67, house: 5, movedir: "Direct" }, { id: "Mercury", lon: 341.63, house: 7, movedir: "Retrograde" }],
      },
    },
  };
  const chart: Chart = {
    kind: "astrology", name: "测试盘", coreVersion: "astrology-v1", calculatedAt: "2026-11-07T00:00:00Z",
    params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", cityName: "杭州" },
    result: {
      aspects: [{ p1: "Sun", p2: "Moon", aspectDeg: 45, orb: 0.2 }],
      chart: { isDiurnal: true, houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lon: i * 30 })), objects: [{ id: "Sun", lon: 280.5, house: 10, movedir: "Direct" }, { id: "Moon", lon: 210.2, house: 7, movedir: "Direct" }] },
    },
  };

  function Studio({ onOpenMulti = vi.fn(), onOpenDirection = vi.fn(), onRecalculate, compact = false, targetChart = chart, shown, symbols = { Sun: "☉", Moon: "☽" }, names = { Sun: "太阳", Moon: "月亮" } }: {
    onOpenMulti?: () => void; onOpenDirection?: (key?: string) => void; onRecalculate?: (params: any) => void;
    compact?: boolean; targetChart?: Chart; shown?: Array<{ name: string; longitude: number; house: number; movedir: string }>;
    symbols?: Record<string, string>; names?: Record<string, string>;
  }) {
    const [settings, setSettings] = useState(compact ? { ...DEFAULT_ASTRO_SETTINGS, showBounds: false } : DEFAULT_ASTRO_SETTINGS);
    const [settingsOpen, setSettingsOpen] = useState(false);
    return (
      <AstroStudio
        chart={targetChart} astroSettings={settings} setAstroSettings={setSettings}
        showMobileSettingsDrawer={settingsOpen} setShowMobileSettingsDrawer={setSettingsOpen}
        onOpenMulti={onOpenMulti} onOpenDirection={onOpenDirection}
        astroWorkspaceDims={{ panelHeight: 620, wheelSize: 580, wheelWidth: 600 }}
        onRecalculate={onRecalculate}
        shown={shown ?? [{ name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" }, { name: "Moon", longitude: 210.2, house: 7, movedir: "Direct" }]}
        planetSymbols={symbols} names={names} detailsHeader={<p>当前命盘摘要</p>}
      />
    );
  }

  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it.each([true, false])("本命盘支持双端缩放、天球仪/古典样式切换与参数抽屉编辑（手机=%s）", async (phone) => {
    stubMatchMedia(q => phone && q === "(max-width: 767px)");
    const recalculate = vi.fn();
    const view = render(<Studio onRecalculate={recalculate} />);
    try {
      const controls = within(screen.getByRole("group", { name: "星盘视图控制" }));
      fireEvent.click(controls.getByRole("button", { name: "放大星盘" }));
      fireEvent.click(controls.getByRole("button", { name: "还原星盘" }));
      expect(view.container.querySelector('[data-astrolabe-wheel="true"]')).not.toBeNull();
      fireEvent.click(controls.getByRole("button", { name: "星盘样式：天球仪" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: /星曜暗盘/ }));
      await waitFor(() => {
        expect(controls.getByRole("button", { name: "星盘样式：星曜暗盘" })).toBeVisible();
        expect(view.container.querySelector('[data-wheel-visual="celestial_dark"]')).not.toBeNull();
        expect(view.container.querySelector('[data-astrolabe-palette="celestial_dark"]')).not.toBeNull();
      });
      fireEvent.click(controls.getByRole("button", { name: "星盘样式：星曜暗盘" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: /古典细线/ }));
      await waitFor(() => {
        expect(controls.getByRole("button", { name: "星盘样式：古典细线" })).toBeVisible();
        expect(view.container.querySelector('[data-astrolabe-wheel="true"]')).toBeNull();
      });
      const aspectButton = controls.getByRole("button", { name: "相位设置" });
      fireEvent.click(aspectButton);
      const aspects = within(screen.getByRole("dialog", { name: "相位设置" }));
      expect(aspects.getByRole("switch", { name: /^相位线/ })).toBeVisible();
      fireEvent.click(aspects.getByRole("button", { name: "关闭抽屉" }));
      await waitFor(() => expect(aspectButton).toHaveFocus());
      fireEvent.click(screen.getByRole("button", { name: phone ? "参数" : "命盘参数" }));
      const drawer = within(screen.getByRole("dialog", { name: "命盘参数设置抽屉" }));
      expect(drawer.getByRole("button", { name: "出生日期与时间" })).toHaveTextContent("2000-01-01 12:00:00");
      expect(drawer.getByRole("button", { name: "选择地点" })).toHaveTextContent("杭州");
      expect(recalculate).not.toHaveBeenCalled();
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });

  it("手机端采用自然上下滚动长页流，星盘置顶，点星盘弹出居中相位聚焦弹卡并支持步进与问此星", async () => {
    stubMatchMedia(q => q === "(max-width: 767px)");
    const view = render(<Studio compact />);
    try {
      expect(screen.queryByRole("dialog", { name: "占星" })).toBeNull();
      expect(screen.getByLabelText("本命星盘")).toBeVisible();
      expect(screen.getByLabelText("简明核心画像")).toBeVisible();
      fireEvent.keyDown(view.container.querySelector('[data-mobile-point="Sun"]')!, { key: "Enter" });
      const reading = within(await screen.findByRole("dialog", { name: "星曜判读" }));
      expect(reading.getByRole("heading", { name: "太阳", level: 3 })).toBeVisible();
      fireEvent.click(reading.getByRole("button", { name: "下一颗" }));
      expect(reading.getByRole("heading", { name: "月亮", level: 3 })).toBeVisible();
      const oracleListener = vi.fn();
      window.addEventListener("xuanyu:oracle-ask", oracleListener);
      fireEvent.click(reading.getByRole("button", { name: /问此星/ }));
      expect(oracleListener).toHaveBeenCalledOnce();
      window.removeEventListener("xuanyu:oracle-ask", oracleListener);
      fireEvent.click(reading.getByRole("button", { name: "关闭星曜判读" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "星曜判读" })).toBeNull());
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });

  it("手机端切到专业研盘模式后显示移动端快捷校时步进与全量古典原典", () => {
    stubMatchMedia(q => q === "(max-width: 767px)");
    const onRecalculate = vi.fn(), onOpenMulti = vi.fn();
    const view = render(<Studio onRecalculate={onRecalculate} onOpenMulti={onOpenMulti} />);
    try {
      fireEvent.click(screen.getByRole("radio", { name: "专业" }));
      const chrono = screen.getByRole("region", { name: "移动端快捷校时步进" });
      expect(chrono).toBeVisible();
      fireEvent.click(within(chrono).getByRole("button", { name: "前进一个步长" }));
      expect(onRecalculate).toHaveBeenCalledOnce();
      fireEvent.click(screen.getByRole("tab", { name: "古典原典" }));
      expect(screen.getByRole("tab", { name: "信息" })).toBeVisible();
      fireEvent.click(screen.getByRole("radio", { name: "双人合盘" }));
      fireEvent.click(screen.getByRole("button", { name: "进入双人合盘" }));
      expect(onOpenMulti).toHaveBeenCalledOnce();
      expect(onOpenMulti).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ id: "profile-friend" }),
      );
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });

  it("现代天球仪渲染自研矢量星徽，支持直点单条相位线弹出相位聚焦条并支持图例按类筛选", () => {
    stubMatchMedia(false);
    const chartWithMajorAspect: Chart = {
      ...chart,
      result: {
        aspects: { normalAsp: { Sun: { Exact: [{ id: "Moon", asp: 120, delta: 0.6 }] } } },
        chart: { isDiurnal: true, houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lon: i * 30 })), objects: [{ id: "Sun", lon: 280.5, house: 10, movedir: "Direct" }, { id: "Moon", lon: 161.1, house: 6, movedir: "Direct" }] },
      },
    };
    const view = render(<Studio targetChart={chartWithMajorAspect} shown={[{ name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" }, { name: "Moon", longitude: 161.1, house: 6, movedir: "Direct" }]} />);
    try {
      expect(view.container.querySelector('[data-astrolabe-wheel="true"]')).not.toBeNull();
      expect(view.container.querySelectorAll("[data-vector-sign]").length).toBe(12);
      expect(view.container.querySelector('[data-vector-planet="Sun"]')).not.toBeNull();
      expect(view.container.querySelector('[data-vector-planet="Moon"]')).not.toBeNull();
      const aspectChord = view.container.querySelector('[data-single-aspect="Sun:Moon:120"]')!;
      expect(aspectChord).not.toBeNull();
      fireEvent.click(aspectChord);
      const aspectBar = screen.getByRole("status", { name: "当前聚焦相位" });
      for (const s of ["太阳", "月亮", "拱相", "0.60°"]) expect(aspectBar).toHaveTextContent(s);
      const oracleListener = vi.fn();
      window.addEventListener("xuanyu:oracle-ask", oracleListener);
      fireEvent.click(within(aspectBar).getByRole("button", { name: /问此相位/ }));
      expect(oracleListener).toHaveBeenCalledOnce();
      window.removeEventListener("xuanyu:oracle-ask", oracleListener);
      fireEvent.click(within(aspectBar).getByRole("button", { name: "关闭聚焦相位" }));
      expect(screen.queryByRole("status", { name: "当前聚焦相位" })).toBeNull();
      const trineLegendBtn = screen.getByRole("button", { name: /120°/ });
      fireEvent.click(trineLegendBtn); expect(trineLegendBtn).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(trineLegendBtn); expect(trineLegendBtn).toHaveAttribute("aria-pressed", "false");
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });

  it("手机端默认启用极简大盘、四角微 HUD、原地切换下三角主要相位矩阵与点星弹窗相位详情", async () => {
    stubMatchMedia(q => q === "(max-width: 767px)");
    const view = render(<Studio targetChart={richMobileChart} shown={[{ name: "Sun", longitude: 341.07, house: 7, movedir: "Direct" }, { name: "Moon", longitude: 285.67, house: 5, movedir: "Direct" }, { name: "Mercury", longitude: 341.63, house: 7, movedir: "Retrograde" }]} symbols={{ Sun: "☉", Moon: "☽", Mercury: "☿" }} names={{ Sun: "太阳", Moon: "月亮", Mercury: "水星" }} />);
    try {
      const wheelStage = view.container.querySelector(".astro-mobile-stage")!, compareBar = view.container.querySelector(".xy-compare-bar")!;
      expect(Boolean(wheelStage.compareDocumentPosition(compareBar) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
      expect(within(compareBar as HTMLElement).queryByRole("button", { name: "AI 问此盘" })).toBeNull();
      expect(within(wheelStage as HTMLElement).queryByRole("button", { name: /问此盘/ })).toBeNull();
      const wheelSvg = view.container.querySelector('[data-astrolabe-wheel="true"]')!;
      expect(wheelSvg).toHaveAttribute("data-mobile-clean", "true");
      expect(view.container.querySelectorAll("[data-sign-ruler]").length).toBeGreaterThanOrEqual(12);
      expect(view.container.querySelector('[data-retrograde-dot="true"]')).not.toBeNull();
      expect(view.container.querySelector("[data-natal-planet-degree]")).toBeNull();
      expect(screen.getByLabelText("盘面口径")).toHaveTextContent("Placidus");
      expect(screen.getByLabelText("盘面口径")).toHaveTextContent("回归黄道");
      expect(screen.getByLabelText("昼夜与主星")).toHaveTextContent("日主：水星");
      expect(screen.getByLabelText("昼夜与主星")).toHaveTextContent("时主：木星");
      const controls = within(screen.getByRole("group", { name: "星盘视图控制" }));
      fireEvent.click(controls.getByRole("button", { name: "星盘样式：天球仪" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: /详细刻度/ }));
      await waitFor(() => {
        expect(view.container.querySelector('[data-astrolabe-wheel="true"]')).not.toHaveAttribute("data-mobile-clean", "true");
        expect(view.container.querySelectorAll("[data-natal-planet-degree]").length).toBeGreaterThan(0);
      });
      fireEvent.click(controls.getByRole("button", { name: "星盘样式：天球仪" }));
      fireEvent.click(await screen.findByRole("menuitem", { name: /极简大盘/ }));
      await waitFor(() => expect(view.container.querySelector('[data-astrolabe-wheel="true"]')).toHaveAttribute("data-mobile-clean", "true"));
      fireEvent.click(screen.getByRole("button", { name: "主要相位矩阵" }));
      const matrix = screen.getByRole("region", { name: "主要相位" });
      expect(matrix).toBeVisible();
      expect(within(matrix).getByText("0°34′A")).toBeVisible();
      expect(within(matrix).getByText("4°36′S")).toBeVisible();
      fireEvent.click(within(matrix).getByRole("button", { name: /水星与太阳 合相/ }));
      fireEvent.click(within(matrix).getByRole("button", { name: "高亮星盘连线" }));
      expect(screen.queryByRole("region", { name: "主要相位" })).toBeNull();
      expect(view.container.querySelector('[data-single-aspect="Sun:Mercury:0"]')).toHaveAttribute("data-aspect-state", "active");
      fireEvent.click(view.container.querySelector('[data-mobile-point="Sun"]')!);
      const modalEl = await screen.findByRole("dialog", { name: "星曜判读" }), modal = within(modalEl);
      expect(modal.getByText(/是第 1 宫的宫主星/)).toBeVisible();
      expect(modalEl).toHaveTextContent("界 · 金星");
      expect(modal.getByRole("button", { name: /水星.*合相 0°.*入相/ })).toBeVisible();
      fireEvent.click(modal.getByRole("button", { name: /月亮.*右.*六合 60°.*出相/ }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "星曜判读" })).toBeNull());
      expect(view.container.querySelector('[data-single-aspect="Sun:Moon:60"]')).toHaveAttribute("data-aspect-state", "active");
    } finally { view.unmount(); vi.unstubAllGlobals(); }
  });

  it("非本命单轮盘在手机视口自动继承极简大盘、原地相位格与点星弹卡，桌面端不受影响", async () => {
    stubMatchMedia(q => q === "(max-width: 767px)");
    const mobileWheel = render(<AstroWheel chartData={richMobileChart} ariaLabel="返照单轮盘" />);
    try {
      expect(mobileWheel.container.querySelector('[data-astrolabe-wheel="true"]')).toHaveAttribute("data-mobile-clean", "true");
      fireEvent.click(screen.getByRole("button", { name: "主要相位矩阵" }));
      expect(screen.getByRole("region", { name: "主要相位" })).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "返回星盘" }));
      fireEvent.click(mobileWheel.container.querySelector('[data-mobile-point="Mercury"]')!);
      const dialog = within(await screen.findByRole("dialog", { name: "星曜判读" }));
      expect(dialog.getByRole("heading", { name: "水星", level: 3 })).toBeVisible();
      expect(dialog.getByText("逆行")).toBeVisible();
      fireEvent.click(dialog.getByRole("button", { name: "关闭星曜判读" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "星曜判读" })).toBeNull());
    } finally { mobileWheel.unmount(); vi.unstubAllGlobals(); }
    stubMatchMedia(false);
    const desktopWheel = render(<AstroWheel chartData={richMobileChart} ariaLabel="桌面单轮盘" />);
    try {
      expect(desktopWheel.container.querySelector('[data-astrolabe-wheel="true"]')).not.toHaveAttribute("data-mobile-clean", "true");
      expect(screen.queryByRole("button", { name: "主要相位矩阵" })).toBeNull();
    } finally { desktopWheel.unmount(); vi.unstubAllGlobals(); }
  });
});

describe("西占界系工作台", () => {
  const base = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", hsys: 1, zodiacal: 0, termsVariant: 2, triplicity: "Ptolemaic", options: { termsVariant: 2, triplicity: "Ptolemaic", pdTimeKey: "Naibod" } };
  const initialChart = { kind: "astrology", name: "测试", params: base, result: { chart: { objects: [{ id: "Sun", lon: 1 }] } } } as any;

  function Workspace({ realtime = true }: { realtime?: boolean }) {
    const [chart, setChart] = useState(initialChart);
    const [settings, setSettings] = useState<AstroSettings>({ ...DEFAULT_ASTRO_SETTINGS, realtime, termsVariant: 2, triplicity: "Ptolemaic" });
    const calculation = useTechniqueCalculation({
      modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...base, name: "测试" } as any,
      setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(), setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult: next => setChart(next),
    });
    return <AstroSettingsSidebar chartData={chart} settings={settings} onUpdateSettings={setSettings} onRecalculate={params => calculation.triggerTechnique("astrology", params, undefined, { force: true })} />;
  }

  beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); api.native.mockImplementation(async ({ params }: any) => ({ ...initialChart, params })); });

  it("实时切换经过完整排盘，回到默认值不会复活旧的顶层或嵌套界系", async () => {
    render(<Workspace />);
    const terms = openSelect("界道取值");
    expect(terms).toHaveTextContent("经典传本");
    expect(screen.getByRole("option", { name: "托勒密界·经典传本", selected: true })).toBeInTheDocument();
    chooseOpenOption("迦勒底界");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0]).toMatchObject({ fullAstrology: true, params: { termsVariant: 3, options: { termsVariant: 3, pdTimeKey: "Naibod" } } });
    chooseSelectOption("界道取值", "埃及界");
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(2));
    expect(api.native.mock.calls[1][0]).toMatchObject({ fullAstrology: true, params: { termsVariant: 0, options: { termsVariant: 0, pdTimeKey: "Naibod" } } });
    expect(api.publicApi).not.toHaveBeenCalled();
  });

  it("关闭实时重算后，选择默认界系只在手动重算时生效", async () => {
    render(<Workspace realtime={false} />);
    chooseSelectOption("界道取值", "埃及界");
    expect(api.native).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /重算盘面/ }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0].params).toMatchObject({ termsVariant: 0, options: { termsVariant: 0 } });
  });

  it("自定义表保存后连同界系一起进入重算请求", async () => {
    render(<Workspace />);
    chooseSelectOption("界道取值", "自定义界表");
    expect(screen.getByRole("dialog", { name: "自定义界表" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "保存并生效" }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    const sent = api.native.mock.calls[0][0].params;
    expect(sent.termsVariant).toBe(4);
    expect(sent.customTermsDay).toHaveLength(12);
    expect(sent.customTermsNight).toBeNull();
    expect(sent.options).toMatchObject({ termsVariant: 4, customTermsDay: sent.customTermsDay, customTermsNight: null });
  });

  it("切换流派时应用相位容许度，切回默认时清除旧覆盖", async () => {
    render(<Workspace />);
    chooseSelectOption("流派预设", "Ptolemy");
    fireEvent.click(within(screen.getByRole("alertdialog", { name: "确认切换流派预设" })).getByRole("button", { name: "确认切换" }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(1));
    expect(api.native.mock.calls[0][0].params).toMatchObject({ termsVariant: 1, orbs: { Venus: 7 }, options: { termsVariant: 1, orbs: { Venus: 7 } } });
    chooseSelectOption("流派预设", "Brennan");
    const secondConfirm = screen.queryByRole("alertdialog", { name: "确认切换流派预设" });
    if (secondConfirm) fireEvent.click(within(secondConfirm).getByRole("button", { name: "确认切换" }));
    await waitFor(() => expect(api.native).toHaveBeenCalledTimes(2));
    expect(api.native.mock.calls[1][0].params).toMatchObject({ termsVariant: 0, orbs: null, options: { termsVariant: 0, orbs: null } });
  });
});
