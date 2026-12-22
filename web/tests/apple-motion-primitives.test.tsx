// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  ANISOTROPIC_BUTTON_HOVER,
  ANISOTROPIC_BUTTON_TAP,
  CONTROL_HEIGHTS,
  CONTROL_MIN_GAP_PX,
  LIQUID_X_SPRING,
  LIQUID_Y_SPRING,
  PRESS_SPRING,
  SLIDER_LENS_ACTIVE,
  TAB_SLIDE_SPRING,
} from "../src/design/motion";
import { contrastRatio, PAPER_SNOW_COLORS } from "../src/design/tokens";
import { ActionFeedbackButton } from "../src/components/ui/action-feedback-button";
import { Button } from "../src/components/ui/button";
import { Card } from "../src/components/ui/card";
import { SearchField } from "../src/components/ui/search-field";
import { SegmentedControl } from "../src/components/ui/segmented-control";
import { Slider } from "../src/components/ui/slider";
import { Switch } from "../src/components/ui/switch";

const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function renderWithMotion(ui: React.ReactElement) {
  return render(
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="never">{ui}</MotionConfig>
    </LazyMotion>,
  );
}

beforeAll(() => {
  if (typeof HTMLElement !== "undefined" && !HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.releasePointerCapture = () => {};
  }
});

afterEach(() => {
  cleanup();
});

describe("苹果液态动效与物理规范（Apple Liquid Motion Spec）", () => {
  it("数值物理常数真值源严格遵循阻尼谐振公式（k=ω², c=2ζω）与三档尺寸/8px 防粘连红线", () => {
    expect(PRESS_SPRING).toMatchObject({ omega: 16, zeta: 0.6, stiffness: 256, damping: 19.2, mass: 1 });
    expect(LIQUID_X_SPRING).toMatchObject({ omega: 17, zeta: 0.42, stiffness: 289, damping: 14.28, mass: 1 });
    expect(LIQUID_Y_SPRING).toMatchObject({ omega: 12, zeta: 0.34, stiffness: 144, damping: 8.16, mass: 1 });
    expect(TAB_SLIDE_SPRING).toMatchObject({ omega: 18, zeta: 0.72, stiffness: 324, damping: 25.92, mass: 1 });

    // Cross-axis frequency mismatch produces authentic liquid feel rather than rubber bounce
    expect(ANISOTROPIC_BUTTON_HOVER.transition.scaleX.stiffness).toBe(289);
    expect(ANISOTROPIC_BUTTON_HOVER.transition.scaleY.stiffness).toBe(144);
    expect(ANISOTROPIC_BUTTON_TAP.transition.stiffness).toBe(256);
    expect(SLIDER_LENS_ACTIVE.scaleX).toBeGreaterThan(1.3);
    expect(SLIDER_LENS_ACTIVE.scaleY).toBeGreaterThan(1.15);

    expect(CONTROL_HEIGHTS).toEqual({ sm: 32, md: 40, lg: 48 });
    expect(CONTROL_MIN_GAP_PX).toBe(8);

    // iOS 27 light palette alias (synced with APP_THEMES.paper.colors in shared/design/tokens.ts, default Claude terracotta accent)
    expect(PAPER_SNOW_COLORS.surface).toBe("#FAFAFC");
    expect(PAPER_SNOW_COLORS.surfaceSunken).toBe("#ECECF0");
    expect(PAPER_SNOW_COLORS.accentFill).toBe("#B85332");
    expect(contrastRatio(PAPER_SNOW_COLORS.accentContrast, PAPER_SNOW_COLORS.accentFill)).toBeGreaterThanOrEqual(4.5);

    // CSS analytical linear() tokens & subtraction blacklist enforcement
    const motionCss = fs.readFileSync(path.join(REPO_ROOT, "shared/design/motion-tokens.css"), "utf-8");
    expect(motionCss).toContain("--xy-ease-press:");
    expect(motionCss).toContain("--xy-ease-liquid-x:");
    expect(motionCss).toContain("--xy-ease-liquid-y:");
    expect(motionCss).toContain("--xy-control-h-sm: 32px;");
    expect(motionCss).toContain("--xy-control-h-md: 40px;");
    expect(motionCss).toContain("--xy-control-h-lg: 48px;");
    expect(motionCss).toContain("--xy-control-gap-min: 8px;");

    const holoCss = fs.readFileSync(path.join(WEB_ROOT, "src/components/ui/holographic-surface.css"), "utf-8");
    expect(holoCss).not.toContain("repeating-linear-gradient(127deg");

    const studioBarCss = fs.readFileSync(path.join(WEB_ROOT, "src/components/workbench/studio-command-bar.css"), "utf-8");
    expect(studioBarCss).toContain("gap: var(--xy-control-gap-min, 8px);");
  });

  it("Button 与交互 Card 挂载 motion/react 弹簧且保留静态 Card / link 零开销", () => {
    const { container } = renderWithMotion(
      <>
        <Button size="xl">立即起盘</Button>
        <Button variant="link">查看说明</Button>
        <Card interactive>可点击卡片</Card>
        <Card>静态展示卡片</Card>
      </>,
    );

    const primaryBtn = screen.getByRole("button", { name: "立即起盘" });
    expect(primaryBtn).toHaveAttribute("data-motion-spring", "anisotropic");
    expect(primaryBtn).toHaveAttribute("data-size", "xl");

    const linkBtn = screen.getByRole("button", { name: "查看说明" });
    expect(linkBtn).not.toHaveAttribute("data-motion-spring");

    const cards = container.querySelectorAll('[data-slot="card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveAttribute("data-motion-spring", "press");
    expect(cards[1]).not.toHaveAttribute("data-motion-spring");
  });

  it("SegmentedControl 挂载物理滑移指示器并确保单选唯一激活态", () => {
    const onChange = vi.fn();
    const { container, rerender } = renderWithMotion(
      <SegmentedControl
        value="spring"
        ariaLabel="四季筛选"
        onValueChange={onChange}
        options={[
          { value: "spring", label: "春 · 木" },
          { value: "winter", label: "冬 · 水" },
        ]}
      />,
    );

    expect(container.querySelector('[data-slot="tab-indicator"]')).toHaveAttribute("data-motion-spring", "tab-slide");
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "冬 · 水" }));
    expect(onChange).toHaveBeenCalledWith("winter");

    rerender(
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="never">
          <SegmentedControl
            value="winter"
            ariaLabel="四季筛选"
            onValueChange={onChange}
            options={[
              { value: "spring", label: "春 · 木" },
              { value: "winter", label: "冬 · 水" },
            ]}
          />
        </MotionConfig>
      </LazyMotion>,
    );
    expect(container.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(screen.getByRole("button", { name: "冬 · 水" })).toHaveAttribute("aria-pressed", "true");
  });

  it("Switch 支持物理翻转，Slider 按住展开光学放大透镜、松手复原", () => {
    const onChecked = vi.fn();
    const { container } = renderWithMotion(
      <>
        <Switch aria-label="显示交点" onCheckedChange={onChecked} />
        <Slider defaultValue={[45]} min={0} max={100} thumbLabel="容许度" />
      </>,
    );

    const sw = screen.getByRole("switch", { name: "显示交点" });
    expect(sw).toHaveAttribute("data-motion-spring", "flip");
    fireEvent.pointerDown(sw);
    fireEvent.click(sw);
    fireEvent.pointerUp(sw);
    expect(onChecked).toHaveBeenCalledWith(true, expect.anything());

    const sliderRoot = container.querySelector('[data-slot="slider"]')!;
    expect(sliderRoot).toHaveAttribute("data-motion-spring", "lens");
    const thumb = container.querySelector('[data-slot="slider-thumb"]')!;
    const lens = container.querySelector('[data-slot="slider-lens"]')!;
    expect(lens).toHaveAttribute("data-lens-active", "false");

    fireEvent.pointerDown(thumb);
    expect(lens).toHaveAttribute("data-lens-active", "true");

    fireEvent.pointerUp(thumb);
    expect(lens).toHaveAttribute("data-lens-active", "false");
  });

  it("SearchField 有字时捏出独立圆形清除按钮，清空后收拢；ActionFeedbackButton 确认态平滑融合", () => {
    const onValueChange = vi.fn();
    const onClear = vi.fn();
    const { rerender } = renderWithMotion(
      <>
        <SearchField
          aria-label="搜典籍"
          value=""
          onValueChange={onValueChange}
          onClear={onClear}
          clearLabel="清空检索"
        />
        <ActionFeedbackButton confirmed={false} label="复制摘要" confirmedLabel="已复制" />
      </>,
    );

    expect(screen.queryByRole("button", { name: "清空检索" })).toBeNull();
    expect(screen.getByRole("button", { name: "复制摘要" })).toHaveAttribute("data-confirmed", "false");

    rerender(
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="never">
          <SearchField
            aria-label="搜典籍"
            value="紫微斗数"
            onValueChange={onValueChange}
            onClear={onClear}
            clearLabel="清空检索"
          />
          <ActionFeedbackButton confirmed={true} label="复制摘要" confirmedLabel="已复制" />
        </MotionConfig>
      </LazyMotion>,
    );

    const clearBtn = screen.getByRole("button", { name: "清空检索" });
    expect(clearBtn).toHaveAttribute("data-slot", "search-clear");
    expect(clearBtn).toHaveAttribute("data-motion-spring", "pinch-clear");
    fireEvent.click(clearBtn);
    expect(onValueChange).toHaveBeenCalledWith("");
    expect(onClear).toHaveBeenCalledTimes(1);

    const feedbackBtn = screen.getByRole("button", { name: "已复制" });
    expect(feedbackBtn).toHaveAttribute("data-confirmed", "true");
    expect(feedbackBtn).toHaveAttribute("data-motion-spring", "confirm-merge");
  });
});
