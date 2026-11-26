import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";
import { AppShell } from "../src/shell/AppShell";
import { TechniquePage } from "../src/pages/technique/TechniquePage";

const noop = () => {};
const topbar: TopBarActionsProps = {
  kindLabel: "比较盘", onOpenPicker: noop, isDesktop: true, isDark: true, paperTone: "xuan",
  onToggleTheme: noop, onPaperToneChange: noop, onNewChart: noop, onRecalculate: noop,
  onSaveChart: noop, onOpenChartList: noop, onOpenHelp: noop, onOpenSettings: noop,
  onOpenMembership: noop, onOpenAbout: noop, onExportCopy: noop, onExportFormat: noop,
  canSave: true, canRecalculate: true, shareUrl: "http://localhost/", signedIn: false,
  onOpenProfile: noop, onSignIn: noop, onSignOut: noop,
};

describe("统一工作台顶栏", () => {
  it("将当前技法的档案和结果动作放入应用顶栏，切页后不残留旧动作", () => {
    const onProfile = vi.fn(), onSave = vi.fn(), onAi = vi.fn();
    const shell = (step?: "input" | "result", label = "比较盘") => <AppShell page="chart" onNavigate={noop} onMore={noop}
      moreOpen={false} onCloseMore={noop} showFooter={false} header={<TopBarActions {...topbar}
        workbench={step ? { label, profileName: "测试档案", chartName: "测试命盘",
          provenance: step === "result" ? { origin: "anonymous" } : undefined,
          canAskAi: step === "result", canSave: step === "result",
          onSwitchProfile: onProfile, onAskAi: onAi, onSave } : undefined} />}>
      {step ? <TechniquePage kind="synastry" label={label} mode="natal" step={step}
        input={<div>输入</div>} result={<div>结果</div>} /> : null}
    </AppShell>;
    const view = render(shell("result"));
    const bar = screen.getByTestId("topbar-actions");
    expect(within(bar).getByRole("heading", { name: "比较盘" })).toBeInTheDocument();
    expect(within(bar).getByText("测试命盘")).toBeInTheDocument();
    expect(within(bar).getByText("匿名排盘")).toBeInTheDocument();
    fireEvent.click(within(bar).getByRole("button", { name: /切换档案/ }));
    fireEvent.click(within(bar).getByRole("button", { name: "问 AI" }));
    fireEvent.click(within(bar).getByRole("button", { name: "保存" }));
    expect(onProfile).toHaveBeenCalledOnce();
    expect(onAi).toHaveBeenCalledOnce();
    expect(onSave).toHaveBeenCalledOnce();
    expect(view.container.querySelectorAll('[aria-label="工作台动作"]')).toHaveLength(1);
    expect(screen.getAllByRole("heading", { name: "比较盘" })).toHaveLength(1);

    view.rerender(shell("input", "卜卦盘"));
    expect(within(bar).getByRole("heading", { name: "卜卦盘" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "保存" })).toBeDisabled();
    expect(within(bar).getByRole("button", { name: "问 AI" })).toBeDisabled();
    expect(within(bar).queryByText("匿名排盘")).toBeNull();
    view.rerender(shell());
    expect(within(bar).queryByRole("heading", { name: "卜卦盘" })).toBeNull();
  });
  it("顶栏独立渲染时保留工作台标题和操作", () => {
    const onProfile = vi.fn();
    render(<TopBarActions {...topbar} workbench={{ label: "比较盘", profileName: "测试档案",
      canAskAi: true, canSave: true, onSwitchProfile: onProfile, onAskAi: noop, onSave: noop }} />);
    expect(screen.getByRole("heading", { name: "比较盘" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /切换档案/ }));
    expect(onProfile).toHaveBeenCalledOnce();
  });

});
