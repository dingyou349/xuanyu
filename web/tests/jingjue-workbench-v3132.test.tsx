import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Chart } from "../src/types";
import { JingJueBoard } from "../src/renderers/mundane/JingJueBoard";

vi.mock("../src/components/result/ManticResultSnapshotSink", () => ({ ManticResultSnapshotSink: () => null }));
vi.mock("../src/renderers/liuyao/LiuYaoTimePlace", () => ({
  liuyaoCoordinate: (value: unknown) => typeof value === "number" ? value : undefined,
  LiuYaoTimePlace: ({ value, onChange }: any) => <button onClick={() => onChange({ ...value, date: "1990-01-02" })}>更改荆诀时间</button>,
}));

const result = {
  dateStr: "1990-01-01", timeStr: "12:00:00", seed: 19900101,
  jingjue: { seed: 19900101, key: "424", remainders: [4, 2, 4],
    groups: [{ key: "上分", count: 4, remainder: 4 }, { key: "中分", count: 22, remainder: 2 }, { key: "下分", count: 4, remainder: 4 }],
    gua: { name: "丁", verdict: "吉", keyword: "百事顺成", spirit: "—", text: "真实卦辞" },
    allGua: [{ key: "424", name: "丁", verdict: "吉", keyword: "百事顺成", text: "真实卦辞" }] },
  sections: [{ title: "起课", rows: [{ label: "卦键", value: "424" }] }, { title: "卦辞", rows: [{ label: "干卦", value: "丁" }] },
    { title: "三分", rows: [{ label: "上分", value: "4算" }] }],
};
function chart(seed = 19900101): Chart {
  return { kind: "jingjue", name: "样本", calculatedAt: "2026-01-01", coreVersion: "test",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male", options: { seed } },
    result: { ...result, seed, jingjue: { ...result.jingjue, seed } } } as Chart;
}
beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("荆诀工作台", () => {
  it("展示同一实算盘的三分、卦辞和可切换的十六卦", () => {
    const source = chart();
    render(<JingJueBoard chart={source} result={source.result as any} onRecalculate={vi.fn()} />);
    expect(screen.getByLabelText("荆诀盘面").textContent).toContain("424");
    expect(screen.getByLabelText("荆诀盘面").textContent).toContain("22");
    expect(screen.getByLabelText("荆诀盘面").textContent).toContain("真实卦辞");
    const tabs = within(screen.getByRole("tablist", { name: "荆诀信息" })).getAllByRole("tab");
    for (const tab of tabs) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") || "");
      expect(panel).toHaveAttribute("role", "tabpanel");
      expect(panel).toHaveAttribute("aria-labelledby", tab.id);
    }
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[1]).toHaveFocus();
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(screen.getByRole("tablist", { name: "荆诀信息" })).getByRole("tab", { name: "十六卦" }));
    expect(screen.getByRole("tabpanel", { name: "十六卦" }).textContent).toContain("丁");
    expect(screen.getByRole("tabpanel", { name: "十六卦" }).textContent).toContain("真实卦辞");
  });

  it("接受种子零和时地变更，拒绝越界输入，并让结果留在提交的源上", () => {
    const source = chart(), request = vi.fn();
    const view = render(<JingJueBoard chart={source} result={source.result as any} onRecalculate={request} />);
    const seed = screen.getByLabelText("荆诀起筮种子");
    fireEvent.change(seed, { target: { value: "0" } });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ technique: "jingjue", options: expect.objectContaining({ seed: 0 }) }));
    fireEvent.change(seed, { target: { value: "1000000000" } });
    expect(screen.getByRole("alert").textContent).toContain("0 至 999999999");
    const count = request.mock.calls.length;
    view.rerender(<JingJueBoard chart={chart(0)} result={chart(0).result as any} onRecalculate={request} />);
    expect(seed).toHaveValue("1000000000");
    expect(request).toHaveBeenCalledTimes(count);
    fireEvent.change(seed, { target: { value: "0" } });
    fireEvent.click(screen.getByText("更改荆诀时间"));
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-02", options: expect.objectContaining({ seed: 0 }) }));
  });

  it("手机先显示盘面，参数和十六卦在抽屉中保留当前状态", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const source = { ...chart(), name: "荆诀手机样本" }, request = vi.fn();
    render(<JingJueBoard chart={source} result={source.result as any} onRecalculate={request} />);
    expect(screen.getByRole("main", { name: "荆诀盘面" })).toHaveTextContent("424");
    expect(screen.queryByRole("complementary", { name: "荆诀设置" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "荆诀参数" }));
    let settings = screen.getByRole("dialog", { name: "荆诀参数" });
    fireEvent.change(within(settings).getByLabelText("荆诀起筮种子"), { target: { value: "0" } });
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ seed: 0 }) }));
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "荆诀参数" }));
    settings = screen.getByRole("dialog", { name: "荆诀参数" });
    expect(within(settings).getByLabelText("荆诀起筮种子")).toHaveValue("0");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "荆诀判读" }));
    let details = screen.getByRole("dialog", { name: "荆诀判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "十六卦" }));
    expect(within(details).getByRole("tabpanel", { name: "十六卦" })).toHaveTextContent("真实卦辞");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "荆诀判读" }));
    details = screen.getByRole("dialog", { name: "荆诀判读" });
    expect(within(details).getByRole("tab", { name: "十六卦" })).toHaveAttribute("aria-selected", "true");
  });
});
