import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AstroMobileDataDeck } from "../src/renderers/astro/AstroMobileDataDeck";

const objects = [
  { id: "Sun", lon: 0, house: 1 },
  { id: "Moon", lon: 90, house: 4 },
  { id: "Mars", lon: 45, house: 2 },
];

describe("手机端行星相位下钻", () => {
  it("展开行星时显示该星体的真实相位及入离相状态", () => {
    render(<AstroMobileDataDeck chartData={{ result: {
      chart: { objects },
      aspects: { normalAsp: {
        Sun: {
          Applicative: [{ id: "Moon", asp: 90, orb: 1.5 }],
          Exact: [{ id: "Mars", asp: 60, orb: 2.25 }],
          Obvious: [{ id: "Moon", asp: 90, orb: 1.5 }],
        },
        Moon: { Separative: [{ id: "Sun", asp: 90, orb: 1.5 }] },
      } },
    } }} />);

    const sun = screen.getByRole("button", { name: /太阳.*查看相位/ });
    expect(sun.querySelector('[data-planet-id="Sun"]')).toBeInTheDocument();
    expect(sun.querySelector('[data-zodiac-sign="Aries"]')).toBeInTheDocument();
    expect(sun).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(sun);
    expect(sun).toHaveAttribute("aria-expanded", "true");
    const sunAspects = screen.getByRole("region", { name: "太阳详情" });
    expect(within(sunAspects).getAllByRole("listitem")).toHaveLength(2);
    expect(within(sunAspects).getByText("月亮")).toBeInTheDocument();
    expect(within(sunAspects).getByText("入相")).toBeInTheDocument();
    expect(within(sunAspects).getByText("1°30′00″")).toBeInTheDocument();
    expect(within(sunAspects).getByText("火星")).toBeInTheDocument();
    expect(within(sunAspects).getByText("正合")).toBeInTheDocument();
    expect(within(sunAspects).getByText("60°")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /月亮.*查看相位/ }));
    expect(within(screen.getByRole("region", { name: "月亮详情" })).getByText("离相")).toBeInTheDocument();
    fireEvent.click(sun);
    expect(sun).toHaveAttribute("aria-expanded", "false");
  });

  it("支持数组相位数据，并在明确无相位时显示空状态", () => {
    const { rerender } = render(<AstroMobileDataDeck chartData={{ result: {
      chart: { objects },
      aspects: { normalAsp: [{ p1: "Sun", p2: "Mars", aspectDeg: 120, orb: 0.5 }] },
    } }} />);
    fireEvent.click(screen.getByRole("button", { name: /太阳.*查看相位/ }));
    const sunAspects = screen.getByRole("region", { name: "太阳详情" });
    expect(within(sunAspects).getByText("火星")).toBeInTheDocument();
    expect(within(sunAspects).getByText("120°")).toBeInTheDocument();

    rerender(<AstroMobileDataDeck chartData={{ result: {
      chart: { objects }, aspects: { normalAsp: {} },
    } }} />);
    expect(within(screen.getByRole("region", { name: "太阳详情" })).getByText("暂无相位数据")).toBeInTheDocument();
  });

  it("从星曜结果查看已有星体、星座和宫位释义，并可切换或收起", () => {
    render(<AstroMobileDataDeck chartData={{ result: { chart: { objects } } }} />);
    fireEvent.click(screen.getByRole("button", { name: /太阳.*查看相位/ }));
    const planet = screen.getByRole("button", { name: "太阳释义" });
    const sign = screen.getByRole("button", { name: "白羊座释义" });
    const house = screen.getByRole("button", { name: "第1宫释义" });

    fireEvent.click(planet);
    expect(planet).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("region", { name: "太阳释义" })).getByText(/主体性、表现欲/)).toBeInTheDocument();
    fireEvent.click(sign);
    expect(planet).toHaveAttribute("aria-expanded", "false");
    expect(sign).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "白羊座释义" })).toBeInTheDocument();
    fireEvent.click(house);
    expect(screen.getByRole("region", { name: "第1宫释义" })).toBeInTheDocument();
    fireEvent.click(house);
    expect(house).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "第1宫释义" })).not.toBeInTheDocument();
  });

  it("缺少宫位或星体词条时不虚构落宫与释义入口", () => {
    render(<AstroMobileDataDeck chartData={{ result: { chart: { objects: [
      { id: "Pallas", lon: 15 },
    ] } } }} />);
    const row = screen.getByRole("button", { name: /智神星.*落宫未知/ });
    fireEvent.click(row);
    expect(screen.queryByRole("button", { name: "智神星释义" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "第1宫释义" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "白羊座释义" })).toBeInTheDocument();
  });

  it("未提供相位或昼夜状态时不以默认值冒充计算结果", () => {
    render(<AstroMobileDataDeck chartData={{ result: { chart: { objects } } }} />);
    fireEvent.click(screen.getByRole("button", { name: /太阳.*查看相位/ }));
    expect(within(screen.getByRole("region", { name: "太阳详情" })).getByText("当前盘未提供相位数据")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /相位网格/ }));
    expect(screen.getByText("当前盘未提供相位数据")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "古典格局" }));
    expect(screen.getByText("昼夜状态未提供")).toBeInTheDocument();
    expect(screen.queryByText(/日间星盘/)).not.toBeInTheDocument();
  });

  it("相位记录缺少角度或容许度时保留未知，而不显示为精确合相", () => {
    render(<AstroMobileDataDeck chartData={{ result: {
      chart: { objects }, aspects: { normalAsp: [{ p1: "Sun", p2: "Moon" }] },
    } }} />);
    fireEvent.click(screen.getByRole("button", { name: /太阳.*查看相位/ }));
    const details = screen.getByRole("region", { name: "太阳详情" });
    expect(within(details).getByText("相位角度未提供")).toBeInTheDocument();
    expect(within(details).getByText("容许度未提供")).toBeInTheDocument();
    expect(within(details).queryByText("0°00′")).not.toBeInTheDocument();
  });

  it("显示已知宫位与加权统计口径，不为缺失的宫头编造度数", () => {
    render(<AstroMobileDataDeck chartData={{ result: { chart: {
      objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 90 }, { id: "Asc", lon: 10 }, { id: "Mercury", lon: 150 }],
      houses: [{ id: "House3", sign: "Scorpio" }],
    } } }} />);
    fireEvent.click(screen.getByRole("tab", { name: /十二宫位/ }));
    expect(screen.getByText(/第3宫/)).toBeInTheDocument();
    expect(screen.getByText("天蝎座")).toBeInTheDocument();
    expect(screen.getByText("度数未提供")).toBeInTheDocument();
    expect(screen.getByText("部分星体落宫未提供")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "元素形态" }));
    expect(screen.getByText(/太阳、月亮和上升各计 2 分/)).toBeInTheDocument();
    expect(screen.getByText("4分 (57%)")).toBeInTheDocument();
    expect(screen.getByText("2分 (29%)")).toBeInTheDocument();
    expect(screen.queryByText(/颗 \(/)).not.toBeInTheDocument();
  });
});
