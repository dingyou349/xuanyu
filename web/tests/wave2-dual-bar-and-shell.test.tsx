import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PanelFrame } from "../src/pages/technique/PanelFrame";
import { StudioCommandBar, StudioModeSwitch } from "../src/components/workbench/StudioCommandBar";
import { StudioProActions } from "../src/components/workbench/StudioProActions";
import { WorkbenchChromeProvider } from "../src/components/workbench/WorkbenchChromeContext";
import { KeyboardShortcutsModal } from "../src/shell/KeyboardShortcutsModal";
import { LingShuCommandPalette } from "../src/shell/LingShuCommandPalette";

describe("Wave 2 dual-bar chrome, overlays & single shell contracts", () => {
  it("defaults PanelFrame to modern shell without .xy-legacy-panel wrapper", () => {
    const { container } = render(<PanelFrame title="占星"><div>盘面内容</div></PanelFrame>);
    expect(container.querySelector(".xy-legacy-panel")).toBeNull();
    expect(screen.getByText("盘面内容")).toBeVisible();
  });

  it("injects unified desktop chart chrome into StudioCommandBar and deduplicates StudioProActions AI button", () => {
    const onOpenCmd = vi.fn();
    const onSwitchProfile = vi.fn();
    const onAskAi = vi.fn();
    const onSave = vi.fn();
    const onShare = vi.fn();
    render(
      <WorkbenchChromeProvider
        value={{
          isDesktop: true,
          kindLabel: "西洋占星",
          profileName: "测试命盘",
          canSwitchProfile: true,
          canAskAi: true,
          canSave: true,
          canExport: true,
          onOpenCommandPalette: onOpenCmd,
          onSwitchProfile,
          onAskAi,
          onSave,
          onOpenShareExport: onShare,
        }}
      >
        <StudioCommandBar
          ariaLabel="西洋占星控制栏"
          left={<StudioModeSwitch value="pro" onChange={vi.fn()} ariaLabel="视图模式" />}
          actions={<StudioProActions getSummaryText={() => "摘要"} aiPrompt="解读星盘" />}
        />
      </WorkbenchChromeProvider>,
    );

    expect(screen.getAllByRole("button", { name: "问灵枢" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /切换技法：当前西洋占星/ }));
    expect(onOpenCmd).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /切换档案：测试命盘/ }));
    expect(onSwitchProfile).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "问灵枢" }));
    expect(onAskAi).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "分享与导出" }));
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it("renders explicit close button on KeyboardShortcutsModal", () => {
    const onClose = vi.fn();
    render(<KeyboardShortcutsModal open onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "关闭快捷键速查" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports pinning favorite techniques directly inside LingShuCommandPalette", () => {
    const onToggleShortcut = vi.fn();
    render(
      <LingShuCommandPalette
        open
        onClose={vi.fn()}
        shortcuts={["bazi"]}
        onToggleShortcut={onToggleShortcut}
        onSelectTechnique={vi.fn()}
        onSelectProfile={vi.fn()}
        onNavigatePage={vi.fn()}
        onSelectAppearance={vi.fn()}
        onQuickCastQimen={vi.fn()}
        onOpenTools={vi.fn()}
        onNewChart={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "取消常用：四柱八字" }));
    expect(onToggleShortcut).toHaveBeenCalledWith("bazi", "bazi");
  });
});
