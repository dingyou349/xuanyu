import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TaiYiNativeBoard } from "../src/renderers/taiyi/TaiYiNativeBoard";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

/**
 * 太乙真实工作台：十六宫/主客算/断法/数理全部来自原版核心（金标见 parity 套件）。
 */
describe("太乙真实工作台", () => {
  const chart = { kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", style: 3, tn: 0, showBoardMark: false } };

  it("渲染十六宫与主客定算等原版字段", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    expect(within(screen.getByTestId("taiyi-stage")).getByText(computeTaiyiPan(chart.params).pan.kook.text)).toBeVisible();
    expect(within(screen.getByRole("region", { name: "三算摘要" })).getAllByRole("definition").length).toBe(5);
    fireEvent.click(screen.getByRole("tab", { name: "十六宫" }));
    const table = await screen.findByRole("table", { name: "太乙十六宫" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(17);
    fireEvent.click(screen.getByRole("tab", { name: "断法" }));
    expect(screen.getAllByText(/断法/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/数理 \/ 格局 \/ 纳音/).length).toBeGreaterThan(0);
  });

  it("切换计类后按原版核重新排盘（年计）", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    await choose("太乙计类", "年计太乙");
    const expected = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 0, tn: 0 });
    await waitFor(() => {
      expect(within(screen.getByRole("region", { name: "盘面要素摘要" })).getByText("太乙落宫").parentElement)
        .toHaveTextContent(expected.pan.taiyiPalace);
    });
  });

  it("表单目录选项（params.options）在面板上生效：计类/积年", async () => {
    render(
      <TaiYiNativeBoard
        chart={{ kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", options: { style: 0, tn: 1 } } }}
      />,
    );
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("年计太乙");
    expect(screen.getByRole("combobox", { name: "太乙积年法" })).toHaveTextContent("太乙金镜");
    await screen.findByLabelText("太乙概览");
    const expected = computeTaiyiPan({ date: "2026-10-17", time: "12:00:00", style: 0, tn: 1 });
    expect(expected.ok).toBe(true);
    expect(within(screen.getByTestId("taiyi-stage")).getByText(expected.pan.kook.text)).toBeVisible();
  });

  it("命法（style=5）时性别选项同样按表单 options 取值", async () => {
    render(
      <TaiYiNativeBoard
        chart={{ kind: "taiyi", name: "太乙", params: { date: "2026-10-17", time: "12:00:00", options: { style: 5, sex: 0 } } }}
      />,
    );
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("太乙命法");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("女");
  });

  it("将盘式和流派分组，并让盘面标注选择实际影响圆盘", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await screen.findByLabelText("太乙概览");
    expect(screen.getByRole("button", { name: "盘式选项" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "流派设置" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "确定" })).toBeTruthy();
    const mark = screen.getByRole("combobox", { name: "太乙盘面标注" });
    expect(mark).toHaveTextContent("关(简洁)");
    const board = screen.getByTestId("taiyi-stage");
    expect(within(board).queryAllByRole("button", { name: /宫$/ })).toHaveLength(0);
    await choose("太乙盘面标注", "开(分野/高亮/连线/点击)");
    expect(mark).toHaveTextContent("开(增强)");
    expect(within(board).getAllByRole("button", { name: /宫$/ })).toHaveLength(16);
    fireEvent.click(within(board).getByRole("button", { name: "午宫" }));
    expect(screen.getByRole("tab", { name: "十六宫" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("region", { name: "午宫 · 大威" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "流派设置" }));
    expect(screen.getByRole("button", { name: "流派设置" })).toHaveAttribute("aria-expanded", "false");
  });

  it("常规盘可选未知，命法仅提供男女，切回常规盘保留未知选择", async () => {
    render(<TaiYiNativeBoard chart={chart} />);
    await choose("太乙命法性别", "未知");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("未知");
    await choose("太乙计类", "太乙命法");
    const sex = screen.getByRole("combobox", { name: "太乙命法性别" });
    expect(sex).toHaveTextContent("男");
    fireEvent.click(sex);
    expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["男", "女"]);
    fireEvent.keyDown(sex, { key: "Escape" });
    await choose("太乙计类", "时计太乙");
    expect(screen.getByRole("combobox", { name: "太乙计类" })).toHaveTextContent("时计太乙");
    expect(screen.getByRole("combobox", { name: "太乙命法性别" })).toHaveTextContent("未知");
  });

  it("缺日期时明确拒绝，不渲染任何宫位", async () => {
    render(<TaiYiNativeBoard chart={{ kind: "taiyi", params: {} }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/需要真实公历日期/);
    expect(screen.queryByRole("table", { name: "太乙十六宫" })).toBeNull();
  });
});
