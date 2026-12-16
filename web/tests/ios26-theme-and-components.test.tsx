import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  getAllThemeList,
  getThemeTokens,
  applyThemeCssVariables,
} from "../src/theme";
import { APP_THEMES } from "../src/design/tokens";
import { resolveThemeCssToken } from "./helpers/cssThemeTokens";
import { BaZiSettingsSidebar } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { ProfileCenter } from "../src/profile/ProfileCenter";
import { getActiveProfile } from "../src/profile/profileManager";

describe("iOS 26 Theme System & Components Suite", () => {
  it("1. registers exactly the ink/paper themes", () => {
    const list = getAllThemeList();
    expect(list.map((t) => t.id)).toEqual(["ink", "paper"]);
    expect(list.find((t) => t.id === "ink")?.name).toBe("墨夜");
    expect(list.find((t) => t.id === "paper")?.name).toBe("宣纸");

    const tokens = getThemeTokens("ink");
    expect(tokens.brand.primary).toBe(APP_THEMES.ink.colors.accent);
    expect(tokens.surface.bgSpace).toBe(APP_THEMES.ink.colors.bg);
    expect(tokens.chart.wheelBg).toContain("radial-gradient");
  });

  it("2. binds Pure-CSS theme tokens for ink correctly on root element", () => {
    const mockElement = document.createElement("div");
    applyThemeCssVariables("ink", mockElement);

    expect(mockElement.getAttribute("data-theme")).toBe("ink");
    expect(mockElement.getAttribute("data-horosa-appearance")).toBe("dark");
    expect(resolveThemeCssToken(mockElement, "--gold-primary")).toBe(APP_THEMES.ink.colors.accent);
    expect(resolveThemeCssToken(mockElement, "--bg-space")).toBe(APP_THEMES.ink.colors.bg);
    expect(mockElement.style.getPropertyValue("color-scheme")).toBe("dark");
  });

  it("3. BaZiSettingsSidebar: renders iOS 26 Capsule Switch for 仅藏干十神 and toggles correctly", () => {
    const onUpdateBaziOpt = vi.fn();
    const baziOpt = {
      onlyZiGanShen: false,
      showShenSha: true,
      shenshaGroups: { ji: true, xiong: true, yue: true, ri: true },
    };

    const { rerender } = render(
      <BaZiSettingsSidebar
        chartData={{ params: { date: "1990-01-01", time: "12:00:00" }, name: "测试" }}
        baziOpt={baziOpt as any}
        onUpdateBaziOpt={onUpdateBaziOpt}
      />
    );

    // Switch row should be rendered
    fireEvent.click(screen.getByRole("tab", { name: "显示" }));
    const switchBtn = screen.getByRole("switch", { name: /只显示地支藏干十神/ });
    expect(switchBtn).toBeInTheDocument();
    expect(switchBtn).toHaveAttribute("aria-checked", "false");
    expect(switchBtn).not.toHaveAttribute("data-checked");

    // Click to toggle switch
    fireEvent.click(switchBtn);
    expect(onUpdateBaziOpt).toHaveBeenCalledWith(
      expect.objectContaining({ onlyZiGanShen: true })
    );

    // Re-render with checked = true
    rerender(
      <BaZiSettingsSidebar
        chartData={{ params: { date: "1990-01-01", time: "12:00:00" }, name: "测试" }}
        baziOpt={{ ...baziOpt, onlyZiGanShen: true } as any}
        onUpdateBaziOpt={onUpdateBaziOpt}
      />
    );

    const updatedSwitch = screen.getByRole("switch", { name: /只显示地支藏干十神/ });
    expect(updatedSwitch).toHaveAttribute("aria-checked", "true");
    expect(updatedSwitch).toHaveAttribute("data-checked", "");
  });

  it("4. BaZiSettingsSidebar: renders iOS 26 Capsule Filter Pills for 神煞分组 and toggles correctly", () => {
    const onUpdateBaziOpt = vi.fn();
    const baziOpt = {
      onlyZiGanShen: false,
      showShenSha: true,
      shenshaGroups: { ji: true, xiong: true, yue: true, ri: true },
    };

    render(
      <BaZiSettingsSidebar
        chartData={{ params: { date: "1990-01-01", time: "12:00:00" }, name: "测试" }}
        baziOpt={baziOpt as any}
        onUpdateBaziOpt={onUpdateBaziOpt}
      />
    );

    // Filter pills should be rendered with role="checkbox"
    fireEvent.click(screen.getByRole("tab", { name: "显示" }));
    const jiPill = screen.getByRole("checkbox", { name: /吉神显隐切换/ });
    const xiongPill = screen.getByRole("checkbox", { name: /凶煞显隐切换/ });
    const yuePill = screen.getByRole("checkbox", { name: /月令系显隐切换/ });
    const riPill = screen.getByRole("checkbox", { name: /日柱系显隐切换/ });

    expect(jiPill).toBeInTheDocument();
    expect(jiPill).toHaveClass("active");
    expect(xiongPill).toHaveClass("active");
    expect(yuePill).toHaveClass("active");
    expect(riPill).toHaveClass("active");

    // Click jiPill to turn it off
    fireEvent.click(jiPill);
    expect(onUpdateBaziOpt).toHaveBeenCalledWith(
      expect.objectContaining({
        shenshaGroups: {
          ji: false,
          xiong: true,
          yue: true,
          ri: true,
        },
      })
    );
  });

  it("5. ProfileCenter: renders iOS 26 theme appearance strip and responds to selection", () => {
    const onThemeChange = vi.fn();
    const activeProfile = getActiveProfile();

    render(
      <ProfileCenter
        session={null}
        generation={1}
        onLogin={vi.fn()}
        onLogout={vi.fn().mockResolvedValue(undefined)}
        onOpen={vi.fn()}
        onSave={vi.fn()}
        activeProfile={activeProfile}
        theme="ink"
        onThemeChange={onThemeChange}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: "设置" }));

    // Theme cards are rendered inside the settings tab
    expect(screen.getByRole("radiogroup", { name: "主题选择" })).toBeInTheDocument();

    const paperBtn = screen.getByRole("radio", { name: /宣纸/ });
    expect(paperBtn).toBeInTheDocument();
    expect(paperBtn).not.toHaveClass("active");

    fireEvent.click(paperBtn);
    expect(onThemeChange).toHaveBeenCalledWith("paper");
  });
});
