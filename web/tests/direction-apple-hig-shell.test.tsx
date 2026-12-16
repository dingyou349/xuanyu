import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TestDirectionBoard } from "./support/directionRadixFixture";
import { AstroPrimaryDirectionTable } from "../src/direction/AstroPrimaryDirectionTable";
import { AstroReturnTimelineOriginalPanel } from "../src/direction/AstroReturnTimelineOriginalPanel";

const nativeMock = vi.hoisted(() => ({
  invoke: vi.fn(),
  predictive: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: nativeMock.invoke,
  calculateChartNative: vi.fn(),
}));

vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({
  invokeAstroPredictiveNative: nativeMock.predictive,
}));

const BASE_PARAMS = {
  date: "1990/01/01",
  time: "12:00:00",
  zone: "+08:00",
  lat: "39n54",
  lon: "116e24",
  cityName: "北京",
  hsys: 1,
  zodiacal: 0,
};

const BASE_CHART: any = {
  id: "direction-hig-test-chart",
  kind: "astrology",
  name: "测试命盘",
  params: BASE_PARAMS,
  result: {
    chart: {
      objects: [
        { id: "Sun", lon: 280.5 },
        { id: "Moon", lon: 120.2 },
        { id: "Asc", lon: 95.0 },
        { id: "MC", lon: 5.0 },
      ],
      houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: (95 + i * 30) % 360 })),
    },
  },
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  nativeMock.invoke.mockReset().mockResolvedValue({
    pdlist: [[8.4, "N_Sun_0", "N_Mercury_0", "Z", "1998-05-29 12:00:00"]],
    count: 1,
    projection: "ptolemy",
    limitations: [],
  });
  nativeMock.predictive.mockReset().mockResolvedValue({ rows: [] });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("星运工作台 Apple HIG 顶置上下文栏与左侧可折叠导航", () => {
  it("渲染 44px 上下文栏、本命基准胶囊直改、✨ 追问入口与可折叠左侧导航（持久化）", async () => {
    const oracleEvents: CustomEvent[] = [];
    const onOracle = (e: Event) => oracleEvents.push(e as CustomEvent);
    window.addEventListener("xuanyu:oracle-ask", onOracle);

    try {
      render(<TestDirectionBoard chart={BASE_CHART} />);
      const ctxBar = screen.getByRole("region", { name: "星运上下文栏" });
      expect(ctxBar).toBeInTheDocument();
      expect(within(ctxBar).getByText("主限法")).toBeInTheDocument();

      // 本命基准胶囊包含档案名、时间、城市，点击直接打开编辑弹窗
      const radixBtn = within(ctxBar).getByRole("button", { name: "查看或编辑本命基准" });
      expect(radixBtn).toHaveTextContent("测试命盘");
      expect(radixBtn).toHaveTextContent("北京");
      fireEvent.click(radixBtn);
      expect(screen.getByRole("dialog", { name: "设定星运本命基准盘" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "关闭本命基准编辑器" }));

      // 左侧导航直接平铺全部 33 项（无分类头、无重复常用速达），主限法居首、常用技法紧随其后
      const rail = screen.getByRole("complementary", { name: "星运技法导航" });
      const railTabs = within(rail).getAllByRole("tab");
      expect(railTabs).toHaveLength(33);
      expect(railTabs[0]).toHaveTextContent("主限法");
      expect(railTabs[1]).toHaveTextContent("流年法");
      expect(railTabs[railTabs.length - 1]).toHaveTextContent("时主轮转");
      expect(within(rail).queryByRole("group", { name: "常用推运速达" })).toBeNull();
      expect(within(rail).queryByText("核心主限与法达")).toBeNull();

      // 全部技法抽屉同样直接平铺展示 33 项，无分类标题
      fireEvent.click(within(rail).getByRole("button", { name: "更多星运技法" }));
      const sheetDialog = await screen.findByRole("dialog", { name: /全部星运推运技法/ });
      expect(within(sheetDialog).queryByText(/核心主限与法达/)).toBeNull();
      expect(within(sheetDialog).queryByRole("group", { name: "常用推运速达" })).toBeNull();
      fireEvent.click(within(sheetDialog).getByRole("button", { name: "关闭全部技法" }));

      // 收起与展开左侧导航，并持久化至 localStorage
      const collapseBtn = within(ctxBar).getByRole("button", { name: "收起星运技法栏" });
      expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
      fireEvent.click(collapseBtn);
      expect(rail).toHaveAttribute("data-collapsed", "true");
      expect(localStorage.getItem("xuanyu.direction.railCollapsed.v1")).toBe("1");

      const expandBtn = within(ctxBar).getByRole("button", { name: "展开星运技法栏" });
      expect(expandBtn).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(expandBtn);
      expect(rail).not.toHaveAttribute("data-collapsed");
      expect(localStorage.getItem("xuanyu.direction.railCollapsed.v1")).toBe("0");

      // 直接从上下文栏打开盘面样式抽屉
      fireEvent.click(within(ctxBar).getByRole("button", { name: "打开盘面显示与样式" }));
      expect(screen.getByRole("dialog", { name: "星盘设置" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "关闭抽屉" }));

      // 直接从上下文栏触发 ✨ 追问此运限
      fireEvent.click(within(ctxBar).getByRole("button", { name: "在灵枢中追问当前运限" }));
      expect(oracleEvents.length).toBeGreaterThanOrEqual(1);
    } finally {
      window.removeEventListener("xuanyu:oracle-ask", onOracle);
    }
  });
});

describe("主限法移动端 2 层精简头与筛选折叠", () => {
  it("手机端默认收起筛选条，点击「筛选」展开并展示生效计数徽标", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("767px") || query.includes("1023px"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));

    render(<AstroPrimaryDirectionTable chart={BASE_CHART} chartParams={BASE_PARAMS} />);
    await screen.findByRole("region", { name: "主限推运事件流卡片" });

    const strip = document.getElementById("pd-quick-filter-strip") as HTMLElement;
    expect(strip).toHaveAttribute("data-mobile-collapsed", "true");

    const filterToggle = screen.getByRole("button", { name: /筛选/ });
    expect(filterToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(filterToggle);
    expect(filterToggle).toHaveAttribute("aria-expanded", "true");
    expect(strip).not.toHaveAttribute("data-mobile-collapsed");
  });
});

describe("回归轴今年高亮标示", () => {
  it("在回归轴桌面表格中自动标注当前年份「今年」徽标与高亮行", async () => {
    const currentYear = new Date().getFullYear();
    nativeMock.predictive.mockResolvedValue({
      rows: [
        {
          year: currentYear,
          solarReturn: { datetime: `${currentYear}-01-01 09:30:00` },
          lunarReturn: { datetime: `${currentYear}-01-14 20:15:00` },
          solarAsc: { id: "Asc", lon: 45.2 },
          lunarAsc: { id: "Asc", lon: 185.6 },
        },
        {
          year: currentYear + 1,
          solarReturn: { datetime: `${currentYear + 1}-01-01 15:20:00` },
          lunarReturn: { datetime: `${currentYear + 1}-01-04 06:10:00` },
          solarAsc: { id: "Asc", lon: 135.0 },
          lunarAsc: { id: "Asc", lon: 275.4 },
        },
      ],
    });

    render(<AstroReturnTimelineOriginalPanel chart={BASE_CHART} chartParams={BASE_PARAMS} />);
    fireEvent.change(screen.getByLabelText("回归轴年数"), { target: { value: "2" } });

    const table = await screen.findByRole("table", { name: "太阳月亮返照时间轴" });
    await waitFor(() => {
      expect(within(table).getByText("今年")).toBeInTheDocument();
    });
    const currentRow = within(table).getByText("今年").closest("tr");
    expect(currentRow?.classList.contains("is-current-year")).toBe(true);
  });
});
