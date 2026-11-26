import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ResponsiveWorkbench } from "../src/components/workbench/ResponsiveWorkbench";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";

function phoneViewport(reducedMotion = false) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)" || (reducedMotion && query === "(prefers-reduced-motion: reduce)"),
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
}

// Model a finite CSS exit so Base UI's real closing lifecycle is observable in jsdom.
function pendingExit(popup: HTMLElement) {
  let finish!: () => void;
  const finished = new Promise<void>(resolve => { finish = resolve; });
  const getAnimations = vi.fn(() => popup.hasAttribute("data-ending-style")
    ? [{ effect: { getTiming: () => ({ duration: 240, iterations: 1 }) }, finished }]
    : []);
  Object.defineProperty(popup, "getAnimations", { configurable: true, value: getAnimations });
  return { finish, getAnimations };
}

it.each([false, true])("桌面工作台可填满外框并保留直接子节点（保留盘面 %s）", (preserveStage) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const settings = <aside aria-label="参数">参数</aside>;
  const stage = <main aria-label="盘面">盘面</main>;
  const details = <aside aria-label="判读">判读</aside>;
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench" desktopColumns="standard"
    desktopFill preserveStage={preserveStage} workspaceLabel="测试工作台" settings={settings} stage={stage} details={details}
    desktopContent={preserveStage ? undefined : <>{settings}{stage}{details}</>} />);
  try {
    const workspace = screen.getByLabelText("测试工作台");
    expect(workspace).toHaveAttribute("data-workbench-columns", "standard");
    expect(workspace).toHaveAttribute("data-workbench-height", "fill");
    expect(Array.from(workspace.children).map((child) => child.getAttribute("aria-label"))).toEqual(["参数", "盘面", "判读"]);
    expect(screen.queryByRole("group", { name: "测试盘操作" })).toBeNull();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("桌面判读直接使用原有侧栏接入共享样式", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench" desktopColumns="standard"
    workspaceLabel="测试工作台" settings={<aside aria-label="参数" />} stage={<main aria-label="盘面" />}
    details={<aside aria-label="判读" />} />);
  try {
    const workspace = screen.getByLabelText("测试工作台");
    expect(workspace.children).toHaveLength(3);
    expect(workspace.lastElementChild).toBe(screen.getByLabelText("判读"));
    expect(workspace.lastElementChild).toHaveAttribute("data-workbench-inspector", "pane");
    expect(screen.getByLabelText("参数")).not.toHaveAttribute("data-workbench-inspector");
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("手机操作区固定在视口并随隐藏的技法一起关闭", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const workbench = (visible: boolean) => <TechniqueVisibility.Provider value={visible}>
    <div style={{ transform: "translateY(-2px)" }}>
      <ResponsiveWorkbench title="测试盘" className="test-workbench" desktopFill workspaceLabel="测试工作台"
        settings={<span>参数内容</span>} stage={<span>盘面内容</span>} details={<span>判读内容</span>} />
    </div>
  </TechniqueVisibility.Provider>;
  const view = render(workbench(true));
  try {
    expect(screen.getByLabelText("测试工作台")).not.toHaveAttribute("data-workbench-height");
    const dock = screen.getByRole("group", { name: "测试盘操作" });
    expect(dock.parentElement).toBe(document.body);
    fireEvent.click(screen.getByRole("button", { name: "测试盘参数" }));
    const settings = screen.getByRole("dialog", { name: "测试盘参数" });
    expect(settings).toBeVisible();
    expect(screen.getByText("参数内容").closest("[data-workbench-settings]")).toHaveAttribute("data-workbench-settings", "sheet");
    expect(screen.getByText("盘面内容").closest("[data-workbench-settings]")).toBeNull();
    expect(screen.getByText("判读内容").closest("[data-workbench-settings]")).toBeNull();
    expect(settings.querySelector("[data-workbench-inspector]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "测试盘判读", hidden: true }));
    const details = screen.getByRole("dialog", { name: "测试盘判读" });
    expect(within(details).getByText("判读内容").closest("[data-workbench-inspector]"))
      .toHaveAttribute("data-workbench-inspector", "sheet");
    view.rerender(workbench(false));
    expect(screen.queryByRole("group", { name: "测试盘操作" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "测试盘参数" })).toBeNull();
    view.rerender(workbench(true));
    expect(screen.getByRole("button", { name: "测试盘参数" })).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "测试盘参数" })).toBeNull();
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("只读盘面没有可开启的面板时不占用底部操作区", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<ResponsiveWorkbench title="只读盘" className="test-workbench"
    showSettings={false} showDetails={false} workspaceLabel="只读工作台"
    settings={null} stage={<span>盘面</span>} details={null} />);
  try {
    expect(screen.queryByRole("group", { name: "只读盘操作" })).toBeNull();
    expect(screen.getByLabelText("只读工作台")).not.toHaveAttribute("data-mobile-actions");
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("手机可从参数直接打开判读，并保留草稿与返回盘面的焦点", async () => {
  phoneViewport();
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<input aria-label="排盘草稿" defaultValue="初始" />}
    stage={<span>盘面</span>} details={<p>星曜资料</p>} />);
  try {
    fireEvent.click(screen.getByRole("button", { name: "测试盘参数" }));
    const settings = screen.getByRole("dialog", { name: "测试盘参数" });
    fireEvent.change(within(settings).getByRole("textbox", { name: "排盘草稿" }), { target: { value: "未提交的参数" } });
    fireEvent.click(within(settings).getByRole("button", { name: "查看判读" }));
    const details = screen.getByRole("dialog", { name: "测试盘判读" });
    expect(within(details).getByText("星曜资料")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "调整参数" }));
    const returned = screen.getByRole("dialog", { name: "测试盘参数" });
    expect(within(returned).getByRole("textbox", { name: "排盘草稿" })).toHaveValue("未提交的参数");
    fireEvent.click(within(returned).getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "测试盘参数" })).toHaveFocus());
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("打开判读时将选中的横向页签滚动到可见位置", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<span>参数</span>} stage={<span>盘面</span>}
    details={<div role="tablist" style={{ overflowX: "auto" }}><button role="tab" aria-selected="true">取象</button></div>} />);
  try {
    const tabs = document.querySelector<HTMLElement>('[role="tablist"]')!;
    const selected = tabs.querySelector<HTMLElement>('[aria-selected="true"]')!;
    tabs.getBoundingClientRect = () => ({ left: 0, right: 320 } as DOMRect);
    selected.getBoundingClientRect = () => ({ left: 350, right: 400 } as DOMRect);
    fireEvent.click(screen.getByRole("button", { name: "测试盘判读" }));
    await waitFor(() => expect(tabs.scrollLeft).toBe(80));
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("参数导航与判读中，滚动容器在页签外层时也能显示选中或聚焦的页签", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<div data-testid="scroll-parent" style={{ overflowX: "auto" }}><div role="tablist">
      <button role="tab" aria-selected="true">当前</button><button role="tab" aria-selected="false">下一项</button>
    </div></div>} stage={<span>盘面</span>} details={<span>判读</span>} />);
  try {
    const parent = screen.getByTestId("scroll-parent");
    const selected = screen.getByRole("tab", { name: "当前", hidden: true });
    const next = screen.getByRole("tab", { name: "下一项", hidden: true });
    parent.getBoundingClientRect = () => ({ left: 0, right: 320 } as DOMRect);
    selected.getBoundingClientRect = () => ({ left: 340, right: 390 } as DOMRect);
    next.getBoundingClientRect = () => ({ left: 400, right: 450 } as DOMRect);
    fireEvent.click(screen.getByRole("button", { name: "测试盘参数" }));
    await waitFor(() => expect(parent.scrollLeft).toBe(70));
    next.focus();
    expect(parent.scrollLeft).toBe(200);
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});

it("手机参数面板退出后隐藏遮罩、恢复焦点并保留未提交内容", async () => {
  phoneViewport();
  const originalOverflow = document.body.style.overflow;
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<input aria-label="参数草稿" defaultValue="初始" />} stage={<span>盘面</span>} details={<span>判读</span>} />);
  try {
    const opener = screen.getByRole("button", { name: "测试盘参数" });
    opener.focus(); fireEvent.click(opener);
    const popup = screen.getByRole("dialog", { name: "测试盘参数" });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    const internalBackdrop = overlay.parentElement?.querySelector("[data-base-ui-inert]");
    expect(internalBackdrop).toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "参数草稿" });
    fireEvent.change(input, { target: { value: "未提交" } });
    const exit = pendingExit(popup);
    fireEvent.click(within(popup).getByRole("button", { name: "关闭" }));
    expect(overlay).toBeVisible();
    expect(overlay).toHaveStyle({ pointerEvents: "none" });
    expect(internalBackdrop).toHaveAttribute("inert");
    expect(popup).toHaveAttribute("data-ending-style");
    expect(input).toHaveValue("未提交");
    await waitFor(() => expect(exit.getAnimations).toHaveBeenCalled());
    await act(async () => { exit.finish(); await Promise.resolve(); });
    await waitFor(() => expect(overlay).not.toBeVisible());
    expect(internalBackdrop).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
    expect(document.body.style.overflow).toBe(originalOverflow);
    fireEvent.click(opener);
    expect(screen.getByRole("textbox", { name: "参数草稿" })).toBe(input);
    expect(input).toHaveValue("未提交");
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("退出中的判读面板快速重开，不会被旧退出结果隐藏", async () => {
  phoneViewport();
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<span>参数</span>} stage={<span>盘面</span>} details={<input aria-label="判读草稿" defaultValue="初始" />} />);
  try {
    const opener = screen.getByRole("button", { name: "测试盘判读" });
    opener.focus(); fireEvent.click(opener);
    const popup = screen.getByRole("dialog", { name: "测试盘判读" });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    const input = screen.getByRole("textbox", { name: "判读草稿" });
    fireEvent.change(input, { target: { value: "草稿" } });
    const exit = pendingExit(popup);
    fireEvent.click(within(popup).getByRole("button", { name: "关闭" }));
    expect(overlay).toBeVisible();
    await waitFor(() => expect(exit.getAnimations).toHaveBeenCalled());
    fireEvent.click(opener);
    await act(async () => { exit.finish(); await Promise.resolve(); });
    await waitFor(() => expect(popup).not.toHaveAttribute("data-ending-style"));
    expect(overlay).toBeVisible();
    expect(screen.getByRole("dialog", { name: "测试盘判读" })).toBe(popup);
    expect(input).toHaveValue("草稿");
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("切换工作台面板时旧面板退出不会抢回新面板的焦点", async () => {
  phoneViewport();
  const changed = vi.fn();
  const workbench = (settingsOpen: boolean, detailsOpen: boolean) => <ResponsiveWorkbench title="测试盘" className="test-workbench"
    settingsOpen={settingsOpen} onSettingsOpenChange={changed} detailsOpen={detailsOpen} onDetailsOpenChange={changed}
    settings={<input aria-label="参数输入" />} stage={<span>盘面</span>} details={<input aria-label="判读输入" />} />;
  const view = render(workbench(true, false));
  try {
    const settings = screen.getByRole("dialog", { name: "测试盘参数" });
    const settingsOverlay = settings.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    const exit = pendingExit(settings);
    view.rerender(workbench(false, true));
    expect(settingsOverlay).toBeVisible();
    expect(settingsOverlay).toHaveStyle({ pointerEvents: "none" });
    await waitFor(() => expect(exit.getAnimations).toHaveBeenCalled());
    const detailsInput = screen.getByRole("textbox", { name: "判读输入" });
    detailsInput.focus();
    await act(async () => { exit.finish(); await Promise.resolve(); });
    await waitFor(() => expect(settingsOverlay).not.toBeVisible());
    expect(detailsInput).toHaveFocus();
    expect(screen.getByRole("dialog", { name: "测试盘判读" })).toBeVisible();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("较早退出的面板不会覆盖后来关闭的面板的焦点", async () => {
  phoneViewport();
  const changed = vi.fn();
  const workbench = (settingsOpen: boolean, detailsOpen: boolean) => <ResponsiveWorkbench title="测试盘" className="test-workbench"
    settingsOpen={settingsOpen} onSettingsOpenChange={changed} detailsOpen={detailsOpen} onDetailsOpenChange={changed}
    settings={<input aria-label="参数输入" />} stage={<span>盘面</span>} details={<input aria-label="判读输入" />} />;
  const view = render(workbench(true, false));
  try {
    const settings = screen.getByRole("dialog", { name: "测试盘参数" });
    const settingsExit = pendingExit(settings);
    view.rerender(workbench(false, true));
    await waitFor(() => expect(settingsExit.getAnimations).toHaveBeenCalled());
    const details = screen.getByRole("dialog", { name: "测试盘判读" });
    const detailsExit = pendingExit(details);
    view.rerender(workbench(false, false));
    await waitFor(() => expect(detailsExit.getAnimations).toHaveBeenCalled());
    await act(async () => { detailsExit.finish(); await Promise.resolve(); });
    const detailsButton = screen.getByRole("button", { name: "测试盘判读" });
    await waitFor(() => expect(detailsButton).toHaveFocus());
    await act(async () => { settingsExit.finish(); await Promise.resolve(); });
    expect(detailsButton).toHaveFocus();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("没有运行中动画时关闭面板并释放遮罩", async () => {
  phoneViewport(true);
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<input aria-label="参数草稿" defaultValue="初始" />} stage={<span>盘面</span>} details={<span>判读</span>} />);
  try {
    const opener = screen.getByRole("button", { name: "测试盘参数" });
    opener.focus(); fireEvent.click(opener);
    const popup = screen.getByRole("dialog", { name: "测试盘参数" });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    fireEvent.click(within(popup).getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(overlay).not.toBeVisible());
    await waitFor(() => expect(opener).toHaveFocus());
    expect(popup).toBeInTheDocument();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("技法隐藏时立即隐藏面板，返回后不会出现退出残影", async () => {
  phoneViewport();
  const workbench = (visible: boolean) => <TechniqueVisibility.Provider value={visible}>
    <ResponsiveWorkbench title="测试盘" className="test-workbench"
      settings={<span>参数</span>} stage={<span>盘面</span>} details={<span>判读</span>} />
  </TechniqueVisibility.Provider>;
  const view = render(workbench(true));
  try {
    fireEvent.click(screen.getByRole("button", { name: "测试盘参数" }));
    const popup = screen.getByRole("dialog", { name: "测试盘参数" });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    const exit = pendingExit(popup);
    view.rerender(workbench(false));
    expect(overlay).not.toBeVisible();
    view.rerender(workbench(true));
    expect(overlay).not.toBeVisible();
    await act(async () => { exit.finish(); await Promise.resolve(); });
    expect(screen.queryByRole("dialog", { name: "测试盘参数" })).toBeNull();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});
