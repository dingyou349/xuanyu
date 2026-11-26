import { lazy, type ReactElement } from "react";
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";
import { EmptyChartState } from "../src/components/chart/EmptyChartState";
import { ResponsiveWorkbench } from "../src/components/workbench/ResponsiveWorkbench";
import { TechniqueSkeleton } from "../src/components/workbench/TechniqueSkeleton";

it("首次计算八字显示四柱占位，不再显示占星圆盘", () => {
  render(<EmptyChartState calculating moduleLabel="八字" skeleton={{ kind: "bazi" }} />);
  const skeleton = screen.getByTestId("technique-skeleton");
  expect(skeleton.querySelectorAll(".technique-skeleton__pillar")).toHaveLength(4);
  expect(skeleton.querySelector(".technique-skeleton__wheel")).toBeNull();
  expect(skeleton).toHaveAttribute("aria-busy", "true");
});

it.each([
  ["紫微", { kind: "ziwei" }, "palaces", ".technique-skeleton__palace", 12],
  ["奇门", { kind: "qimen" }, "nine-palaces", ".technique-skeleton__palace", 9],
  ["六爻", { kind: "guazhan" }, "hexagram", ".technique-skeleton__hexagram", 2],
  ["黄历", { kind: "calendar" }, "calendar", ".technique-skeleton__day", 35],
  ["塔罗", { kind: "tarot", itemCount: 7 }, "cards", ".technique-skeleton__card", 7],
  ["小六壬", { kind: "xiaoliuren" }, "six-palaces", ".technique-skeleton__palace", 6],
  ["土占", { kind: "geomancy" }, "shield", ".technique-skeleton__figure", 16],
  ["六壬兼容入口", { kind: "liureng" }, "palaces", ".technique-skeleton__palace", 12],
  ["奇门择日", { kind: "zeri", variant: "qimenzeri" }, "nine-palaces", ".technique-skeleton__palace", 9],
  ["八字择日", { kind: "zeri", variant: "bazizeri" }, "four-pillars", ".technique-skeleton__pillar", 4],
  ["紫微择日", { kind: "zeri", variant: "ziweizeri" }, "palaces", ".technique-skeleton__palace", 12],
] as const)("%s加载时呈现实际主内容结构", (label, spec, layout, selector, count) => {
  render(<TechniqueSkeleton label={label} {...spec} />);
  const skeleton = screen.getByTestId("technique-skeleton");
  expect(skeleton).toHaveAttribute("data-skeleton-layout", layout);
  expect(skeleton.querySelectorAll(selector)).toHaveLength(count);
  expect(skeleton.querySelector(".technique-skeleton__wheel")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

it("同一加载边界切换辅盘子页时立即更新布局并保持加载状态", async () => {
  let finish!: (module: { default: () => ReactElement }) => void;
  const Deferred = lazy(() => new Promise<{ default: () => ReactElement }>(resolve => { finish = resolve; }));
  const statuses: string[] = [];
  const onStatusChange = (status: string) => statuses.push(status);
  const view = render(<WorkspaceChunk label="辅盘" loadingVariant="technique" skeleton={{ kind: "germany", variant: "acg" }} onStatusChange={onStatusChange}><Deferred /></WorkspaceChunk>);
  expect(screen.getByTestId("technique-skeleton")).toHaveAttribute("data-skeleton-layout", "map");
  view.rerender(<WorkspaceChunk label="辅盘" loadingVariant="technique" skeleton={{ kind: "germany", variant: "thirteen" }} onStatusChange={onStatusChange}><Deferred /></WorkspaceChunk>);
  expect(screen.getByTestId("technique-skeleton")).toHaveAttribute("data-skeleton-layout", "wheel");
  expect(statuses).toEqual(["loading"]);
  await act(async () => finish({ default: () => <div>当前辅盘就绪</div> }));
  expect(await screen.findByText("当前辅盘就绪")).toBeVisible();
  expect(screen.queryByTestId("technique-skeleton")).toBeNull();
  expect(statuses).toEqual(["loading", "ready"]);
});

it("星运主限表与主限法盘按当前子页分别占位", () => {
  const view = render(<TechniqueSkeleton label="星运" directionTab="primarydirect" />);
  expect(screen.getByTestId("technique-skeleton")).toHaveAttribute("data-skeleton-layout", "table");
  expect(screen.getByTestId("technique-skeleton").querySelectorAll(".technique-skeleton__table-row").length).toBeGreaterThan(3);
  view.rerender(<TechniqueSkeleton label="星运" directionTab="primarydirchart" />);
  expect(screen.getByTestId("technique-skeleton")).toHaveAttribute("data-skeleton-layout", "wheel");
});

it.each([
  ["AI 解读", "ai", "chat"],
  ["命盘档案", "history", "list"],
  ["技法列表", "techniques", "catalog"],
  ["玄史", "xuanshi", "reading"],
] as const)("%s代码加载使用对应页面结构", (label, page, layout) => {
  const Pending = lazy(() => new Promise<{ default: () => ReactElement }>(() => {}));
  render(<WorkspaceChunk label={label} skeleton={{ page }}><Pending /></WorkspaceChunk>);
  expect(screen.getByRole("status")).toHaveTextContent(`正在加载${label}`);
  expect(screen.getByTestId("technique-skeleton")).toHaveAttribute("data-skeleton-layout", layout);
});

it("AI 整页加载保留会话、聊天与本轮上下文三个区域", () => {
  const view = render(<TechniqueSkeleton label="AI 解读" page="ai" />);
  const skeleton = screen.getByTestId("technique-skeleton");
  expect(skeleton.querySelector(".technique-skeleton__settings")).not.toBeNull();
  expect(skeleton.querySelector(".technique-skeleton__composer")).not.toBeNull();
  expect(skeleton.querySelector(".technique-skeleton__inspector")).not.toBeNull();
  view.rerender(<TechniqueSkeleton label="AI 解读" page="ai" scope="stage" />);
  expect(screen.getByTestId("technique-skeleton").querySelector(".technique-skeleton__inspector")).toBeNull();
});

it("已有参数与判读栏的工作台只替换主内容，结果就绪后移除骨架", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const content = (loading: boolean) => <ResponsiveWorkbench title="主限法" className="test-workbench" initialLoading={loading}
    loadingSkeleton={{ directionTab: "primarydirect" }} settings={<aside>真实参数</aside>} details={<aside>真实判读</aside>} stage={<main>实际结果</main>} />;
  const view = render(content(true));
  try {
    const skeleton = screen.getByTestId("technique-skeleton");
    expect(skeleton).toHaveAttribute("data-skeleton-scope", "stage");
    expect(skeleton).toHaveAttribute("data-skeleton-layout", "table");
    expect(skeleton.querySelector(".technique-skeleton__inspector")).toBeNull();
    expect(screen.getByText("真实参数")).toBeVisible();
    expect(screen.getByText("真实判读")).toBeVisible();
    view.rerender(content(false));
    expect(screen.getByText("实际结果")).toBeVisible();
    expect(screen.queryByTestId("technique-skeleton")).toBeNull();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("未知内容使用中性的文本占位，显式布局和数量可覆盖默认值", () => {
  const view = render(<TechniqueSkeleton label="新技法" kind="future-technique" />);
  expect(screen.getByTestId("technique-skeleton").querySelector(".technique-skeleton__wheel")).toBeNull();
  view.rerender(<TechniqueSkeleton label="宽表" layout="table" columns={8} rows={4} scope="stage" />);
  const rows = screen.getByTestId("technique-skeleton").querySelectorAll(".technique-skeleton__table-row");
  expect(rows).toHaveLength(5);
  expect(rows[0].children).toHaveLength(8);
});
