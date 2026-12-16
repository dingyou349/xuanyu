import { describe, expect, it, vi } from "vitest";
import { act, render, fireEvent, within } from "@testing-library/react";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";

const mockChartData = {
  name: "测试盘",
  params: {
    date: "2000-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 39.9,
    longitude: 116.4,
  },
  result: {
    chart: {
      isDiurnal: true,
      houses: [
        { id: "House1", house: 1, sign: "Aries", lon: 0, signlon: 0 },
        { id: "House2", house: 2, sign: "Taurus", lon: 30, signlon: 0 },
        { id: "House3", house: 3, sign: "Gemini", lon: 60, signlon: 0 },
        { id: "House4", house: 4, sign: "Cancer", lon: 90, signlon: 0 },
        { id: "House5", house: 5, sign: "Leo", lon: 120, signlon: 0 },
        { id: "House6", house: 6, sign: "Virgo", lon: 150, signlon: 0 },
        { id: "House7", house: 7, sign: "Libra", lon: 180, signlon: 0 },
        { id: "House8", house: 8, sign: "Scorpio", lon: 210, signlon: 0 },
        { id: "House9", house: 9, sign: "Sagittarius", lon: 240, signlon: 0 },
        { id: "House10", house: 10, sign: "Capricorn", lon: 270, signlon: 0 },
        { id: "House11", house: 11, sign: "Aquarius", lon: 300, signlon: 0 },
        { id: "House12", house: 12, sign: "Pisces", lon: 330, signlon: 0 },
      ],
      objects: [
        { id: "Asc", name: "Asc", lon: 0, signlon: 0, house: 1 },
        { id: "MC", name: "MC", lon: 270, signlon: 0, house: 10 },
        { id: "Sun", name: "Sun", lon: 280, signlon: 10, house: 10 },
        { id: "Moon", name: "Moon", lon: 210, signlon: 0, house: 8 },
      ],
    },
  },
};

describe("AstroWheel 滚动与手势传递特性验证", () => {
  it("在星盘区域触发滚轮事件 (wheel) 时，不阻止默认行为或冒泡，确保外层页面顺畅滚动", () => {
    const { container } = render(<AstroWheel chartData={mockChartData} />);
    const viewport = container.querySelector(".wheel-svg-viewport");
    expect(viewport).toBeTruthy();

    const wheelEvent = new WheelEvent("wheel", {
      deltaY: 100,
      bubbles: true,
      cancelable: true,
    });

    viewport!.dispatchEvent(wheelEvent);

    // 默认行为与传播未被 preventDefault / stopPropagation 强行拦截
    expect(wheelEvent.defaultPrevented).toBe(false);
  });

  it("不同星盘变体样式 (hellenistic, medieval, northIndian, southIndian) 均能正常渲染且不拦截滚动", () => {
    const styles = ["hellenistic", "medieval", "northIndian", "southIndian"] as const;

    for (const style of styles) {
      const { container, unmount } = render(
        <AstroWheel chartData={mockChartData} settings={{ wheelStyle: style }} />
      );

      const viewport = container.querySelector(".wheel-svg-viewport");
      expect(viewport).toBeTruthy();

      const wheelEvent = new WheelEvent("wheel", {
        deltaY: 50,
        bubbles: true,
        cancelable: true,
      });

      viewport!.dispatchEvent(wheelEvent);
      expect(wheelEvent.defaultPrevented).toBe(false);

      unmount();
    }
  });

  it("行星悬浮与点击交互依然保持灵敏且正常响应", () => {
    let selectedObject: any = null;
    const { container } = render(
      <AstroWheel
        chartData={mockChartData}
        onSelectObject={(obj) => {
          selectedObject = obj;
        }}
      />
    );

    const sunNode = container.querySelector(".planet-column-node");
    expect(sunNode).toBeTruthy();

    fireEvent.mouseEnter(sunNode!);
    fireEvent.click(sunNode!);

    expect(selectedObject).toBeTruthy();
  });

  it("本命盘以鼠标为锚点缩放，放大后可拖动且保留星曜点选", () => {
    const onSelectObject = vi.fn();
    const view = render(<AstroWheel chartData={mockChartData} natalPresentation panZoomEnabled onSelectObject={onSelectObject} />);
    const viewport = view.getByRole("group", { name: "星盘缩放与拖动" });
    const content = viewport.firstElementChild as HTMLElement;
    const planet = within(viewport).getByRole("button", { name: /太阳/ });
    Object.defineProperties(viewport, { clientWidth: { value: 300 }, clientHeight: { value: 300 } });
    Object.defineProperties(content, { offsetWidth: { value: 300 }, offsetHeight: { value: 300 } });
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(30, 20, 300, 300));

    const wheel = (deltaY: number, ctrlKey = false) => {
      const event = new WheelEvent("wheel", { deltaY, ctrlKey, clientX: 240, clientY: 200, bubbles: true, cancelable: true });
      act(() => { planet.dispatchEvent(event); });
      return event.defaultPrevented;
    };
    expect(wheel(120)).toBe(false);
    expect(wheel(-120, true)).toBe(false);
    expect(wheel(-120)).toBe(true);
    expect(viewport).toHaveAttribute("data-zoomed", "true");
    const [, x, y, scale] = /translate3d\(([-\d.]+)px, ([-\d.]+)px, 0px\) scale\(([\d.]+)\)/.exec(content.style.transform)!;
    expect(Number(scale)).toBeCloseTo(Math.exp(0.36));
    expect(Number(x)).toBeCloseTo(60 * (1 - Number(scale)));
    expect(Number(y)).toBeCloseTo(30 * (1 - Number(scale)));

    const start = { pointerId: 1, button: 0, isPrimary: true, clientX: 170, clientY: 160 };
    const end = { pointerId: 1, clientX: 204, clientY: 143 };
    fireEvent.pointerDown(planet, start);
    fireEvent.pointerMove(viewport, end);
    expect(viewport).toHaveAttribute("data-dragging", "true");
    const [, movedX, movedY] = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(content.style.transform)!;
    expect(Number(movedX)).toBeCloseTo(Number(x) + 34);
    expect(Number(movedY)).toBeCloseTo(Number(y) - 17);
    fireEvent.pointerUp(viewport, end);
    fireEvent.click(planet, { detail: 1 });
    expect(onSelectObject).not.toHaveBeenCalled();
    fireEvent.pointerDown(planet, start);
    fireEvent.pointerUp(planet, start);
    fireEvent.click(planet, { detail: 1 });
    expect(onSelectObject).toHaveBeenCalledOnce();

    fireEvent.click(view.getByRole("button", { name: "还原星盘" }));
    expect(viewport).not.toHaveAttribute("data-zoomed");
    expect(content.style.transform).toBe("");
  });

  it("默认 100% 视图隐藏缩放浮层，滚轮或双击放大后浮现回正按钮并支持一键还原", () => {
    const view = render(<AstroWheel chartData={mockChartData} showToolbar={false} showLegend={false} panZoomEnabled />);
    const viewport = view.getByRole("group", { name: "星盘缩放与拖动" });
    const content = viewport.firstElementChild as HTMLElement;
    Object.defineProperties(viewport, { clientWidth: { value: 480 }, clientHeight: { value: 480 } });
    Object.defineProperties(content, { offsetWidth: { value: 480 }, offsetHeight: { value: 480 } });
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 480, 480));

    expect(view.queryByRole("group", { name: "星盘缩放读数" })).toBeNull();

    fireEvent.doubleClick(viewport, { clientX: 240, clientY: 240 });
    expect(viewport).toHaveAttribute("data-zoomed", "true");
    expect(view.getByRole("group", { name: "星盘缩放读数" })).toBeInTheDocument();

    fireEvent.click(view.getByRole("button", { name: "回正星盘缩放" }));
    expect(viewport).not.toHaveAttribute("data-zoomed");
    expect(view.queryByRole("group", { name: "星盘缩放读数" })).toBeNull();
  });
});
