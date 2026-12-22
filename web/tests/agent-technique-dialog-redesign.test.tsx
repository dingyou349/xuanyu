// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TECHNIQUE_KEYS } from "../src/aiTechniqueContext";
import { AgentHubTechniqueDialog } from "../src/ai/hub/AgentHubTechniqueDialog";
import type { AgentTechniquePolicy } from "../src/ai/agent/types";
import type { Chart } from "../src/types";

const SAMPLE_CHART = {
  id: "c_1",
  name: "测试命盘",
  kind: "astrology",
  recordType: "natal",
  params: {
    date: "1995-06-15",
    time: "10:30",
    zone: "+08:00",
    latitude: 30.27,
    longitude: 120.15,
    gender: "male",
  },
} as unknown as Chart;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("AgentHubTechniqueDialog — 3-Tab Unified Redesign", () => {
  it("renders 3 progressive tabs, scenario presets (no outdated 四相 label), and sticky footer with unified count", () => {
    const onApply = vi.fn();
    const onPolicy = vi.fn();
    const policy: AgentTechniquePolicy = { mode: "auto", customKeys: [] };

    render(
      <AgentHubTechniqueDialog
        open
        currentChart={SAMPLE_CHART}
        selectedTechniques={[...DEFAULT_TECHNIQUE_KEYS]}
        techniquePolicy={policy}
        onApplyTechniques={onApply}
        onChangeTechniquePolicy={onPolicy}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "技法与排盘设置" });
    expect(within(dialog).getByRole("tab", { name: /选技法/ })).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).getByRole("tab", { name: /盘面与合盘/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("tab", { name: /资料与预览/ })).toBeInTheDocument();

    // Outdated copy must not appear; new scenario presets are shown.
    expect(dialog.textContent).not.toContain("默认四相合参");
    expect(within(dialog).getByRole("button", { name: "五维全参" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "感情合盘" })).toBeInTheDocument();

    // Sticky footer shows auto mode + 5 门 count.
    expect(dialog.textContent).toContain("5 门");

    // Clicking a scenario preset applies its keys.
    fireEvent.click(within(dialog).getByRole("button", { name: "感情合盘" }));
    expect(onApply).toHaveBeenCalledWith(expect.arrayContaining(["relative", "natal", "bazi", "ziwei"]));

    // Search filters technique cards; default list is already expanded without extra click.
    expect(within(dialog).getByRole("checkbox", { name: "八字" })).toBeChecked();
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "筛选全部技法" }), {
      target: { value: "紫微" },
    });
    expect(within(dialog).getByRole("checkbox", { name: "紫微斗数" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("checkbox", { name: "八字" })).toBeNull();

    // Clearing all enters a draft-empty state so picking from scratch works even if parent policy reverts [] -> auto.
    fireEvent.click(within(dialog).getByRole("button", { name: "清空技法筛选" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "全部取消" }));
    expect(dialog.textContent).toContain("当前已选（0）");
    expect(dialog.textContent).toContain("0 门");
    expect(within(dialog).getByRole("checkbox", { name: "八字" })).not.toBeChecked();
    onApply.mockClear();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "八字" }));
    expect(onApply).toHaveBeenCalledWith(["bazi"]);
  });

  it("switches strategy between 智能自动 and 手动固定, and keeps preview details collapsed by default", () => {
    const onPolicy = vi.fn();
    const { rerender } = render(
      <AgentHubTechniqueDialog
        open
        currentChart={SAMPLE_CHART}
        selectedTechniques={["natal", "bazi"]}
        techniquePolicy={{ mode: "custom", customKeys: ["natal", "bazi"] }}
        onApplyTechniques={vi.fn()}
        onChangeTechniquePolicy={onPolicy}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "技法与排盘设置" });
    expect(within(dialog).getByRole("button", { name: "恢复默认" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "恢复默认" }));
    expect(onPolicy).toHaveBeenCalledWith({ mode: "auto", customKeys: [] });

    // Switch to auto and confirm clicking 手动固定 switches back with current keys.
    rerender(
      <AgentHubTechniqueDialog
        open
        currentChart={SAMPLE_CHART}
        selectedTechniques={[...DEFAULT_TECHNIQUE_KEYS]}
        techniquePolicy={{ mode: "auto", customKeys: [] }}
        onApplyTechniques={vi.fn()}
        onChangeTechniquePolicy={onPolicy}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "手动固定" }));
    expect(onPolicy).toHaveBeenLastCalledWith({
      mode: "custom",
      customKeys: [...DEFAULT_TECHNIQUE_KEYS],
    });

    // Switch to 资料与预览 tab -> <details> starts collapsed (not open).
    fireEvent.click(within(dialog).getByRole("tab", { name: /资料与预览/ }));
    const previewRegion = within(dialog).getByRole("region", { name: "本轮参考资料预览" });
    expect(previewRegion).toBeVisible();
    const detailsEls = previewRegion.querySelectorAll("details");
    expect(detailsEls.length).toBeGreaterThan(0);
    for (const el of detailsEls) {
      expect(el.open).toBe(false);
    }
  });
});
