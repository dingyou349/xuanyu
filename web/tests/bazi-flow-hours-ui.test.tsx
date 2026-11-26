import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false),
  invokeChartRpc: vi.fn(),
}));

import { formatNativeFlowHours } from "../src/renderers/baziNativeFlowBridge";
import { BaZiLuckFlowPanel } from "../src/renderers/BaZiLuckFlowPanel";

/**
 * 流时（第五级）此前只有 Rust 引擎（bazi/flow-hours）而 UI 无轴，
 * 属"有引擎无入口"。本测试锁定：真实时干支来自原生/浏览器真源，12 时辰可选。
 */
const source = JSON.parse(
  readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-oracle.json"), "utf8"),
);
function unroll(index: number): any {
  const n = source.nodes[index];
  if (Object.prototype.hasOwnProperty.call(n, "atom")) return n.atom;
  if (n.array) return n.array.map((x: number) => unroll(x));
  return Object.fromEntries(n.object.map(([k, i]: [string, number]) => [k, unroll(i)]));
}
const hoursRows = () => unroll(source.helperCases.find((x: any) => x.id === "hours-2026-6-1").expectedRef);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("八字流时（原版真源时干支）", () => {
  it("formatNativeFlowHours：12 时辰，标签取地支，干支/纳音/旬空透传", () => {
    const rows = hoursRows();
    const actual = formatNativeFlowHours(rows);
    expect(actual).toHaveLength(12);
    expect(actual[0]).toMatchObject({
      label: "子时",
      ganzi: "戊子",
      stem: "戊",
      branch: "子",
      naYin: "霹雳火",
      xunEmpty: "午未",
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
      direction: [
        {
          startYear: 2026,
          age: 36,
          mainDirect: { ganzi: "壬午", stem: { cell: "壬" }, branch: { cell: "午" }, naying: "杨柳木" },
          subDirect: [
            { ganzi: "丙午", stem: { cell: "丙" }, branch: { cell: "午" }, naying: "天河水" },
          ],
        },
      ],
    } as any;

    render(<BaZiLuckFlowPanel baziResult={baziResult} />);

    await waitFor(() => {
      expect(screen.getByText("流时")).toBeTruthy();
    }, { timeout: 15000 });
    await waitFor(() => {
      const hours = screen.getAllByText(/^(子|丑|寅|卯|辰|巳|午|未|申|酉|戌|亥)时$/);
      expect(hours.length).toBe(12);
    }, { timeout: 15000 });
  });
});
