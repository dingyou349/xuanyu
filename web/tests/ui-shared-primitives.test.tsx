import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Badge, type BadgeProps } from "../src/components/ui/badge";
import { Checkbox } from "../src/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "../src/components/ui/radio-group";
import { SegmentedControl, type SegmentedOption } from "../src/components/ui/segmented-control";
import { Separator } from "../src/components/ui/separator";
import { Switch } from "../src/components/ui/switch";

describe("shared UI primitives: Badge & SegmentedControl", () => {
  it("Badge renders default and explicit variants and sizes with semantic slots", () => {
    const variants: NonNullable<BadgeProps["variant"]>[] = [
      "default",
      "solid",
      "secondary",
      "outline",
      "seal",
      "gold",
      "success",
      "warning",
      "danger",
    ];

    render(
      <div>
        <Badge>默认徽章</Badge>
        {variants.map((variant) => (
          <Badge key={variant} variant={variant} size="sm" className="custom-flag">
            {variant}
          </Badge>
        ))}
      </div>,
    );

    const defaultBadge = screen.getByText("默认徽章");
    expect(defaultBadge).toHaveAttribute("data-slot", "badge");
    expect(defaultBadge).toHaveAttribute("data-variant", "secondary");
    expect(defaultBadge).toHaveAttribute("data-size", "xs");

    for (const variant of variants) {
      const item = screen.getByText(variant);
      expect(item).toHaveAttribute("data-slot", "badge");
      expect(item).toHaveAttribute("data-variant", variant);
      expect(item).toHaveAttribute("data-size", "sm");
      expect(item).toHaveClass("custom-flag");
    }
  });

  it("SegmentedControl updates aria-pressed, supports allowReselect, and skips disabled options on keyboard navigation", () => {
    const onChange = vi.fn();
    const options: readonly SegmentedOption<"openai" | "anthropic" | "gemini" | "disabled">[] = [
      { value: "openai", label: "OpenAI 兼容", title: "OpenAI" },
      { value: "disabled", label: "维护中", disabled: true },
      { value: "anthropic", label: "Anthropic 原生", title: "Anthropic" },
      { value: "gemini", label: "Gemini 原生", title: "Gemini" },
    ];

    function Harness({ allowReselect = false }: { allowReselect?: boolean }) {
      const [value, setValue] = useState<"openai" | "anthropic" | "gemini" | "disabled">("openai");
      return (
        <SegmentedControl
          ariaLabel="接口协议"
          value={value}
          options={options}
          allowReselect={allowReselect}
          onValueChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }

    const { rerender } = render(<Harness />);
    const group = screen.getByRole("group", { name: "接口协议" });
    expect(group).toHaveAttribute("data-slot", "segmented-control");

    const openaiBtn = within(group).getByRole("button", { name: "OpenAI 兼容" });
    const disabledBtn = within(group).getByRole("button", { name: "维护中" });
    const anthropicBtn = within(group).getByRole("button", { name: "Anthropic 原生" });
    const geminiBtn = within(group).getByRole("button", { name: "Gemini 原生" });

    expect(openaiBtn).toHaveAttribute("aria-pressed", "true");
    expect(anthropicBtn).toHaveAttribute("aria-pressed", "false");
    expect(disabledBtn).toBeDisabled();

    // Clicking active option does not re-emit by default
    fireEvent.click(openaiBtn);
    expect(onChange).not.toHaveBeenCalled();

    // ArrowRight skips disabled option and moves focus to Anthropic
    openaiBtn.focus();
    fireEvent.keyDown(openaiBtn, { key: "ArrowRight" });
    expect(document.activeElement).toBe(anthropicBtn);

    // Clicking moves active state and aria-pressed
    fireEvent.click(anthropicBtn);
    expect(onChange).toHaveBeenCalledWith("anthropic");
    expect(anthropicBtn).toHaveAttribute("aria-pressed", "true");
    expect(openaiBtn).toHaveAttribute("aria-pressed", "false");

    // End / Home / ArrowLeft wrapping
    fireEvent.keyDown(anthropicBtn, { key: "End" });
    expect(document.activeElement).toBe(geminiBtn);

    fireEvent.keyDown(geminiBtn, { key: "ArrowRight" });
    expect(document.activeElement).toBe(openaiBtn);

    fireEvent.keyDown(openaiBtn, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(geminiBtn);

    fireEvent.keyDown(geminiBtn, { key: "Home" });
    expect(document.activeElement).toBe(openaiBtn);

    // Disabled option cannot be activated
    fireEvent.click(disabledBtn);
    expect(onChange).toHaveBeenCalledTimes(1);

    // allowReselect permits clicking the currently pressed option
    rerender(<Harness allowReselect />);
    fireEvent.click(anthropicBtn);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith("anthropic");
  });

  it("Checkbox / RadioGroupItem / Switch 隔离未选与已选 hover，避免已选态 hover 回退空心", () => {
    render(
      <div>
        <Checkbox aria-label="自动压缩" defaultChecked />
        <RadioGroup defaultValue="xuan">
          <RadioGroupItem value="xuan" aria-label="宣纸" />
        </RadioGroup>
        <Switch aria-label="主题开关" defaultChecked />
      </div>,
    );

    for (const control of [
      screen.getByRole("checkbox", { name: "自动压缩" }),
      screen.getByRole("radio", { name: "宣纸" }),
      screen.getByRole("switch", { name: "主题开关" }),
    ]) {
      const cls = control.className;
      expect(cls).toContain("hover:not-data-disabled:not-data-checked:not-data-indeterminate:");
      expect(cls).toContain("data-checked:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]");
      expect(cls).toContain("data-checked:hover:not-data-disabled:border-[var(--xy-control-primary-hover)]");
    }
  });

  it("Separator variant=\"vernier\" 仅挂载游标类且不叠加底线色", () => {
    render(
      <div>
        <Separator data-testid="sep-default" />
        <Separator data-testid="sep-vernier" variant="vernier" />
      </div>,
    );

    const def = screen.getByTestId("sep-default");
    expect(def).toHaveClass("bg-xy-border");
    expect(def).not.toHaveClass("xy-vernier-divider");

    const vernier = screen.getByTestId("sep-vernier");
    expect(vernier).toHaveAttribute("data-variant", "vernier");
    expect(vernier).toHaveClass("xy-vernier-divider");
    expect(vernier).not.toHaveClass("bg-xy-border");
    expect(vernier).not.toHaveClass("data-horizontal:h-px");
  });

  it("technique-skeleton 通用原语复用统一 oklab 令牌与同相呼吸动画且零 !important", () => {
    const css = readFileSync(
      resolve(__dirname, "../src/components/workbench/technique-skeleton.css"),
      "utf8",
    );
    expect(css).toContain("xy-skel-breathe");
    expect(css).toContain("background-color: var(--xy-skel-tone)");
    expect(css).toContain("background-color: var(--xy-skel-tone-strong)");
    expect(css).toContain("background-color: var(--xy-skel-tone-subtle)");
    expect(css).not.toContain("background-position");
    expect(css).not.toContain("!important");
  });
});
