import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "../src/components/ui/popover";
import { SettingsPopover } from "../src/renderers/shared/SettingsPopover";
import { DivinationTimeField } from "../src/renderers/shared/DivinationTimeField";
import { PdColumnFilter } from "../src/direction/components/PdColumnFilter";
import { VedicMobileViewPopover } from "../src/renderers/vedic/VedicMobileViewPopover";
import { DianjiTypographyPopover } from "../src/dianji/DianjiTypographyPopover";
import { loadDianjiState } from "../src/dianji/dianjiState";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";

afterEach(() => {
  cleanup();
});

function hasAccessibleName(popup: HTMLElement, expectedName: string): boolean {
  const ariaLabel = popup.getAttribute("aria-label")?.trim();
  if (ariaLabel === expectedName) return true;
  const labelledBy = popup.getAttribute("aria-labelledby")?.trim();
  if (!labelledBy) return false;
  const text = labelledBy
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
    .join(" ")
    .trim();
  return text === expectedName;
}

async function assertPopoverKeyboardA11y(trigger: HTMLElement, expectedPopupName: string) {
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  trigger.focus();
  fireEvent.click(trigger);

  const popup = await waitFor(() => {
    const el = document.querySelector<HTMLElement>('[data-slot="popover-content"]');
    expect(el).not.toBeNull();
    return el!;
  });

  expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(
    hasAccessibleName(popup, expectedPopupName),
    `expected popover accessible name "${expectedPopupName}", got aria-label="${popup.getAttribute("aria-label")}" aria-labelledby="${popup.getAttribute("aria-labelledby")}"`,
  ).toBe(true);

  const active = (document.activeElement as HTMLElement | null) ?? popup;
  fireEvent.keyDown(active, { key: "Escape", code: "Escape" });

  await waitFor(() => {
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
  });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await waitFor(() => {
    expect(document.activeElement).toBe(trigger);
  });
}

function ControlledDianjiTypography() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(() => loadDianjiState());
  return (
    <DianjiTypographyPopover
      open={open}
      onOpenChange={setOpen}
      state={state}
      onPatchState={(patch) => setState((prev) => ({ ...prev, ...patch }))}
      onLivePreviewCssVar={vi.fn()}
      onToast={vi.fn()}
    />
  );
}

describe("Horosa v3.16.1 · Base UI Popover keyboard a11y", () => {
  it("shared Popover with PopoverTitle exposes accessible name, closes on Escape, and restores trigger focus", async () => {
    render(
      <Popover>
        <PopoverTrigger render={<button type="button" />}>打开选项</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>快捷选项</PopoverTitle>
          <button type="button">操作项</button>
        </PopoverContent>
      </Popover>,
    );
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "打开选项" }), "快捷选项");
  });

  it("SettingsPopover exposes aria-label, dismisses on Escape, and returns focus to trigger", async () => {
    render(
      <SettingsPopover name="星曜显示" title="星曜显示设置">
        <button type="button">重置</button>
      </SettingsPopover>,
    );
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "星曜显示" }), "星曜显示设置");
  });

  it("DivinationTimeField exposes editor accessible name, dismisses on Escape, and returns focus to trigger", async () => {
    render(
      <DivinationTimeField
        label="起盘"
        value={{ date: "2026-10-17", time: "12:00:00", zone: "+08:00" }}
        onCommit={vi.fn()}
      />,
    );
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "起盘时间" }), "起盘时间编辑器");
  });

  it("PdColumnFilter exposes filter accessible name, dismisses on Escape, and returns focus to trigger", async () => {
    render(
      <TechniqueVisibility.Provider value={true}>
        <PdColumnFilter
          label="主星"
          options={[{ value: "Sun", label: "太阳" }, { value: "Moon", label: "月亮" }]}
          selected={[]}
          onApply={vi.fn()}
        />
      </TechniqueVisibility.Provider>,
    );
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "主星筛选" }), "主星筛选");
  });

  it("VedicMobileViewPopover exposes accessible name, dismisses on Escape, and returns focus to trigger", async () => {
    render(
      <VedicMobileViewPopover
        chartStyle="south"
        onChartStyleChange={vi.fn()}
        notationMode="cn"
        onNotationChange={vi.fn()}
        viewMode="pro"
        mobileStageView="chart"
        activeStageChoice="single"
        onStageViewSelect={vi.fn()}
      />,
    );
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "盘式与视图" }), "盘式与视图");
  });

  it("DianjiTypographyPopover exposes accessible name, dismisses on Escape, and returns focus to trigger", async () => {
    render(<ControlledDianjiTypography />);
    await assertPopoverKeyboardA11y(screen.getByRole("button", { name: "书房排版工坊" }), "书房排版工坊");
  });
});
