import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

/**
 * 择日工作台二级页签必须落到对应分册：从「印度/七政/紫微…」进入时，
 * `variant` 不能丢，否则永远停在默认天星分册。
 */
const zeriChart = {
  kind: "zeri",
  name: "择日",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 30,
    longitude: 120,
  },
  result: {},
} as any;

describe("择日工作台 · 二级页签路由", () => {
  it("variant=indiazeri 挂载印度择日工作台并打开找局", async () => {
    await renderWorkspace(<ModuleResults chart={zeriChart} variant="indiazeri" />);
    const workspace = screen.getByRole("region", { name: "印度择日工作台" });
    expect(workspace.textContent).not.toContain("西占征象条件");
    fireEvent.click(within(workspace).getByRole("button", { name: "印度择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "印度择日·择时工作台" });
    expect(within(dialog).getByRole("tablist", { name: "找局工作台" })).toBeTruthy();
  });

  it("variant=qizhengzeri 挂载七政择日工作台并打开扫描", async () => {
    await renderWorkspace(<ModuleResults chart={zeriChart} variant="qizhengzeri" />);
    const workspace = screen.getByRole("region", { name: "七政择日工作台" });
    expect(workspace.textContent).not.toContain("西占征象条件");
    fireEvent.click(within(workspace).getByRole("button", { name: "七政择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "七政择日·择时工作台" });
    expect(within(dialog).getByRole("combobox", { name: "七政宿度制" })).toBeVisible();
    expect(within(dialog).getByRole("tablist", { name: "找局工作台" })).toBeVisible();
  });
});
