import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const lens = vi.hoisted(() => ({ mount: vi.fn(), dispose: vi.fn() }));
vi.mock("../src/components/ui/liquid-glass/mount-glass-lens", () => ({ mountGlassLens: lens.mount }));
vi.mock("../src/shell/useDesktopLayout", () => ({ useDesktopLayout: () => true }));
vi.mock("../src/shell/Sidebar", () => ({ Sidebar: () => <aside>导航</aside> }));
vi.mock("../src/shell/BottomTabBar", () => ({ BottomTabBar: () => null }));
vi.mock("../src/shell/MoreSheet", () => ({ MoreSheet: () => null }));
vi.mock("../src/shell/SiteFooter", () => ({ SiteFooter: () => null }));
import { AppShell } from "../src/shell/AppShell";
import { HomeHero } from "../src/pages/home/HomeHero";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("万象卷首使用当前主题壳层，保留按钮语义且不启动装饰镜片", () => {
  lens.mount.mockReturnValue(lens.dispose);
  const quickCast = vi.fn(), browse = vi.fn();
  const view = render(<AppShell page="techniques" onNavigate={vi.fn()} onMore={vi.fn()} moreOpen={false} onCloseMore={vi.fn()}>
    <HomeHero onQuickCast={quickCast} onBrowse={browse} />
  </AppShell>);
  const scene = view.container.querySelector(".xy-app.xy-shell");
  expect(scene).toHaveClass("xy-app", "xy-shell");
  const hero = screen.getByRole("region", { name: "以星为镜，知时而行。" });
  const holder = hero.querySelector("[data-liquid-glass-lens]");
  expect(holder).toBeNull();
  expect(lens.mount).not.toHaveBeenCalled();
  const browseButton = screen.getByRole("button", { name: "浏览全部技法" });
  browseButton.focus();
  expect(browseButton).toHaveFocus();
  fireEvent.click(browseButton);
  fireEvent.click(screen.getByRole("button", { name: "遁甲 · 此刻起局" }));
  expect(quickCast).toHaveBeenCalledOnce();
  expect(browse).toHaveBeenCalledOnce();
  view.unmount();
  expect(lens.dispose).not.toHaveBeenCalled();
});
