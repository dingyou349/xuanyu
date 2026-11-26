import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "../src/components/AppHeader";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import type { ThemeId } from "../src/theme";

vi.mock("../src/ModuleForm", () => ({ ModuleSelector: () => null }));

describe("顶部主题选择", () => {
  it("公开单选状态并用方向键切换主题", async () => {
    const changed = vi.fn();
    function Header() {
      const [theme, setTheme] = useState<ThemeId>("ink");
      return <AppHeader sidebarCollapsed={false} onToggleSidebar={() => {}} page="chart"
        techniqueHovered={false} techniqueDismissed={false} onMouseEnterTechnique={() => {}}
        onMouseLeaveTechnique={() => {}} onKeyDownTechnique={() => {}} onCloseTechniqueHover={() => {}}
        modules={[]} kind="astro" theme={theme} hasChart={false} customShortcuts={[]}
        onSaveCustomShortcuts={() => {}} onOpenMobileSecondary={() => {}} onSelectTechnique={() => {}}
        onKindChange={() => {}} activeProfile={DEFAULT_PROFILES[0]} onOpenProfileModal={() => {}}
        onThemeChange={next => { changed(next); setTheme(next); }} session={null}
        onNavigate={() => {}} onOpenAuth={() => {}} />;
    }
    render(<Header />);
    const ink = screen.getByRole("radio", { name: "墨夜" });
    const paper = screen.getByRole("radio", { name: "宣纸" });
    expect(ink).toBeChecked();
    expect(paper).not.toBeChecked();
    ink.focus();
    fireEvent.keyDown(ink, { key: "ArrowRight" });
    await waitFor(() => expect(paper).toHaveFocus());
    expect(paper).toBeChecked();
    expect(changed).toHaveBeenLastCalledWith("paper");
  });
});
