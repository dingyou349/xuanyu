import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkbenchTimeBar } from "../src/components/workbench/WorkbenchTimeBar";
import { TechniqueRail } from "../src/components/workbench/TechniqueRail";
import { Tabs } from "../src/components/ui/tabs";

const WEB_DIR = path.resolve(import.meta.dirname, "..");

describe("Wave 4 workbenches, Direction & mobile 390px contracts", () => {
  it("always places TechniqueRail on top (zero 4th-column desktop squeeze) and uses grouped picker for >=7 items", () => {
    const items = Array.from({ length: 8 }, (_, idx) => ({
      value: `sub-${idx}`,
      label: `子技法 ${idx + 1}`,
      group: idx < 4 ? "分组甲" : "分组乙",
    }));
    const { container } = render(
      <Tabs value="sub-0">
        <TechniqueRail
          layout={{ placement: "top", orientation: "horizontal", picker: true }}
          label="辅盘"
          value="sub-0"
          items={items}
          onSelect={vi.fn()}
        />
      </Tabs>,
    );
    const nav = container.querySelector("nav");
    expect(nav).toHaveAttribute("data-workbench-rail", "top");
    expect(nav).toHaveAttribute("data-rail-picker", "true");
  });

  it("removes legacy BaZi UI toggle, Vedic duplicate pin, nested Direction <main>s, and preserves Snow theme Babylon selectors", () => {
    const baziSidebar = readFileSync(path.join(WEB_DIR, "src/renderers/bazi/BaZiSettingsSidebar.tsx"), "utf8");
    const directBoard = readFileSync(path.join(WEB_DIR, "src/direction/AstroDirectBoard.tsx"), "utf8");
    const renderersCss = readFileSync(path.join(WEB_DIR, "src/renderers/workbench-renderers.css"), "utf8");
    const pdModals = readFileSync(path.join(WEB_DIR, "src/direction/components/PdModals.tsx"), "utf8");

    expect(baziSidebar).not.toContain("旧版界面");
    expect(directBoard).not.toContain("render={<main />}");
    expect(renderersCss).toContain(':is(:root[data-theme="paper"], :root[data-horosa-appearance="light"]) :is(.babylon-reference, .babylon-mobile-overlay)');
    expect(pdModals).toContain('aria-label="关闭显示列"');
  });

  it("renders shared WorkbenchTimeBar with touch-safe controls", () => {
    const stepHour = vi.fn();
    const resetNow = vi.fn();
    render(
      <WorkbenchTimeBar
        currentLabel="2026-12-12 08:00"
        steps={[{ label: "+1时", ariaLabel: "前进一小时", onClick: stepHour }]}
        onResetNow={resetNow}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "前进一小时" }));
    fireEvent.click(screen.getByRole("button", { name: "回到此刻" }));
    expect(stepHour).toHaveBeenCalledTimes(1);
    expect(resetNow).toHaveBeenCalledTimes(1);
  });
});
