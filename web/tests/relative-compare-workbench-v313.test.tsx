import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { RelativeComparePanel } from "../src/renderers/relative/RelativeComparePanel";
import { writePlanetHouseInfo } from "../src/renderers/astroSettings/planetHouseInfoStore";
import { writeAstroMeaning } from "../src/renderers/astroSettings/astroMeaningStore";
import { updateChartDisplay, DISPLAY_ASPECTS } from "../src/renderers/astroSettings/chartDisplayStore";

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

const partners = {
  a: { name: "甲", date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119 },
  b: { name: "乙", date: "1987-03-15", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119 },
};
const result = { score: 50, raw: {
  inner: { chart: { objects: [{ id: "Sun", lon: 280, house: "House1", ruleHouses: ["House1"] }, { id: "Pholus", lon: 42 }], houses: [{ id: "House1", lon: 20 }] } },
  outer: { chart: { objects: [{ id: "Moon", lon: 10, house: "House3", ruleHouses: ["House2"] }, { id: "Pholus", lon: 50 }], houses: [{ id: "House1", lon: 30 }] } },
  inToOutAsp: [{ id: "Sun", objects: [{ id: "Moon", aspect: 90, delta: 0.125 }] }, { id: "Mercury", objects: [] }],
  outToInAsp: [{ id: "Moon", objects: [{ id: "Sun", aspect: 90, delta: 0.125 }] }],
  inToOutAnti: [{ idA: "Sun", idB: "Moon", delta: 0.2 }], outToInAnti: [],
  inToOutCAnti: [], outToInCAnti: [],
  inToOutMidpoint: {
    Sun: [{ midpoint: { idA: "Moon", idB: "Venus", lon: 10 }, aspect: 0, delta: 0.3 }],
    Mercury: [{ midpoint: { idA: "Moon", idB: "Venus", lon: 10 }, aspect: 0, delta: 0.4 }],
    Pholus: [{ midpoint: { idA: "Moon", idB: "Venus", lon: 10 }, aspect: 0, delta: 0.5 }],
  },
  outToInMidpoint: {},
} };

describe("比较盘方向与信息页", () => {
  it("手机缺少双方资料时仍能打开资料入口", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<RelativeComparePanel referenceLayout mobileSettings={<button type="button">选择双方</button>} />);
    expect(screen.getByRole("status")).toHaveTextContent(/请先补充两张完整出生档案/);
    const sheet = screen.getByRole("dialog", { name: "比较盘" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(within(sheet).getByRole("button", { name: "选择双方" })).toBeVisible();
  });
  it("手机首屏显示双轮盘，map-sheet 参数和各方向的判读在抽屉中保留", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<RelativeComparePanel partners={partners} result={result} referenceLayout
      mobileSettings={<label>备注<input aria-label="比较盘备注" defaultValue="初始" /></label>} />);
    expect(screen.getByRole("img", { name: "比较盘：内圈乙，外圈甲" })).toBeVisible();
    const sheet = screen.getByRole("dialog", { name: "比较盘" });
    expect(sheet).toHaveAttribute("data-snap-point", "74px");
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    let info = within(sheet).getByRole("tablist", { name: "比较盘信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "中点" }));
    expect(within(sheet).getByRole("group", { name: "甲 太阳的中点" })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "乙" }));
    expect(screen.getByRole("img", { name: "比较盘：内圈甲，外圈乙" })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    info = within(sheet).getByRole("tablist", { name: "比较盘信息" });
    expect(within(info).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "甲" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    expect(within(sheet).getByRole("tablist", { name: "比较盘信息" }).querySelector('[role="tab"][aria-selected="true"]')).toHaveTextContent("中点");
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    fireEvent.change(within(sheet).getByRole("textbox", { name: "比较盘备注" }), { target: { value: "保留" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(within(sheet).getByRole("textbox", { name: "比较盘备注" })).toHaveValue("保留");
  });
  it("甲页以乙为内圈、甲为外圈，三页使用对应方向的严格数据；乙页互换", () => {
    render(<RelativeComparePanel partners={partners} result={result} referenceLayout />);
    const wheel = screen.getByRole("img", { name: "比较盘：内圈乙，外圈甲" });
    expect(wheel.querySelector('[data-chart="乙"][data-body="Moon"]')).toHaveAttribute("data-longitude", "10.000000");
    expect(wheel.querySelector('[data-chart="甲"][data-body="Sun"]')).toHaveAttribute("data-longitude", "280.000000");
    expect(wheel.querySelector('[data-body="Pholus"]')).toBeNull();
    const info = screen.getByRole("tablist", { name: "比较盘信息" });
    const aspectTab = within(info).getByRole("tab", { name: "相位" });
    const infoPanel = screen.getByRole("tabpanel", { name: "相位" });
    expect(aspectTab.getAttribute("aria-controls")).toBe(infoPanel.id);
    expect(infoPanel).toHaveAttribute("aria-labelledby", aspectTab.id);
    expect(screen.getByText(/误差0\.125/)).toBeTruthy();
    expect(screen.queryByText(/无严格相位/)).toBeNull();
    fireEvent.click(within(info).getByRole("tab", { name: "映点" }));
    expect(screen.getByText(/误差0\.2/)).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "中点" }));
    expect(screen.getByText(/误差0\.3/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "乙" }));
    expect(screen.getByRole("img", { name: "比较盘：内圈甲，外圈乙" })).toBeTruthy();
  });

  it("两张盘各绘制内圈本命相位，并响应相位显示开关", () => {
    const a = { chart: { objects: [{ id: "Sun", lon: 280 }, { id: "Mercury", lon: 220 }], houses: [{ id: "House1", lon: 20 }] },
      aspects: { normalAsp: { Sun: { Applicative: [{ id: "Mercury", asp: 60, orb: 0.2 }] } } } };
    const b = { chart: { objects: [{ id: "Moon", lon: 10 }, { id: "Venus", lon: 130 }], houses: [{ id: "House1", lon: 30 }] },
      aspects: { normalAsp: { Moon: { Separative: [{ id: "Venus", asp: 120, orb: 0.1 }] } } } };
    render(<RelativeComparePanel partners={partners} result={{ ...result, raw: { ...result.raw, inner: a, outer: b } }} referenceLayout />);
    let wheel = screen.getByRole("img", { name: "比较盘：内圈乙，外圈甲" });
    expect(wheel.querySelector('[data-natal-aspect="Moon:Venus:120"]')).toBeTruthy();
    expect(wheel.querySelector('[data-natal-aspect="Sun:Mercury:60"]')).toBeNull();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "乙" }));
    wheel = screen.getByRole("img", { name: "比较盘：内圈甲，外圈乙" });
    expect(wheel.querySelector('[data-natal-aspect="Sun:Mercury:60"]')).toBeTruthy();
    expect(wheel.querySelector('[data-natal-aspect="Moon:Venus:120"]')).toBeNull();
    act(() => updateChartDisplay(DISPLAY_ASPECTS, false));
    expect(wheel.querySelector('[data-natal-aspect]')).toBeNull();
  });

  it("响应共享星体显示设置，隐藏未选星体", () => {
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Sun"]));
    render(<RelativeComparePanel partners={partners} result={result} referenceLayout />);
    const wheel = screen.getByRole("img", { name: "比较盘：内圈乙，外圈甲" });
    expect(wheel.querySelector('[data-body="Sun"]')).toBeTruthy();
    expect(wheel.querySelector('[data-body="Moon"]')).toBeNull();
  });

  it("中点只列参考端指定且当前勾选的主体；相位与映点不受星体勾选影响", () => {
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Sun", "Pholus"]));
    render(<RelativeComparePanel partners={partners} result={result} referenceLayout />);
    const info = screen.getByRole("tablist", { name: "比较盘信息" });
    expect(screen.getByText(/误差0\.125/)).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "映点" }));
    expect(screen.getByText(/误差0\.2/)).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "中点" }));
    expect(screen.getByText(/误差0\.3/)).toBeTruthy();
    expect(screen.queryByText(/误差0\.4/)).toBeNull();
    expect(screen.queryByText(/误差0\.5/)).toBeNull();
    localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(["Mercury", "Pholus"]));
    fireEvent(window, new Event("xuanyu:astro-visible-stars-changed"));
    expect(screen.queryByText(/误差0\.3/)).toBeNull();
    expect(screen.getByText(/误差0\.4/)).toBeTruthy();
    expect(screen.queryByText(/误差0\.5/)).toBeNull();
  });
  it("参考信息栏以对象符号展示双方相位、宫位资料和释义", () => {
    render(<RelativeComparePanel partners={partners} result={result} referenceLayout />);
    const group = screen.getByRole("group", { name: "甲 太阳的相位" });
    expect(within(group).getByRole("img", { name: "太阳" })).toBeVisible();
    expect(within(group).getByRole("img", { name: "刑" })).toBeVisible();
    expect(within(group).getByRole("img", { name: "月亮" })).toBeVisible();
    expect(within(group).getByText(/误差0\.125/)).toBeVisible();
    expect(screen.queryByRole("group", { name: "甲 水星的相位" })).toBeNull();
    expect(screen.queryByText("主体")).toBeNull();

    act(() => writePlanetHouseInfo(true));
    expect(within(group).getByText("(1th; 1R)")).toBeVisible();
    expect(within(group).getByText("(3th; 2R)")).toBeVisible();
    act(() => writeAstroMeaning(true));
    fireEvent.focus(within(group).getByRole("button", { name: "太阳释义" }));
    expect(screen.getByRole("tooltip")).toHaveTextContent("太阳");
  });

  it("每个方向记住自己的信息页，缺失页签时回到相位", () => {
    const view = render(<RelativeComparePanel partners={partners} result={result} referenceLayout />);
    let info = screen.getByRole("tablist", { name: "比较盘信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "中点" }));
    expect(screen.getByRole("group", { name: "甲 太阳的中点" })).toBeVisible();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "乙" }));
    info = screen.getByRole("tablist", { name: "比较盘信息" });
    expect(within(info).getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "乙 月亮的相位" })).toBeVisible();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "双盘切换" })).getByRole("radio", { name: "甲" }));
    info = screen.getByRole("tablist", { name: "比较盘信息" });
    expect(within(info).getByRole("tab", { name: "中点" })).toHaveAttribute("aria-selected", "true");
    const missing = { ...result, raw: { ...result.raw, inToOutMidpoint: undefined, inToOutAnti: undefined } };
    view.rerender(<RelativeComparePanel partners={partners} result={missing} referenceLayout />);
    expect(within(screen.getByRole("tablist", { name: "比较盘信息" })).queryByRole("tab", { name: "中点" })).toBeNull();
    expect(within(screen.getByRole("tablist", { name: "比较盘信息" })).queryByRole("tab", { name: "映点" })).toBeNull();
    expect(screen.getByRole("group", { name: "甲 太阳的相位" })).toBeVisible();
  });

});
