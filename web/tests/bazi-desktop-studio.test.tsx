import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  BaZiResultStudio,
  type BaZiResultStudioProps,
} from "../src/components/result/BaZiResultStudio";
import { BaZiSettingsSidebar } from "../src/renderers/BaZiSettingsSidebar";
import { DEFAULT_BAZI_OPT } from "../src/renderers/baziSettings/baziSettingsConstants";

const mockBaziResult = {
  gender: "male",
  nongli: {
    year: 2003,
    month: "冬月",
    day: "初五",
    birth: "2003-11-28 16:30:25",
    clockTime: "2003-11-28 16:30:25",
    solarTime: "2003-11-28 16:47:37",
    shengXiaoLichun: "羊",
    jiedelta: "小雪后第6天",
  },
  directInfo: "出生后6年10个月0天0时起运",
  directTime: "2010-09-28 16:47:37",
  tiaohou: ["丙火", "戊土"],
  gejuYongShen: {
    geju: { name: "偏印格", tenGod: "枭", gan: "癸", via: "本气透干" },
    chengBai: { verdict: "破格", reason: "月令本气透出，破印格成" },
    schools: [
      { school: "扶抑派", verdict: "身强", xi: ["火", "土", "金"], ji: ["木", "水"], note: "" },
      { school: "格局派", verdict: "偏印格", xi: ["金", "火"], ji: ["木"], note: "" },
      { school: "调候派", verdict: "冬月寒木", xi: ["丙", "戊"], ji: [], note: "" },
    ],
  },
  fourColumns: {
    year: {
      ganzi: "癸未",
      stem: { cell: "癸", element: "Water", relative: "偏印" },
      branch: { cell: "未", element: "Earth", relative: "墓" },
      stemInBranch: [
        { cell: "己", relative: "七杀" },
        { cell: "丁", relative: "食神" },
        { cell: "乙", relative: "比肩" },
      ],
      naying: "杨柳木",
      nayingPhase: "墓",
      ganziPhase: "墓",
      xunEmpty: "申酉",
    },
    month: {
      ganzi: "癸亥",
      stem: { cell: "癸", element: "Water", relative: "偏印" },
      branch: { cell: "亥", element: "Water", relative: "死" },
      stemInBranch: [
        { cell: "壬", relative: "正印" },
        { cell: "甲", relative: "劫财" },
      ],
      naying: "大海水",
      nayingPhase: "死",
      ganziPhase: "死",
      xunEmpty: "子丑",
    },
    day: {
      ganzi: "乙巳",
      stem: { cell: "乙", element: "Wood", relative: "日元" },
      branch: { cell: "巳", element: "Fire", relative: "沐浴" },
      stemInBranch: [
        { cell: "丙", relative: "伤官" },
        { cell: "戊", relative: "正财" },
        { cell: "庚", relative: "正官" },
      ],
      naying: "覆灯火",
      nayingPhase: "沐浴",
      ganziPhase: "沐浴",
      xunEmpty: "寅卯",
    },
    time: {
      ganzi: "甲申",
      stem: { cell: "甲", element: "Wood", relative: "劫财" },
      branch: { cell: "申", element: "Metal", relative: "胎" },
      stemInBranch: [
        { cell: "庚", relative: "正官" },
        { cell: "壬", relative: "正印" },
        { cell: "戊", relative: "正财" },
      ],
      naying: "泉中水",
      nayingPhase: "胎",
      ganziPhase: "胎",
      xunEmpty: "午未",
    },
  },
  direction: [
    {
      startYear: 2003,
      age: 1,
      mainDirect: { ganzi: "童限", naying: "小运" },
      subDirect: [
        { year: 2003, ganzi: "癸未", naying: "杨柳木" },
        { year: 2004, ganzi: "甲申", naying: "泉中水" },
      ],
    },
    {
      startYear: 2010,
      age: 7,
      mainDirect: { ganzi: "壬戌", naying: "大海水" },
      subDirect: [
        { year: 2010, ganzi: "庚寅", naying: "松柏木" },
        { year: 2011, ganzi: "辛卯", naying: "松柏木" },
      ],
    },
    {
      startYear: 2020,
      age: 17,
      mainDirect: { ganzi: "辛酉", naying: "石榴木" },
      subDirect: [
        { year: 2020, ganzi: "庚子", naying: "壁上土" },
        { year: 2026, ganzi: "丙午", naying: "天河水" },
      ],
    },
  ],
};

describe("PC 星阙端 3 栏八字工作台 (BaZi Desktop Studio Suite)", () => {
  it("renders the authentic 3-column workspace layout with left settings, center stage, and right deck", () => {
    const handleRecalc = vi.fn();
    const handleStyleChange = vi.fn();
    const handleOptChange = vi.fn();

    const { container } = render(
      <BaZiResultStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="李鈵鈺"
        chartParams={{
          date: "2003-11-28",
          time: "16:30:25",
          cityName: "黄岩区",
          latitude: 28.65,
          longitude: 121.25,
        }}
        baziChartStyle="fine"
        setBaziChartStyle={handleStyleChange}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={handleOptChange}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
        onRecalculate={handleRecalc}
      />
    );

    // 1. Grid architecture verification
    const grid = container.querySelector(".pc-bazi-workspace-grid");
    expect(grid).toBeTruthy();
    expect(grid?.classList.contains("horosa-bazi-redesign-grid")).toBe(true);

    // Left Column Stage
    const leftStage = container.querySelector(".pc-bazi-settings-stage");
    expect(leftStage).toBeTruthy();
    expect(leftStage?.textContent).toContain("八字设置");
    expect(leftStage?.textContent).toContain("时间、地点、起盘与显示开关");
    expect(leftStage?.textContent).toContain("时间与地点");
    expect(leftStage?.textContent).toContain("基本起盘");
    expect(leftStage?.textContent).toContain("判读规则");
    expect(leftStage?.textContent).toContain("显示");

    // Stepper with "四分钟"
    const stepSelect = leftStage?.querySelector('[aria-label="时间步长"]');
    expect(stepSelect).toHaveAttribute("role", "combobox");
    expect(stepSelect).toHaveTextContent("四分钟");
    expect(leftStage?.querySelector('input[value="4m"]')).toBeTruthy();

    // Location display with "黄岩区"
    expect(leftStage?.textContent).toContain("黄岩区");
    expect(leftStage?.textContent).toContain("121e15 · 28n39");

    // 2. Middle Column Stage
    const centerStage = container.querySelector(".pc-bazi-center-stage");
    expect(centerStage).toBeTruthy();

    // Top Summary Banner
    const summary = centerStage?.querySelector(".horosa-bazi-summary");
    expect(summary).toBeTruthy();
    expect(summary?.textContent).toContain("乾造");
    // 原版摘要只列性别/农历/时间口径，姓名在右栏原典参数卡呈现。
    expect(summary?.textContent).toContain("农历 2003年冬月初五");
    expect(summary?.textContent).toContain("真太阳时:2003-11-28 16:47:37");
    expect(summary?.textContent).toContain("计算基准:真太阳时");
    expect(summary?.textContent).toContain("小雪后第6天");
    expect(summary?.textContent).toContain("调候：丙火，戊土");

    // Style switch buttons
    expect(screen.getByRole("radio", { name: "细盘" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "简盘" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "古法盘" })).toBeTruthy();

    // Fine Chart is active
    expect(centerStage?.querySelector(".horosa-bazi-fine-chart")).toBeTruthy();

    // Flow Panel is active
    expect(centerStage?.querySelector(".bazi-luck-flow-interactive-panel")).toBeTruthy();

    // 3. Right Column Stage
    const rightStage = container.querySelector(".pc-bazi-info-stage");
    expect(rightStage).toBeTruthy();
    expect(rightStage?.textContent).toContain("李鈵鈺");
    expect(rightStage?.textContent).toContain("乾造");
    expect(rightStage?.textContent).toContain("五行力量");
    expect(rightStage?.textContent).toContain("格局 · 用神");
  });

  it("handles time stepping with 4-minute intervals ('四分钟') correctly", () => {
    const handleRecalc = vi.fn();
    render(
      <BaZiSettingsSidebar
        chartData={{
          params: {
            date: "2003-11-28",
            time: "16:30:25",
            cityName: "黄岩区",
            latitude: 28.65,
            longitude: 121.26,
          },
        }}
        baziOpt={DEFAULT_BAZI_OPT}
        onUpdateBaziOpt={() => {}}
        onRecalculate={handleRecalc}
      />
    );

    // Find the '+' button
    const plusBtn = screen.getByRole("button", { name: "前进一个时间步长" });
    fireEvent.click(plusBtn);

    // 16:30:25 + 4 minutes = 16:34:25
    expect(handleRecalc).toHaveBeenCalledWith(
      expect.objectContaining({
        date: "2003-11-28",
        time: "16:34:25",
      })
    );

    // Find the '-' button
    const minusBtn = screen.getByRole("button", { name: "后退一个时间步长" });
    fireEvent.click(minusBtn);

    // 16:34:25 - 4 minutes = 16:30:25
    expect(handleRecalc).toHaveBeenCalledWith(
      expect.objectContaining({
        date: "2003-11-28",
        time: "16:30:25",
      })
    );
  });

  it("switches chart style between fine, simple, and ancient boards", () => {
    const handleStyleChange = vi.fn();
    render(
      <BaZiResultStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="李鈵鈺"
        chartParams={{}}
        baziChartStyle="fine"
        setBaziChartStyle={handleStyleChange}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={() => {}}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />
    );

    const simpleBtn = screen.getByRole("radio", { name: "简盘" });
    fireEvent.click(simpleBtn);
    expect(handleStyleChange).toHaveBeenCalledWith("simple");

    const ancientBtn = screen.getByRole("radio", { name: "古法盘" });
    fireEvent.click(ancientBtn);
    expect(handleStyleChange).toHaveBeenCalledWith("ancient");
  });

  it("supports mobile quick school switching and inline relation/mark toggles without opening settings drawer", () => {
    const handleOptChange = vi.fn();
    render(
      <BaZiResultStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="李鈵鈺"
        chartParams={{}}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={handleOptChange}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />
    );

    const quickSchoolBar = screen.getByRole("group", { name: "八字移动端流派与盘面速控" });
    expect(quickSchoolBar).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "盲派做功" }));
    expect(handleOptChange).toHaveBeenCalledWith(
      expect.objectContaining({ school: "mangpai", showSchoolMarks: true })
    );

    expect(screen.getByRole("navigation", { name: "八字断语章节速跳" })).toBeTruthy();
  });

  it("highlights selected school in the right deck and supports DaYun selection linkage", () => {
    const optWithGeju: typeof DEFAULT_BAZI_OPT = {
      ...DEFAULT_BAZI_OPT,
      school: "geju",
    };

    const { container } = render(
      <BaZiResultStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="李鈵鈺"
        chartParams={{}}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
        baziOpt={optWithGeju}
        setBaziOpt={() => {}}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />
    );

    // In right deck, 格局派 should have the "主用" tag
    const yongTable = container.querySelector(".horosa-bazi-yong-table-wrap");
    expect(yongTable).toBeTruthy();
    const curTag = yongTable?.querySelector(".yong-school-cur-tag");
    expect(curTag?.textContent).toContain("主用");
    expect(yongTable?.textContent).toContain("格局派");

    // Click DaYun 2020 辛酉
    const xinYouButton = screen.getByRole("radio", {
      name: /2020.*17岁.*辛.*酉/i,
    });
    fireEvent.click(xinYouButton);

    // Verify Fine board updates to show 辛酉
    const fineChart = container.querySelector(".horosa-bazi-fine-chart");
    expect(fineChart?.textContent).toContain("辛");
    expect(fineChart?.textContent).toContain("酉");
  });
});

describe("E7 结论字段：八字 result.bazi.directAge", () => {
  it("后端 directAge 以「起运：X 年（后端 directAge）」显示在摘要行", () => {
    const withAge = { ...mockBaziResult, directAge: 8.338260030864198 };
    render(
      <BaZiResultStudio
        baziResult={withAge}
        columns={withAge.fourColumns}
        chartName="E7 校验"
        chartParams={{ date: "2003-11-28", time: "16:30:25", latitude: 28.65, longitude: 121.25 }}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={() => {}}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />,
    );
    expect(screen.getByText(/起运：8\.34 年（后端 directAge）/)).toBeTruthy();
  });

  it("后端未给 directAge 时不伪造起运岁数", () => {
    render(
      <BaZiResultStudio
        baziResult={mockBaziResult}
        columns={mockBaziResult.fourColumns}
        chartName="E7 校验"
        chartParams={{ date: "2003-11-28", time: "16:30:25", latitude: 28.65, longitude: 121.25 }}
        baziChartStyle="fine"
        setBaziChartStyle={() => {}}
        baziOpt={DEFAULT_BAZI_OPT}
        setBaziOpt={() => {}}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={() => {}}
      />,
    );
    expect(screen.queryByText(/后端 directAge/)).toBeNull();
  });
});
