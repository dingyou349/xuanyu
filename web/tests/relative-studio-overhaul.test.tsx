import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({
  pc: vi.fn(),
  chart: vi.fn(),
  rpc: vi.fn(),
  recalculate: vi.fn(),
  ask: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  isTauri: () => false,
  pcOperation: api.pc,
  calculateChartNative: api.chart,
  invokeUniversalBackendRpc: api.rpc,
}));

vi.mock("../src/ai/oracleBridge", () => ({
  dispatchOracleAsk: api.ask,
}));

vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData }: any) => (
    <div aria-label="测试单轮盘">{chartData?.result?.chart?.objects?.[0]?.lon}</div>
  ),
}));

vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData }: any) => (
    <div aria-label="专业单盘信息舱">{chartData?.result?.chart?.objects?.[0]?.lon}</div>
  ),
}));

import { RelativeWorkbench } from "../src/renderers/relative/RelativeWorkbench";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { calculateAshtakoota } from "../src/platform/relative/ashtakoota";

const sampleObjects = (sunLon: number, moonLon: number, venusLon: number, ascLon: number) => [
  { id: "Sun", lon: sunLon, sign: "Aries", house: "House1" },
  { id: "Moon", lon: moonLon, sign: "Leo", house: "House5" },
  { id: "Venus", lon: venusLon, sign: "Libra", house: "House7" },
  { id: "Asc", lon: ascLon, sign: "Aries", house: "House1" },
];

const sampleBody = (sunLon: number) => ({
  params: { birth: "1990-01-01 12:00:00", zone: "+08:00" },
  chart: {
    objects: sampleObjects(sunLon, (sunLon + 120) % 360, (sunLon + 180) % 360, 10),
    houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })),
  },
  aspects: {
    normalAsp: {
      Sun: { Exact: [{ id: "Moon", asp: 120, orb: 0.25 }] },
    },
  },
});

const comparePayload = {
  inner: sampleBody(15),
  outer: sampleBody(135),
  inToOutAsp: [
    { id: "Sun", objects: [{ id: "Moon", aspect: 120, delta: 0.28 }] },
    { id: "Mars", objects: [{ id: "Venus", aspect: 90, delta: 0.41 }] },
  ],
  outToInAsp: [
    { id: "Moon", objects: [{ id: "Venus", aspect: 60, delta: 0.19 }] },
  ],
  inToOutAnti: [],
  outToInAnti: [],
  inToOutCAnti: [],
  outToInCAnti: [],
  inToOutMidpoint: {},
  outToInMidpoint: {},
};

const scorePayload = {
  score: 76.5,
  highlights: [
    { a: "Sun", b: "Moon", aspect: 120, orb: 0.28, impact: 4.5 },
    { a: "Venus", b: "Mars", aspect: 60, orb: 0.35, impact: 3.1 },
  ],
  challenges: [
    { a: "Mercury", b: "Saturn", aspect: 90, orb: 0.42, impact: -2.4 },
  ],
  aspects: [
    { a: "Sun", b: "Moon", aspect: 120, orb: 0.28, impact: 4.5 },
    { a: "Venus", b: "Mars", aspect: 60, orb: 0.35, impact: 3.1 },
    { a: "Mercury", b: "Saturn", aspect: 90, orb: 0.42, impact: -2.4 },
  ],
};

const baseChart = {
  kind: "synastry",
  name: "星澜",
  params: {
    name: "星澜",
    date: "1990-05-12",
    time: "10:30:00",
    zone: "+08:00",
    latitude: 31.23,
    longitude: 121.47,
    gender: "male",
    hsys: 1,
    zodiacal: 0,
    secondName: "清川",
    secondDate: "1992-09-18",
    secondTime: "15:20:00",
    secondZone: "+08:00",
    secondLatitude: 30.27,
    secondLongitude: 120.15,
    secondGender: "female",
    options: {
      secondName: "清川",
      secondDate: "1992-09-18",
      secondTime: "15:20:00",
      secondZone: "+08:00",
      secondLatitude: 30.27,
      secondLongitude: 120.15,
      secondGender: "female",
    },
  },
  result: {
    inner: sampleBody(15),
    outer: sampleBody(135),
  },
} as any;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  api.pc.mockImplementation(async ({ params }: any) => ({
    response: {
      ResultCode: 0,
      Result: params.relative === 2
        ? { inner: sampleBody(25), outer: sampleBody(145) }
        : sampleBody(75),
    },
  }));
  api.chart.mockImplementation(async ({ params }: any) => ({
    params,
    result: sampleBody(params.name === "马克斯盘B" ? 210 : 105),
  }));
  api.rpc.mockImplementation(async (endpoint: string, req: any) => {
    if (endpoint === "astroextra/ashtakoota") {
      return {
        ResultCode: 0,
        Result: {
          ...calculateAshtakoota(15, 135),
          maleSide: req.maleSide,
          ayanamsa: "Lahiri",
        },
      };
    }
    if (req?.method === "relative_compare") {
      return { ResultCode: 0, Result: comparePayload };
    }
    return { ResultCode: 0, Result: scorePayload };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("合盘板块旗舰双模式 Studio 重构", () => {
  it("默认进入简明合盘模式且参数侧栏收起；支持 1 键互换 A⇄B 立即重算", async () => {
    render(
      <RelativeWorkbench
        chart={baseChart}
        variant="synastry"
        onRecalculate={api.recalculate}
      />,
    );

    const shell = await screen.findByTestId("relative-studio-shell");
    expect(shell).toHaveAttribute("data-studio-mode", "plain");
    expect(screen.queryByRole("complementary", { name: "合盘设置" })).toBeNull();
    expect(await screen.findByTestId("relative-compare-plain-deck")).toBeVisible();
    expect(screen.getByRole("radio", { name: "星澜 影响 清川（内B外A）" })).toHaveAttribute("aria-checked", "true");

    // Clicking a plain contact card highlights the planet pair on the real comparison wheel
    const highlightBtn = screen.getByRole("button", { name: /星澜 · 太阳.*清川 · 月亮/ });
    fireEvent.click(highlightBtn);
    expect(highlightBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector('[data-highlighted-pair="Sun:Moon"]')).not.toBeNull();

    // 1-click A <-> B swap immediately triggers recalculation with swapped A/B params
    fireEvent.click(screen.getByRole("button", { name: "互换星盘A与星盘B" }));
    expect(api.recalculate).toHaveBeenCalledTimes(1);
    expect(api.recalculate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "清川",
        date: "1992-09-18",
        secondName: "星澜",
        secondDate: "1990-05-12",
      }),
      "清川",
    );

    // Switching to 专业合盘 reveals 3-tab Pro compare info & pin sidebar control
    fireEvent.click(screen.getByRole("radio", { name: "专业合盘" }));
    expect(screen.getByTestId("relative-studio-shell")).toHaveAttribute("data-studio-mode", "pro");
    expect(screen.getByRole("tablist", { name: "比较盘信息" })).toBeVisible();
    expect(screen.getByRole("button", { name: "固定参数栏" })).toBeVisible();
  });

  it("组合盘、影响盘、时空中点盘与马克斯盘均支持简明核心落位与专业全量信息切换", async () => {
    const view = render(<SynastryBoard chart={baseChart} variant="composite" />);
    const plainDeck = await screen.findByTestId("relative-composite-plain-deck");
    expect(plainDeck).toBeVisible();
    expect(screen.getByText("太阳（关系核心）")).toBeVisible();
    expect(plainDeck.querySelector('[data-planet-id="Sun"]')).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "切换专业合盘" }));
    expect(await screen.findByLabelText("专业单盘信息舱")).toBeVisible();

    // Switch back to Plain & verify Influence / TimeSpace / Marks
    fireEvent.click(screen.getByRole("radio", { name: "简明合盘" }));
    view.rerender(<SynastryBoard chart={baseChart} variant="davison" />);
    expect(await screen.findByTestId("relative-davison-plain-deck")).toBeVisible();

    view.rerender(<SynastryBoard chart={baseChart} variant="midpoint" />);
    expect(await screen.findByTestId("relative-midpoint-plain-deck")).toBeVisible();

    view.rerender(<SynastryBoard chart={baseChart} variant="marks" />);
    expect(await screen.findByTestId("relative-marks-plain-deck")).toBeVisible();
  });

  it("关系量化展示精密天文仪表盘与按真实相位归类的三维度卡片，切专业显示全量权重表", async () => {
    render(<SynastryBoard chart={baseChart} variant="scoring" />);
    expect(await screen.findByRole("img", { name: "关系量化总分 76.5（满分 100）" })).toBeVisible();
    const plainDeck = screen.getByTestId("relative-score-plain-deck");
    expect(plainDeck).toHaveTextContent("情感与共鸣");
    expect(plainDeck).toHaveTextContent("吸引与激情");
    expect(plainDeck).toHaveTextContent("沟通与步调");
    expect(screen.queryByRole("table", { name: "顺畅连接权重明细" })).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "专业合盘" }));
    expect(await screen.findByRole("table", { name: "顺畅连接权重明细" })).toBeVisible();
    expect(screen.getByRole("table", { name: "张力连接权重明细" })).toBeVisible();
  });

  it("八重合展示 36 分精密仪表盘、双恒星月亮星宿卡片与八维解读，切专业显示通行/传统对照表", async () => {
    render(<SynastryBoard chart={baseChart} variant="ashtakoota" />);
    const expected = calculateAshtakoota(15, 135);
    expect(await screen.findByRole("img", { name: `八重合总分 ${expected.total} / 36` })).toBeVisible();
    const plainDeck = screen.getByTestId("relative-ashtakoota-plain-deck");
    expect(plainDeck).toHaveTextContent("八维拆解");
    expect(screen.queryByRole("table", { name: "八重合评分表" })).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "专业合盘" }));
    expect(await screen.findByRole("table", { name: "八重合评分表" })).toBeVisible();
  });

  it("移动端 390px 显示盘下速览卡，点击展开完整解读抽屉并支持抽屉内切换简明/专业", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(<RelativeWorkbench chart={baseChart} variant="synastry" onRecalculate={api.recalculate} />);

    const summary = await screen.findByLabelText("比较盘关键速览");
    expect(summary).toBeVisible();
    fireEvent.click(within(summary).getByRole("button", { name: /展开完整解读/ }));

    const dialog = await screen.findByRole("dialog", { name: "比较盘判读" });
    expect(within(dialog).getByTestId("relative-compare-plain-deck")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("radio", { name: "专业" }));
    expect(within(dialog).getByRole("tablist", { name: "比较盘信息" })).toBeVisible();
  });
});
