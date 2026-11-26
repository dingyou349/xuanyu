import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  getXunEmpty,
  getChangSheng,
  getBaZiLuckList,
} from "../src/renderers/BaZiLuckFlowPanel";
import { BaZiFineBoard } from "../src/renderers/BaZiFineBoard";
import { BaZiResultSection } from "../src/components/result/BaZiResultSection";

const sampleBaziResult = {
  nongli: {
    year: 1990,
    date: "1990-09-02",
  },
  fourColumns: {
    year: {
      ganzi: "壬申",
      stem: { cell: "壬", element: "Water", relative: "食" },
      branch: { cell: "申", element: "Metal", relative: "禄" },
      stemInBranch: [
        { cell: "庚", element: "Metal", relative: "比" },
        { cell: "壬", element: "Water", relative: "食" },
        { cell: "戊", element: "Earth", relative: "枭" },
      ],
      naying: "剑锋金",
      nayingPhase: "临官",
      ganziPhase: "临官",
      xunEmpty: "戌亥",
    },
    month: {
      ganzi: "丁未",
      stem: { cell: "丁", element: "Fire", relative: "官" },
      branch: { cell: "未", element: "Earth", relative: "冠带" },
      stemInBranch: [
        { cell: "己", element: "Earth", relative: "印" },
        { cell: "丁", element: "Fire", relative: "官" },
        { cell: "乙", element: "Wood", relative: "财" },
      ],
      naying: "天河水",
      nayingPhase: "冠带",
      ganziPhase: "冠带",
      xunEmpty: "寅卯",
    },
    day: {
      ganzi: "庚辰",
      stem: { cell: "庚", element: "Metal", relative: "日元" },
      branch: { cell: "辰", element: "Earth", relative: "养" },
      stemInBranch: [
        { cell: "戊", element: "Earth", relative: "枭" },
        { cell: "乙", element: "Wood", relative: "财" },
        { cell: "癸", element: "Water", relative: "伤" },
      ],
      naying: "白蜡金",
      nayingPhase: "养",
      ganziPhase: "养",
      xunEmpty: "申酉",
    },
    time: {
      ganzi: "丙子",
      stem: { cell: "丙", element: "Fire", relative: "杀" },
      branch: { cell: "子", element: "Water", relative: "死" },
      stemInBranch: [{ cell: "癸", element: "Water", relative: "伤" }],
      naying: "涧下水",
      nayingPhase: "死",
      ganziPhase: "死",
      xunEmpty: "申酉",
    },
  },
  direction: [
    {
      startYear: 2010,
      age: 7,
      mainDirect: {
        ganzi: "壬戌",
        stem: { cell: "壬", relative: "食" },
        branch: { cell: "戌", relative: "衰" },
        stemInBranch: [
          { cell: "戊", relative: "枭" },
          { cell: "辛", relative: "劫" },
          { cell: "丁", relative: "官" },
        ],
        naying: "大海水",
        nayingPhase: "衰",
        ganziPhase: "衰",
        xunEmpty: "子丑",
      },
      subDirect: [
        {
          year: 2010,
          age: 7,
          ganzi: "庚寅",
          stem: { cell: "庚", relative: "比" },
          branch: { cell: "寅", relative: "绝" },
          stemInBranch: [
            { cell: "甲", relative: "财" },
            { cell: "丙", relative: "杀" },
            { cell: "戊", relative: "枭" },
          ],
          naying: "松柏木",
          nayingPhase: "绝",
          ganziPhase: "绝",
          xunEmpty: "午未",
        },
      ],
    },
    {
      startYear: 2020,
      age: 17,
      mainDirect: {
        ganzi: "辛酉",
        stem: { cell: "辛", relative: "劫" },
        branch: { cell: "酉", relative: "旺" },
        stemInBranch: [{ cell: "辛", relative: "劫" }],
        naying: "石榴木",
        nayingPhase: "帝旺",
        ganziPhase: "帝旺",
        xunEmpty: "子丑",
      },
      subDirect: [
        {
          year: 2020,
          age: 17,
          ganzi: "庚子",
          stem: { cell: "庚", relative: "比" },
          branch: { cell: "子", relative: "死" },
          stemInBranch: [{ cell: "癸", relative: "伤" }],
          naying: "壁上土",
          nayingPhase: "死",
          ganziPhase: "死",
          xunEmpty: "辰巳",
        },
        {
          year: 2021,
          age: 18,
          ganzi: "辛丑",
          stem: { cell: "辛", relative: "劫" },
          branch: { cell: "丑", relative: "墓" },
          stemInBranch: [
            { cell: "己", relative: "印" },
            { cell: "癸", relative: "伤" },
            { cell: "辛", relative: "劫" },
          ],
          naying: "壁上土",
          nayingPhase: "墓",
          ganziPhase: "墓",
          xunEmpty: "辰巳",
        },
      ],
    },
  ],
};

describe("BaZi DaYun & LiuNian Linkage Suite", () => {
  it("derives exact XunEmpty (空亡) and ChangSheng (十二长生)", () => {
    expect(getXunEmpty("庚", "辰")).toBe("申酉");
    expect(getXunEmpty("庚", "寅")).toBe("午未");
    expect(getXunEmpty("壬", "戌")).toBe("子丑");
    expect(getXunEmpty("甲", "子")).toBe("戌亥");

    expect(getChangSheng("庚", "寅")).toBe("绝");
    expect(getChangSheng("庚", "戌")).toBe("衰");
    expect(getChangSheng("庚", "申")).toBe("临官");
    expect(getChangSheng("庚", "酉")).toBe("帝旺");
    expect(getChangSheng("庚", "子")).toBe("死");
    expect(getChangSheng("庚", "辰")).toBe("养");
  });

  it("extracts luckList with rawDirect and subYears correctly", () => {
    const list = getBaZiLuckList(sampleBaziResult);
    expect(list).toHaveLength(2);

    expect(list[0].ganzi).toBe("壬戌");
    expect(list[0].rawDirect.ganzi).toBe("壬戌");
    expect(list[0].subYears[0].ganzi).toBe("庚寅");

    expect(list[1].ganzi).toBe("辛酉");
    expect(list[1].rawDirect.ganzi).toBe("辛酉");
    expect(list[1].subYears[0].ganzi).toBe("庚子");
    expect(list[1].subYears[1].ganzi).toBe("辛丑");
  });

  function getFineBoardPillar(container: HTMLElement, colIndex: number) {
    const stemCells = container.querySelectorAll(".horosa-bazi-fine-stem-row .horosa-bazi-fine-cell");
    const branchCells = container.querySelectorAll(".horosa-bazi-fine-branch-row .horosa-bazi-fine-cell");
    const mainStarCells = container.querySelectorAll(".horosa-bazi-fine-main-star-row .horosa-bazi-fine-cell");
    return {
      stem: stemCells[colIndex]?.textContent?.trim() || "",
      branch: branchCells[colIndex]?.textContent?.trim() || "",
      mainStar: mainStarCells[colIndex]?.textContent?.trim() || "",
    };
  }

  it("renders BaZiFineBoard and dynamically reflects activeLuck and activeYear", () => {
    const luckList = getBaZiLuckList(sampleBaziResult);

    // Initial render with first DaYun & LiuNian
    const { container, rerender } = render(
      <BaZiFineBoard
        baziResult={sampleBaziResult}
        activeLuck={luckList[0]}
        activeYear={luckList[0].subYears[0]}
      />
    );

    // Col 0: 流年 (庚寅), Col 1: 大运 (壬戌)
    const liuNianInit = getFineBoardPillar(container, 0);
    const daYunInit = getFineBoardPillar(container, 1);
    expect(liuNianInit).toEqual({ stem: "庚", branch: "寅", mainStar: "比肩" });
    expect(daYunInit).toEqual({ stem: "壬", branch: "戌", mainStar: "食神" });
    expect(container.textContent).toContain("松柏木");
    expect(container.textContent).toContain("大海水");

    // Rerender with selected second DaYun (辛酉) & LiuNian (庚子)
    rerender(
      <BaZiFineBoard
        baziResult={sampleBaziResult}
        activeLuck={luckList[1]}
        activeYear={luckList[1].subYears[0]}
      />
    );

    // Col 0: 流年 (庚子), Col 1: 大运 (辛酉)
    const liuNianUpdated = getFineBoardPillar(container, 0);
    const daYunUpdated = getFineBoardPillar(container, 1);
    expect(liuNianUpdated).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(daYunUpdated).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });
    expect(container.textContent).toContain("石榴木");
    expect(container.textContent).toContain("壁上土");
    // "大海水" should be replaced by "石榴木" on the fine board
    expect(container.textContent).not.toContain("大海水");
  });

  it("updates BaZiFineBoard when user clicks a DaYun and LiuNian in BaZiResultSection", () => {
    const { container } = render(
      <BaZiResultSection
        baziResult={sampleBaziResult}
        columns={sampleBaziResult.fourColumns}
        chartName="测试命盘"
        chartParams={{}}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
      />
    );

    // 初始按原版 resetSelection 定位当前公历年（2026）所在大运（2020 辛酉）及其首年流年（庚子）
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });

    // Click once on the 2020 辛酉 DaYun card in BaZiLuckFlowPanel
    const xinYouButton = screen.getByRole("radio", {
      name: /2020.*17岁.*辛.*酉/i,
    });
    fireEvent.click(xinYouButton);

    // Now BaZiFineBoard should immediately update Col 1 to 辛酉 and Col 0 to 庚子!
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "庚", branch: "子", mainStar: "比肩" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });

    // Click on 2021 辛丑 LiuNian card in BaZiLuckFlowPanel
    const xinChouButton = screen.getByRole("radio", {
      name: /2021.*18岁.*辛.*丑/i,
    });
    fireEvent.click(xinChouButton);

    // Now BaZiFineBoard should immediately update the LiuNian column (Col 0) to 辛丑!
    expect(getFineBoardPillar(container, 0)).toEqual({ stem: "辛", branch: "丑", mainStar: "劫财" });
    expect(getFineBoardPillar(container, 1)).toEqual({ stem: "辛", branch: "酉", mainStar: "劫财" });
  });

  it("authentically handles pre-luck child period (小运童限): routes child luck pillar to DaYun column and true calendar pillar to LiuNian column", () => {
    // 命例：2003年癸未 坤造，7岁起运（2010年壬戌）
    // 1-6岁童限期：2006年（4岁）小运柱为庚辰，真实流年干支为丙戌
    const childBaziResult = {
      gender: "female",
      nongli: {
        year: 2003,
        date: "2003-08-08",
      },
      fourColumns: {
        year: { ganzi: "癸未", stem: { cell: "癸", relative: "枭" }, branch: { cell: "未", relative: "养" } },
        month: { ganzi: "庚申", stem: { cell: "庚", relative: "官" }, branch: { cell: "申", relative: "胎" } },
        day: { ganzi: "乙亥", stem: { cell: "乙", relative: "日元" }, branch: { cell: "亥", relative: "死" } },
        time: { ganzi: "甲申", stem: { cell: "甲", relative: "劫" }, branch: { cell: "申", relative: "胎" } },
      },
      direction: [
        {
          startYear: 2010,
          age: 7,
          mainDirect: {
            ganzi: "壬戌",
            stem: { cell: "壬", relative: "印" },
            branch: { cell: "戌", relative: "墓" },
            naying: "大海水",
          },
          subDirect: [
            {
              year: 2010,
              age: 7,
              ganzi: "庚寅",
              stem: { cell: "庚", relative: "官" },
              branch: { cell: "寅", relative: "帝旺" },
              naying: "松柏木",
            },
          ],
        },
      ],
      smallDirection: [
        { year: 2003, age: 1, direct: { ganzi: "癸未", stem: { cell: "癸", relative: "枭" }, branch: { cell: "未", relative: "养" } }, yearGanzi: { ganzi: "癸未" } },
        { year: 2004, age: 2, direct: { ganzi: "壬午", stem: { cell: "壬", relative: "印" }, branch: { cell: "午", relative: "长生" } }, yearGanzi: { ganzi: "甲申" } },
        { year: 2005, age: 3, direct: { ganzi: "辛巳", stem: { cell: "辛", relative: "杀" }, branch: { cell: "巳", relative: "沐浴" } }, yearGanzi: { ganzi: "乙酉" } },
        { year: 2006, age: 4, direct: { ganzi: "庚辰", stem: { cell: "庚", relative: "官" }, branch: { cell: "辰", relative: "冠带" } }, yearGanzi: { ganzi: "丙戌" } },
        { year: 2007, age: 5, direct: { ganzi: "己卯", stem: { cell: "己", relative: "财" }, branch: { cell: "卯", relative: "临官" } }, yearGanzi: { ganzi: "丁亥" } },
        { year: 2008, age: 6, direct: { ganzi: "戊寅", stem: { cell: "戊", relative: "才" }, branch: { cell: "寅", relative: "帝旺" } }, yearGanzi: { ganzi: "戊子" } },
      ],
    };

    const luckList = getBaZiLuckList(childBaziResult);
    expect(luckList).toHaveLength(2);
    expect(luckList[0].type).toBe("small");
    expect(luckList[0].labelOnly).toEqual(["小", "运"]);
    expect(luckList[0].subYears).toHaveLength(6);

    // 2006年 (index 3)
    const year2006 = luckList[0].subYears[3];
    expect(year2006.year).toBe(2006);
    expect(year2006.smallPillar.ganzi).toBe("庚辰");
    expect(year2006.liunianPillar.ganzi).toBe("丙戌");

    const { container } = render(
      <BaZiResultSection
        baziResult={childBaziResult}
        columns={childBaziResult.fourColumns}
        chartName="小运童限测试"
        chartParams={{}}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
      />
    );

    // 选中四级流盘第2行的 2006年 卡片 (4岁 庚辰)
    const year2006Button = screen.getByRole("radio", {
      name: /2006.*4岁.*庚.*辰/i,
    });
    fireEvent.click(year2006Button);

    // 上方细盘校验：
    // Col 0: 流年必须是当年真实干支 丙戌 (伤官)，绝不能是庚辰！
    // Col 1: 大运必须是当年小运干支 庚辰 (正官)，绝不能是 "小运"！
    const liuNian2006 = getFineBoardPillar(container, 0);
    const daYun2006 = getFineBoardPillar(container, 1);
    expect(liuNian2006).toEqual({ stem: "丙", branch: "戌", mainStar: "伤官" });
    expect(daYun2006).toEqual({ stem: "庚", branch: "辰", mainStar: "正官" });

    // 大运天干地支绝对不能出现字面 "小" 或 "运"
    expect(daYun2006.stem).not.toBe("小");
    expect(daYun2006.branch).not.toBe("运");
    expect(daYun2006.mainStar).not.toBe("运");

    // 切换到起运后的大运（2010年 壬戌）
    const daYun2010Button = screen.getByRole("radio", {
      name: /2010.*7岁.*壬.*戌/i,
    });
    fireEvent.click(daYun2010Button);

    // 上方细盘校验：
    // Col 0: 流年为 庚寅 (正官)
    // Col 1: 大运为 壬戌 (正印)
    const liuNian2010 = getFineBoardPillar(container, 0);
    const daYun2010 = getFineBoardPillar(container, 1);
    expect(liuNian2010).toEqual({ stem: "庚", branch: "寅", mainStar: "正官" });
    expect(daYun2010).toEqual({ stem: "壬", branch: "戌", mainStar: "正印" });
  });
});
