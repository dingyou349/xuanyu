import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BaZiFlowGodsSection } from "../src/renderers/BaZiFlowGodsSection";
import { BaziZeriPanel, restoreBaziZeriOptions } from "../src/renderers/zeri/BaziZeriPanel";
import { computeBaziScanPan, evaluateBaziTree } from "../src/platform/zeri/baziZeriScanEngine.js";
import { chooseSelectValue } from "./helpers/select";
import { invokeChartRpc } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({ invokeChartRpc: vi.fn() }));

const column = (gan: string, zhi: string) => ({ stem: { cell: gan }, branch: { cell: zhi } });
const four = { year: column("甲", "子"), month: column("丙", "寅"), day: column("戊", "午"), time: column("壬", "丑") };

describe("3.13.1 天医口径调用链", () => {
  it("页面切换口径会重新请求流运，即使旧盘的四柱本身没有记录口径", async () => {
    vi.mocked(invokeChartRpc).mockImplementation(async (_action: any, body: any) => ({
      ResultCode: 0, engine: "rust-bazi-original-ui",
      Result: body.params.fourColumns.tianyiSchool === "ziping" ? ["天医"] : [],
    }));
    const selection: any = { dayPillar: { ganzi: "癸丑" } };
    const view = render(<BaZiFlowGodsSection four={four} flowSelection={selection} tianyiSchool="xieji" />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenLastCalledWith("bazi/flow-gods", expect.objectContaining({ params: expect.objectContaining({ fourColumns: expect.objectContaining({ tianyiSchool: "xieji" }) }) })));
    view.rerender(<BaZiFlowGodsSection four={four} flowSelection={selection} tianyiSchool="ziping" />);
    await waitFor(() => expect(invokeChartRpc).toHaveBeenLastCalledWith("bazi/flow-gods", expect.objectContaining({ params: expect.objectContaining({ fourColumns: expect.objectContaining({ tianyiSchool: "ziping" }) }) })));
    expect(await screen.findByText("天医")).toBeTruthy();
  });

  it.each([["2026-02-05", true, false], ["2026-02-08", false, true]])("择日 %s 日柱显示与神煞条件使用同一选定口径", (date, xieji, ziping) => {
    for (const [school, expected] of [["xieji", xieji], ["ziping", ziping]] as const) {
      const pan = computeBaziScanPan({ zone: "+08:00", ad: 1 }, { timeAlg: 1, tianyiSchool: school }, date, "10:00:00");
      expect(pan.four.month.branch.cell).toBe("寅");
      expect(pan.four.day.shenSha.includes("天医")).toBe(expected);
      expect(evaluateBaziTree({ type: "shensha_has", params: { values: ["天医"], pillars: ["day"], matchMode: "any" } }, pan).pass).toBe(expected);
    }
  });

  it("择日面板可切换天医，旧方案缺失口径时恢复出厂值", () => {
    render(<BaziZeriPanel dateStr="2026-02-08" timeStr="10:00:00" zone="+08:00" />);
    const select = screen.getByRole("combobox", { name: "天医口径" });
    expect(select).toHaveAttribute("data-value", "xieji");
    chooseSelectValue("天医口径", "ziping");
    expect(select).toHaveAttribute("data-value", "ziping");
    expect(restoreBaziZeriOptions({ timeAlg: 0, tianyiSchool: "ziping" }, { timeAlg: 1 }).tianyiSchool).toBe("xieji");
    expect(restoreBaziZeriOptions({ timeAlg: 0 }, { tianyiSchool: "ziping" }).tianyiSchool).toBe("ziping");
    expect(restoreBaziZeriOptions({ tianyiSchool: "ziping" }, undefined).tianyiSchool).toBe("ziping");
    expect(restoreBaziZeriOptions({ tianyiSchool: "ziping" }, null).tianyiSchool).toBe("ziping");
  });
});
