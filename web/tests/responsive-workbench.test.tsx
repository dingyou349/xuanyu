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
    expect(Array.from(workspace.children).map((child) => child.getAttribute("aria-label") ?? child.querySelector("[aria-label]")?.getAttribute("aria-label"))).toEqual(["参数", "盘面", "判读"]);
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
    fireEvent.click(within(settings).getByRole("button", { name: "判读" }));
    const details = screen.getByRole("dialog", { name: "测试盘判读" });
    expect(within(details).getByText("星曜资料")).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "参数" }));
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

it("手机工作台从专用握柄收起，表单不参与拖动并避开软键盘", async () => {
  phoneViewport();
  const viewport = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<input aria-label="参数草稿" defaultValue="初始" />} stage={<span>盘面</span>} details={<span>判读</span>} />);
  try {
    const opener = screen.getByRole("button", { name: "测试盘参数" });
    opener.focus(); fireEvent.click(opener);
    const popup = screen.getByRole("dialog", { name: "测试盘参数" });
    const grip = popup.querySelector('[data-slot="drawer-swipe-handle"]');
    expect(grip).toHaveAttribute("aria-hidden", "true");
    const input = within(popup).getByRole("textbox", { name: "参数草稿" });
    expect(input.closest("[data-base-ui-swipe-ignore]")).not.toBeNull();
    fireEvent.change(input, { target: { value: "草稿内容" } });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    act(() => {
      viewport.height -= 250;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(overlay.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("250px");
    expect(input).toHaveValue("草稿内容");
    act(() => {
      viewport.height = window.innerHeight;
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(overlay.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("");
    fireEvent.click(within(popup).getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(opener).toHaveFocus());
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("手机参数面板从全屏模态退出后隐藏遮罩、恢复焦点并保留未提交内容", async () => {
  phoneViewport();
  const originalOverflow = document.body.style.overflow;
  const view = render(<ResponsiveWorkbench title="测试盘" className="test-workbench"
    settings={<input aria-label="参数草稿" defaultValue="初始" />} stage={<span>盘面</span>} details={<span>判读</span>} />);
  try {
    const opener = screen.getByRole("button", { name: "测试盘参数" });
    opener.focus(); fireEvent.click(opener);
    const popup = screen.getByRole("dialog", { name: "测试盘参数" });
    const overlay = popup.closest<HTMLElement>(".xy-mobile-workbench-overlay")!;
    // 半屏分屏档默认无遮罩（允许直接看盘与点盘）
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();
    // 升至全屏档后挂载模态遮罩与 inert
    fireEvent.click(within(popup).getByRole("button", { name: "全屏" }));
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

it("sheet 模式打开时启用 [0.34, 0.5, 0.88] 四档非模态分屏，半屏与微调档可实时看盘缩放并点选盘面", () => {
  phoneViewport();
  const onChartTap = vi.fn();
  const view = render(<ResponsiveWorkbench title="八字" className="bazi-workbench" workspaceLabel="八字工作台"
    settings={<span>参数区</span>}
    stage={<button type="button" onClick={onChartTap}>点选四柱盘面</button>}
    details={<span>流年判读</span>} />);
  try {
    const workspace = screen.getByLabelText("八字工作台");
    expect(screen.getByRole("group", { name: "八字操作" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "八字判读" }));
    const dialog = screen.getByRole("dialog", { name: "八字判读" });
    expect(dialog).toHaveAttribute("data-snap-points", "");
    expect(dialog).toHaveAttribute("data-snap-point", "0.5");
    expect(workspace).toHaveAttribute("data-sheet-detent", "half");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("50dvh");
    // 半屏态无遮罩，上方盘面可直接点选交互且进入动态适配态
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();
    const stageViewport = workspace.querySelector<HTMLElement>(".xy-adaptive-stage-viewport")!;
    expect(stageViewport).toHaveAttribute("data-stage-fitted", "true");
    fireEvent.click(screen.getByRole("button", { name: "点选四柱盘面" }));
    expect(onChartTap).toHaveBeenCalledTimes(1);

    const switcher = within(dialog).getByRole("group", { name: "面板切换" });
    expect(within(switcher).getByRole("button", { name: "判读" })).toHaveAttribute("aria-pressed", "true");
    expect(within(switcher).getByRole("button", { name: "参数" })).toHaveAttribute("aria-pressed", "false");

    // 切到微调档 (34%)：仍无遮罩并扩大上方盘面空间
    const detents = within(dialog).getByRole("group", { name: "抽屉高度" });
    fireEvent.click(within(detents).getByRole("button", { name: "微调" }));
    expect(dialog).toHaveAttribute("data-snap-point", "0.34");
    expect(workspace).toHaveAttribute("data-sheet-detent", "compact");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("34dvh");
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();

    // 切到全屏档 (88%)：挂载模态遮罩并退出缩盘态
    fireEvent.click(within(detents).getByRole("button", { name: "全屏" }));
    expect(dialog).toHaveAttribute("data-snap-point", "0.88");
    expect(workspace).toHaveAttribute("data-sheet-detent", "full");
    expect(stageViewport).not.toHaveAttribute("data-stage-fitted");
    const visibleBackdrops = screen
      .getAllByTestId("xy-sheet-backdrop")
      .filter((el) => el.style.display !== "none" && !el.hasAttribute("hidden"));
    expect(visibleBackdrops).toHaveLength(1);
    expect(visibleBackdrops[0].closest(".xy-overlay")).toBeNull();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("活体盘面随抽屉在微调 (34%) 与半屏 (50%) 间动态计算等比缩放比例", () => {
  phoneViewport();
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
  const view = render(
    <ResponsiveWorkbench
      title="择日"
      className="election-workbench"
      workspaceLabel="择日工作台"
      settings={<span>参数区</span>}
      stage={<div data-testid="wheel-box">圆盘舞台</div>}
      details={<span>判读区</span>}
    />,
  );
  try {
    const workspace = screen.getByLabelText("择日工作台");
    const stageViewport = workspace.querySelector<HTMLElement>(".xy-adaptive-stage-viewport")!;
    const stageInner = workspace.querySelector<HTMLElement>(".xy-adaptive-stage-inner")!;
    stageViewport.getBoundingClientRect = () => ({ top: 100, left: 0, right: 390, bottom: 540, width: 390, height: 440 } as DOMRect);
    Object.defineProperty(stageInner, "scrollHeight", { configurable: true, value: 440 });

    fireEvent.click(screen.getByRole("button", { name: "择日参数" }));
    const dialog = screen.getByRole("dialog", { name: "择日参数" });
    // 50% 抽屉占用 422px，可用高约 312px，440px 盘面受限并开启内部滚动
    const halfFitH = Number.parseFloat(stageViewport.style.getPropertyValue("--xy-stage-fit-h"));
    expect(stageViewport).toHaveAttribute("data-stage-scrollable", "true");
    expect(halfFitH).toBeGreaterThan(280);
    expect(halfFitH).toBeLessThan(350);

    // 切到 34% 微调档，可用高扩至 ~447px，440px 盘面不再需要滚动截断
    fireEvent.click(within(dialog).getByRole("button", { name: "微调" }));
    const compactFitH = Number.parseFloat(stageViewport.style.getPropertyValue("--xy-stage-fit-h"));
    expect(compactFitH).toBeGreaterThan(halfFitH);
    expect(compactFitH).toBe(440);
    expect(stageViewport).not.toHaveAttribute("data-stage-scrollable", "true");
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("map-sheet 模式以 Peek 起手、无底部坞、在 Peek/Half 下允许点击上方画布，并暴露占用高度变量", () => {
  phoneViewport();
  const onChartTap = vi.fn();
  const view = render(
    <ResponsiveWorkbench
      title="占星"
      className="astro-map-workbench"
      mobilePresentation="map-sheet"
      peekSummary="上升 摩羯 · 太阳 天蝎"
      workspaceLabel="占星工作台"
      settings={<div>参数表单</div>}
      stage={<button type="button" onClick={onChartTap}>点选星盘天体</button>}
      details={<div>行星判读正文</div>}
    />,
  );
  try {
    const workspace = screen.getByLabelText("占星工作台");
    expect(screen.queryByRole("group", { name: "占星操作" })).toBeNull();
    expect(workspace).toHaveAttribute("data-mobile-presentation", "map-sheet");
    expect(workspace).toHaveAttribute("data-sheet-detent", "peek");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("74px");

    const sheet = screen.getByRole("dialog", { name: "占星" });
    expect(sheet).toHaveAttribute("data-snap-points", "");
    expect(sheet).toHaveAttribute("data-snap-point", "74px");
    expect(sheet).not.toHaveAttribute("aria-modal");
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();
    expect(screen.getByText("上升 摩羯 · 太阳 天蝎")).toBeVisible();

    // Peek 状态下上方画布仍可自由交互
    fireEvent.click(screen.getByRole("button", { name: "点选星盘天体" }));
    expect(onChartTap).toHaveBeenCalledTimes(1);

    // 点选「参数」从 Peek 自动升至 Half，且仍不阻塞上方画布
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(workspace).toHaveAttribute("data-sheet-detent", "half");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("50dvh");
    expect(sheet).toHaveAttribute("data-snap-point", "0.5");
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();
    expect(within(sheet).getByText("参数表单")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "点选星盘天体" }));
    expect(onChartTap).toHaveBeenCalledTimes(2);

    // 切到「微调」档 (34%)：进一步放大上方盘面空间
    fireEvent.click(within(sheet).getByRole("button", { name: "微调" }));
    expect(workspace).toHaveAttribute("data-sheet-detent", "compact");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("34dvh");
    expect(sheet).toHaveAttribute("data-snap-point", "0.34");
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();

    // 切回「判读」并升至 Full 档，此时才挂载模态遮罩并阻止外部点击
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    expect(within(sheet).getByText("行星判读正文")).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "展开全屏" }));
    expect(workspace).toHaveAttribute("data-sheet-detent", "full");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("88dvh");
    expect(sheet).toHaveAttribute("data-snap-point", "0.88");
    expect(sheet).toHaveAttribute("aria-modal", "true");
    const fullScrim = screen.getByTestId("xy-sheet-backdrop");
    expect(fullScrim.closest(".xy-overlay")).toBeNull();

    // 点击 Full 遮罩回到 Peek
    fireEvent.click(fullScrim);
    expect(workspace).toHaveAttribute("data-sheet-detent", "peek");
    expect(sheet).toHaveAttribute("data-snap-point", "74px");
    expect(screen.queryByTestId("xy-sheet-backdrop")).toBeNull();
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("抽屉正文内部滚动保护：仅当 scrollTop <= 0 时允许向下拖动手势", () => {
  phoneViewport();
  const view = render(
    <ResponsiveWorkbench
      title="占星"
      className="astro-map-workbench"
      mobilePresentation="map-sheet"
      peekSummary="摘要"
      settings={<span>参数</span>}
      stage={<span>盘面</span>}
      details={<div data-testid="long-reading">长篇判读内容</div>}
    />,
  );
  try {
    const sheet = screen.getByRole("dialog", { name: "占星" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(sheet).toHaveAttribute("data-snap-point", "0.5");

    const overlayBody = sheet.querySelector<HTMLElement>(".xy-overlay-body")!;
    const reading = within(sheet).getByTestId("long-reading");
    Object.defineProperty(overlayBody, "scrollHeight", { configurable: true, value: 800 });
    Object.defineProperty(overlayBody, "clientHeight", { configurable: true, value: 300 });

    // 尚未滚动到顶部时（scrollTop > 0），向抽屉正文加 swipe-ignore 防止误收起
    overlayBody.scrollTop = 120;
    fireEvent.touchStart(reading);
    expect(overlayBody).toHaveAttribute("data-base-ui-swipe-ignore");
    fireEvent.touchEnd(reading);
    expect(overlayBody).not.toHaveAttribute("data-base-ui-swipe-ignore");

    // 回到顶部（scrollTop === 0）时，允许交给 Drawer 换档
    overlayBody.scrollTop = 0;
    fireEvent.touchStart(reading);
    expect(overlayBody).not.toHaveAttribute("data-base-ui-swipe-ignore");
    fireEvent.touchEnd(reading);
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});

it("map-sheet 在 Half 下轻点非交互画布区域收起至 Peek，拖动或点按钮不误收起，且拖动时实时同步占用高度", async () => {
  phoneViewport();
  const onChartTap = vi.fn();
  const view = render(
    <ResponsiveWorkbench
      title="占星"
      className="astro-map-workbench"
      mobilePresentation="map-sheet"
      peekSummary="上升 摩羯 · 太阳 天蝎"
      workspaceLabel="占星工作台"
      settings={<div>参数表单</div>}
      stage={
        <div data-testid="chart-stage-bg">
          <svg data-testid="chart-svg-bg" width="240" height="240" />
          <button type="button" onClick={onChartTap}>点选星体</button>
        </div>
      }
      details={<div>行星判读正文</div>}
    />,
  );
  try {
    const workspace = screen.getByLabelText("占星工作台");
    const sheet = screen.getByRole("dialog", { name: "占星" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(workspace).toHaveAttribute("data-sheet-detent", "half");
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("50dvh");

    // 拖动过程同步 data-sheet-swiping 与实时像素占用高度
    await act(async () => {
      sheet.style.setProperty("--drawer-swipe-movement-y", "-120px");
      sheet.setAttribute("data-swiping", "");
      await Promise.resolve();
    });
    await waitFor(() => expect(workspace).toHaveAttribute("data-sheet-swiping", "true"));
    const liveH = Number.parseInt(workspace.style.getPropertyValue("--xy-sheet-occupied-h"), 10);
    expect(liveH).toBeGreaterThan(Math.round(window.innerHeight * 0.5));

    await act(async () => {
      sheet.removeAttribute("data-swiping");
      sheet.style.removeProperty("--drawer-swipe-movement-y");
      await Promise.resolve();
    });
    await waitFor(() => expect(workspace).not.toHaveAttribute("data-sheet-swiping"));
    expect(workspace.style.getPropertyValue("--xy-sheet-occupied-h")).toBe("50dvh");

    // 点击交互按钮不会误收起
    fireEvent.click(screen.getByRole("button", { name: "点选星体" }));
    expect(onChartTap).toHaveBeenCalledTimes(1);
    expect(workspace).toHaveAttribute("data-sheet-detent", "half");

    // 拖动画布（位移 > 8px）随后的 click 不会误收起
    const svgBg = screen.getByTestId("chart-svg-bg");
    fireEvent.pointerDown(svgBg, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(svgBg, { pointerId: 1, clientX: 130, clientY: 100 });
    fireEvent.pointerUp(svgBg, { pointerId: 1, clientX: 130, clientY: 100 });
    fireEvent.click(svgBg);
    expect(workspace).toHaveAttribute("data-sheet-detent", "half");

    // 轻点非交互画布背景，Half -> Peek
    fireEvent.pointerDown(svgBg, { pointerId: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(svgBg, { pointerId: 2, clientX: 101, clientY: 101 });
    fireEvent.click(svgBg);
    expect(workspace).toHaveAttribute("data-sheet-detent", "peek");
    expect(sheet).toHaveAttribute("data-snap-point", "74px");
  } finally { view.unmount(); vi.unstubAllGlobals(); }
});
