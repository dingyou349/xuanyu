import React, { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { getQizhengMagneticDeclination, parseQizhengMagneticOffset } from "../src/renderers/qizheng/qizhengMagneticDeclination";
import { QiZhengPickReading } from "../src/renderers/qizheng/QiZhengPickReading";
import { pickStellarRing, QiZhengPickWheel } from "../src/renderers/qizheng/QiZhengPickWheel";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengVerticalWheel } from "../src/renderers/qizheng/QiZhengVerticalWheel";
import { boundedFloatingPosition, useBoundedFloating } from "../src/components/shared/floatingPosition";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { QiZhengKinSettings, resolveQizhengKinSettings, qizhengKinContractOptions } from "../src/renderers/qizheng/QiZhengKinSettings";

describe("天星择日磁偏", () => {
  it("手动磁偏接受参考端的东／西偏度分秒和十进制度数", () => {
    expect(parseQizhengMagneticOffset("5W30′00")).toBe(-5.5);
    expect(parseQizhengMagneticOffset("1 E 15'36")).toBeCloseTo(1.26);
    expect(parseQizhengMagneticOffset("−4.5")).toBe(-4.5);
    expect(parseQizhengMagneticOffset("")).toBeNull();
  });

  it.each([
    ["2000-01-15", 116.4, 39.9, -5.617462743816324, 2005, true],
    ["2004-04-22", -74, 40.7, -13.252256560619097, 2005, true],
    ["2009-01-01", 120, 30, -4.974912361323744, 2005, false],
    ["2010-01-01", 116.4, 39.9, -6.392608430052591, 2010, false],
    ["2015-07-01", 116.4, 39.9, -6.684412642778392, 2010, true],
    ["2018-01-01", 0, 90, -4.692030209733004, 2010, true],
    ["2018-01-01", 0, -90, -30.201275446007124, 2010, true],
  ])("复现参考年月和地点 %s / %s / %s", (date, longitude, latitude, expected, epoch, extrapolated) => {
    const result = getQizhengMagneticDeclination({ date, longitude, latitude });
    expect(result?.declination).toBeCloseTo(expected, 10);
    expect(result?.modelEpoch).toBe(epoch);
    expect(result?.extrapolated).toBe(extrapolated);
    expect(result?.outOfRange).toBe(false);
  });

  it("超出参考端范围时夹断，保留超期提示", () => {
    const result = getQizhengMagneticDeclination({ date: "2026-11-20", longitude: "116e24", latitude: "39n54" });
    expect(result?.declination).toBeCloseTo(-6.925149542764447, 10);
    expect(result?.clampedYear).toBe(2020);
    expect(result?.outOfRange).toBe(true);
    expect(result?.extrapolated).toBe(true);
    const ancient = getQizhengMagneticDeclination({ date: "-0500-01-01", longitude: 116.4, latitude: 39.9 });
    expect(ancient?.clampedYear).toBe(2000);
    expect(ancient?.outOfRange).toBe(true);
  });

  it("同月不同日使用相同模型，并拒绝缺失或越界的输入", () => {
    const input = { date: "2010/02/01", longitude: 0, latitude: 0 };
    expect(getQizhengMagneticDeclination(input)?.declination).toBe(getQizhengMagneticDeclination({ ...input, date: "2010-02-28" })?.declination);
    expect(getQizhengMagneticDeclination({ ...input, date: "2010-13-01" })).toBeNull();
    expect(getQizhengMagneticDeclination({ ...input, longitude: "" })).toBeNull();
    expect(getQizhengMagneticDeclination({ ...input, latitude: 91 })).toBeNull();
  });
});

describe("天星择日信息", () => {
  const data = {
    jdUt: 2461365.75,
    planets: [{ id: "Sun", label: "日", lonTropical: 0, lat: 0, speedLon: 1, retrograde: false, azimuth: 120, altitudeTrue: 20, altitudeAppa: 20.1 }],
    housesBySystem: { P: Array.from({ length: 12 }, (_, i) => i * 30) }, staticHousesBySystem: null, staticAsc: null, stellarLon: null,
    ascmc: { asc: 0, mc: 270 }, rise: { sunrise: "06:00", sunset: "18:00", moonrise: null, moonset: null },
    lifeDeg: 0, lifeJd: 2461365.5, sunAzimuthSpeedDegPerMin: 0.2, trueSolarTime: "14:00:00", equationOfTimeMin: 4,
  };

  it("展示已计算的择时、立命、升落与参考双列表", () => {
    render(<QiZhengPickReading electionData={data} transitParams={{ date: "2026-11-20", time: "14:05:00" }}
      election={{ eleLifeMode: "sunset", dynMode: "horizon", plate: "di" }} transitChart={{ chart: { objects: [{ id: "Sun", lon: 15.5 }] } }} />);
    expect(screen.getByText("2026-11-20 14:05:00")).toBeTruthy();
    expect(screen.getByText("日落立命 · 0.00°")).toBeTruthy();
    expect(screen.getByText("06:00 / 18:00")).toBeTruthy();
    expect(screen.getByText("14:00:00")).toBeTruthy();
    const row = screen.getByRole("row", { name: /日.*15戌30/ });
    expect(within(row).getByText("07辰山30")).toBeTruthy();
    expect(within(row).getByText("+20.00°")).toBeTruthy();
    expect(within(row).getByText("顺")).toBeTruthy();
  });

  it("黄道动盘使用所选宫头；逆行与地平下显示真实结果", () => {
    const { rerender } = render(<QiZhengPickReading electionData={data} election={{ hsys: "P", dynMode: "quick" }} />);
    expect(screen.getByText("07巽山30")).toBeTruthy();
    rerender(<QiZhengPickReading electionData={{ ...data, planets: [{ ...data.planets[0], retrograde: true, altitudeTrue: -1 }] }} election={{ hsys: "P", dynMode: "quick" }} />);
    expect(screen.getByText("逆")).toBeTruthy();
    expect(screen.getByText("−1.00°")).toBeTruthy();
  });

  it("请求中或失败时不保留旧盘，也不把缺失值显示为零", () => {
    const { rerender } = render(<QiZhengPickReading electionData={data} loading />);
    expect(screen.getByRole("status").textContent).toContain("计算中");
    expect(screen.queryByRole("table")).toBeNull();
    rerender(<QiZhengPickReading electionData={data} error="服务不可用" />);
    expect(screen.getByRole("alert").textContent).toContain("服务不可用");
    expect(screen.queryByRole("table")).toBeNull();
    rerender(<QiZhengPickReading electionData={{ ...data, lifeDeg: null, rise: {}, planets: [{ ...data.planets[0], azimuth: null, altitudeTrue: null } as any] }} />);
    expect(screen.queryByText("日出立命 · 0.00°")).toBeNull();
    expect(screen.queryByText("07子山30")).toBeNull();
    expect(screen.queryByText("+0.00°")).toBeNull();
  });
});

describe("天星择日静盘宫位与动盘", () => {
  const staticP = [10, 35, 60, 85, 110, 135, 160, 185, 210, 235, 260, 320];
  const staticK = [40, 60, 80, 100, 140, 160, 190, 220, 250, 280, 310, 340];
  const moving = [90, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60];
  const fixture = {
    staticHousesBySystem: { P: staticP, K: staticK }, housesBySystem: { P: moving, K: moving },
    lifeDeg: 90, planets: [{ id: "Sun", label: "日", lonTropical: 0, azimuth: 120, altitudeTrue: 20 }],
  };
  function angleOf(line: Element | null): number {
    expect(line).not.toBeNull();
    const x = Number(line!.getAttribute(line!.tagName === "circle" ? "cx" : "x1"));
    const y = Number(line!.getAttribute(line!.tagName === "circle" ? "cy" : "y1"));
    return Math.atan2(y, x) * 180 / Math.PI;
  }

  it("西占宫位格开关只控制宫线和编号，不改变真实动盘", () => {
    const { container, rerender } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={fixture} display={{ westernHouseGrid: true }} />);
    const marker = () => container.querySelector(".moira-pick-election-planets circle");
    const before = angleOf(marker());
    expect(container.querySelector(".moira-pick-western-houses")?.children.length).toBe(12);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={fixture} display={{ westernHouseGrid: false }} />);
    expect(container.querySelector(".moira-pick-western-houses")).toBeNull();
    expect([...container.querySelectorAll(".moira-pick-static-core text")].filter(node => /^\d+$/.test(node.textContent || ""))).toHaveLength(0);
    expect(angleOf(marker())).toBeCloseTo(before, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={fixture} display={{ westernHouseGrid: true }} />);
    expect(container.querySelector(".moira-pick-western-houses")?.children.length).toBe(12);
  });

  it("外圈度数可在罗盘数字和十二支之间切换，刻度不变", () => {
    const { container, rerender } = render(<QiZhengPickWheel election={{ degreeDisplay: "mountain" }} electionData={fixture} />);
    const tickLayer = () => container.querySelector(".moira-pick-degree-ticks")!;
    expect(tickLayer().querySelectorAll("line")).toHaveLength(360);
    expect([...tickLayer().querySelectorAll("text")].map(node => node.textContent)).toEqual(Array.from({ length: 24 }, (_, index) => String(index * 15)));
    rerender(<QiZhengPickWheel election={{ degreeDisplay: "zodiac" }} electionData={fixture} />);
    expect(tickLayer().querySelectorAll("line")).toHaveLength(360);
    expect([...tickLayer().querySelectorAll("text")].map(node => node.textContent)).toEqual(["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"]);
  });

  it("按静盘时刻和所选分宫制绘制宫界，缺静盘数据时才取动盘", () => {
    const { container, rerender } = render(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} election={{ hsys: "P" }} electionData={fixture} />);
    const grid = () => container.querySelector(".moira-pick-western-houses");
    expect(grid()?.children.length).toBe(12);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(35, 8);
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} election={{ hsys: "K" }} electionData={fixture} />);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(5, 8);
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} election={{ hsys: "P" }} electionData={{ ...fixture, staticHousesBySystem: null }} />);
    expect(angleOf(grid()?.children[0].querySelector("line") ?? null)).toBeCloseTo(-45, 8);
  });

  it("赤仪下以真实四轴映射宫头并在象限内插", () => {
    const axes = [{ id: "Asc", lon: 10, ra: 20 }, { id: "IC", lon: 100, ra: 112 }, { id: "Desc", lon: 190, ra: 200 }, { id: "MC", lon: 280, ra: 292 }];
    const regular = [10, 40, 70, 100, 130, 160, 190, 220, 250, 280, 310, 340];
    const { container } = render(<QiZhengPickWheel chart={{ displayCoord: "equatorial", objects: axes }} election={{ hsys: "P" }} electionData={{ ...fixture, staticHousesBySystem: { P: regular } }} />);
    const houses = container.querySelector(".moira-pick-western-houses")?.children;
    expect(angleOf(houses?.[0].querySelector("line") ?? null)).toBeCloseTo(25, 8);
    expect(angleOf(houses?.[1].querySelector("line") ?? null)).toBeCloseTo(-5.6666666667, 8);
  });

  it("按立命时刻结果旋转人事宫，零度也有效", () => {
    const { container, rerender } = render(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={fixture} />);
    const branch = (name: string) => container.querySelector(`[data-pick-branch="${name}"]`)?.textContent;
    expect(branch("未")).toContain("命宫");
    expect(branch("子")).not.toContain("命宫");
    const highlightedBranch = () => container.querySelector(".qizheng-life-sector")?.parentElement?.getAttribute("data-pick-branch");
    expect(highlightedBranch()).toBe("未");
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={{ ...fixture, lifeDeg: 0 }} />);
    expect(branch("戌")).toContain("命宫");
    expect(branch("未")).not.toContain("命宫");
    expect(highlightedBranch()).toBe("戌");
    rerender(<QiZhengPickWheel chart={{ displayCoord: "ecliptic" }} electionData={{ ...fixture, lifeDeg: null }} />);
    expect(highlightedBranch()).toBeUndefined();
  });

  it("黄道动盘使用动时宫头计算方位并遵守隐藏星曜", () => {
    const data = { ...fixture, housesBySystem: { P: Array.from({ length: 12 }, (_, i) => i * 30) } };
    const { container, rerender } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "horizon" }} electionData={data} />);
    const planet = () => container.querySelector(".moira-pick-election-planets circle");
    expect(angleOf(planet())).toBeCloseTo(-150, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={data} />);
    expect(angleOf(planet())).toBeCloseTo(-135, 8);
    rerender(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={data} display={{ hiddenPlanets: ["日"] }} />);
    expect(planet()).toBeNull();
  });

  it("黄道动盘缺少动时宫头时不编造等宫", () => {
    const { container } = render(<QiZhengPickWheel election={{ hsys: "P", dynMode: "quick" }} electionData={{ ...fixture, housesBySystem: null }} />);
    expect(container.querySelector(".moira-pick-election-planets circle")).toBeNull();
  });

  it("静盘星曜遵守黄赤仪和隐藏选项，只绘指定星集", () => {
    const chart = {
      displayCoord: "equatorial",
      objects: [{ name: "无标识对象", lon: 200, ra: 210 }, { id: "Sun", lon: 10, ra: 20 }, { id: "Purple Clouds", lon: 60, ra: 70 }, { id: "UnrelatedPoint", lon: 100, ra: 110 }],
    };
    const { container, rerender } = render(<QiZhengPickWheel chart={chart} electionData={fixture} />);
    const ring = () => container.querySelector(".moira-pick-birth-planets");
    expect(ring()?.children.length).toBe(2);
    expect(ring()?.textContent).toContain("炁");
    expect(angleOf(ring()?.children[0].querySelector("circle") ?? null)).toBeCloseTo(25, 8);
    rerender(<QiZhengPickWheel chart={chart} electionData={fixture} display={{ hiddenPlanets: ["日"] }} />);
    expect(ring()?.children.length).toBe(1);
    expect(ring()?.textContent).toContain("炁");
  });

  it("盘面缺宿度制宿界时采用择日端点的真实距星", () => {
    const stellarLon = Array.from({ length: 28 }, (_, i) => ({ name: `宿${i}`, lon: i * 11 + 3 }));
    const fromPan = pickStellarRing({}, { stellarLon });
    expect(fromPan[0]).toEqual({ name: "宿0", lon: 3, ra: 3 });
    expect(fromPan[27].lon).toBe(300);
    expect(pickStellarRing({ fixedStarSu28: stellarLon.map((item, i) => ({ ...item, ra: i * 12 + 1 })) }, { stellarLon })[0].ra).toBe(1);
  });

  it("盘角标明动盘时刻、真太阳时、升落和真实模式", () => {
    const { container } = render(<QiZhengPickWheel params={{ date: "1990-01-01", time: "12:00:00" }} transitParams={{ date: "2026-11-20", time: "14:05:00" }}
      election={{ hsys: "K", eleLifeMode: "sunset", dynMode: "quick" }}
      electionData={{ ...fixture, trueSolarTime: "14:00:00", rise: { sunrise: "06:00", sunset: "18:00" }, sunAzimuthSpeedDegPerMin: 0.2 }} />);
    const captions = container.querySelector(".moira-election-captions")?.textContent ?? "";
    for (const text of ["2026-11-20 14:05:00", "真太阳时：14:00:00", "日出:06:00 日落:18:00", "日落立命", "黄道动盘", "太阳分速 0.20度/分"]) {
      expect(captions).toContain(text);
    }
  });

  it("外圈 360° 刻度字全周正向不倒置，且点击动星与二十四山触发选中联动", () => {
    const onSelectTarget = vi.fn();
    const { container } = render(<QiZhengPickWheel election={{ degreeDisplay: "mountain", plate: "di" }} electionData={fixture} onSelectTarget={onSelectTarget} />);
    const degreeTexts = [...container.querySelectorAll(".moira-pick-degree-ticks text")];
    expect(degreeTexts).toHaveLength(24);
    for (const node of degreeTexts) {
      const match = (node.getAttribute("transform") || "").match(/rotate\(([-\d.]+)/);
      expect(match).not.toBeNull();
      const angle = Number(match![1]);
      expect(angle).toBeGreaterThan(-90.01);
      expect(angle).toBeLessThanOrEqual(90.01);
    }
    const dynStar = container.querySelector(".moira-pick-election-planets > g") as Element;
    expect(dynStar).toBeTruthy();
    fireEvent.click(dynStar);
    expect(onSelectTarget).toHaveBeenCalledWith(expect.objectContaining({ kind: "planet", id: "Sun", isElectionDynamic: true }));
    const mountain = container.querySelector(".moira-pick-mountain-rings > g[data-touch-tooltip-trigger='true']") as Element;
    expect(mountain).toBeTruthy();
    fireEvent.click(mountain);
    expect(onSelectTarget).toHaveBeenCalledWith(expect.objectContaining({ kind: "mountain", plateLabel: "地盘" }));
  });
});

describe("四种七政盘的悬浮释义与边界定位", () => {
  const chart = { objects: [{ id: "Sun", lon: 12, su28: "角", name: "日" }] };

  describe("四种七政盘的悬浮释义", () => {
    it("坐标与元素锚点在小视口和软键盘可见区内翻转、夹取", () => {
      expect(boundedFloatingPosition({ left: 780, right: 780, top: 580, bottom: 580 }, { width: 300, height: 250 },
        { width: 800, height: 600 }, { margin: 14, gapX: 16, gapY: 16, flipX: true, flipY: true })).toEqual({ left: 464, top: 314 });
      expect(boundedFloatingPosition({ left: 720, right: 740, top: 560, bottom: 580 }, { width: 300, height: 250 },
        { width: 390, height: 300, top: 40 }, { margin: 14, gapY: 8, flipY: true })).toEqual({ left: 76, top: 76 });
    });

    it.each([
      ["原盘", () => <QiZhengClassicWheel rootValue={{ chart }} />, ".classic-su28-grid > g"],
      ["果老", () => <QiZhengMoiraWheel rootValue={{ chart }} chart={chart} />, ".moira-hover-zone"],
      ["拣星", () => <QiZhengPickWheel rootValue={{ chart }} />, ".moira-hover-zone"],
      ["竖盘", () => <QiZhengVerticalWheel pan={{}} rootValue={{ chart }} />, ".qizheng-wheel-mansion-ring > g"],
    ])("%s保留打开、内容和离开关闭", (_name, renderWheel, selector) => {
      const { container } = render(renderWheel());
      const target = container.querySelector(selector);
      expect(target).not.toBeNull();
      fireEvent.mouseOver(target!, { clientX: 100, clientY: 100 });
      expect(screen.getByRole("tooltip").textContent?.length).toBeGreaterThan(2);
      fireEvent.mouseOut(target!, { relatedTarget: document.body });
      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  });

  it("side anchors measure their right edge and flip back around the element", () => {
    expect(boundedFloatingPosition({ left: 100, right: 200, top: 80, bottom: 110 }, { width: 160, height: 100 }, { width: 600, height: 400 }, { side: "right", gapX: 12, margin: 12, flipX: true })).toEqual({ left: 212, top: 80 });
    expect(boundedFloatingPosition({ left: 440, right: 540, top: 80, bottom: 110 }, { width: 160, height: 100 }, { width: 600, height: 400 }, { side: "right", gapX: 12, margin: 12, flipX: true })).toEqual({ left: 268, top: 80 });
  });

  it("container points stay inside both the real wheel and a resized viewport", () => {
    const width = window.innerWidth, height = window.innerHeight;
    Object.defineProperty(window, "innerWidth", { value: 800, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 600, configurable: true });
    const measure = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.dataset.testid === "floating-host"
        ? { left: 100, top: 50, right: 600, bottom: 450, width: 500, height: 400, x: 100, y: 50, toJSON() {} } as DOMRect
        : { left: 0, top: 0, right: 230, bottom: 210, width: 230, height: 210, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    function Wheel() {
      const host = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null);
      const position = useBoundedFloating(tip, { x: 470, y: 200 }, { margin: 12, gapX: 18, gapY: -30, flipX: true, flipY: true }, "content", host);
      return <div ref={host} data-testid="floating-host"><div ref={tip} data-testid="floating-tip" style={{ position: "absolute", ...position }} /></div>;
    }
    try {
      render(<Wheel />);
      expect(screen.getByTestId("floating-tip")).toHaveStyle({ left: "222px", top: "170px" });
      Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
      Object.defineProperty(window, "innerHeight", { value: 300, configurable: true });
      act(() => window.dispatchEvent(new Event("resize")));
      expect(screen.getByTestId("floating-tip")).toHaveStyle({ left: "48px", top: "20px" });
    } finally {
      measure.mockRestore();
      Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
      Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
    }
  });
});

describe("坚七政设置", () => {
  const now = new Date(2026, 10, 20, 13, 27, 0);
  function SettingsHarness({ initial = {}, onPatch = vi.fn() }: { initial?: Record<string, unknown>; onPatch?: (patch: Record<string, unknown>) => void }) {
    const [values, setValues] = useState(initial);
    return <QiZhengKinSettings values={values} birthDate="1988-05-20" zone="+08:00" now={now} onChange={patch => { onPatch(patch); setValues(previous => ({ ...previous, ...patch })); }} />;
  }

  it("以参考端默认值显示选项，关闭流时时不出现自定时间", () => {
    render(<SettingsHarness />);
    expect(screen.getByRole("combobox", { name: "流时" })).toHaveTextContent("关闭");
    expect(screen.queryByRole("button", { name: "流时日期时间" })).toBeNull();
    expect(screen.getByRole("spinbutton", { name: "推运年份" })).toHaveValue(2026);
    expect(screen.getByRole("button", { name: "择日起日" })).toHaveTextContent("1988-05-20");
    expect(screen.getByRole("combobox", { name: "择日用途" })).toHaveTextContent("通用");
    expect(screen.getByRole("spinbutton", { name: "择日天数" })).toHaveValue(30);
    for (const label of ["古籍断语", "神煞", "命宫解读"]) expect(screen.getByRole("combobox", { name: label })).toHaveTextContent("显示");
  });

  it("选择自定流时后发送当前日期和分钟，并允许修改日期时间", async () => {
    const onPatch = vi.fn();
    render(<SettingsHarness onPatch={onPatch} />);
    chooseSelectValue("流时", "custom");
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinTransitMode: "custom", qizhengKinTransitDate: "2026-11-20", qizhengKinTransitTime: "13:27:00" });
    fireEvent.click(screen.getByRole("button", { name: "流时日期时间" }));
    const editor = within(screen.getByRole("dialog", { name: "流时日期时间时间编辑器" }));
    const year = editor.getByRole("spinbutton", { name: "年份" });
    fireEvent.change(year, { target: { value: "2005" } });
    fireEvent.blur(year);
    fireEvent.click(editor.getByRole("button", { name: "确定" }));
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinTransitDate: "2005-11-20", qizhengKinTransitTime: "13:27:00" });
    chooseSelectValue("流时", "same");
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinTransitMode: "same" });
    expect(screen.queryByRole("button", { name: "流时日期时间" })).toBeNull();
  });

  it("只提交有效整数，显示选项独立于排盘选项", () => {
    const onPatch = vi.fn();
    render(<SettingsHarness onPatch={onPatch} />);
    const year = screen.getByRole("spinbutton", { name: "推运年份" });
    fireEvent.change(year, { target: { value: "10000" } }); fireEvent.blur(year);
    expect(screen.getByText("请输入 1–9999 的整数")).toBeVisible();
    expect(onPatch).not.toHaveBeenCalled();
    fireEvent.change(year, { target: { value: "2004" } }); fireEvent.blur(year);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinCurrentYear: 2004 });
    fireEvent.change(year, { target: { value: "" } }); fireEvent.blur(year);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinCurrentYear: 2026 });
    expect(year).toHaveValue(2026);
    const days = screen.getByRole("spinbutton", { name: "择日天数" });
    fireEvent.change(days, { target: { value: "61" } }); fireEvent.blur(days);
    expect(screen.getByText("请输入 1–60 的整数")).toBeVisible();
    fireEvent.change(days, { target: { value: "45" } }); fireEvent.blur(days);
    expect(onPatch).toHaveBeenLastCalledWith({ qizhengKinElectionalDays: 45 });
    chooseSelectValue("古籍断语", "off");
    expect(onPatch).toHaveBeenLastCalledWith({ showZhangguo: false });
  });

  it("恢复旧流时键并构造严格契约可接受的全部七项参数", () => {
    const values = {
      transitMode: "custom", transitDate: "2005-12-11", qizhengKinTransitTime: "07:45", qizhengKinCurrentYear: "2004",
      qizhengKinElectionalStartDate: "2021-12-15", qizhengKinElectionalCriteria: "business", qizhengKinElectionalDays: "45", showShensha: false,
    };
    const options = qizhengKinContractOptions(values, "1988-05-20", now);
    expect(options).toEqual({
      qizhengKinCurrentYear: 2004, qizhengKinTransitMode: "custom", qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00",
      qizhengKinElectionalStartDate: "2021-12-15", qizhengKinElectionalCriteria: "business", qizhengKinElectionalDays: 45,
    });
    const baseReq = { date: "1988-05-20", time: "23:30:00", zone: "+08:00", latitude: 31.2, longitude: 121.5, options };
    expect((sanitizeCalculateBody({ kind: "qizhengkin", name: "对照", params: { ...baseReq, gender: "female" } }) as any).params.options)
      .toEqual({ ...options, qizhengkinSex: "female", qizhengkinExactCoordinates: true });
    for (const [gender, expected] of [[0, "female"], [1, "male"]] as const) {
      expect((sanitizeCalculateBody({ kind: "qizhengkin", name: "对照", params: { ...baseReq, gender } }) as any).params.options.qizhengkinSex).toBe(expected);
    }
    expect(resolveQizhengKinSettings({}, "1988-05-20", now).qizhengKinCurrentYear).toBe(2026);
    expect(qizhengKinContractOptions({}, "1988-05-20", now)).not.toHaveProperty("qizhengKinElectionalStartDate");
    expect(resolveQizhengKinSettings({}, "2000-01-01", now).qizhengKinElectionalStartDate).toBe("2000-01-01");
    expect(qizhengKinContractOptions({ ...values, qizhengKinTransitMode: "none" }, "1988-05-20", now))
      .toMatchObject({ qizhengKinTransitMode: "none", qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00" });
  });

  it("恢复越界、空值和旧字符串数字时不会导致设置面板崩溃", () => {
    const clamped = resolveQizhengKinSettings({ qizhengKinCurrentYear: "10000", qizhengKinElectionalDays: "-4" }, "1988-05-20", now);
    expect(clamped.qizhengKinCurrentYear).toBe(9999);
    expect(clamped.qizhengKinElectionalDays).toBe(1);
    const fallback = resolveQizhengKinSettings({ qizhengKinCurrentYear: "bad", qizhengKinElectionalDays: 0 }, "1988-05-20", now);
    expect(fallback.qizhengKinCurrentYear).toBe(2026);
    expect(fallback.qizhengKinElectionalDays).toBe(30);
    render(<SettingsHarness initial={{ qizhengKinCurrentYear: "10000", qizhengKinElectionalDays: "-4" }} />);
    expect(screen.getByRole("spinbutton", { name: "推运年份" })).toHaveValue(9999);
    expect(screen.getByRole("spinbutton", { name: "择日天数" })).toHaveValue(1);
  });
});
