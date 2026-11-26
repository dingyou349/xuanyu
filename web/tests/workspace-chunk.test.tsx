import { lazy, type ReactElement } from "react";
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";
import { resultWorkspace } from "../src/components/workbench/resultWorkspace";

it("选择技法时可以重试失败的提前加载", async () => {
  const load = vi.fn<() => Promise<() => ReactElement>>()
    .mockRejectedValueOnce(new Error("preload was interrupted"))
    .mockResolvedValueOnce(() => <div>技法已加载</div>);
  const workspace = resultWorkspace(load);
  await expect(workspace.preload()).rejects.toThrow("preload was interrupted");
  render(<WorkspaceChunk label="星运技法"><workspace.Component /></WorkspaceChunk>);
  expect(await screen.findByText("技法已加载")).toBeVisible();
  expect(load).toHaveBeenCalledTimes(2);
});

it("加载模块时显示状态，加载完成后保留工作台内容", async () => {
  let finish!: (value: { default: () => ReactElement }) => void;
  const Deferred = lazy(() => new Promise<{ default: () => ReactElement }>((resolve) => { finish = resolve; }));
  render(<WorkspaceChunk label="盘面"><Deferred /></WorkspaceChunk>);
  expect(screen.getByRole("status")).toHaveTextContent("正在加载盘面");
  await act(async () => { finish({ default: () => <div>已加载盘面</div> }); });
  expect(await screen.findByText("已加载盘面")).toBeVisible();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("模块加载失败时保留外壳并提供刷新入口", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const Broken = lazy(async () => { throw new Error("chunk unavailable"); });
    const view = render(<><div>外壳仍可用</div><WorkspaceChunk label="星运工作台" resetOn={["old"]}><Broken /></WorkspaceChunk></>);
    expect(await screen.findByRole("alert")).toHaveTextContent("星运工作台加载失败");
    expect(screen.getByRole("button", { name: "刷新页面" })).toBeVisible();
    expect(screen.getByText("外壳仍可用")).toBeVisible();
    view.rerender(<><div>外壳仍可用</div><WorkspaceChunk label="星运工作台" resetOn={["new"]}><div>另一项可用</div></WorkspaceChunk></>);
    expect(await screen.findByText("另一项可用")).toBeVisible();
  } finally { spy.mockRestore(); }
});
