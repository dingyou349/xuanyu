import { afterEach, describe, test, expect, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { ZiWeiSquareBoard, DI_ZI } from "../src/renderers/ZiWeiSquareBoard";
import { motionEnvironment } from "./helpers/holographicMotion";

describe("ZiWeiSquareBoard 权威十二宫方阵盘", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const mockChartData = {
    birth: "2026-10-04 18:36:53",
    yearGan: "丙",
    yearZi: "午",
    gender: "Male",
    yearPolar: "Positive",
    wuxingJuText: "土五局",
    lifeMaster: "破军",
    bodyMaster: "火星",
    zidou: "寅",
    doujun: "申",
    nongli: {
      year: "丙午",
      month: "八月",
      day: "廿四",
      time: "酉",
      birth: "2026-10-04 18:45:25",
    },
    fourPillars: {
      year: "丙午",
      month: "丁酉",
      day: "辛亥",
      time: "丁酉",
    },
    houses: [
      {
        name: "命宫",
        ganzi: "庚子",
        isLife: true,
        direction: [5, 14] as [number, number],
        starsMain: [{ name: "天府", starlight: "庙" }],
        starsAssist: [{ name: "左辅" }, { name: "右弼" }],
        starsEvil: [{ name: "擎羊" }],
      },
      {
        name: "父母宫",
        ganzi: "辛丑",
        direction: [15, 24] as [number, number],
        starsMain: [{ name: "太阴", starlight: "陷" }],
      },
      {
        name: "福德宫",
        ganzi: "庚寅",
        direction: [25, 34] as [number, number],
        starsMain: [{ name: "贪狼", starlight: "平" }],
      },
      {
        name: "田宅宫",
        ganzi: "辛卯",
        direction: [35, 44] as [number, number],
        starsMain: [{ name: "天同", starlight: "旺" }],
      },
      {
        name: "官禄宫",
        ganzi: "壬辰",
        direction: [45, 54] as [number, number],
        starsMain: [{ name: "武曲", starlight: "庙" }],
      },
      {
        name: "交友宫",
        ganzi: "癸巳",
        direction: [55, 64] as [number, number],
        starsMain: [{ name: "太阳", starlight: "旺" }],
      },
      {
        name: "迁移宫",
        ganzi: "甲午",
        direction: [65, 74] as [number, number],
        starsMain: [{ name: "七杀", starlight: "旺" }],
      },
      {
        name: "疾厄宫",
        ganzi: "乙未",
        direction: [75, 84] as [number, number],
        starsMain: [{ name: "天梁", starlight: "庙" }],
      },
      {
        name: "财帛宫",
        ganzi: "丙申",
        direction: [85, 94] as [number, number],
        starsMain: [{ name: "廉贞", starlight: "平" }],
      },
      {
        name: "子女宫",
        ganzi: "丁酉",
        direction: [95, 104] as [number, number],
        starsMain: [{ name: "巨门", starlight: "庙" }],
      },
      {
        name: "夫妻宫",
        ganzi: "戊戌",
        direction: [105, 114] as [number, number],
        starsMain: [{ name: "天相", starlight: "得" }],
      },
      {
        name: "兄弟宫",
        ganzi: "己亥",
        direction: [115, 124] as [number, number],
        starsMain: [{ name: "天机", starlight: "平" }],
      },
    ],
    patterns: [
      { name: "紫府同宫格", category: "吉格", duanyi: "紫微天府同宫，富贵双全。" },
    ],
  };

  test("正确渲染中宫核心命盘指标与四柱", () => {
    render(<ZiWeiSquareBoard chartData={mockChartData} />);
    expect(screen.getByText(/紫微斗数 · 十二宫全景方阵/)).toBeInTheDocument();
    expect(screen.getByText(/阳男 · 土五局/)).toBeInTheDocument();
    expect(screen.getAllByText("破军").length).toBeGreaterThan(0);
    expect(screen.getAllByText("火星").length).toBeGreaterThan(0);
  });

  test("点击不同宫位联动高亮三方四正对宫", () => {
    render(<ZiWeiSquareBoard chartData={mockChartData} />);
    // 默认命宫 (子位)
    expect(screen.getByText(/对宫 \[迁移宫\]/)).toBeInTheDocument();

    // 点击夫妻宫 (戌位, idx 10)
    const fuqiCell = screen.getByRole("button", { name: /夫妻宫，地支戌/ });
    fireEvent.click(fuqiCell);
    expect(screen.getByText(/当前聚焦：/)).toHaveTextContent("夫妻宫");
    expect(screen.getByText(/对宫 \[官禄宫\]/)).toBeInTheDocument();
  });

  test("方阵和十二宫速览共用全息材质", () => {
    const { container } = render(<ZiWeiSquareBoard chartData={mockChartData} />);
    for (const selector of [".ziwei-house-cell", ".ziwei-mobile-card"]) {
      const palaces = container.querySelectorAll(selector);
      expect(palaces).toHaveLength(12);
      for (const palace of palaces) {
        expect(palace).toHaveClass("xy-holographic-card");
        expect(palace.querySelector(":scope > .xy-holographic-effect")).toHaveAttribute("aria-hidden", "true");
      }
    }
  });

  test("宫位材质跟随鼠标和触摸，回弹时宫格保持对齐", () => {
    const motion = motionEnvironment();
    const { container } = render(<ZiWeiSquareBoard chartData={mockChartData} />);
    const matrix = screen.getByRole("button", { name: "命宫，地支子" });
    const preview = container.querySelector<HTMLElement>(".ziwei-mobile-card.life-house")!;
    const foil = (palace: HTMLElement) => palace.querySelector<HTMLElement>(".xy-holographic-foil")!;
    const point = (target: HTMLElement, type: string, clientX: number, pointerType: "mouse" | "touch") =>
      fireEvent(target, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY: 30 }), {
        pointerType, pointerId: 1, isPrimary: true,
      }));

    vi.spyOn(matrix, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 150, 120));
    point(matrix, "pointermove", 130, "mouse");
    motion.step(36);
    expect(matrix).toHaveAttribute("data-holographic-motion", "hovering");
    const rightLight = foil(matrix).style.transform;
    expect(rightLight).toContain("translate3d");
    expect(matrix.style.transform).toBe("");
    point(matrix, "pointermove", 20, "mouse");
    motion.step(36);
    expect(foil(matrix).style.transform).not.toBe(rightLight);
    point(matrix, "pointerout", 20, "mouse");
    expect(matrix).toHaveAttribute("data-holographic-motion", "returning");
    motion.step(90);
    expect(foil(matrix).style.transform).toBe("");
    expect(matrix).not.toHaveAttribute("data-holographic-motion");

    fireEvent.click(screen.getByRole("radio", { name: /十二宫速览/ }));
    vi.spyOn(preview, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 240, 100));
    expect(point(preview, "pointerdown", 200, "touch")).toBe(true);
    motion.step(36);
    expect(preview).toHaveAttribute("data-holographic-motion", "tracking");
    const touchLight = foil(preview).style.transform;
    expect(touchLight).toContain("translate3d");
    expect(preview.style.transform).toBe("");
    expect(point(preview, "pointermove", 40, "touch")).toBe(true);
    motion.step(36);
    expect(foil(preview).style.transform).not.toBe(touchLight);
    point(preview, "pointerup", 40, "touch");
    expect(preview).toHaveAttribute("data-holographic-motion", "returning");
    motion.step(90);
    expect(foil(preview).style.transform).toBe("");
    expect(motion.frames.size).toBe(0);

    motion.preferReducedMotion(true);
    point(preview, "pointerdown", 200, "touch");
    expect(motion.frames.size).toBe(0);
    expect(foil(preview).style.transform).toBe("");
  });

  test("大限十年九宫格支持方向键选择并可复位", async () => {
    render(<ZiWeiSquareBoard chartData={mockChartData} />);
    const group = screen.getByRole("radiogroup", { name: "行运大限" });
    const limitBtn = within(group).getByRole("radio", { name: /15 ~ 24.*辛丑限/ });
    expect(limitBtn).toBeInTheDocument();
    fireEvent.click(limitBtn);
    expect(limitBtn).toBeChecked();
    expect(limitBtn).toHaveClass("active-limit");
    expect(screen.getByText(/当前聚焦：/)).toHaveTextContent("父母宫");
    fireEvent.click(screen.getByRole("button", { name: /夫妻宫，地支戌/ }));
    expect(screen.getByText(/当前聚焦：/)).toHaveTextContent("夫妻宫");
    fireEvent.click(limitBtn);
    expect(screen.getByText(/当前聚焦：/)).toHaveTextContent("父母宫");
    const radios = within(group).getAllByRole("radio");
    const next = radios[(radios.indexOf(limitBtn) + 1) % radios.length];
    await act(async () => { limitBtn.focus(); });
    fireEvent.keyDown(limitBtn, { key: "ArrowRight" });
    await waitFor(() => expect(next).toHaveFocus());
    expect(next).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "复位原盘" }));
    expect(next).not.toBeChecked();
  });

  test("移动端视图切换公开选中状态并支持方向键", async () => {
    render(<ZiWeiSquareBoard chartData={mockChartData} />);
    const group = screen.getByRole("radiogroup", { name: "紫微移动视图" });
    const gridToggle = within(group).getByRole("radio", { name: /方阵全盘/ });
    const cardToggle = within(group).getByRole("radio", { name: /十二宫速览/ });
    expect(gridToggle).toBeChecked();
    await act(async () => { gridToggle.focus(); });
    fireEvent.keyDown(gridToggle, { key: "ArrowRight" });
    await waitFor(() => expect(cardToggle).toHaveFocus());
    expect(cardToggle).toBeChecked();
    expect(cardToggle).toHaveClass("active");
    expect(gridToggle).not.toBeChecked();
  });
});
