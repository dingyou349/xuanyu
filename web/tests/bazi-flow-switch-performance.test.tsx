import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BaZiLuckFlowPanel } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { fetchBaziNativeFlow } from "../src/renderers/bazi/baziNativeFlowBridge";

const renders = vi.hoisted(() => ({ groups: {} as Record<string, number> }));

// Count real RadioGroup renders while retaining its actual keyboard and DOM behavior.
vi.mock("@/components/ui/radio-group", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/radio-group")>();
  const { createElement } = await import("react");
  return {
    ...actual,
    RadioGroup: (props: any) => {
      const name = props["aria-label"];
      renders.groups[name] = (renders.groups[name] || 0) + 1;
      return createElement(actual.RadioGroup, props);
    },
  };
});

vi.mock("../src/renderers/bazi/baziNativeFlowBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/renderers/bazi/baziNativeFlowBridge")>()),
  fetchBaziNativeFlow: vi.fn(async (kind: string, params: any) => {
    if (kind === "days") return Array.from({ length: 28 }, (_, i) => ({
      year: params.year, month: params.month, day: i + 1, ganzi: "甲子",
    }));
    if (kind === "hours") return Array.from({ length: 12 }, () => ({
      year: params.year, month: params.month, day: params.day, ganzi: "甲子",
    }));
    throw new Error("fixture supplies flow months");
  }),
}));

const baziResult = {
  fourColumns: { day: { stem: { cell: "乙" } } },
  nongli: { clockTime: "1990-01-01 12:00:00" },
  direction: [{
    startYear: 2020, age: 31, mainDirect: { ganzi: "壬午" },
    subDirect: [2020, 2021].map((year) => ({
      ganzi: year === 2020 ? "庚子" : "辛丑",
      flowMonths: [
        { year, month: 2, day: 4, term: "立春", ganzi: "庚寅" },
        { year, month: 3, day: 5, term: "惊蛰", ganzi: "辛卯" },
      ],
    })),
  }],
};

afterEach(() => { renders.groups = {}; vi.clearAllMocks(); });

describe("八字流盘切换性能", () => {
  it("切换流年时不反复渲染未变化的大运选项", async () => {
    const selection = vi.fn();
    render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    renders.groups = {};

    fireEvent.click(screen.getByRole("radio", { name: /^2021 / }));
    await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
      year: 2021, dayPillar: expect.objectContaining({ year: 2021 }),
    })));
    expect(screen.getByRole("radio", { name: /^2021 / })).toHaveAttribute("aria-checked", "true");
    expect(renders.groups["大运"] || 0).toBe(0);
  });

  it("切换流日时不重新渲染大运、流年和流月选项", async () => {
    const selection = vi.fn();
    render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    renders.groups = {};

    const days = screen.getByRole("radiogroup", { name: "流日" });
    fireEvent.click(within(days).getByRole("radio", { name: /^2\/6 / }));
    await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
      dayPillar: expect.objectContaining({ day: 6 }),
    })));
    expect(renders.groups["大运"] || 0).toBe(0);
    expect(renders.groups["流年"] || 0).toBe(0);
    expect(renders.groups["流月"] || 0).toBe(0);
  });

  it("返回已访问的流年时复用真实历法结果及流日控件", async () => {
    const selection = vi.fn();
    render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection} />);
    await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
      year: 2020, dayPillar: expect.objectContaining({ year: 2020 }),
    })));
    await screen.findByRole("radiogroup", { name: "流时" });

    fireEvent.click(screen.getByRole("radio", { name: /^2021 / }));
    await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
      year: 2021, dayPillar: expect.objectContaining({ year: 2021 }),
    })));
    await screen.findByRole("radiogroup", { name: "流时" });
    const firstDay = within(screen.getByRole("radiogroup", { name: "流日" })).getByRole("radio", { name: /^2\/4 / });
    const callsBeforeReturn = vi.mocked(fetchBaziNativeFlow).mock.calls.length;

    fireEvent.click(within(screen.getByRole("radiogroup", { name: "流年" })).getByRole("radio", { name: /^2020 / }));
    await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
      year: 2020, dayPillar: expect.objectContaining({ year: 2020 }),
    })));
    expect(vi.mocked(fetchBaziNativeFlow)).toHaveBeenCalledTimes(callsBeforeReturn);
    expect(within(screen.getByRole("radiogroup", { name: "流日" })).getByRole("radio", { name: /^2\/4 / })).toBe(firstDay);
  });

  it("流日滚到末尾后切换已访问的流年，重置的首日仍在视野内", async () => {
    render(<BaZiLuckFlowPanel baziResult={baziResult} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    fireEvent.click(screen.getByRole("radio", { name: /^2021 / }));
    await waitFor(() => expect(screen.getByText(/2021年 辛丑/)).toBeTruthy());
    await screen.findByRole("radiogroup", { name: "流时" });
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "流年" })).getByRole("radio", { name: /^2020 / }));
    await waitFor(() => expect(screen.getByText(/2020年 庚子/)).toBeTruthy());
    await screen.findByRole("radiogroup", { name: "流时" });

    const days = screen.getByRole("radiogroup", { name: "流日" });
    const radios = within(days).getAllByRole("radio");
    Object.defineProperty(days, "clientWidth", { configurable: true, value: 150 });
    const originalRect = Element.prototype.getBoundingClientRect;
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this === days) return new DOMRect(0, 0, 150, 50);
      const index = radios.indexOf(this as HTMLElement);
      if (index >= 0) return new DOMRect(index * 50 - days.scrollLeft, 0, 50, 50);
      return originalRect.call(this);
    });

    try {
      days.scrollLeft = 1350;
      fireEvent.click(radios[radios.length - 1]);
      fireEvent.click(screen.getByRole("radio", { name: /^2021 / }));
      await waitFor(() => expect(within(days).getByRole("radio", { name: /^2\/4 / })).toHaveAttribute("aria-checked", "true"));
      expect(days.scrollLeft).toBe(0);
    } finally {
      rect.mockRestore();
    }
  });

  it("换盘后日干改变时重新取得对应的流日和流时", async () => {
    const view = render(<BaZiLuckFlowPanel baziResult={baziResult} />);
    await screen.findByRole("radiogroup", { name: "流时" });
    vi.mocked(fetchBaziNativeFlow).mockClear();

    view.rerender(<BaZiLuckFlowPanel baziResult={{
      ...baziResult, fourColumns: { day: { stem: { cell: "丙" } } },
    }} />);
    await waitFor(() => expect(fetchBaziNativeFlow).toHaveBeenCalledWith("days", expect.objectContaining({
      year: 2020, month: 2, dayGan: "丙",
    })));
    await waitFor(() => expect(fetchBaziNativeFlow).toHaveBeenCalledWith("hours", expect.objectContaining({
      year: 2020, month: 2, day: 4, dayGan: "丙",
    })));
  });

  it("快速返回上一年时，迟到的流日结果不会覆盖当前选择", async () => {
    const originalFetch = vi.mocked(fetchBaziNativeFlow).getMockImplementation()!;
    const pending: Array<{ month: number; resolve: (rows: any[]) => void }> = [];
    vi.mocked(fetchBaziNativeFlow).mockImplementation((kind, params) => {
      if (kind === "days" && params.year === 2021) {
        return new Promise((resolve) => pending.push({ month: params.month!, resolve }));
      }
      return originalFetch(kind, params);
    });

    try {
      const selection = vi.fn();
      render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection} />);
      await waitFor(() => expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
        year: 2020, dayPillar: expect.objectContaining({ year: 2020 }),
      })));
      fireEvent.click(screen.getByRole("radio", { name: /^2021 / }));
      await waitFor(() => expect(pending).toHaveLength(2));
      fireEvent.click(within(screen.getByRole("radiogroup", { name: "流年" })).getByRole("radio", { name: /^2020 / }));

      await act(async () => {
        pending.forEach(({ month, resolve }) => resolve(
          Array.from({ length: 28 }, (_, i) => ({ year: 2021, month, day: i + 1, ganzi: "乙丑" }))
        ));
      });
      expect(selection).toHaveBeenLastCalledWith(expect.objectContaining({
        year: 2020, dayPillar: expect.objectContaining({ year: 2020, ganzi: "甲子" }),
      }));
      expect(screen.getByRole("radio", { name: /^2021 / })).toHaveAttribute("aria-checked", "false");
      expect(screen.getByText("2/4 甲子")).toBeTruthy();
    } finally {
      vi.mocked(fetchBaziNativeFlow).mockImplementation(originalFetch);
    }
  });
});
