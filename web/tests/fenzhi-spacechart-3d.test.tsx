import { chooseSelectOption } from "./helpers/select";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { clearJieqiYearCache } from "../src/platform/jieqiYear";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";

/**
 * 分至使用交节命盘作为共有天球的资料，空间坐标按需由 chart3d 补足。
 * 夹具中的星体和轨道是结构值。星历口径由 Rust 的原生回归验证。
 */

const state = vi.hoisted(() => ({ tauri: true, universal: vi.fn(), chartNative: vi.fn() }));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => state.tauri,
  invokeUniversalBackendRpc: state.universal,
  invokeRustBackend: vi.fn(async () => {
    throw Error("本用例不应调用 invokeRustBackend");
  }),
  calculateChartNative: state.chartNative,
  invokeChartRpc: vi.fn(async () => {
    throw Error("本用例不应调用 invokeChartRpc");
  }),
}));

const JIEQI_YEAR_RESPONSE = { ResultCode: 0, Result: { jieqi24: referenceYear.rows } };
/** 结构夹具，形状对应兼容版分至回包里的空间坐标。 */
const STRUCT_BODIES = [
  { id: "Sun", lon: 315, lat: 0, dist: 0.99 },
  { id: "Moon", lon: 200, lat: 1.5, dist: 0.0026 },
  { id: "Mercury", lon: 300, lat: 0.5, dist: 0.78 },
  { id: "Venus", lon: 340, lat: 1.8, dist: 0.31 },
  { id: "Mars", lon: 250, lat: -0.03, dist: 2.31 },
  { id: "Jupiter", lon: 95, lat: -0.12, dist: 4.17 },
  { id: "Saturn", lon: 285, lat: 0.29, dist: 11.01 },
  { id: "Uranus", lon: 275, lat: -0.27, dist: 20.36 },
  { id: "Neptune", lon: 282, lat: 0.85, dist: 31.19 },
  { id: "Pluto", lon: 227, lat: 15.28, dist: 30.21 },
];

const STRUCT_ORBITS = {
  Jupiter: {
    samples: [
      { id: "Jupiter", lon: 60, lat: -1.0, dist: 4.04 },
      { id: "Jupiter", lon: 59, lat: -1.0, dist: 4.05 },
      { id: "Jupiter", lon: 58, lat: -0.99, dist: 4.07 },
    ],
  },
};

/** 分至端点返回（原生 Swiss）：可带/不带 3D 数据，模拟新旧原生二进制。 */
function seasonResponse(term: string, opts: { with3d: boolean }) {
  const timestamp: Record<string, string> = {
    立春: "2026-02-04 04:01:00",
    春分: "2026-03-20 17:45:00",
    秋分: "2026-09-23 08:05:00",
  };
  const sourceJD: Record<string, number> = {
    立春: 2461075.334027778,
    春分: 2461119.90625,
    秋分: 2461306.503472222,
  };
  const [date, time] = (timestamp[term] ?? "2026-02-04 04:01:00").split(" ");
  return {
    ResultCode: 0,
    Result: {
      kind: "astrology",
      name: `2026年 · ${term} 天象实盘`,
      params: {
        date,
        time,
        zone: "+08:00",
        longitude: 119.31666666666666,
        latitude: 26.066666666666666,
        hsys: "Alcabitus",
        zodiacal: "回归黄道",
      },
      result: {
        chart: {
          objects: STRUCT_BODIES.map((b) => ({ ...b, name: b.id, sign: "Aries" })),
          houses: [],
          isDiurnal: null,
          zodiacal: "回归黄道",
          hsys: "Alcabitus",
          calculationBasis: "native Swiss Ephemeris, real equinox and solstice",
        },
        aspects: {
          normalAsp: { Sun: { Obvious: [{ id: "Moon", asp: 180, orb: 0.35 }] } },
        },
        ...(opts.with3d
          ? { bodies: STRUCT_BODIES, orbits: STRUCT_ORBITS, eps: 23.4 }
          : {}),
      },
      sourceJD: sourceJD[term] ?? 2461075.334027778,
      nativeSwiss: true,
      completeOriginalJieqiAvailable: false,
      houseFallback: false,
    },
    // 信封层标志（Rust lib.rs:728 与 Result 同级）：前端合同校验读的是这一层。
    completeOriginalJieqiAvailable: false,
  };
}

/** chart3d 兜底返回：真实契约 {ResultCode, Result:{center,jd,source,bodies,orbits}}。 */
function chart3dResponse(date: string, time: string) {
  const jd = date === "2026-03-20" ? 2461119.90625 : 2461306.503472222;
  return {
    ResultCode: 0,
    Result: {
      center: "geo",
      jd,
      source: "swiss-ephemeris",
      bodies: [
        { id: "Sun", lon: 0, lat: 0, dist: 0.996 },
        { id: "Moon", lon: 180, lat: 2, dist: 0.0026 },
        { id: "Jupiter", lon: 90, lat: 1, dist: 5.1 },
      ],
      orbits: {},
      nodes: { included: false, reason: "chart3d 夹具未请求交点" },
    },
    completeModuleAvailable: false,
  };
}

const calls = () => vi.mocked(state.universal).mock.calls;
const calledWith = (endpoint: string) => calls().filter(([cmd]) => cmd === endpoint);
const chart3dCalls = () => calledWith("chart3d");

beforeEach(() => {
  clearJieqiYearCache();
  resetStudioPreferencesForTest();
  state.tauri = true;
  state.universal.mockReset();
  state.chartNative.mockReset();
  localStorage.clear();
  state.universal.mockImplementation(async (cmd: string, payload: any) => {
    if (cmd === "jieqi/year") return JIEQI_YEAR_RESPONSE;
    if (cmd === "chart3d") {
      if (payload.date === "2026-09-23") throw Error("原生 chart3d 连接失败（夹具）");
      return chart3dResponse(String(payload.date ?? ""), String(payload.time ?? ""));
    }
    if (cmd === "jieqi/season-real-swiss") {
      const term = String(payload?.term ?? "");
      // 立春：新原生二进制（端点已回传 bodies/orbits）
      if (term === "立春") return seasonResponse(term, { with3d: true });
      // 春分 / 秋分：星盘未附带 3D 数据，按需请求 chart3d
      return seasonResponse(term, { with3d: false });
    }
    throw Error("unexpected live Rust op " + cmd);
  });
});

const openTab = (name: string) => {
  const term = name.slice(0, 2);
  if (screen.getByRole("combobox", { name: "选择节气" }).getAttribute("data-value") !== term) chooseSelectOption("选择节气", term);
  fireEvent.click(screen.getByRole("tab", { name: name.slice(2) }));
};

describe("分至 3D 盘 · 原生可用（端点已回传真实 bodies/orbits）", () => {
  it("3D 场景用本节气真实天体与轨道渲染，默认展示简明导览并可切专业 5 页签查看真实 JD/相位/坐标表，且不重复请求 chart3d", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(calledWith("jieqi/year").length).toBe(1));

    openTab("立春3D盘");

    // SpaceChart 真渲染（不是占位）：地心三维星图
    await waitFor(() =>
      expect(screen.getByRole("img", { name: /三维星图 · 地心/ })).toBeTruthy(),
    );
    expect(container.querySelector(".three-view-box")).toBeTruthy();

    // 默认简明节气：右侧呈现 3D 节气天象白话导览舱，展示真实太阳坐标与可点击飞镜天体列表
    const plainDeck = screen.getByTestId("fenzhi-plain-space-deck");
    expect(plainDeck.closest(".fenzhi-inspector")).toBeTruthy();
    expect(plainDeck.textContent).toContain("315.00°");
    expect(plainDeck.textContent).toContain("10 项");
    const bodyList = within(plainDeck).getByRole("list", { name: "3D 可聚焦天体列表" });
    const sunFocusBtn = within(bodyList).getByRole("button", { name: /太阳/ });
    fireEvent.click(sunFocusBtn);
    expect(sunFocusBtn).toHaveAttribute("aria-pressed", "true");

    // 切换专业分至：完整 5 页签（信息 / 相位 / 行星 / 希腊点 / 显示）与可点击坐标表 10 行
    fireEvent.click(within(plainDeck).getByRole("button", { name: "切换专业分至" }));

    const tableView = screen.getByRole("table", { name: "天体空间坐标" });
    expect(tableView.querySelectorAll("tbody tr")).toHaveLength(10);

    // 信息页签：真实儒略日（Result.sourceJD）与天体数/轨道数
    const info = screen.getByRole("tabpanel", { name: "信息" });
    expect(info.getAttribute("data-space-pane")).toBe("info");
    expect(info).toHaveTextContent("基本信息");
    expect(info.closest(".fenzhi-inspector")).toBeTruthy();
    expect(container.querySelectorAll(".xy-workbench")).toHaveLength(1);
    expect(info.textContent).toContain("2461075.334028");
    expect(info.textContent).toContain("10 项");
    expect(info.textContent).toContain("1 条星历采样轨道");
    expect(info.textContent).toContain("native-swiss-ephemeris");
    expect(info.textContent).toContain("地心");

    // 行星页签：真实字段照实（黄经换算星座/度数）
    const planetsTab = within(screen.getByRole("tablist", { name: "3D 星盘页签" }));
    fireEvent.click(planetsTab.getByRole("tab", { name: "行星" }));
    const cards = document.querySelectorAll('[aria-label^="行星卡 "]');
    expect(cards.length).toBe(10);
    expect(within(screen.getByLabelText("行星卡 Sun")).getByText(/315\.0000/)).toBeTruthy();

    // 相位页签：分至端点的 normalAsp（按星体分组）已归一后照实展示
    fireEvent.click(planetsTab.getByRole("tab", { name: "相位" }));
    const aspectTable = screen.getByRole("table", { name: "3D 星盘相位表" });
    expect(aspectTable.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(aspectTable.textContent).toContain("冲相 180°");
    expect(aspectTable.textContent).toContain("0.35°");

    fireEvent.click(planetsTab.getByRole("tab", { name: "显示" }));
    expect(screen.getByRole("slider", { name: "摄像机视野" })).toHaveValue("45");

    // 不重复请求：端点已带 bodies，就不该再打一次 chart3d
    expect(chart3dCalls()).toHaveLength(0);
  });
});

describe("分至 3D 盘 · 星盘端点无 bodies 时按需请求 chart3d", () => {
  it("用本节气真实交节时刻调 chart3d，并把返回的真实 bodies/jd 交给 SpaceChart", async () => {
    render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(calledWith("jieqi/year").length).toBe(1));

    openTab("春分3D盘");

    await waitFor(() =>
      expect(chart3dCalls().length).toBe(1),
    );
    expect(chart3dCalls()[0][1]).toEqual(expect.objectContaining({
      date: "2026-03-20", time: "17:45:00", zone: "+08:00",
      options: { center: "geo", orbitSamples: 74 },
    }));

    await waitFor(() =>
      expect(screen.getByRole("img", { name: /三维星图 · 地心/ })).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "切换专业分至" }));
    const info = screen.getByRole("tabpanel", { name: "信息" });
    expect(info.textContent).toContain("2461119.906250");
    expect(info.textContent).toContain("3 项");
    expect(
      screen.getByRole("table", { name: "天体空间坐标" }).querySelectorAll("tbody tr"),
    ).toHaveLength(3);
  });

  it("手机在同一个分至抽屉中切换视图、双模式并查看天球资料", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(max-width: 767px)", media: query,
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const { container, unmount } = render(<FenZhiJieQiBoard />);
    try {
      await screen.findByRole("button", { name: "打开春分星盘" });
      fireEvent.click(screen.getByRole("button", { name: "打开春分星盘" }));
      fireEvent.click(screen.getByRole("button", { name: "分至视图" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "分至视图" })).getByRole("tab", { name: "3D盘" }));
      await waitFor(() => expect(container.querySelector(".three-canvas-holder")).toBeInTheDocument());
      const canvas = container.querySelector(".three-canvas-holder");
      // 手机 3D 画布下方展示精要摘要条
      expect(screen.getByLabelText("3D 天球精要摘要")).toBeVisible();
      const sheet = screen.getByRole("dialog", { name: "分至视图与资料" });
      expect(within(sheet).getByRole("combobox", { name: "选择节气" })).toHaveTextContent("春分");
      // 抽屉内一键切专业模式查看 5 页签与显示滑块
      fireEvent.click(within(sheet).getByRole("radio", { name: "专业" }));
      const tabs = within(sheet).getByRole("tablist", { name: "3D 星盘页签" });
      fireEvent.click(within(tabs).getByRole("tab", { name: "显示" }));
      expect(within(sheet).getByRole("slider", { name: "摄像机视野" })).toBeVisible();
      fireEvent.click(within(sheet).getByRole("button", { name: "查看盘面" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "分至视图与资料" })).toHaveFocus());
      expect(document.querySelectorAll(".xy-mobile-workbench-dock")).toHaveLength(1);
      expect(container.querySelector(".three-canvas-holder")).toBe(canvas);
    } finally {
      unmount();
      vi.unstubAllGlobals();
    }
  });

  it("同一节气在 星盘/宿盘/3D盘 之间来回切换不重复打 chart3d（按交节时刻 memo）", async () => {
    render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(calledWith("jieqi/year").length).toBe(1));

    openTab("春分3D盘");
    await waitFor(() => expect(chart3dCalls().length).toBe(1));

    openTab("春分星盘");
    openTab("春分3D盘");
    await waitFor(() =>
      expect(screen.getByRole("img", { name: /三维星图 · 地心/ })).toBeTruthy(),
    );
    expect(chart3dCalls()).toHaveLength(1);
  });
});

describe("分至 3D 盘 · 缺数据/失败一律显式，不画假场景", () => {
  it("网页本地服务不可达：显式失败，不渲染任何 3D 场景", async () => {
    state.tauri = false;
    state.universal.mockImplementation(async (cmd: string) => {
      if (cmd === "jieqi/year") return JIEQI_YEAR_RESPONSE;
      if (cmd === "jieqi/season-real-swiss") throw Error("季节盘服务不可达（夹具）");
      throw Error("unexpected " + cmd);
    });
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(screen.getByRole("tab", { name: "3D盘" })).toBeTruthy());

    openTab("春分3D盘");

    await waitFor(() =>
      expect(
        screen.getByRole("alert").textContent?.includes("季节盘服务不可达"),
      ).toBe(true),
    );
    expect(screen.queryByRole("img", { name: /三维星图/ })).toBeNull();
    expect(container.querySelector(".three-view-box")).toBeNull();
    expect(chart3dCalls()).toHaveLength(0);
  });

  it("chart3d 兜底失败：显式给出失败原因，仍不渲染假场景", async () => {
    const { container } = render(<FenZhiJieQiBoard />);
    await waitFor(() => expect(calledWith("jieqi/year").length).toBe(1));

    openTab("秋分3D盘");

    await waitFor(() => expect(chart3dCalls().length).toBe(1));
    await waitFor(() =>
      expect(screen.getByText(/三维天象加载暂未完成/)).toBeTruthy(),
    );
    expect(screen.getByText(/原生 chart3d 连接失败（夹具）/)).toBeTruthy();
    expect(screen.queryByRole("img", { name: /三维星图/ })).toBeNull();
    expect(container.querySelector(".three-view-box")).toBeNull();
    expect(screen.queryByRole("table", { name: "天体空间坐标" })).toBeNull();
  });
});
