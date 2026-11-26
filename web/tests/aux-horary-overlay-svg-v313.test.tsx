import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { AstroWheel } from "../src/renderers/AstroWheel";

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, size: 30 }));
const chartData = { params: { termsVariant: 0 }, result: { chart: { isDiurnal: true, houses,
  objects: [{ id: "Asc", lon: 0 }, { id: "Sun", lon: 0 }, { id: "Moon", lon: 90 }, { id: "Mars", lon: 180 }] } } };
const overlay = { terms: true, perfection: { lines: [{ from: "Sun", via: "Mars", to: "Moon", kind: "relay" },
  { from: "Sun", to: "Moon", kind: "broken" }], marks: [{ id: "Mars", style: "danger" }] },
  antiscia: [{ id: "Sun", alon: 180, onCusp: true }], stars: [{ name: "王星", lon: 270, royal: true }] };
const settings = { referencePalette: true, referenceAngleLines: true, showBounds: true,
  referenceAspects: { enabled: [0, 60, 90, 120, 180], includeOuter: false }, horaryOverlay: overlay };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("卜卦轮盘实际 SVG 叠层", () => {
  it("在真实星体黄经处绘制连线、映点和恒星，关闭开关移除图元", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 800, height: 800 } as DOMRect));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const view = render(<AstroWheel chartData={chartData} settings={settings} />);
    const root = view.container;
    expect(root.querySelectorAll("[data-horary-term]")).toHaveLength(60);
    const relay = root.querySelector('[data-horary-line="relay"] path')!;
    const d = relay.getAttribute("d") || "";
    const values = [...d.matchAll(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)].map(m => Number(m[0]));
    expect(values).toHaveLength(6);
    expect(values[0]).toBeLessThan(400); expect(values[1]).toBeCloseTo(400);
    expect(values[2]).toBeGreaterThan(400); expect(values[3]).toBeCloseTo(400);
    expect(values[4]).toBeCloseTo(400); expect(values[5]).toBeGreaterThan(400);
    expect(root.querySelector('[data-horary-line="relay"] circle')).toBeTruthy();
    expect(root.querySelectorAll('[data-horary-line="broken"] path')).toHaveLength(2);
    expect(root.querySelector('[data-horary-mark="Mars"]')).toBeTruthy();
    const triangle = root.querySelector('[data-horary-antiscion="Sun"]')!;
    expect(triangle.getAttribute("transform")).toMatch(/rotate\(-270\)/);
    expect(root.querySelector('[data-horary-star="王星"] text')).toHaveTextContent("王星");
    view.rerender(<AstroWheel chartData={chartData} settings={{ ...settings, horaryOverlay: { terms: false } }} />);
    expect(root.querySelectorAll("[data-horary-term], [data-horary-line], [data-horary-mark], [data-horary-antiscion], [data-horary-star]")).toHaveLength(0);
  });
});
