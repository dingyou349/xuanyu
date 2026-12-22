// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";

const TEST_CHART: any = {
  id: "ziwei-hig-test",
  kind: "ziwei",
  name: "林清晏命盘",
  coreVersion: "test",
  calculatedAt: "2026-12-10T00:00:00Z",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
  result: {
    chart: {
      birth: "1990-01-01 12:00:00",
      gender: "male",
      yearPolar: "阴",
      yearGan: "己",
      yearZi: "巳",
      wuxingJuText: "土五局",
      wuxingJu: 5,
      lifeMaster: "武曲",
      bodyMaster: "天机",
      zidou: "寅",
      doujun: "申",
      lifeHouseIndex: 0,
      bodyHouseIndex: 0,
      fourPillars: { year: "己巳", month: "丙子", day: "丙寅", time: "甲午" },
      nongli: { year: "己巳", month: "腊", day: "初五", time: "午", birth: "1990-01-01 11:56:38" },
      houses: [
        {
          name: "命宫",
          ganzi: "辛未",
          isLife: true,
          isBody: true,
          direction: [5, 14],
          smallDirection: [1, 13, 25],
          phase: "冠带",
          starsMain: [{ name: "天梁", starlight: "旺" }],
          starsAssist: [{ name: "左辅" }],
          starsEvil: [{ name: "擎羊" }],
          starsOthersGood: [{ name: "天喜" }],
          starsSmall: [{ name: "博士" }],
        },
        { name: "兄弟宫", ganzi: "庚午", direction: [15, 24], starsMain: [{ name: "廉贞", starlight: "平" }, { name: "天相", starlight: "旺" }] },
        { name: "夫妻宫", ganzi: "己巳", direction: [25, 34], starsMain: [{ name: "巨门", starlight: "平" }] },
        { name: "子女宫", ganzi: "戊辰", direction: [35, 44], starsMain: [{ name: "贪狼", starlight: "庙" }] },
        { name: "财帛宫", ganzi: "丁卯", direction: [45, 54], starsMain: [{ name: "太阴", starlight: "陷" }] },
        { name: "疾厄宫", ganzi: "丙寅", direction: [55, 64], starsMain: [{ name: "紫微", starlight: "庙" }, { name: "天府", starlight: "庙" }] },
        { name: "迁移宫", ganzi: "丁丑", direction: [65, 74], starsMain: [{ name: "天机", starlight: "陷" }] },
        { name: "交友宫", ganzi: "丙子", direction: [75, 84], starsMain: [{ name: "破军", starlight: "庙" }] },
        { name: "官禄宫", ganzi: "乙亥", direction: [85, 94], starsMain: [{ name: "太阳", starlight: "陷" }] },
        { name: "田宅宫", ganzi: "甲戌", direction: [95, 104], starsMain: [{ name: "武曲", starlight: "庙" }], starsAssist: [{ name: "文曲", starlight: "陷" }] },
        { name: "福德宫", ganzi: "癸酉", direction: [105, 114], starsMain: [{ name: "天同", starlight: "平" }] },
        { name: "父母宫", ganzi: "壬申", direction: [115, 124], starsMain: [{ name: "七杀", starlight: "庙" }] },
      ],
    },
  },
};

afterEach(() => {
  cleanup();
});

describe("紫微斗数盘面 Apple HIG 结构与三主题防退化契约", () => {
  it("十二宫采用精致横排三阶星曜分区，主星/辅煞/杂曜层次分明且底栏去重冗余后缀", () => {
    const { container } = render(<ZiWeiStudio chart={TEST_CHART} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));

    const lifeCell = screen.getByRole("button", { name: "命宫，地支未" });
    const mainRow = lifeCell.querySelector(".cell-stars-main-row");
    const assistRow = lifeCell.querySelector(".cell-stars-assist-row");
    const minorRow = lifeCell.querySelector(".cell-stars-secondary");

    expect(mainRow).not.toBeNull();
    expect(assistRow).not.toBeNull();
    expect(minorRow).not.toBeNull();
    expect(mainRow?.querySelector(".star-col.main-star")?.textContent).toContain("天梁");
    expect(mainRow?.querySelector(".star-light")).toHaveAttribute("data-brightness-tone", "bright");
    expect(assistRow?.textContent).toContain("左辅");
    expect(assistRow?.textContent).toContain("擎羊");
    expect(minorRow?.textContent).toContain("博士");

    // 命宫微印整合至底栏宫名，去除顶栏重复「命宫」与底栏冗余「辛未限」
    expect(lifeCell.querySelector(".cell-top-badges")?.textContent).not.toContain("命宫");
    expect(lifeCell.querySelector(".bottom-house-title .life-badge")?.textContent).toBe("命");
    expect(lifeCell.querySelector(".cell-bottom-bar")?.textContent).not.toContain("辛未限");
    expect(container.querySelector(".ziwei-square-matrix")).not.toHaveClass("xy-song-double-frame");
  });

  it("中宫去硬盒透明排版且提供一键隐藏切换，顶栏去重运限按钮收口至盘下液态玻璃运限条", () => {
    const { container } = render(<ZiWeiStudio chart={TEST_CHART} />);

    const shield = container.querySelector(".ziwei-center-shield") as HTMLElement;
    expect(shield).not.toBeNull();
    expect(shield).toHaveAttribute("data-center-transparent", "true");
    expect(shield).not.toHaveAttribute("data-liquid-glass");
    expect(screen.getByRole("heading", { name: "命盘核心总览" })).toHaveClass("sr-only");

    const toggleBtn = screen.getByRole("button", { name: "隐藏中宫信息" });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggleBtn);
    expect(shield).toHaveAttribute("data-center-hidden", "true");
    expect(screen.getByRole("button", { name: "显示中宫信息" })).toHaveAttribute("aria-pressed", "true");

    const luckStrip = screen.getByTestId("ziwei-luck-strip");
    expect(luckStrip).toHaveAttribute("data-liquid-glass", "pill");
    expect(within(luckStrip).getByRole("button", { name: "今时" })).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "运限对齐今天" })).toBeNull();
    expect(screen.queryByRole("button", { name: "清除运限" })).toBeNull();
    // 简明模式不出现专业飞星目标星下划线/高亮
    expect(container.querySelectorAll(".star-col.is-flight-target-star")).toHaveLength(0);
  });

  it("ziwei-studio.css 正确适配素白 [data-xuanyu-tone=snow] 且已清理失效的 [data-theme=silver]", () => {
    const cssPath = resolve(process.cwd(), "src/styles/modules/ziwei/ziwei-studio.css");
    const css = readFileSync(cssPath, "utf8");
    expect(css).toContain(':root[data-theme="paper"][data-xuanyu-tone="snow"]');
    expect(css).not.toContain(':root[data-theme="silver"]');
  });
});
