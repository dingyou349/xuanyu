import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false),
  invokeChartRpc: vi.fn(),
}));

import { formatNativeFlowHours } from "../src/renderers/bazi/baziNativeFlowBridge";
import { BaZiLuckFlowPanel } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { BaZiFlowGodsSection } from "../src/renderers/bazi/BaZiFlowGodsSection";
import { BaziZeriPanel, restoreBaziZeriOptions } from "../src/renderers/zeri/BaziZeriPanel";
import { computeBaziScanPan, evaluateBaziTree } from "../src/platform/zeri/baziZeriScanEngine.js";
import { chooseSelectValue } from "./helpers/select";
import { isTauri, invokeChartRpc } from "../src/platform/tauriBridge";

beforeEach(() => {
  vi.mocked(invokeChartRpc).mockReset();
  vi.mocked(isTauri).mockReset().mockReturnValue(false);
});

describe("八字流时（原版真源时干支）", () => {
  const source = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"));
  function unroll(index: number): any {
    const n = source.nodes[index];
    if (Object.prototype.hasOwnProperty.call(n, "atom")) return n.atom;
    if (n.array) return n.array.map((x: number) => unroll(x));
    return Object.fromEntries(n.object.map(([k, i]: [string, number]) => [k, unroll(i)]));
  }
  const hoursRows = () => unroll(source.helperCases.find((x: any) => x.id === "hours-2026-6-1").expectedRef);

  it("formatNativeFlowHours：12 时辰，标签取地支，干支/纳音/旬空透传", () => {
    const rows = hoursRows();
    const actual = formatNativeFlowHours(rows);
    expect(actual).toHaveLength(12);
    expect(actual[0]).toMatchObject({
      label: "子时", ganzi: "戊子", stem: "戊", branch: "子", naYin: "霹雳火", xunEmpty: "午未",
    });
    expect(actual[11]).toMatchObject({ label: "亥时", ganzi: "己亥", branch: "亥" });
    expect(actual.map((x: any) => x.label)).toEqual([
      "子时", "丑时", "寅时", "卯时", "辰时", "巳时",
      "午时", "未时", "申时", "酉时", "戌时", "亥时",
    ]);
  });

  it("面板在选中流日后自动加载 12 时辰并渲染流时轴", async () => {
    const baziResult = {
      fourColumns: {
        year: { stem: { cell: "庚" }, branch: { cell: "午" } },
        month: { stem: { cell: "辛" }, branch: { cell: "巳" } },
        day: { stem: { cell: "乙" }, branch: { cell: "丑" } },
        time: { stem: { cell: "丙" }, branch: { cell: "子" } },
      },
      nongli: { date: "1990-05-18 23:30:00", clockTime: "1990-05-18 23:30:00" },
      direction: [{
        startYear: 2026, age: 36,
        mainDirect: { ganzi: "壬午", stem: { cell: "壬" }, branch: { cell: "午" }, naying: "杨柳木" },
        subDirect: [{ ganzi: "丙午", stem: { cell: "丙" }, branch: { cell: "午" }, naying: "天河水" }],
      }],
    } as any;

    render(<BaZiLuckFlowPanel baziResult={baziResult} />);
    await waitFor(() => { expect(screen.getByText("流时")).toBeTruthy(); }, { timeout: 15000 });
    await waitFor(() => {
      const hours = screen.getAllByText(/^(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)时$/);
      expect(hours.length).toBe(12);
    }, { timeout: 15000 });
  });
});

describe("3.13.1 天医口径调用链", () => {
  const column = (gan: string, zhi: string) => ({ stem: { cell: gan }, branch: { cell: zhi } });
  const four = { year: column("甲", "子"), month: column("丙", "寅"), day: column("戊", "午"), time: column("壬", "丑") };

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
