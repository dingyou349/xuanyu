import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PrecisionTopRail } from "../src/shell/PrecisionTopRail";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";

function makeProps(overrides: Partial<TopBarActionsProps> = {}): TopBarActionsProps {
  return {
    kindLabel: "西洋占星",
    isDesktop: true,
    isDark: false,
    paperTone: "xuan",
    onToggleTheme: vi.fn(),
    onPaperToneChange: vi.fn(),
    onNewChart: vi.fn(),
    onRecalculate: vi.fn(),
    onSaveChart: vi.fn(),
    onOpenChartList: vi.fn(),
    onOpenHelp: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenMembership: vi.fn(),
    onOpenAbout: vi.fn(),
    onExportCopy: vi.fn(),
    onExportFormat: vi.fn(),
    canSave: true,
    canRecalculate: true,
    shareUrl: "https://xuanyu.local/#chart",
    signedIn: true,
    displayName: "玄友",
    onOpenProfile: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    ...overrides,
  };
}

describe("顶栏动作条（P0-1：{header} 插槽的真实内容）", () => {
  it("手机顶栏直接切换当前档案，其他工作台操作仍可在抽屉中使用", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 1023px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onPicker = vi.fn(), onSwitchProfile = vi.fn(), onQuickSwitchProfile = vi.fn(), onSave = vi.fn(), onEditInput = vi.fn(), onQuickAskAi = vi.fn();
    const props = makeProps({ isDesktop: false, onOpenPicker: onPicker, workbench: {
      label: "西洋占星", profileName: "测试档案", canAskAi: false, canSave: true,
      onSwitchProfile, onQuickSwitchProfile, onAskAi: vi.fn(), onQuickAskAi, onEditInput, onSave,
    } });
    const view = render(<TopBarActions {...props} />);
    try {
      const bar = screen.getByTestId("topbar-actions");
      fireEvent.click(within(bar).getByRole("button", { name: "导航：切换技法与页面" }));
      expect(onPicker).toHaveBeenCalledOnce();
      fireEvent.click(within(bar).getByRole("button", { name: "新命盘" }));
      expect(props.onNewChart).toHaveBeenCalledOnce();
      const profile = within(bar).getByRole("button", { name: "切换档案" });
      expect(profile).toHaveTextContent("测试档案");
      fireEvent.click(profile);
      expect(onQuickSwitchProfile).toHaveBeenCalledExactlyOnceWith(profile);
      expect(onSwitchProfile).not.toHaveBeenCalled();
      expect(within(bar).queryByRole("button", { name: "AI 导出" })).toBeNull();
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      const sheet = screen.getByRole("dialog", { name: "页面操作" });
      expect(within(sheet).getByText("测试档案")).toBeVisible();
      expect(within(sheet).getByRole("button", { name: "问 AI" })).toBeDisabled();
      fireEvent.click(within(sheet).getByRole("button", { name: "切换档案" }));
      expect(onQuickSwitchProfile).toHaveBeenCalledTimes(2);
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "页面操作" })).getByRole("button", { name: "改生辰 / 重排" }));
      expect(onEditInput).toHaveBeenCalledOnce();
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "页面操作" })).getByRole("button", { name: "随身问策" }));
      expect(onQuickAskAi).toHaveBeenCalledOnce();
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "页面操作" })).getByRole("button", { name: "保存" }));
      expect(onSave).toHaveBeenCalledOnce();
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "页面操作" })).getByRole("button", { name: "导出 PDF" }));
      expect(props.onExportFormat).toHaveBeenCalledWith("pdf");
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("手机非排盘页面显示当前位置，不沿用上一次的技法名称", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 1023px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const view = render(<TopBarActions {...makeProps({ isDesktop: false, onOpenPicker: vi.fn(), mobilePageLabel: "历典" })} />);
    try {
      expect(screen.getByRole("button", { name: "导航：切换技法与页面" })).toHaveTextContent("历典");
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("键盘可打开菜单、移动到下一项并执行操作", async () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    const trigger = screen.getByRole("button", { name: "新命盘更多操作" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const first = await screen.findByRole("menuitem", { name: /重算当前/ });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "ArrowDown" });
    const second = screen.getByRole("menuitem", { name: /存为命盘/ });
    await waitFor(() => expect(second).toHaveFocus());
    fireEvent.keyDown(second, { key: "Enter" });
    expect(props.onSaveChart).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("Escape 关闭菜单后将焦点归还给打开它的按钮", async () => {
    render(<TopBarActions {...makeProps()} />);
    const trigger = screen.getByRole("button", { name: "设置" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const first = await screen.findByRole("menuitem", { name: /操作手册/ });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("AI 导出主按钮打开的菜单关闭后将焦点还给该按钮", async () => {
    render(<TopBarActions {...makeProps()} />);
    const trigger = screen.getByRole("button", { name: "AI 导出" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const first = await screen.findByRole("menuitem", { name: /复制判读文本/ });
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.keyDown(first, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("导出菜单打开时可切换两个触发入口，并在关闭后回到最后使用的入口", async () => {
    render(<TopBarActions {...makeProps()} />);
    const main = screen.getByRole("button", { name: "AI 导出" });
    const arrow = screen.getByRole("button", { name: "AI 导出更多格式" });
    fireEvent.click(arrow);
    expect(arrow).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(main);
    expect(main).toHaveAttribute("aria-expanded", "true");
    expect(arrow).toHaveAttribute("aria-expanded", "false");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(main).toHaveFocus());
  });

  it("窄视口把命盘列表收进页面操作抽屉，仍可执行", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 1023px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    try {
      const props = makeProps({ isDesktop: false });
      const view = render(<TopBarActions {...props} />);
      const bar = screen.getByTestId("topbar-actions");
      fireEvent.click(within(bar).getByRole("button", { name: "页面操作" }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "页面操作" })).getByRole("button", { name: "命盘列表" }));
      expect(props.onOpenChartList).toHaveBeenCalledOnce();
      view.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("一级根页只输出浮层，顶部条交给 AppShell 品牌栏", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 1023px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    try {
      const view = render(<TopBarActions {...makeProps({ isDesktop: false, isRootStack: true })} />);
      expect(view.container.querySelector(".xy-mobile-topbar")).toBeNull();
      expect(view.container.querySelector(".xy-topbar-actions")).toBeNull();
      view.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("新命盘：主按钮直接起新盘", () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "新命盘" }));
    expect(props.onNewChart).toHaveBeenCalledTimes(1);
  });

  it("新命盘小箭头下拉：重算当前 / 存为命盘 / 命盘列表 三个动作都接真 handler", () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "新命盘更多操作" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /重算当前/ }));
    fireEvent.click(screen.getByRole("button", { name: "新命盘更多操作" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /存为命盘/ }));
    fireEvent.click(screen.getByRole("button", { name: "新命盘更多操作" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /命盘列表/ }));
    expect(props.onRecalculate).toHaveBeenCalledTimes(1);
    expect(props.onSaveChart).toHaveBeenCalledTimes(1);
    expect(props.onOpenChartList).toHaveBeenCalledTimes(1);
  });

  it("没有当前结果时「重算当前 / 存为命盘」置灰（不可点，不是假装可点）", () => {
    const props = makeProps({ canRecalculate: false, canSave: false });
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "新命盘更多操作" }));
    const recalculate = screen.getByRole("menuitem", { name: /重算当前/ });
    const save = screen.getByRole("menuitem", { name: /存为命盘/ });
    expect(recalculate).toHaveAttribute("aria-disabled", "true");
    expect(save).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(recalculate);
    fireEvent.click(save);
    expect(props.onRecalculate).not.toHaveBeenCalled();
    expect(props.onSaveChart).not.toHaveBeenCalled();
  });

  it("AI 导出：复制 / TXT / Word / PDF 四个出口分别调对应 handler", () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "AI 导出更多格式" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /复制判读文本/ }));
    fireEvent.click(screen.getByRole("button", { name: "AI 导出更多格式" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /导出 TXT/ }));
    fireEvent.click(screen.getByRole("button", { name: "AI 导出更多格式" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /导出 Word/ }));
    fireEvent.click(screen.getByRole("button", { name: "AI 导出更多格式" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /导出 PDF/ }));
    expect(props.onExportCopy).toHaveBeenCalledTimes(1);
    expect(props.onExportFormat).toHaveBeenNthCalledWith(1, "txt");
    expect(props.onExportFormat).toHaveBeenNthCalledWith(2, "word");
    expect(props.onExportFormat).toHaveBeenNthCalledWith(3, "pdf");
  });

  it("昼夜切换：桌面顶轨主题色卡胶囊展开后 aria-pressed 反映当前三态外观，点击交回宿主", () => {
    const onSelectAppearance = vi.fn();
    const view = render(
      <PrecisionTopRail
        page="chart"
        onNavigate={vi.fn()}
        theme="ink"
        paperTone="xuan"
        onSelectAppearance={onSelectAppearance}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "外观主题：松墨" }));
    expect(screen.getByRole("button", { name: "切换松墨主题" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "切换宣纸主题" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "切换宣纸主题" }));
    expect(onSelectAppearance).toHaveBeenCalledWith("xuan");
    view.unmount();

    render(
      <PrecisionTopRail
        page="chart"
        onNavigate={vi.fn()}
        theme="paper"
        paperTone="snow"
        onSelectAppearance={onSelectAppearance}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "外观主题：素白" }));
    expect(screen.getByRole("button", { name: "切换素白主题" })).toHaveAttribute("aria-pressed", "true");
  });

  it("移动端外观质感：松墨 / 宣纸 / 素白为单选组，选中态与回调真实生效", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query.includes("max-width"),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onSelectAppearance = vi.fn();
    const props = makeProps({ isDesktop: false, isDark: false, paperTone: "xuan", onSelectAppearance });
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    expect(screen.getByRole("radio", { name: /宣纸/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: /素白/ }));
    expect(onSelectAppearance).toHaveBeenCalledWith("snow");
  });

  it("暗色模式下外观质感也可直接切换至宣纸或素白", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query.includes("max-width"),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onSelectAppearance = vi.fn();
    const props = makeProps({ isDesktop: false, isDark: true, onSelectAppearance });
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    expect(screen.getByRole("radio", { name: /松墨/ })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: /素白/ }));
    expect(onSelectAppearance).toHaveBeenCalledWith("snow");
  });

  it("设置下拉：操作手册 / 我的设置 / 会员与订单 / 关于星阙", () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /操作手册/ }));
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /我的设置/ }));
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /会员与订单/ }));
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /关于玄语/ }));
    expect(props.onOpenHelp).toHaveBeenCalledTimes(1);
    expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
    expect(props.onOpenMembership).toHaveBeenCalledTimes(1);
    expect(props.onOpenAbout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menuitem", { name: /管理工具/ })).toBeNull();
  });

  it("移动端账户与订阅抽屉：已登录给 我的档案 / 退出登录，未登录给 登录 / 注册", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query.includes("max-width"),
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const signedIn = makeProps({ isDesktop: false });
    const panel = render(<TopBarActions {...signedIn} />);
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    fireEvent.click(screen.getByRole("button", { name: "我的档案" }));
    expect(signedIn.onOpenProfile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    fireEvent.click(screen.getByRole("button", { name: "更多系统与账户" }));
    fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
    expect(signedIn.onSignOut).toHaveBeenCalledTimes(1);
    panel.unmount();

    const anonymous = makeProps({ isDesktop: false, signedIn: false, displayName: undefined });
    render(<TopBarActions {...anonymous} />);
    fireEvent.click(screen.getByRole("button", { name: "页面操作" }));
    fireEvent.click(screen.getByRole("button", { name: /登录 \/ 注册/ }));
    expect(anonymous.onSignIn).toHaveBeenCalledTimes(1);
  });

  it("页面二维码：设置菜单入口弹窗里有可复制/可扫的当前页地址", () => {
    const props = makeProps();
    render(<TopBarActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /页面二维码/ }));
    expect(screen.getByTestId("brand-share-url").textContent).toBe("https://xuanyu.local/#chart");
  });
});
