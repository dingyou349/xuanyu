import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";
import { buildAllSnapshotsDocument } from "../src/shell/aiExportAll";
import { GLOBAL_SETTINGS_EVENT, readGlobalSettings } from "../src/shell/globalSettings";
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

function makeProps(overrides: Partial<TopBarActionsProps> = {}): TopBarActionsProps {
  return {
    kindLabel: "西洋占星",
    onOpenPicker: vi.fn(),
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

function openSettingsMenu() {
  fireEvent.click(screen.getByRole("button", { name: "设置" }));
}

async function openGlobalSettings() {
  openSettingsMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: /全局设置/ }));
  return screen.findByRole("dialog", { name: "全局设置" });
}

function openExportMenu() {
  fireEvent.click(screen.getByRole("button", { name: "AI 导出更多格式" }));
}

function storedGlobalSetup(): Record<string, unknown> {
  const raw = globalThis.localStorage.getItem("globalSetup");
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

beforeEach(() => {
  globalThis.localStorage.clear();
  __resetTechniqueSnapshots();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("顶栏残留缺口（E4b：导航 / 全局设置 / 全部判读）", () => {
  it("导航按钮显示当前技法名并交回选择器；没有 handler 时不渲染空按钮", () => {
    const withPicker = makeProps();
    const view = render(<TopBarActions {...withPicker} />);
    const button = screen.getByRole("button", { name: "导航：切换技法与页面" });
    expect(button).toHaveTextContent("西洋占星");
    fireEvent.click(button);
    expect(withPicker.onOpenPicker).toHaveBeenCalledTimes(1);
    view.unmount();

    render(<TopBarActions {...makeProps({ onOpenPicker: undefined })} />);
    expect(screen.queryByRole("button", { name: "导航：切换技法与页面" })).toBeNull();
  });

  it("设置下拉新增「全局设置」，点开是真实弹窗（不是空项）", async () => {
    render(<TopBarActions {...makeProps()} />);
    openSettingsMenu();
    expect(screen.getByRole("menuitem", { name: /全局设置/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /全局设置/ }));
    expect(await screen.findByRole("dialog", { name: "全局设置" })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("global-settings-done"));
    expect(screen.queryByRole("dialog", { name: "全局设置" })).toBeNull();
  });

  it("日界点 / 晚子时写入 globalSetup 并广播事件，未知历史键原样保留", async () => {
    globalThis.localStorage.setItem("globalSetup", JSON.stringify({ theme: "ink", dayBoundary: "after23" }));
    const listener = vi.fn();
    window.addEventListener(GLOBAL_SETTINGS_EVENT, listener);
    render(<TopBarActions {...makeProps()} />);
    await openGlobalSettings();

    fireEvent.click(screen.getByRole("radio", { name: "24 点算第二天" }));
    expect(storedGlobalSetup().dayBoundary).toBe("after24");
    expect(storedGlobalSetup().theme).toBe("ink");
    expect(screen.getByTestId("global-settings-summary")).toHaveTextContent("24 点算第二天");

    fireEvent.click(screen.getByRole("radio", { name: "今日日干起子时" }));
    expect(storedGlobalSetup().lateZiHourMode).toBe("today");
    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener(GLOBAL_SETTINGS_EVENT, listener);
  });

  it("择日快照上限按 10-500 / 0-20 夹取，非法输入回退，恢复默认不动其它键", async () => {
    globalThis.localStorage.setItem("globalSetup", JSON.stringify({ dayBoundary: "after24", keep: 1 }));
    render(<TopBarActions {...makeProps()} />);
    await openGlobalSettings();

    const maxRows = screen.getByRole("spinbutton", { name: "命中清单最多列出（段）" });
    fireEvent.change(maxRows, { target: { value: "9999" } });
    fireEvent.blur(maxRows);
    expect(storedGlobalSetup().zeriSnapshotMaxRows).toBe(500);

    const explain = screen.getByRole("spinbutton", { name: "前 N 段附推演脉络（段）" });
    fireEvent.change(explain, { target: { value: "-8" } });
    fireEvent.blur(explain);
    expect(storedGlobalSetup().zeriSnapshotExplainRows).toBe(0);

    fireEvent.click(screen.getByTestId("global-settings-reset"));
    expect(readGlobalSettings()).toEqual({
      dayBoundary: "after23",
      lateZiHourMode: "nextDay",
      wheelVisualStyle: "astrolabe",
      zeriSnapshotMaxRows: 60,
      zeriSnapshotExplainRows: 3,
    });
    expect(storedGlobalSetup().keep).toBe(1);
  });

  it("没有快照时「复制全部 / 导出全部」只提示，不写剪贴板也不触发下载", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<TopBarActions {...makeProps()} />);

    openExportMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /复制全部判读/ }));
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByText(/暂无可导出的盘面摘要/).closest(".xy-toast-stack")?.parentElement).toBe(document.body);

    openExportMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /导出全部 TXT/ }));
    });
    expect(clickSpy).not.toHaveBeenCalled();
    expect(screen.getAllByText(/暂无可导出的盘面摘要/).at(-1)?.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
    clickSpy.mockRestore();
  });

  it("有快照时「复制全部判读」把每段真实判读都交给剪贴板", async () => {
    saveTechniqueSnapshot("bazi", "八字判读：日主偏弱。");
    saveTechniqueSnapshot("ziwei", "紫微判读：命宫天机。");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<TopBarActions {...makeProps()} />);

    openExportMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /复制全部判读/ }));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain("八字判读：日主偏弱。");
    expect(text).toContain("紫微判读：命宫天机。");
    expect(text).toContain("◆");
    expect(screen.getByText("已复制 2 段判读").closest(".xy-toast-stack")?.parentElement).toBe(document.body);
  });

  it("「导出全部 TXT」真的走下载通道（文件名与正文都是合并后的真实快照）", async () => {
    saveTechniqueSnapshot("bazi", "八字判读：日主偏弱。");
    const createObjectURL = vi.fn(() => "blob:xuanyu-all");
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<TopBarActions {...makeProps()} />);
    openExportMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: /导出全部 TXT/ }));
    });

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText("已导出 1 段判读").closest(".xy-toast-stack")?.parentElement).toBe(document.body);
    clickSpy.mockRestore();
  });

  it("合并文档：标题 / 快照数量 / 每段标题齐全，空快照时如实标注", () => {
    const empty = buildAllSnapshotsDocument(new Date("2026-10-23T01:00:00Z"));
    expect(empty.count).toBe(0);
    expect(empty.document.hasSnapshot).toBe(false);
    expect(empty.document.text).toContain("（本机尚未保存任何盘面摘要");
    expect(empty.document.fileName).toMatch(/^玄语-全部判读-\d{8}-\d{4}\.txt$/);

    saveTechniqueSnapshot("bazi", "八字判读：日主偏弱。");
    const filled = buildAllSnapshotsDocument(new Date("2026-10-23T01:00:00Z"));
    expect(filled.count).toBe(1);
    expect(filled.document.hasSnapshot).toBe(true);
    expect(filled.document.text).toContain("摘要数量：1 段");
    expect(filled.document.text).toContain("八字判读：日主偏弱。");
  });
});
