// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DualCoreObservatory } from "../src/pages/observatory/DualCoreObservatory";
import { LiveArmillaryDial } from "../src/pages/observatory/LiveArmillaryDial";
import type { UserProfile } from "../src/profile/profileManager";

const TEST_PROFILE: UserProfile = {
  id: "obs-hig-1",
  name: "林清晏",
  gender: "female",
  date: "1996-05-18",
  time: "08:30:00",
  zone: "+08:00",
  cityName: "上海",
  longitude: 121.47,
  latitude: 31.23,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
};

afterEach(() => {
  cleanup();
});

describe("星台页面 Apple HIG 结构与视觉防退化契约", () => {
  it("浑天仪圆心纯化不重复档案与经纬度，权威档案条完整保留不裁切经纬度组合", () => {
    const { container } = render(
      <LiveArmillaryDial
        activeProfile={TEST_PROFILE}
        theme="ink"
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const dialCenter = container.querySelector(".xy-armillary-center") as HTMLElement;
    expect(dialCenter).not.toBeNull();
    expect(dialCenter.textContent).not.toContain("林清晏");
    expect(dialCenter.textContent).not.toContain("121.47°E");

    const profileChip = container.querySelector(".xy-armillary-profile-chip") as HTMLElement;
    expect(profileChip).not.toBeNull();
    expect(profileChip).toHaveAttribute("data-liquid-glass", "pill");
    expect(profileChip.textContent).toContain("林清晏");
    expect(profileChip.textContent).toContain("上海");

    const coordPair = profileChip.querySelector(".xy-armillary-center-coord-pair") as HTMLElement;
    expect(coordPair).not.toBeNull();
    expect(coordPair.textContent).toContain("121.47°E");
    expect(coordPair.textContent).toContain("31.23°N");
  });

  it("时令遥测条使用当令色 .xy-term-badge 而非朱砂 .xy-seal-badge", () => {
    const { container } = render(
      <LiveArmillaryDial
        activeProfile={TEST_PROFILE}
        theme="snow"
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const telemetry = container.querySelector(".xy-armillary-telemetry-line") as HTMLElement;
    expect(telemetry).not.toBeNull();
    expect(telemetry.querySelector(".xy-term-badge")).not.toBeNull();
    expect(telemetry.querySelector(".xy-seal-badge")).toBeNull();
  });

  it("底部浮动 Dock 精确呈现 6 项核心技法，移除重复的 3D 天文馆与全技法入口", () => {
    const onSelectTechnique = vi.fn();
    const { container } = render(
      <LiveArmillaryDial
        activeProfile={TEST_PROFILE}
        theme="paper"
        onSelectTechnique={onSelectTechnique}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    const dock = container.querySelector(".xy-armillary-launch-bar") as HTMLElement;
    expect(dock).not.toBeNull();
    expect(dock).toHaveAttribute("data-liquid-glass", "floating");

    const labels = Array.from(dock.querySelectorAll(".xy-armillary-launch-label")).map((el) => el.textContent?.trim());
    expect(labels).toEqual(["西洋占星", "八字命盘", "紫微斗数", "七政四余", "奇门遁甲", "大六壬"]);
    expect(screen.queryByText("3D 天文馆")).toBeNull();
    expect(screen.queryByText("全技法")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "紫微斗数" }));
    expect(onSelectTechnique).toHaveBeenCalledWith("ziwei", "ziwei");
  });

  it("DualCoreObservatory 顶部浮动控台挂载 Liquid Glass 胶囊且去除 CAD 网格底纹", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("min-width: 1024px"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => true,
    }));

    const { container } = render(
      <DualCoreObservatory
        activeProfile={TEST_PROFILE}
        theme="ink"
        oracleSlot={<div>左核灵枢</div>}
        activeChartSlot={<div>实时占星盘</div>}
        activeChartLabel="西洋占星 · 林清晏"
        onContinueRecent={vi.fn()}
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );

    expect(container.querySelector(".xy-obs-mode-switch")).toHaveAttribute("data-liquid-glass", "pill");
    expect(container.querySelector(".xy-obs-focus-group")).toHaveAttribute("data-liquid-glass", "pill");
    expect(container.querySelector(".xy-obs-studio-link")).toHaveAttribute("data-liquid-glass", "pill");
    expect(container.querySelector(".xy-obs-stage-canvas")).not.toHaveClass("xy-observatory-reticle-bg");

    // 切回浑天观象时实时盘面页签保持简洁「实时盘面」，进入盘面态再展开上下文标题
    fireEvent.click(screen.getByRole("tab", { name: "浑天观象" }));
    expect(screen.getByRole("tab", { name: /实时盘面/ }).textContent).toBe("实时盘面");

    fireEvent.click(screen.getByRole("tab", { name: /实时盘面/ }));
    expect(screen.getByText(/实时盘面 · 西洋占星 · 林清晏/)).toBeVisible();
  });
});
