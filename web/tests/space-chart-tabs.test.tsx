import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectElementValue } from "./helpers/select";
import { SpaceChart } from "../src/SpaceChart";
import { PLANET_ZH } from "../src/renderers/astro/astroConstants";
import { SpaceBodyHint } from "../src/renderers/space/SpaceBodyHint";
import { SpaceDisplayControls } from "../src/renderers/space/SpaceDisplayControls";
import { defaultSpaceAppearance, resolveSpacePalette } from "../src/renderers/space/spaceAppearance";

/**
 * 3D 星盘（chart3d）原版 5 页签：信息 / 相位 / 行星 / 希腊点 / 显示
 * （parity 报告 2026-10-18 §2.25、§3 Top5）。
 *
 * 旧实现只有「3D三维天球 / 正交投影」两个视图，四个明细页签没有入口。
 *
 * 本文件护栏：
 *  - 5 个页签都在且能切换（tabpanel 跟着换）；
 *  - 读数只来自本页收到的真实 chart3d 结果：真实字段照实渲染；
 *  - chart3d 端点不返回 aspects / lots → 显式「未取数」并写明来源，页面里
 *    不得出现任何按默认容许度自行生成的相位、也不得出现固定希腊点表；
 *  - 「显示」页签的开关必须真的生效（同一份 state 驱动 3D 场景与画布快捷按钮）。
 */

/**
 * 真实录制值（来源：web/tests/fixtures/module-results.json 的 chart3d 录制；
 * 交点值取 web/src-tauri/src/chart3d_state.rs 金标注释里的 Swiss SE_TRUE_NODE
 * 北交点黄经 328.06234394816516，南交点按对交点定义 +180°）。
 */
const CHART3D = {
  center: "geo",
  jd: 2461330.6666666665,
  source: "swiss-ephemeris",
  bodies: [
    {
      id: "Sun",
      lon: 280.4744271584293,
      lat: -0.0000011586408171860338,
      dist: 0.983333354017578,
      speed: 1.0194918833570197,
      ra: 281.3930918691715,
      decl: -23.029002672818002,
    },
    {
      id: "Mercury",
      lon: 295.76002394061015,
      lat: 0.5264184606393109,
      dist: 0.7784828293188045,
      speed: -0.228798090692666,
    },
    {
      id: "Jupiter",
      lon: 95.19358220127354,
      lat: -0.11777036146681087,
      dist: 4.170886428903862,
      speed: -0.1346561760097391,
    },
    {
      id: "North Node",
      lon: 328.06234394816516,
      lat: 0,
      dist: 0,
      distDefined: false,
      nodeType: "true",
      nodeSource: "swiss-ephemeris SE_TRUE_NODE",
      lonspeed: -0.05,
    },
    {
      id: "South Node",
      lon: 148.06234394816516,
      lat: 0,
      dist: 0,
      distDefined: false,
      nodeType: "true",
      nodeSource: "swiss-ephemeris SE_TRUE_NODE",
      lonspeed: -0.05,
    },
  ],
  orbits: {
    Jupiter: {
      samples: [
        { lon: 60.346552660332584, lat: -1.0182147064598965, dist: 4.040803706322071 },
        { lon: 59.75576218938154, lat: -1.0067222263730644, dist: 4.053027383422309 },
      ],
    },
  },
  nodes: {
    included: true,
    nodeType: "true",
    source: "swiss-ephemeris SE_TRUE_NODE",
    southNodeDerivation: "north node longitude + 180°（对交点定义）",
    distDefined: false,
  },
};

const pane = () =>
  document.querySelector("[data-space-pane]") as HTMLElement | null;

const openPane = (label: string) => {
  const tabs = screen.getByRole("tablist", { name: "3D 星盘页签" });
  fireEvent.click(within(tabs).getByRole("tab", { name: label }));
  const el = pane();
  expect(el).toBeTruthy();
  return el as HTMLElement;
};

describe("3D 星盘 · 原版 5 页签入口", () => {
  it("天球悬浮说明显示星体中文名、简介和真实坐标", () => {
    const bodyName = (id: string) => PLANET_ZH[id] ?? id;
    const { rerender } = render(<SpaceBodyHint body={CHART3D.bodies[0]} bodyName={bodyName} />);
    const hint = screen.getByRole("status", { name: "星体说明" });
    expect(hint).toHaveAttribute("data-canvas-glass", "dense");
    expect(hint).toHaveTextContent("太阳");
    expect(hint).toHaveTextContent("太阳系的中心恒星");
    expect(hint).toHaveTextContent("280.474°");
    expect(hint).toHaveTextContent("0.98333 AU");

    rerender(<SpaceBodyHint body={{ id: "NorthNode", lon: 328.062, lat: 0, dist: 0 }} bodyName={bodyName} />);
    expect(hint).toHaveTextContent("北交点");
    expect(hint).toHaveTextContent("月球轨道由黄道南侧越向北侧的交点");
    expect(hint).not.toHaveTextContent("AU");

    rerender(<SpaceBodyHint body={{ id: "Algenib", name: "壁宿一", layer: "fixed", lon: 9, lat: 12.5 }} bodyName={bodyName} />);
    expect(hint).toHaveTextContent("壁宿一");
    expect(hint).toHaveTextContent("恒星星表");
    expect(hint).toHaveTextContent("9.000°");
    expect(hint).not.toHaveTextContent("AU");

    const onFocus = vi.fn();
    const onQuickAsk = vi.fn();
    const onClear = vi.fn();
    rerender(<SpaceBodyHint body={{ ...CHART3D.bodies[0], house: "House10" }} bodyName={bodyName} selected aspectCount={3} onFocus={onFocus} onQuickAsk={onQuickAsk} onClear={onClear} />);
    expect(hint).toHaveAttribute("data-selected", "true");
    expect(hint).toHaveAttribute("data-interactive", "true");
    expect(hint).toHaveTextContent("已锁定");
    expect(hint).toHaveTextContent("3 相位");
    expect(hint).toHaveTextContent("House10");
    fireEvent.click(within(hint).getByRole("button", { name: "聚焦 太阳" }));
    fireEvent.click(within(hint).getByRole("button", { name: "✦ 问此星 太阳" }));
    fireEvent.click(within(hint).getByRole("button", { name: "清除星体选中" }));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onQuickAsk).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("SpaceDisplayControls highlights active preset and triggers optional color reset", () => {
    const onPreset = vi.fn();
    const onResetColors = vi.fn();
    render(
      <SpaceDisplayControls
        value={defaultSpaceAppearance}
        onChange={vi.fn()}
        onPreset={onPreset}
        activePreset="top"
        onResetColors={onResetColors}
        available={{ webgl: true, equator: true, ascendant: true, virtual28: true, su28: true, polar: true, fixed: true, dipperLine: true }}
      />,
    );
    expect(screen.getByRole("button", { name: "黄道极" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "春分点" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "恢复主题默认配色" }));
    expect(onResetColors).toHaveBeenCalledTimes(1);
  });

  it("带参数的 3D 工作台使用共享三栏顺序承载参数、盘面和资料", () => {
    const { container } = render(
      <SpaceChart result={CHART3D} controls={<div data-testid="space-controls">盘面参数</div>} />,
    );
    const workspace = container.querySelector(".space-chart") as HTMLElement;
    expect(workspace).toHaveAttribute("data-workbench-columns", "standard");
    expect(workspace).toHaveAttribute("data-workbench-height", "fill");
    expect(workspace.children).toHaveLength(3);
    expect(workspace.children[0]).toHaveClass("space-chart-settings");
    expect(workspace.children[1].querySelector(".space-stage") ?? workspace.children[1]).toHaveClass("space-stage");
    expect(workspace.children[2]).toHaveClass("space-detail-tabs");
    expect(workspace.querySelector(".space-chart-settings [data-testid=space-controls]")).toBeTruthy();
    expect(workspace.querySelector(".space-stage .three-view-box")).toBeTruthy();
    expect(workspace.querySelector(".space-detail-tabs [role=tablist]")).toBeTruthy();
  });

  it("每个明细与观测页签关联真实面板，方向键保留常驻的三维画布", async () => {
    const { container } = render(<SpaceChart result={CHART3D} />);
    const canvas = container.querySelector(".three-canvas-holder");
    for (const name of ["3D 星盘页签", "观测维度选择"]) {
      const list = screen.getByRole("tablist", { name });
      const tabs = within(list).getAllByRole("tab");
      for (const tab of tabs) {
        const panel = document.getElementById(tab.getAttribute("aria-controls")!);
        expect(panel).toHaveAttribute("role", "tabpanel");
        expect(panel).toHaveAttribute("aria-labelledby", tab.id);
      }
      tabs[0].focus();
      fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
      await waitFor(() => expect(tabs[1]).toHaveAttribute("aria-selected", "true"));
      expect(tabs[1]).toHaveFocus();
    }
    expect(container.querySelector(".three-canvas-holder")).toBe(canvas);
  });
  it("正交视图的旋转和缩放可用键盘调整并重置", () => {
    render(<SpaceChart result={CHART3D} />);
    fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
    const yaw = screen.getByRole("slider", { name: "水平旋转" });
    const zoom = screen.getByRole("slider", { name: "缩放" });
    fireEvent.keyDown(yaw, { key: "ArrowRight" });
    fireEvent.keyDown(zoom, { key: "ArrowRight" });
    expect(yaw).toHaveValue("1");
    expect(zoom).toHaveValue("1.1");
    fireEvent.click(screen.getByRole("button", { name: "重置视角" }));
    expect(yaw).toHaveValue("0");
    expect(zoom).toHaveValue("1");
  });

  it("正交视图按天球方位投影，景深不缩放标记，重合星体仍可分别查看读数", () => {
    // 逆转默认的 25° 俯仰。同一条视线上的两个方向在画面上完全重合。
    const tilt = 25 * Math.PI / 180;
    const oppositeDirections = [1, -1].map((side, index) => ({
      id: index === 0 ? "Sun" : "Mercury",
      lon: Math.atan2(side * 0.6 * Math.sin(tilt), 0.8) * 180 / Math.PI,
      lat: Math.asin(side * 0.6 * Math.cos(tilt)) * 180 / Math.PI,
      dist: index === 0 ? 1 : 0.5,
    }));
    render(<SpaceChart result={{ ...CHART3D, bodies: oppositeDirections }} />);
    fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
    const svg = within(screen.getByRole("img", { name: /三维星图 · 地心/ }));
    const sun = svg.getByLabelText("Sun");
    const mercury = svg.getByLabelText("Mercury");
    expect(Number(sun.getAttribute("cx"))).toBeCloseTo(Number(mercury.getAttribute("cx")));
    expect(Number(sun.getAttribute("cy"))).toBeCloseTo(Number(mercury.getAttribute("cy")));
    expect(sun).toHaveAttribute("data-far", "false");
    expect(mercury).toHaveAttribute("data-far", "true");
    const sunLabel = svg.getByText("太阳");
    const mercuryLabel = svg.getByText("水星");
    expect([sunLabel.getAttribute("x"), sunLabel.getAttribute("y")])
      .not.toEqual([mercuryLabel.getAttribute("x"), mercuryLabel.getAttribute("y")]);

    fireEvent.click(mercuryLabel);
    const select = screen.getByRole("combobox", { name: "查看星体坐标" });
    expect(select).toHaveTextContent("水星");
    const coordinates = screen.getByRole("group", { name: "投影星体坐标" });
    expect(within(coordinates).getByText("0.500000 AU")).toBeVisible();
    chooseSelectElementValue(select, "0");
    expect(within(coordinates).getByText("1.000000 AU")).toBeVisible();
    expect(svg.queryByLabelText("Jupiter实际轨道")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "压缩距离" }));
    expect(svg.getByLabelText("Jupiter实际轨道")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "3D 天球" }));
    fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
    expect(screen.getByRole("button", { name: "压缩距离" })).toHaveAttribute("aria-pressed", "true");
    expect(select).toHaveTextContent("太阳");
  });

  it("默认落在「信息」页签，且既有 3D/SVG 视图与坐标表没有回归", () => {
    const { container } = render(<SpaceChart result={CHART3D} />);

    const tabs = screen.getByRole("tablist", { name: "3D 星盘页签" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "信息",
      "相位",
      "行星",
      "希腊点",
      "显示",
    ]);
    expect(within(tabs).getByRole("tab", { name: "信息" }).getAttribute("aria-selected")).toBe(
      "true",
    );

    // 信息页签：真实字段照实渲染
    const info = pane()!;
    expect(info.getAttribute("data-space-pane")).toBe("info");
    expect(screen.getByRole("tabpanel", { name: "信息" })).toBe(info);
    expect(info.textContent).toContain("地心");
    expect(info.textContent).toContain("swiss-ephemeris");
    expect(info.textContent).toContain("2461330.666667");
    expect(info.textContent).toContain("5 项");
    expect(info.textContent).toContain("1 条星历采样轨道");
    expect(info.textContent).toContain("真交点 · swiss-ephemeris SE_TRUE_NODE");
    expect(info.textContent).toContain("无地心距");

    // 既有契约（modules.test.tsx）：正交投影 SVG 与坐标表仍在
    expect(screen.getByRole("img", { name: /三维星图 · 地心/ })).toBeTruthy();
    expect(screen.getByRole("table", { name: "天体空间坐标" })).toBeTruthy();
    expect(container.querySelector(".three-view-box")).toBeTruthy();
  });

  it("5 个页签都能切换，tabpanel 跟着换", () => {
    render(<SpaceChart result={CHART3D} />);

    expect(openPane("相位").getAttribute("data-space-pane")).toBe("aspects");
    expect(screen.getByRole("tabpanel", { name: "相位" })).toBeTruthy();

    expect(openPane("行星").getAttribute("data-space-pane")).toBe("planets");
    expect(screen.getByRole("tabpanel", { name: "行星" })).toBeTruthy();

    expect(openPane("希腊点").getAttribute("data-space-pane")).toBe("greek");
    expect(screen.getByRole("tabpanel", { name: "希腊点" })).toBeTruthy();

    expect(openPane("显示").getAttribute("data-space-pane")).toBe("display");
    expect(screen.getByRole("tabpanel", { name: "显示" })).toBeTruthy();

    expect(openPane("信息").getAttribute("data-space-pane")).toBe("info");
  });
});

describe("3D 星盘 · 页签读数只来自真实的 chart3d 结果", () => {
  it("相位页签：chart3d 不带 aspects → 显式未取数 + 来源说明，且不自行生成相位表", () => {
    render(<SpaceChart result={CHART3D} />);
    const aspects = openPane("相位");
    expect(aspects.textContent).toContain("暂不含相位列表");
    expect(aspects.textContent).toContain("占星 · 相位");
    expect(within(aspects).queryByRole("table")).toBeNull();
    // 任何写死的相位读数都不该出现
    expect(aspects.textContent).not.toMatch(/合相 0°|刑相 90°|拱相 120°/);
  });

  it("行星页签：真实黄经/黄纬/距离/速度照实，交点无地心距时不显示 0 当读数", () => {
    render(<SpaceChart result={CHART3D} />);
    const planets = openPane("行星");

    const sun = within(planets).getByLabelText("行星卡 Sun");
    expect(sun.textContent).toContain("太阳");
    expect(sun.textContent).toContain("280.4744");
    // 280.4744° → 摩羯 10°28′（由真实黄经换算）
    expect(sun.querySelector('.astro-zodiac-glyph[data-zodiac-sign="Capricorn"]')).toBeInTheDocument();
    expect(sun.textContent).toContain("摩羯 10°28′");
    expect(sun.textContent).toContain("黄纬 -0.0000°（南黄纬）");
    expect(sun.textContent).toContain("0.983333 AU");
    expect(sun.textContent).toContain("1.0195°/日");
    expect(sun.textContent).toContain("赤经 281.3931°");

    // 逆行的判据是真实 negative speed，不是标签
    const mercury = within(planets).getByLabelText("行星卡 Mercury");
    expect(mercury.textContent).toContain("-0.2288°/日");
    expect(mercury.textContent).toContain("逆行 ℞");

    // 交点：dist 字段是 0 且 distDefined=false → 显示「无地心距」，不把 0.000000 当真值
    const northNode = within(planets).getByLabelText("行星卡 North Node");
    expect(northNode.textContent).toContain("无地心距（交点为轨道交点）");
    expect(northNode.textContent).not.toContain("0.000000 AU");
    expect(northNode.textContent).toContain("交点类型 真交点 · swiss-ephemeris SE_TRUE_NODE");

    // 缺 speed 的读数显式未取数（不是 0）
    expect(planets.textContent).toContain("日速度");
  });

  it("希腊点页签：chart3d 不带 lots → 显式未取数并写明真实来源", () => {
    render(<SpaceChart result={CHART3D} />);
    const greek = openPane("希腊点");
    expect(greek.textContent).toContain("暂不含希腊点");
    expect(greek.textContent).toContain("占星 · 希腊点");
    expect(within(greek).queryByRole("table")).toBeNull();
  });

  it("结果里真带 aspects / lots 时（命盘形状）照实渲染，不退化成「未取数」", () => {
    const WITH_DERIVED = {
      ...CHART3D,
      aspects: {
        normalAsp: [
          { p1: "Sun", p2: "Mercury", type: "Conjunction", aspectDeg: 0, orb: 0.8 },
          { p1: "Jupiter", p2: "Sun", type: "Trine", aspectDeg: 120, orb: 1.2 },
        ],
      },
      lots: [
        { id: "Pars Fortuna", lon: 123.4567, house: "House5" },
        { id: "Pars Spirit", lon: 234.5678 },
      ],
    };
    render(<SpaceChart result={WITH_DERIVED} />);

    const aspects = openPane("相位");
    const aspectTable = within(aspects).getByRole("table", { name: "3D 星盘相位表" });
    expect(aspectTable.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(aspectTable.textContent).toContain("合相 0°");
    expect(aspectTable.textContent).toContain("拱相 120°");
    expect(aspectTable.textContent).toContain("0.80°");

    const greek = openPane("希腊点");
    const lotTable = within(greek).getByRole("table", { name: "3D 星盘希腊点表" });
    expect(lotTable.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(lotTable.textContent).toContain("Pars Fortuna");
    expect(lotTable.textContent).toContain("123.4567");
    expect(lotTable.textContent).toContain("House5");
    // 整体不再是空态；个别缺字段（Pars Spirit 无 house）显示「—」
    expect(greek.textContent).not.toContain("暂不含希腊点");
    expect(lotTable.querySelectorAll("tbody tr")[1].textContent).toContain("—");
  });
});

describe("3D 星盘 · 「显示」页签的开关必须真实生效", () => {
  it("圈层开关在显示页签统一控制且画布快捷栏唯一存在", () => {
    const { container } = render(<SpaceChart result={CHART3D} />);
    const display = openPane("显示");

    const canvasToolbar = within(container).getByRole("toolbar", { name: "3D观测控制" });
    expect(canvasToolbar).toHaveAttribute("data-canvas-glass", "solid");
    expect(container.querySelectorAll(".three-toolbar")).toHaveLength(0);

    const eclipticSwitch = within(display).getByLabelText("显示黄道圈");
    expect(eclipticSwitch.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(eclipticSwitch);
    expect(eclipticSwitch.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(eclipticSwitch);
    expect(eclipticSwitch.getAttribute("aria-pressed")).toBe("true");

    // 另外四个圈层同样可切换
    for (const label of [
      "显示天赤道圈",
      "显示真地平圈",
      "显示子午圈",
      "显示卯酉圈",
    ]) {
      const sw = within(display).getByLabelText(label);
      expect(sw.getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(sw);
      expect(sw.getAttribute("aria-pressed")).toBe("false");
    }
  });

  it("自动漫游开关真实切换；无三维视图时视角预设显式 disabled 并说明原因", () => {
    const { container } = render(<SpaceChart result={CHART3D} />);
    const display = openPane("显示");
    const canvasToolbar = within(container).getByRole("toolbar", { name: "3D观测控制" });

    const rotate = within(canvasToolbar).getByLabelText("画布星空漫游");
    expect(rotate.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(rotate);
    expect(rotate.getAttribute("aria-pressed")).toBe("true");
    expect(rotate.getAttribute("title")).toBe("停止漫游");
    fireEvent.click(rotate);
    expect(rotate.getAttribute("aria-pressed")).toBe("false");

    // jsdom 无 WebGL：3D 场景与视角预设不可用 → 明确禁用 + 说明，而不是假装点了有效果
    for (const label of [
      "画布视角：北天极",
      "画布视角：黄道极",
      "画布视角：出生地地平",
      "画布视角：复位",
    ]) {
      expect(within(canvasToolbar).getByLabelText(label).hasAttribute("disabled")).toBe(true);
    }
    expect(within(display).getByRole("note").textContent).toContain("当前设备暂不支持三维视图");
    expect(within(display).getByRole("note").textContent).toContain("正交投影");
  });
});

describe("3D 星盘 · 交点投影半径走天球固定半径（只改投影，不改真实 dist 文本）", () => {
  /**
   * 南北交点没有地心距（chart3d 标注 dist:0 + distDefined:false）；旧实现直接拿 dist 投影，
   * 交点会被画到中心球附近。现在交点按最外层天球半径投影（= 与其他行星最大半径一致）。
   */
  it("交点与同经纬度的「天球半径对照体」投影完全重合，行星仍按各自 dist 由近到远", () => {
    const SUN = {
      id: "Sun",
      lon: 280.4744271584293,
      lat: -0.0000011586408171860338,
      dist: 0.983333354017578,
    };
    const JUPITER = {
      id: "Jupiter",
      lon: 95.19358220127354,
      lat: -0.11777036146681087,
      dist: 4.170886428903862,
    };
    // 对照体（不是星体）：与交点同经纬度、dist = 最大距离 → 投影半径即「天球半径」
    const SPHERE_REF = {
      id: "__sphere_ref__",
      lon: SUN.lon,
      lat: SUN.lat,
      dist: JUPITER.dist,
    };
    const NORTH_NODE = {
      id: "North Node",
      lon: SUN.lon,
      lat: SUN.lat,
      dist: 0,
      distDefined: false,
      nodeType: "true",
      nodeSource: "swiss-ephemeris SE_TRUE_NODE",
      lonspeed: -0.05,
    };

    render(
      <SpaceChart
        result={{
          center: "geo",
          jd: 2461330.6666666665,
          source: "swiss-ephemeris",
          bodies: [SUN, JUPITER, SPHERE_REF, NORTH_NODE],
          orbits: {},
        }}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "正交投影" }));
    fireEvent.click(screen.getByRole("button", { name: "压缩距离" }));
    const svg = screen.getByRole("img", { name: /三维星图 · 地心/ });
    const [, , width, height] = svg.getAttribute("viewBox")!.split(" ").map(Number);
    const screenRadius = (id: string) => {
      const el = within(svg).getByLabelText(id);
      const cx = Number(el.getAttribute("cx"));
      const cy = Number(el.getAttribute("cy"));
      return Math.hypot(cx - width / 2, cy - height / 2);
    };

    const rSun = screenRadius("Sun");
    const rJupiter = screenRadius("Jupiter");
    const rSphere = screenRadius("__sphere_ref__");
    const rNode = screenRadius("North Node");

    // 交点 = 天球固定半径（与同经纬度的最大距离对照体逐位重合）
    expect(rNode).toBeCloseTo(rSphere, 6);
    // 行星仍按 dist 投影：近的在内、远的在外，且都小于天球半径
    expect(rSun).toBeLessThan(rJupiter);
    expect(rJupiter).toBeLessThan(rSphere);
    // 对数缩放让内行星更易辨认，交点依然留在外圈。
    expect(rSun / rNode).toBeGreaterThan(SUN.dist / JUPITER.dist);

    // 只改投影半径：行星页签与坐标表里的真实 dist 文本保持端点原值
    const tabs = within(screen.getByRole("tablist", { name: "3D 星盘页签" }));
    fireEvent.click(tabs.getByRole("tab", { name: "行星" }));
    const nodeCard = screen.getByLabelText("行星卡 North Node");
    expect(nodeCard.textContent).toContain("无地心距（交点为轨道交点）");
    expect(nodeCard.textContent).not.toContain("4.170886");

    const table = screen.getByRole("table", { name: "天体空间坐标" });
    const nodeRow = within(table)
      .getByRole("rowheader", { name: "North Node" })
      .closest("tr")!;
    expect(nodeRow.textContent).toContain("0.000000");
  });
});

describe("3D 星盘 · 缺数据不伪造", () => {
  it("没有任何 bodies/orbits/jd/source 时，各页签一律显式未取数", () => {
    render(<SpaceChart result={{}} />);

    const info = pane()!;
    expect(info.textContent).toContain("未提供");
    expect(info.textContent).toContain("星历来源暂未提供");
    expect(info.textContent).toContain("计算历元暂未提供");
    expect(info.textContent).toContain("暂无轨道数据");
    expect(info.textContent).toContain("南北交点暂未提供");

    expect(openPane("相位").textContent).toContain("暂不含相位列表");
    expect(openPane("行星").textContent).toContain("当前暂无天体空间坐标数据");
    expect(openPane("希腊点").textContent).toContain("暂不含希腊点");

    // 空结果下也不编造坐标行
    const table = screen.getByRole("table", { name: "天体空间坐标" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(0);
    expect(screen.getByText("未提供有效天体空间坐标。")).toBeTruthy();
  });
});

describe("3D 星盘 · 三主题素白配色、深空夜幕、标牌密度与坐标表点击聚焦", () => {
  it("resolveSpacePalette 区分宣纸/素白/松墨三主题，且深空夜幕可独立覆盖底色", () => {
    const paper = resolveSpacePalette(defaultSpaceAppearance, "paper");
    const snow = resolveSpacePalette(defaultSpaceAppearance, "snow");
    const ink = resolveSpacePalette(defaultSpaceAppearance, "ink");
    expect(paper.background).toBe("#EFECE4");
    expect(snow.background).toBe("#F5F7FA");
    expect(ink.background).toBe("#080B12");
    expect(snow.background).not.toBe(paper.background);

    const darkOverride = resolveSpacePalette({ ...defaultSpaceAppearance, canvasTone: "dark" }, "paper");
    expect(darkOverride.themeId).toBe("ink");
    expect(darkOverride.background).toBe("#080B12");
  });

  it("点击天体空间坐标表行可选中对应天体并同步高亮状态", () => {
    render(<SpaceChart result={CHART3D} />);
    const table = screen.getByRole("table", { name: "天体空间坐标" });
    const sunRow = within(table).getByRole("rowheader", { name: "Sun" }).closest("tr")!;
    expect(sunRow).toHaveAttribute("aria-selected", "false");
    fireEvent.click(sunRow);
    expect(sunRow).toHaveAttribute("aria-selected", "true");
    expect(sunRow).toHaveAttribute("data-selected", "true");
  });
});
