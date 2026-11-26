import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
import { UranianDialPanel } from "../src/renderers/germany/UranianDialPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 };
const natal = { params, result: { chart: { objects: [
  { id: "Sun", lon: 280.47 }, { id: "Moon", lon: 328.78 },
  { id: "Asc", lon: 15.24 }, { id: "MC", lon: 279.70 },
] } } };
const quant = { midpoints: [], tnp: [{ id: "Poseidon", lon: 209.75 }], declination: { decls: {}, parallel: [], contraParallel: [] } };
const mount = () => render(<UranianDialPanel natal={natal} quant={quant} params={params} loading={false} error="" />);
afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

describe("量化盘校时与虚星参考", () => {
  it("事件日期产生参考端的太阳弧与轴命中；切页保留微调，重开保留事件", async () => {
    calculateChartNative.mockResolvedValue({ result: quant });
    const first = mount();
    fireEvent.click(screen.getByRole("tab", { name: "校时" }));
    fireEvent.click(screen.getByText(/校时 · 只读预览/));
    fireEvent.click(screen.getByRole("button", { name: "+ 事件" }));
    fireEvent.change(screen.getByLabelText("事件日期 1"), { target: { value: "2010-01-01" } });
    fireEvent.change(screen.getByLabelText("事件备注 1"), { target: { value: "对照事件" } });
    chooseSelectValue("事件类型 1", "career");
    const row = within(screen.getByRole("table")).getByText("对照事件").closest("tr")!;
    expect(row.cells[1]).toHaveTextContent("19.71");
    await waitFor(() => expect(row.cells[2]).toHaveTextContent("MC → 波塞冬"));
    fireEvent.change(screen.getByRole("slider", { name: "Asc 微调" }), { target: { value: "1" } });
    expect(screen.getByText(/约 4\.0 分钟/)).toBeVisible();
    expect(params.time).toBe("12:00:00");
    fireEvent.click(screen.getByRole("tab", { name: "读数" }));
    fireEvent.click(screen.getByRole("tab", { name: "校时" }));
    expect(screen.getByRole("slider", { name: "Asc 微调" })).toHaveValue("1");
    first.unmount();

    mount();
    expect(screen.getByRole("tab", { name: "校时" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("事件日期 1")).toHaveValue("2010-01-01");
    expect(screen.getByLabelText("事件备注 1")).toHaveValue("对照事件");
    expect(screen.getByLabelText("事件类型 1")).toHaveAttribute("data-value", "career");
    expect(screen.getByRole("slider", { name: "Asc 微调" })).toHaveValue("0");
  });

  it("展示八颗虚星参考及可检索的原版含义词典", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "虚星" }));
    fireEvent.click(screen.getByText(/虚星参考 · 三套周期并列/));
    expect(screen.getByText(/位置计算采用现代精算值/)).toBeVisible();
    const reference = screen.getByLabelText("虚星参考");
    expect(within(reference).getAllByTestId("tnp-reference-row")).toHaveLength(8);
    expect(within(reference).getByText(/765\.3/)).toBeVisible();
    fireEvent.click(screen.getByText(/含义词典/));
    fireEvent.change(screen.getByPlaceholderText("检索因子 / 判语关键词"), { target: { value: "波塞冬" } });
    const lexicon = screen.getByLabelText("含义词典");
    expect(within(lexicon).getAllByText(/波塞冬/).length).toBeGreaterThan(0);
    expect(within(lexicon).queryByText("无匹配词条")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "读数" }));
    fireEvent.click(screen.getByRole("tab", { name: "虚星" }));
    expect(screen.getByPlaceholderText("检索因子 / 判语关键词")).toHaveValue("波塞冬");
  });
});
