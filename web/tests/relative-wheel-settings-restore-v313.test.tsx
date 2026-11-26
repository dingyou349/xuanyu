import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReferenceSingleWheel } from "../src/renderers/relative/ReferenceSingleWheel";
import { __resetClassicalGlobalsCacheForTest, getClassicalChartGlobals, setClassicalChartGlobal } from "../src/renderers/astroClassical/classicalChartGlobals.js";

vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => <div>轮盘</div> }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
});

function Workbench({ revision }: { revision: number }) {
  // Workbench calculation parameters read the shared values during rendering.
  getClassicalChartGlobals();
  return <div data-revision={revision}><ReferenceSingleWheel settings={{}} chartData={{}} /></div>;
}

describe("轮盘设置恢复", () => {
  it("外部恢复全局设置后更新抽屉，不在其他组件渲染期间更新轮盘", async () => {
    __resetClassicalGlobalsCacheForTest();
    let now = 10_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    setClassicalChartGlobal("westNodeType", "mean");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = render(<Workbench revision={0} />);
    fireEvent.click(screen.getByRole("button", { name: "星盘设置" }));
    expect(screen.getByRole("radio", { name: "平交点" })).toBeChecked();

    // A backup restore writes storage directly; the next read detects it.
    localStorage.setItem("horosa.chart.classicalGlobals.v1", JSON.stringify({ westNodeType: "true" }));
    now += 2_000;
    view.rerender(<Workbench revision={1} />);

    await waitFor(() => expect(screen.getByRole("radio", { name: "真交点" })).toBeChecked());
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Cannot update a component.*while rendering a different component/);
  });
});
