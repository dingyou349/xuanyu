import { lazy, type ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";
import { EmptyChartState } from "../src/components/chart/EmptyChartState";

it("技法代码加载期间显示骨架，完成后显示内容", async () => {
  let finish!: (module: { default: () => ReactElement }) => void;
  const Deferred = lazy(() => new Promise<{ default: () => ReactElement }>((resolve) => { finish = resolve; }));
  render(<WorkspaceChunk label="盘面" loadingVariant="technique"><Deferred /></WorkspaceChunk>);
  expect(screen.getByRole("status")).toHaveTextContent("正在加载盘面");
  expect(screen.getByTestId("technique-skeleton")).toBeVisible();
  await act(async () => finish({ default: () => <div>盘面已就绪</div> }));
  expect(await screen.findByText("盘面已就绪")).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).not.toBeInTheDocument();
});

it("初次计算期间显示骨架，结束后恢复空状态", () => {
  const view = render(<EmptyChartState calculating moduleLabel="八字" />);
  expect(screen.getByRole("status")).toHaveTextContent("正在计算八字");
  expect(screen.getByTestId("technique-skeleton")).toBeVisible();
  view.rerender(<EmptyChartState calculating={false} moduleLabel="八字" />);
  expect(screen.queryByTestId("technique-skeleton")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "尚未生成盘面" })).toBeVisible();
});

it("排盘失败保留在当前工作台，并提供返回参数的操作", () => {
  const edit = vi.fn();
  render(<EmptyChartState calculating={false} moduleLabel="八字"
    error="本地计算服务未就绪，请重试。" onEditInput={edit} />);
  expect(screen.getByRole("heading", { name: "八字排盘失败" })).toBeVisible();
  expect(screen.getByRole("alert")).toHaveTextContent("本地计算服务未就绪");
  fireEvent.click(screen.getByRole("button", { name: "编辑排盘资料" }));
  expect(edit).toHaveBeenCalledOnce();
});
