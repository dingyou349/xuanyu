// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DualCoreObservatory } from "../src/pages/observatory/DualCoreObservatory";
import type { UserProfile } from "../src/profile/profileManager";

const PROFILE: UserProfile = {
  id: "self-panel-toggle",
  name: "林清晏",
  gender: "female",
  date: "1994-06-18",
  time: "10:30:00",
  zone: "+08:00",
  latitude: 30.27,
  longitude: 120.15,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

function stubDesktopViewport() {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("min-width: 1024px"),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DualCoreObservatory right technique panel collapse/expand", () => {
  it("expands from collapsed state, collapses cleanly, and restores last active technique tab", () => {
    stubDesktopViewport();

    const { container } = render(
      <DualCoreObservatory
        activeProfile={PROFILE}
        theme="paper"
        oracleSlot={<div>问策对话区</div>}
        activeChartSlot={<div>八字实盘画布</div>}
        activeChartLabel="八字"
        overviewSlot={<div>多维概览画布</div>}
        stageModeRequest={{ mode: "chart", token: 1 }}
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const shell = container.querySelector(".xy-obs-shell")!;
    expect(shell).not.toHaveClass("is-oracle-focused");
    expect(screen.getByText("八字实盘画布")).toBeVisible();

    // Collapse the right panel from real-time chart mode
    fireEvent.click(screen.getByRole("button", { name: "收起右侧技法面板" }));
    expect(shell).toHaveClass("is-oracle-focused");

    // Collapsed restore button displays the remembered chart label and re-expands back into chart mode
    const expandBtn = screen.getByRole("button", { name: "展开右侧技法面板" });
    expect(expandBtn).toHaveTextContent("展开 · 八字");
    fireEvent.click(expandBtn);
    expect(shell).not.toHaveClass("is-oracle-focused");
    expect(screen.getByText("八字实盘画布")).toBeVisible();

    // Switch to 多维概览, collapse, and verify expand restores 多维概览
    fireEvent.click(screen.getByRole("tab", { name: "多维概览" }));
    expect(screen.getByText("多维概览画布")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "收起右侧技法面板" }));
    expect(shell).toHaveClass("is-oracle-focused");
    const expandOverviewBtn = screen.getByRole("button", { name: "展开右侧技法面板" });
    expect(expandOverviewBtn).toHaveTextContent("展开 · 概览");
    fireEvent.click(expandOverviewBtn);
    expect(shell).not.toHaveClass("is-oracle-focused");
    expect(screen.getByText("多维概览画布")).toBeVisible();

    // Switch to 白话速览 while hasChart is true, collapse, and verify expand restores 白话速览
    fireEvent.click(screen.getByRole("tab", { name: "白话速览" }));
    expect(screen.getByRole("region", { name: "我的白话速览" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "收起右侧技法面板" }));
    expect(shell).toHaveClass("is-oracle-focused");
    const expandPlainBtn = screen.getByRole("button", { name: "展开右侧技法面板" });
    expect(expandPlainBtn).toHaveTextContent("展开 · 速览");
    fireEvent.click(expandPlainBtn);
    expect(shell).not.toHaveClass("is-oracle-focused");
    expect(screen.getByRole("region", { name: "我的白话速览" })).toBeVisible();
  });

  it("collapses and re-expands plain overview drawer cleanly", () => {
    stubDesktopViewport();

    const { container } = render(
      <DualCoreObservatory
        activeProfile={PROFILE}
        theme="paper"
        oracleSlot={<div>问策对话区</div>}
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const shell = container.querySelector(".xy-obs-shell")!;
    expect(shell).toHaveClass("is-oracle-focused");

    fireEvent.click(screen.getByRole("button", { name: "展开右侧技法面板" }));
    expect(shell).not.toHaveClass("is-oracle-focused");
    expect(screen.getByRole("region", { name: "我的白话速览" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "收起右侧技法面板" }));
    expect(shell).toHaveClass("is-oracle-focused");
  });
});
