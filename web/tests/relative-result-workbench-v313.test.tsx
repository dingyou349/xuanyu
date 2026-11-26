import { renderWorkspace } from "./helpers/render-workspace";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("../src/renderers/relative/RelativeWorkbench", () => ({
  RelativeWorkbench: ({ theme }: any) => <section aria-label="关系盘结果" data-theme={theme || "未传入"}>当前关系盘</section>,
}));

import { ModuleResults } from "../src/ModuleResults";

describe("合盘工作台结果", () => {
  it("主题切换时将当前主题传给关系盘工作台", async () => {
    const chart = { kind: "synastry", params: {}, result: {} } as any;
    const { rerender } = await renderWorkspace(<ModuleResults chart={chart} variant="davison" theme="paper" />);
    expect(screen.getByRole("region", { name: "关系盘结果" })).toHaveAttribute("data-theme", "paper");
    rerender(<ModuleResults chart={chart} variant="davison" theme="ink" />);
    expect(screen.getByRole("region", { name: "关系盘结果" })).toHaveAttribute("data-theme", "ink");
  });

  it("子技法展示自己的结果，不再附加方向可能相反的原始双盘表格", async () => {
    const chart = {
      kind: "synastry",
      params: {},
      result: {
        inner: { positions: [{ id: "Sun", lon: 10 }] },
        outer: { positions: [{ id: "Sun", lon: 20 }] },
      },
    } as any;
    await renderWorkspace(<ModuleResults chart={chart} variant="synastry" />);
    expect(screen.getByRole("region", { name: "关系盘结果" })).toBeTruthy();
    expect(screen.queryByText("第一人星盘")).toBeNull();
    expect(screen.queryByText("第二人星盘")).toBeNull();
    expect(screen.queryByText("双盘相位")).toBeNull();
  });
});
