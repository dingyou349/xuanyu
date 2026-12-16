import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()), calculateChartNative,
}));

/** 原版金标盘：2000/1/1 12:00 +08:00，lat=39，lon=116（houseframes.py 实算）。 */
const REAL_CHART = {
  kind: "astrology",
  name: "六宫框 UI 金标",
  params: {
    date: "2000/1/1",
    time: "12:00:00",
    zone: "+08:00",
    lat: 39,
    lon: 116,
  },
  result: {
    params: { lat: 39, lon: 116, hsys: 0 },
    chart: {
      date: {
        date: { jdn: 2451545 },
        time: { value: 12 },
        utcoffset: { value: 8 },
        jd: 2451544.666666667,
      },
      geo: { lat: 39, lon: 116 },
      houses: [],
      objects: [
        { id: "Sun", lon: 280.02911295600705, sign: "Capricorn", signlon: 10.029112956007053 },
        { id: "Moon", lon: 219.30803516721312, sign: "Scorpio", signlon: 9.308035167213122 },
        { id: "North Node", lon: 125.05829715315349 },
        { id: "Asc", lon: 10.25388136366061, ra: 6.67486782524134, decl: 39 },
        { id: "MC", lon: 275.62626709832205, ra: 276.12852311452855 },
      ],
    },
  },
};

// 原版 houseframes.py 对同一出生资料返回的子午局宫头。
const meridianCusps = [6.67486782524134, 38.50643540604605, 67.90133619375376,
  95.62626709832205, 123.8120978770412, 154.25013463549578, 186.67486782524134,
  218.50643540604605, 247.90133619375376, 275.62626709832205, 303.8120978770412,
  334.2501346354958];
const equalFrame = (first: number) => ({
  cusps: Array.from({ length: 12 }, (_, index) => (first + index * 30) % 360), equal: true,
});
const QUANT = { result: { tnp: [], houseFrames: { frames: {
  meridian: { cusps: meridianCusps, equal: false },
  ascendant: equalFrame(10.25388136366061), sun: equalFrame(280.02911295600705 - 90),
  moon: equalFrame(219.30803516721312 + 90), node: equalFrame(125.05829715315349),
  earth: equalFrame(180),
} } } };

describe("AuxiliaryChartBoard · 六宫框真实算法 UI", () => {
  beforeEach(() => {
    sessionStorage.clear(); localStorage.clear(); calculateChartNative.mockReset();
    resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
    writeAstroWheelVisualStyle("classical");
    saveUranianDisplay({ school: "classic", showHouseFrames: true });
    calculateChartNative.mockImplementation(async ({ kind }: any) => kind === "germany" ? QUANT : REAL_CHART);
  });
  it("渲染六框选择、真实子午局轮盘与落宫表（无未移植占位）", async () => {
    render(<AuxiliaryChartBoard chart={REAL_CHART as any} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));

    await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    fireEvent.click(screen.getByRole("combobox", { name: "六宫框选择" }));
    for (const label of ["子午局", "上升局", "太阳局", "月亮局", "交点局", "地球局"]) {
      expect(await screen.findByRole("option", { name: label })).toBeEnabled();
    }
    fireEvent.click(screen.getByRole("option", { name: "子午局" }));
    // 默认子午局：真实轮盘 + 三大圈轴点 + 原版落宫表。
    expect(screen.getByRole("img", { name: "子午局六宫框轮盘" })).toBeInTheDocument();
    const wheel=screen.getByRole("img", {name:"子午局六宫框轮盘"});
    expect(wheel.querySelector("circle")?.getAttribute("stroke")).toBe("var(--theme-ring-stroke, #C6A772)");
    expect(wheel).toHaveAttribute("data-reference-palette", "true");
    expect(wheel.querySelector('[data-natal-glyph="Sun"]')).toHaveAttribute("data-planet-id", "Sun");
    expect(wheel.querySelector('[data-natal-point="Sun"] [data-meaning-sign="Capricorn"]')).toHaveAttribute("data-zodiac-sign", "Capricorn");
    const horizon = within(screen.getByText("地平圈").parentElement!);
    const meridian = within(screen.getByText("子午圈").parentElement!);
    expect(horizon.getByLabelText("白羊座 10°15′").querySelector('[data-zodiac-sign="Aries"]')).toBeInTheDocument();
    expect(horizon.getByLabelText("天秤座 10°15′").querySelector('[data-zodiac-sign="Libra"]')).toBeInTheDocument();
    expect(meridian.getByLabelText("摩羯座 5°38′").querySelector('[data-zodiac-sign="Capricorn"]')).toBeInTheDocument();
    expect(meridian.getByLabelText("巨蟹座 5°38′").querySelector('[data-zodiac-sign="Cancer"]')).toBeInTheDocument();
    expect(screen.getByText("卯酉圈")).toBeVisible();
    expect(screen.getByText("东点")).toBeVisible();

    const table = within(screen.getByRole("tabpanel", { name: "六宫框" })).getByRole("table");
    const sunRow = within(table).getByText("太阳").closest("tr")!;
    // 原版金标：子午局太阳落 10 宫（角宫）。
    expect(sunRow.textContent).toContain("10");
    expect(within(sunRow).getByTitle("角宫（1/4/7/10）")).toBeVisible();
    const moonRow = within(table).getByText("月亮").closest("tr")!;
    expect(moonRow.textContent).toContain("8");
    const ascRow = within(table).getByText("上升").closest("tr")!;
    expect(ascRow.textContent).toContain("1");

    expect(screen.queryByText("落宫/角宫未移植")).toBeNull();
    expect(within(table).getByRole("columnheader", { name: "落宫" })).toBeVisible();
  });

  it("切换太阳局后轮盘与落宫表按真实等宫重算", async () => {
    render(<AuxiliaryChartBoard chart={REAL_CHART as any} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    fireEvent.click(screen.getByRole("combobox", { name: "六宫框选择" }));
    const option = await screen.findByRole("option", { name: "太阳局" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);

    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toBeInTheDocument();
    const table = within(screen.getByRole("tabpanel", { name: "六宫框" })).getByRole("table");
    const sunRow = within(table).getByText("太阳").closest("tr")!;
    expect(sunRow.textContent).toContain("4"); // 太阳局定义：☉ 落 4 宫
    const moonRow = within(table).getByText("月亮").closest("tr")!;
    expect(moonRow.textContent).toContain("1"); // 原版金标
  });

  it("缺经纬度时提示补全出生资料，且不发送排盘请求", () => {
    const partial = {
      kind: "astrology",
      params: { date: "2000/1/1", time: "12:00:00", zone: "+08:00" },
      result: {
        chart: {
          objects: [{ id: "Sun", lon: 280.02911295600705, sign: "Capricorn" }],
        },
      },
    };
    render(<AuxiliaryChartBoard chart={partial as any} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));

    const panel = screen.getByRole("tabpanel", { name: "六宫框" });
    expect(within(panel).getByRole("status")).toHaveTextContent("出生日期、时间、时区和经纬度");
    expect(within(panel).queryByRole("img")).toBeNull();
    expect(within(panel).queryByRole("table")).toBeNull();
    expect(calculateChartNative).not.toHaveBeenCalled();
    expect(screen.queryByText("落宫/角宫未移植")).toBeNull();
  });
});
